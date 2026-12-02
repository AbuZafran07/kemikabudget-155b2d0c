-- =====================================================================
-- 0011_periods_visible_and_release_control_rename
-- 1. Semua user aktif dapat MELIHAT daftar periode anggaran (tahun lalu & tahun depan),
--    agar di Rencana Anggaran user bisa memilih tahun. Hak ubah tetap hanya Super Admin.
--    Isi anggaran tetap dibatasi oleh aturan akses division_budgets (divisi sendiri).
-- 2. Istilah "Rem Budget" diganti "Kontrol Pelepasan Anggaran" pada pesan sistem.
--    Logika tidak berubah, hanya teks pesan.
-- =====================================================================
DROP POLICY IF EXISTS "Authenticated users can view active periods" ON public.budget_periods;
DROP POLICY IF EXISTS "Authenticated users can view periods" ON public.budget_periods;
CREATE POLICY "Authenticated users can view periods" ON public.budget_periods
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

CREATE OR REPLACE FUNCTION public.guard_division_budget_release() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND (NEW.release_mode IS DISTINCT FROM OLD.release_mode
          OR NEW.initial_release_amount IS DISTINCT FROM OLD.initial_release_amount
          OR NEW.released_amount IS DISTINCT FROM OLD.released_amount)
     AND COALESCE(current_setting('kemika.budget_release_rpc', true), '') <> 'on'
     AND auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RAISE EXCEPTION 'Pengaturan Kontrol Pelepasan Anggaran hanya dapat diubah melalui menu Kontrol Pelepasan Anggaran';
  END IF;
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role)
     AND (NEW.release_mode <> 'none' OR NEW.initial_release_amount <> 0 OR NEW.released_amount <> 0) THEN
    NEW.release_mode := 'none'; NEW.initial_release_amount := 0; NEW.released_amount := 0;
  END IF;
  NEW.initial_release_amount := LEAST(GREATEST(COALESCE(NEW.initial_release_amount, 0), 0), GREATEST(NEW.allocated_amount, 0));
  NEW.released_amount := LEAST(GREATEST(COALESCE(NEW.released_amount, 0), 0), GREATEST(NEW.allocated_amount, 0));
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.budget_line_brake_note(p_budget_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_db public.division_budgets%ROWTYPE;
  v_year int;
  v_open numeric;
  v_ach record;
  v_next numeric;
  v_txt text;
BEGIN
  SELECT * INTO v_db FROM public.division_budgets WHERE id = p_budget_id;
  IF NOT FOUND OR v_db.release_mode = 'none' THEN RETURN ''; END IF;
  v_open := LEAST(v_db.released_amount, v_db.allocated_amount);
  IF v_db.allocated_amount - v_open <= 0 THEN RETURN ''; END IF;
  v_txt := ' [Kontrol Pelepasan Anggaran] Pos ini baru dibuka Rp ' || to_char(v_open, 'FM999G999G999G990')
        || ' dari plafon Rp ' || to_char(v_db.allocated_amount, 'FM999G999G999G990')
        || '; Rp ' || to_char(v_db.allocated_amount - v_open, 'FM999G999G999G990') || ' masih ditahan';
  IF v_db.release_mode = 'manual' THEN
    RETURN v_txt || ' sampai dibuka oleh Super Admin.';
  END IF;
  SELECT bp.year INTO v_year FROM public.budget_periods bp WHERE bp.id = v_db.period_id;
  SELECT * INTO v_ach FROM public.sales_achievement(v_year);
  SELECT MIN((t->>'min_pct')::numeric) INTO v_next
  FROM public.budget_release_settings s, jsonb_array_elements(s.tiers) t
  WHERE (t->>'release_pct')::numeric > public.budget_release_tier_pct(v_ach.achievement_pct)
    AND (v_ach.achievement_pct IS NULL OR (t->>'min_pct')::numeric > v_ach.achievement_pct);
  RETURN v_txt
    || CASE WHEN v_ach.achievement_pct IS NULL THEN ' (pencapaian penjualan belum tersedia)'
            ELSE ' (pencapaian penjualan ' || to_char(v_ach.achievement_pct, 'FM990D0') || '% s.d. bulan ke-' || v_ach.last_month || ')' END
    || CASE WHEN v_next IS NOT NULL THEN '. Dana berikutnya terbuka otomatis saat pencapaian mencapai ' || to_char(v_next, 'FM990') || '%' ELSE '' END
    || ', atau minta Super Admin membuka secara manual.';
END $$;

CREATE OR REPLACE FUNCTION public.set_budget_release_plan(p_budget_id uuid, p_mode text, p_initial numeric, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_db public.division_budgets%ROWTYPE;
  v_min numeric;
  v_initial numeric;
  v_released numeric;
  v_raised boolean := false;
BEGIN
  IF v_uid IS NULL OR NOT (public.has_role(v_uid, 'super_admin'::public.app_role) OR public.has_role(v_uid, 'finance'::public.app_role)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Hanya Super Admin atau Finance yang dapat mengatur Kontrol Pelepasan Anggaran');
  END IF;
  IF p_mode NOT IN ('none', 'sales', 'manual') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Mode Kontrol Pelepasan Anggaran tidak valid');
  END IF;
  SELECT * INTO v_db FROM public.division_budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Pos anggaran tidak ditemukan'); END IF;
  IF EXISTS (SELECT 1 FROM public.budget_periods WHERE id = v_db.period_id AND is_closed) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Periode anggaran sudah ditutup');
  END IF;

  IF p_mode = 'none' THEN
    v_initial := v_db.allocated_amount; v_released := v_db.allocated_amount;
  ELSE
    IF p_initial IS NULL OR p_initial < 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Budget awal tidak valid'); END IF;
    IF p_initial > v_db.allocated_amount THEN
      RETURN jsonb_build_object('success', false, 'error', 'Budget awal melebihi plafon pos (Rp ' || to_char(v_db.allocated_amount, 'FM999G999G999G990') || ')');
    END IF;
    v_min := LEAST(v_db.allocated_amount, v_db.used_amount + public.budget_line_claims(v_db.id));
    v_initial := GREATEST(ROUND(p_initial, 0), v_min);
    v_raised := v_initial > ROUND(p_initial, 0);
    -- dari "tanpa rem": seluruh plafon dianggap terbuka sebelumnya, jadi mulai dari budget awal;
    -- selain itu dana yang sudah dibuka dipertahankan
    v_released := CASE WHEN v_db.release_mode = 'none' THEN v_initial ELSE GREATEST(v_db.released_amount, v_initial) END;
  END IF;

  PERFORM set_config('kemika.budget_release_rpc', 'on', true);
  UPDATE public.division_budgets
  SET release_mode = p_mode, initial_release_amount = v_initial, released_amount = v_released, updated_at = now()
  WHERE id = p_budget_id;
  PERFORM set_config('kemika.budget_release_rpc', '', true);

  INSERT INTO public.budget_release_events (division_budget_id, event_type, release_mode, released_before, released_after, allocated_amount, reason, performed_by)
  VALUES (p_budget_id, 'plan', p_mode,
          CASE WHEN v_db.release_mode = 'none' THEN v_db.allocated_amount ELSE v_db.released_amount END,
          v_released, v_db.allocated_amount,
          COALESCE(NULLIF(btrim(p_note), ''),
            CASE p_mode WHEN 'none' THEN 'Tanpa kontrol (seluruh plafon terbuka)'
                        WHEN 'sales' THEN 'Dibuka mengikuti pencapaian penjualan; budget awal Rp ' || to_char(v_initial, 'FM999G999G999G990')
                        ELSE 'Dibuka manual oleh Super Admin; budget awal Rp ' || to_char(v_initial, 'FM999G999G999G990') END),
          v_uid);

  RETURN jsonb_build_object('success', true, 'initial', v_initial, 'released', v_released, 'raised', v_raised,
    'message', CASE WHEN v_raised THEN 'Budget awal dinaikkan menjadi Rp ' || to_char(v_initial, 'FM999G999G999G990') || ' karena sudah terpakai/dipesan sebesar itu' ELSE 'Rencana Kontrol Pelepasan Anggaran disimpan' END);
END $$;

CREATE OR REPLACE FUNCTION public.set_budget_release_plan_bulk(p_period_id uuid, p_division_id uuid, p_mode text, p_initial_pct numeric, p_only_unset boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row record;
  v_res jsonb;
  v_count int := 0;
  v_raised int := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'finance'::public.app_role)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Hanya Super Admin atau Finance yang dapat mengatur Kontrol Pelepasan Anggaran');
  END IF;
  IF p_initial_pct IS NULL OR p_initial_pct < 0 OR p_initial_pct > 100 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Persentase budget awal harus 0–100');
  END IF;
  FOR v_row IN
    SELECT id, allocated_amount FROM public.division_budgets
    WHERE period_id = p_period_id AND (p_division_id IS NULL OR division_id = p_division_id)
      AND (NOT p_only_unset OR release_mode = 'none')
    ORDER BY id
  LOOP
    v_res := public.set_budget_release_plan(v_row.id, p_mode, ROUND(v_row.allocated_amount * p_initial_pct / 100, 0),
      'Pengaturan massal: budget awal ' || p_initial_pct || '% dari plafon');
    IF (v_res->>'success')::boolean THEN
      v_count := v_count + 1;
      IF (v_res->>'raised')::boolean THEN v_raised := v_raised + 1; END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('success', true, 'count', v_count, 'raised', v_raised);
END $$;

CREATE OR REPLACE FUNCTION public.release_budget_manual(p_budget_id uuid, p_amount numeric, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_db public.division_budgets%ROWTYPE;
  v_after numeric;
  v_year int;
  v_ach numeric;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'super_admin'::public.app_role) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Hanya Super Admin yang dapat membuka dana secara manual');
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) < 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Alasan pembukaan wajib diisi (minimal 5 karakter)');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nominal pembukaan harus lebih dari 0');
  END IF;
  SELECT * INTO v_db FROM public.division_budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Pos anggaran tidak ditemukan'); END IF;
  IF v_db.release_mode = 'none' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pos ini tanpa kontrol — seluruh plafon sudah terbuka');
  END IF;
  IF v_db.allocated_amount - v_db.released_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tidak ada dana yang masih ditahan pada pos ini');
  END IF;
  v_after := LEAST(v_db.allocated_amount, v_db.released_amount + ROUND(p_amount, 0));
  SELECT bp.year INTO v_year FROM public.budget_periods bp WHERE bp.id = v_db.period_id;
  SELECT a.achievement_pct INTO v_ach FROM public.sales_achievement(v_year) a;

  PERFORM set_config('kemika.budget_release_rpc', 'on', true);
  UPDATE public.division_budgets SET released_amount = v_after, updated_at = now() WHERE id = p_budget_id;
  PERFORM set_config('kemika.budget_release_rpc', '', true);

  INSERT INTO public.budget_release_events (division_budget_id, event_type, release_mode, released_before, released_after, allocated_amount, achievement_pct, reason, performed_by)
  VALUES (p_budget_id, 'manual', v_db.release_mode, v_db.released_amount, v_after, v_db.allocated_amount, v_ach, btrim(p_reason), v_uid);
  INSERT INTO public.audit_logs (user_id, event_type, entity_type, entity_id, description, metadata)
  VALUES (v_uid, 'budget_release', 'division_budget', p_budget_id,
    'Buka dana manual Rp ' || to_char(v_after - v_db.released_amount, 'FM999G999G999G990') || ': ' || btrim(p_reason),
    jsonb_build_object('before', v_db.released_amount, 'after', v_after, 'allocated', v_db.allocated_amount));

  RETURN jsonb_build_object('success', true, 'released', v_after, 'opened', v_after - v_db.released_amount);
END $$;
