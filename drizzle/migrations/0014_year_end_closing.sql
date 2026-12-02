-- =====================================================================
-- 0014_year_end_closing — Paket C (tutup tahun & salin plafon)
--   * Database menolak dua periode aktif sekaligus (penyebab pos tidak muncul di form pengajuan)
--   * get_year_end_checklist : daftar cek sebelum pindah tahun anggaran
--   * copy_budget_plan       : salin plafon periode lama ke periode baru (+/- persen)
--   * switch_active_period   : pindah periode aktif secara atomik (lama nonaktif, baru aktif)
-- Semua aksi hanya Super Admin; daftar cek bisa dilihat Finance & Executive.
-- =====================================================================

-- Satu periode aktif saja. Bila saat ini ada lebih dari satu periode aktif, migration
-- ini berhenti dengan pesan jelas (rapikan dulu di menu Periode Anggaran).
DO $$
BEGIN
  IF (SELECT count(*) FROM public.budget_periods WHERE is_active) > 1 THEN
    RAISE EXCEPTION 'Ada lebih dari satu periode anggaran aktif. Nonaktifkan salah satu di menu Periode Anggaran, lalu jalankan ulang migration ini.';
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS uq_budget_periods_single_active
  ON public.budget_periods ((true)) WHERE is_active;

-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_year_end_checklist(p_period_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_p public.budget_periods%ROWTYPE;
  v jsonb;
BEGIN
  IF v_uid IS NULL OR NOT (public.has_role(v_uid, 'super_admin'::public.app_role)
     OR public.has_role(v_uid, 'finance'::public.app_role) OR public.has_role(v_uid, 'executive'::public.app_role)) THEN
    RAISE EXCEPTION 'Akses tidak diizinkan';
  END IF;
  SELECT * INTO v_p FROM public.budget_periods WHERE id = p_period_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Periode tidak ditemukan'; END IF;

  SELECT jsonb_build_object(
    'period', jsonb_build_object('id', v_p.id, 'name', v_p.name, 'year', v_p.year, 'is_active', v_p.is_active, 'is_closed', v_p.is_closed),
    'requests_pending', (SELECT jsonb_build_object('count', count(*), 'amount', COALESCE(sum(amount), 0))
        FROM public.requests r WHERE r.status::text IN ('submitted', 'under_review')
          AND (r.period_id = v_p.id OR (r.period_id IS NULL AND v_p.is_active))),
    'requests_approved_unpaid', (SELECT jsonb_build_object('count', count(*), 'amount', COALESCE(sum(COALESCE(approved_amount, amount)), 0))
        FROM public.requests r WHERE r.status::text = 'approved'
          AND (r.period_id = v_p.id OR (r.period_id IS NULL AND v_p.is_active))),
    'ca_pending', (SELECT jsonb_build_object('count', count(*), 'amount', COALESCE(sum(total_amount), 0))
        FROM public.cash_advances c WHERE c.status::text IN ('submitted', 'under_review', 'approved')
          AND (c.period_id = v_p.id OR (c.period_id IS NULL AND v_p.is_active))),
    'ca_unsettled', (SELECT jsonb_build_object('count', count(*), 'amount', COALESCE(sum(total_amount), 0))
        FROM public.cash_advances c WHERE c.status::text IN ('paid', 'partially_settled')
          AND (c.period_id = v_p.id OR (c.period_id IS NULL AND v_p.is_active))),
    'medical_in_progress', (SELECT jsonb_build_object('count', count(*), 'amount', COALESCE(sum(claim_amount), 0))
        FROM public.medical_claims m WHERE m.status::text IN ('submitted', 'review_hrga', 'review_finance', 'approved')
          AND extract(year FROM m.created_at)::int = v_p.year),
    'lines', (SELECT jsonb_build_object(
          'count', count(*),
          'allocated', COALESCE(sum(allocated_amount), 0),
          'used', COALESCE(sum(used_amount), 0),
          'minus', count(*) FILTER (WHERE allocated_amount - used_amount - public.budget_line_claims(id) < 0))
        FROM public.division_budgets WHERE period_id = v_p.id)
  ) INTO v;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.get_year_end_checklist(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_year_end_checklist(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- p_basis      : 'allocated' (plafon) atau 'used' (realisasi terpakai)
-- p_adjust_pct : penyesuaian persen, mis. 10 = naik 10%, -5 = turun 5%
-- p_division_id: NULL = semua divisi
-- p_overwrite  : false = pos yang sudah ada di periode tujuan tidak diubah
-- Pos yang sudah terpakai / dipesan di periode tujuan tidak pernah diturunkan di bawah pemakaiannya.
CREATE OR REPLACE FUNCTION public.copy_budget_plan(
  p_from_period uuid, p_to_period uuid, p_basis text DEFAULT 'allocated', p_adjust_pct numeric DEFAULT 0,
  p_division_id uuid DEFAULT NULL, p_overwrite boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  r record;
  v_amount numeric;
  v_existing public.division_budgets%ROWTYPE;
  v_created int := 0; v_updated int := 0; v_skipped int := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'super_admin'::public.app_role) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Hanya Super Admin yang dapat menyalin rencana anggaran');
  END IF;
  IF p_from_period = p_to_period THEN
    RETURN jsonb_build_object('success', false, 'error', 'Periode asal dan tujuan tidak boleh sama');
  END IF;
  IF p_basis NOT IN ('allocated', 'used') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Dasar salin tidak valid');
  END IF;
  IF p_adjust_pct IS NULL OR p_adjust_pct < -100 OR p_adjust_pct > 500 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Penyesuaian persen harus antara -100 dan 500');
  END IF;
  IF EXISTS (SELECT 1 FROM public.budget_periods WHERE id = p_to_period AND is_closed) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Periode tujuan sudah ditutup');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.budget_periods WHERE id = p_from_period)
     OR NOT EXISTS (SELECT 1 FROM public.budget_periods WHERE id = p_to_period) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Periode tidak ditemukan');
  END IF;

  FOR r IN
    SELECT division_id, category_id, allocated_amount, used_amount
    FROM public.division_budgets
    WHERE period_id = p_from_period AND (p_division_id IS NULL OR division_id = p_division_id)
  LOOP
    v_amount := ROUND(CASE p_basis WHEN 'used' THEN r.used_amount ELSE r.allocated_amount END * (100 + p_adjust_pct) / 100, 0);
    SELECT * INTO v_existing FROM public.division_budgets
      WHERE period_id = p_to_period AND division_id = r.division_id AND category_id = r.category_id FOR UPDATE;
    IF FOUND THEN
      IF p_overwrite THEN
        UPDATE public.division_budgets
        SET allocated_amount = GREATEST(v_amount, used_amount + public.budget_line_claims(id)), updated_at = now()
        WHERE id = v_existing.id;
        v_updated := v_updated + 1;
      ELSE
        v_skipped := v_skipped + 1;
      END IF;
    ELSE
      INSERT INTO public.division_budgets (division_id, category_id, period_id, allocated_amount, used_amount)
      VALUES (r.division_id, r.category_id, p_to_period, v_amount, 0);
      v_created := v_created + 1;
    END IF;
  END LOOP;

  INSERT INTO public.audit_logs (user_id, event_type, entity_type, entity_id, description, metadata)
  VALUES (v_uid, 'budget_copy', 'budget_period', p_to_period,
    'Salin rencana anggaran: ' || v_created || ' pos baru, ' || v_updated || ' diperbarui, ' || v_skipped || ' dilewati',
    jsonb_build_object('from', p_from_period, 'to', p_to_period, 'basis', p_basis, 'adjust_pct', p_adjust_pct, 'division_id', p_division_id, 'overwrite', p_overwrite));

  RETURN jsonb_build_object('success', true, 'created', v_created, 'updated', v_updated, 'skipped', v_skipped);
END $$;
REVOKE ALL ON FUNCTION public.copy_budget_plan(uuid, uuid, text, numeric, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.copy_budget_plan(uuid, uuid, text, numeric, uuid, boolean) TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- Pindah periode aktif: periode lama dinonaktifkan (opsional ditandai ditutup), periode baru diaktifkan.
CREATE OR REPLACE FUNCTION public.switch_active_period(p_new_period uuid, p_close_old boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_new public.budget_periods%ROWTYPE;
  v_old_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'super_admin'::public.app_role) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Hanya Super Admin yang dapat mengganti periode aktif');
  END IF;
  SELECT * INTO v_new FROM public.budget_periods WHERE id = p_new_period FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'error', 'Periode tidak ditemukan'); END IF;
  IF v_new.is_closed THEN RETURN jsonb_build_object('success', false, 'error', 'Periode tujuan sudah ditutup'); END IF;
  IF v_new.is_active THEN RETURN jsonb_build_object('success', false, 'error', 'Periode ini sudah aktif'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.division_budgets WHERE period_id = p_new_period) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Periode tujuan belum punya pos anggaran. Isi atau salin rencana anggaran dulu.');
  END IF;

  SELECT id INTO v_old_id FROM public.budget_periods WHERE is_active FOR UPDATE;
  UPDATE public.budget_periods SET is_active = false, is_closed = CASE WHEN p_close_old THEN true ELSE is_closed END, updated_at = now()
  WHERE is_active;
  UPDATE public.budget_periods SET is_active = true, updated_at = now() WHERE id = p_new_period;

  INSERT INTO public.audit_logs (user_id, event_type, entity_type, entity_id, description, metadata)
  VALUES (v_uid, 'period_switch', 'budget_period', p_new_period,
    'Periode aktif diganti ke ' || v_new.name || CASE WHEN p_close_old THEN ' (periode lama ditutup)' ELSE '' END,
    jsonb_build_object('old_period', v_old_id, 'new_period', p_new_period, 'close_old', p_close_old));

  RETURN jsonb_build_object('success', true, 'old_period', v_old_id, 'new_period', p_new_period);
END $$;
REVOKE ALL ON FUNCTION public.switch_active_period(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.switch_active_period(uuid, boolean) TO authenticated, service_role;
