-- =====================================================================
-- 0012_user_notifications — Paket A (fitur akun user)
--   * Kotak notifikasi pribadi (lonceng) untuk semua user
--   * Notifikasi otomatis saat Pengajuan Dana / CA / realisasi / Medical milik user
--     disetujui, ditolak, atau dibayar
--   * Pengingat batas laporan realisasi CA: H+3, H+6 (sehari sebelum jatuh tempo),
--     dan terlambat (diulang tiap 7 hari)
-- Tidak mengubah alur yang ada: pencatatan notifikasi tidak pernah menggagalkan
-- persetujuan / pembayaran (kesalahan diabaikan).
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,                 -- status | ca_reminder
  title text NOT NULL,
  body text,
  link text,
  ref_type text,                      -- request | cash_advance | settlement | medical
  ref_id uuid,
  dedupe_key text,
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_notifications_dedupe
  ON public.user_notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_notifications_user ON public.user_notifications (user_id, created_at DESC);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own notifications" ON public.user_notifications;
CREATE POLICY "Users read own notifications" ON public.user_notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Super admin restores notifications" ON public.user_notifications;
CREATE POLICY "Super admin restores notifications" ON public.user_notifications
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));
GRANT SELECT, INSERT ON public.user_notifications TO authenticated;

-- Tandai sudah dibaca (semua bila p_ids NULL)
CREATE OR REPLACE FUNCTION public.mark_my_notifications_read(p_ids uuid[] DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_n integer;
BEGIN
  IF auth.uid() IS NULL THEN RETURN 0; END IF;
  UPDATE public.user_notifications SET read_at = now()
  WHERE user_id = auth.uid() AND read_at IS NULL AND (p_ids IS NULL OR id = ANY(p_ids));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $$;
REVOKE ALL ON FUNCTION public.mark_my_notifications_read(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_my_notifications_read(uuid[]) TO authenticated, service_role;

-- Penulis notifikasi internal (tidak pernah melempar error ke pemanggil)
CREATE OR REPLACE FUNCTION public.push_user_notification(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_link text,
  p_ref_type text, p_ref_id uuid, p_dedupe text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF p_user_id IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.user_notifications (user_id, kind, title, body, link, ref_type, ref_id, dedupe_key)
  VALUES (p_user_id, p_kind, p_title, p_body, p_link, p_ref_type, p_ref_id, p_dedupe)
  ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.push_user_notification(uuid, text, text, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_user_notification(uuid, text, text, text, text, text, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.fmt_rupiah(p numeric) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT 'Rp ' || to_char(COALESCE(p, 0), 'FM999G999G999G990') $$;

-- ---------------------------------------------------------------------
-- Notifikasi perubahan status
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_request_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  BEGIN
    IF NEW.status::text IS DISTINCT FROM OLD.status::text AND NEW.status::text IN ('approved', 'rejected', 'paid') THEN
      PERFORM public.push_user_notification(
        NEW.requester_id, 'status',
        CASE NEW.status::text
          WHEN 'approved' THEN 'Pengajuan ' || NEW.request_number || ' disetujui'
          WHEN 'rejected' THEN 'Pengajuan ' || NEW.request_number || ' ditolak'
          ELSE 'Pengajuan ' || NEW.request_number || ' sudah dibayar' END,
        CASE NEW.status::text
          WHEN 'rejected' THEN COALESCE('Alasan: ' || NULLIF(btrim(NEW.rejection_reason), ''), 'Lihat detail pengajuan.')
          WHEN 'approved' THEN 'Nominal disetujui ' || public.fmt_rupiah(COALESCE(NEW.approved_amount, NEW.amount)) || '. Menunggu pembayaran.'
          ELSE 'Dana ' || public.fmt_rupiah(COALESCE(NEW.approved_amount, NEW.amount)) || ' sudah dibayarkan.' END,
        '/requests?view=' || NEW.id, 'request', NEW.id,
        'request:' || NEW.id || ':' || NEW.status::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_request_status ON public.requests;
CREATE TRIGGER trg_notify_request_status AFTER UPDATE OF status ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_request_status();

CREATE OR REPLACE FUNCTION public.notify_cash_advance_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  BEGIN
    IF NEW.status::text IS DISTINCT FROM OLD.status::text AND NEW.status::text IN ('approved', 'rejected', 'paid', 'settled') THEN
      PERFORM public.push_user_notification(
        NEW.requester_id, 'status',
        CASE NEW.status::text
          WHEN 'approved' THEN 'Cash Advance ' || NEW.ca_number || ' disetujui'
          WHEN 'rejected' THEN 'Cash Advance ' || NEW.ca_number || ' ditolak'
          WHEN 'paid' THEN 'Cash Advance ' || NEW.ca_number || ' sudah dibayar'
          ELSE 'Cash Advance ' || NEW.ca_number || ' selesai' END,
        CASE NEW.status::text
          WHEN 'rejected' THEN COALESCE('Alasan: ' || NULLIF(btrim(NEW.rejection_reason), ''), 'Lihat detail Cash Advance.')
          WHEN 'paid' THEN 'Dana ' || public.fmt_rupiah(NEW.total_amount) || ' sudah dibayarkan. Jangan lupa laporkan realisasi paling lambat '
                 || COALESCE(to_char(NEW.activity_end_date + (SELECT settlement_due_days FROM public.ca_policy_settings LIMIT 1), 'DD/MM/YYYY'),
                             'sesuai kebijakan') || '.'
          WHEN 'approved' THEN 'Menunggu pembayaran ' || public.fmt_rupiah(NEW.total_amount) || '.'
          ELSE 'Realisasi sudah disetujui seluruhnya.' END,
        '/cash-advance/' || NEW.id, 'cash_advance', NEW.id,
        'ca:' || NEW.id || ':' || NEW.status::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_cash_advance_status ON public.cash_advances;
CREATE TRIGGER trg_notify_cash_advance_status AFTER UPDATE OF status ON public.cash_advances
  FOR EACH ROW EXECUTE FUNCTION public.notify_cash_advance_status();

CREATE OR REPLACE FUNCTION public.notify_settlement_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ca record;
BEGIN
  BEGIN
    IF NEW.status::text IS DISTINCT FROM OLD.status::text AND NEW.status::text IN ('approved', 'rejected') THEN
      SELECT id, ca_number, requester_id INTO v_ca FROM public.cash_advances WHERE id = NEW.cash_advance_id;
      PERFORM public.push_user_notification(
        v_ca.requester_id, 'status',
        CASE NEW.status::text WHEN 'approved' THEN 'Realisasi ' || COALESCE(NEW.settlement_number, v_ca.ca_number) || ' disetujui'
             ELSE 'Realisasi ' || COALESCE(NEW.settlement_number, v_ca.ca_number) || ' ditolak' END,
        CASE NEW.status::text WHEN 'rejected' THEN COALESCE('Alasan: ' || NULLIF(btrim(NEW.rejection_reason), ''), 'Perbaiki dan ajukan ulang realisasi.')
             ELSE 'Total realisasi ' || public.fmt_rupiah(NEW.total_realized) || '.' END,
        '/cash-advance/' || v_ca.id, 'settlement', NEW.id,
        'settlement:' || NEW.id || ':' || NEW.status::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_settlement_status ON public.cash_advance_settlements;
CREATE TRIGGER trg_notify_settlement_status AFTER UPDATE OF status ON public.cash_advance_settlements
  FOR EACH ROW EXECUTE FUNCTION public.notify_settlement_status();

CREATE OR REPLACE FUNCTION public.notify_medical_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  BEGIN
    IF NEW.status::text IS DISTINCT FROM OLD.status::text AND NEW.status::text IN ('approved', 'rejected', 'paid') THEN
      PERFORM public.push_user_notification(
        NEW.employee_id, 'status',
        CASE NEW.status::text
          WHEN 'approved' THEN 'Klaim medical ' || NEW.claim_number || ' disetujui'
          WHEN 'rejected' THEN 'Klaim medical ' || NEW.claim_number || ' ditolak'
          ELSE 'Klaim medical ' || NEW.claim_number || ' sudah dibayar' END,
        CASE NEW.status::text
          WHEN 'rejected' THEN COALESCE('Alasan: ' || NULLIF(btrim(NEW.rejection_reason), ''), 'Lihat detail klaim.')
          ELSE 'Nominal ' || public.fmt_rupiah(COALESCE(NEW.approved_amount, NEW.claim_amount)) || '.' END,
        '/medical-reimbursement/' || NEW.id, 'medical', NEW.id,
        'medical:' || NEW.id || ':' || NEW.status::text || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_notify_medical_status ON public.medical_claims;
CREATE TRIGGER trg_notify_medical_status AFTER UPDATE OF status ON public.medical_claims
  FOR EACH ROW EXECUTE FUNCTION public.notify_medical_status();

-- ---------------------------------------------------------------------
-- Pengingat batas laporan realisasi CA (dipanggil aplikasi saat user membuka aplikasi;
-- aman dipanggil berulang — tiap tahap hanya dibuat sekali)
--   tahap h3   : 4 hari sebelum jatuh tempo (= H+3 setelah kegiatan selesai, dengan batas 7 hari)
--   tahap h6   : 1 hari sebelum jatuh tempo
--   tahap due  : hari jatuh tempo
--   tahap late : sudah lewat jatuh tempo (diulang tiap 7 hari)
-- Mengembalikan id notifikasi yang BARU dibuat (untuk dikirim lewat email).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_my_ca_reminders()
RETURNS TABLE(id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := public.ca_today();
  v_days int;
  r record;
  v_left int;
  v_stage text;
  v_new uuid;
BEGIN
  IF v_uid IS NULL THEN RETURN; END IF;
  SELECT settlement_due_days INTO v_days FROM public.ca_policy_settings LIMIT 1;
  v_days := COALESCE(v_days, 7);
  FOR r IN
    SELECT ca.id AS ca_id, ca.ca_number, (ca.activity_end_date + v_days)::date AS due
    FROM public.cash_advances ca
    WHERE ca.requester_id = v_uid
      AND ca.status IN ('paid'::public.cash_advance_status, 'partially_settled'::public.cash_advance_status)
      AND ca.activity_end_date IS NOT NULL
      AND ca.activity_end_date <= v_today
      AND NOT EXISTS (
        SELECT 1 FROM public.cash_advance_settlements st
        WHERE st.cash_advance_id = ca.id
          AND st.status IN ('submitted'::public.settlement_status, 'approved'::public.settlement_status))
  LOOP
    v_left := r.due - v_today;
    v_stage := CASE
      WHEN v_left < 0 THEN 'late' || ((-v_left - 1) / 7)
      WHEN v_left = 0 THEN 'due'
      WHEN v_left = 1 THEN 'h6'
      WHEN v_left <= 4 THEN 'h3'
      ELSE NULL END;
    CONTINUE WHEN v_stage IS NULL;
    v_new := public.push_user_notification(
      v_uid, 'ca_reminder',
      CASE WHEN v_left < 0 THEN 'Laporan realisasi ' || r.ca_number || ' terlambat ' || (-v_left) || ' hari'
           WHEN v_left = 0 THEN 'Laporan realisasi ' || r.ca_number || ' jatuh tempo hari ini'
           ELSE 'Laporan realisasi ' || r.ca_number || ' jatuh tempo ' || v_left || ' hari lagi' END,
      CASE WHEN v_left < 0 THEN 'Batas laporan ' || to_char(r.due, 'DD/MM/YYYY') || ' sudah lewat. Selama laporan ini belum diajukan, Cash Advance baru tidak dapat diajukan.'
           ELSE 'Batas laporan realisasi: ' || to_char(r.due, 'DD/MM/YYYY') || '. Siapkan bukti pengeluaran dan ajukan realisasi sebelum tanggal tersebut.' END,
      '/cash-advance/' || r.ca_id, 'cash_advance', r.ca_id,
      'ca_reminder:' || r.ca_id || ':' || v_stage);
    IF v_new IS NOT NULL THEN
      id := v_new;
      RETURN NEXT;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.generate_my_ca_reminders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_my_ca_reminders() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.notify_request_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_cash_advance_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_settlement_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_medical_status() FROM PUBLIC, anon, authenticated;

-- Realtime agar notifikasi baru langsung muncul di lonceng
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'user_notifications') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
  END IF;
END $$;
