-- Dokumen Permohonan Top Up:
--  * Lampiran forecast per bulan (tabel) + file forecast pendukung
--  * Surat permohonan bertanda tangan WAJIB diunggah sebelum diajukan
--  * Surat terkunci ke isi permohonan (fingerprint); jika isi diubah setelah
--    surat diunggah, surat harus dicetak & diunggah ulang.

-- ── Forecast per bulan ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.budget_topup_forecasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topup_id uuid NOT NULL REFERENCES public.budget_topup_requests(id) ON DELETE CASCADE,
  month_start date NOT NULL CHECK (extract(day FROM month_start) = 1),
  amount numeric NOT NULL CHECK (amount >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topup_id, month_start)
);
CREATE INDEX IF NOT EXISTS budget_topup_forecasts_topup_idx ON public.budget_topup_forecasts (topup_id);

-- Fingerprint isi permohonan (perihal, alasan, pos + nominal, forecast)
CREATE OR REPLACE FUNCTION public.budget_topup_fingerprint(p_topup_id uuid, p_title text, p_reason text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT md5(
    COALESCE(trim(p_title), '') || '|' || COALESCE(trim(p_reason), '') || '|' ||
    COALESCE((SELECT string_agg(i.division_budget_id::text || ':' || i.amount::text, ',' ORDER BY i.division_budget_id)
              FROM budget_topup_items i WHERE i.topup_id = p_topup_id), '') || '|' ||
    COALESCE((SELECT string_agg(f.month_start::text || ':' || f.amount::text, ',' ORDER BY f.month_start)
              FROM budget_topup_forecasts f WHERE f.topup_id = p_topup_id), '')
  )
$$;
REVOKE EXECUTE ON FUNCTION public.budget_topup_fingerprint(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.budget_topup_fingerprint(uuid, text, text) TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.budget_topup_forecasts TO authenticated;
GRANT ALL ON public.budget_topup_forecasts TO service_role;
ALTER TABLE public.budget_topup_forecasts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "topup forecast session" ON public.budget_topup_forecasts;
CREATE POLICY "topup forecast session" ON public.budget_topup_forecasts AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select public.check_session_valid())) WITH CHECK ((select public.check_session_valid()));
DROP POLICY IF EXISTS "topup forecast view" ON public.budget_topup_forecasts;
CREATE POLICY "topup forecast view" ON public.budget_topup_forecasts FOR SELECT TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests));
DROP POLICY IF EXISTS "topup forecast insert" ON public.budget_topup_forecasts;
CREATE POLICY "topup forecast insert" ON public.budget_topup_forecasts FOR INSERT TO authenticated
  WITH CHECK (topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status = 'draft'
    AND (r.requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'super_admin')))));
DROP POLICY IF EXISTS "topup forecast update" ON public.budget_topup_forecasts;
CREATE POLICY "topup forecast update" ON public.budget_topup_forecasts FOR UPDATE TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status = 'draft'
    AND (r.requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'super_admin')))));
DROP POLICY IF EXISTS "topup forecast delete" ON public.budget_topup_forecasts;
CREATE POLICY "topup forecast delete" ON public.budget_topup_forecasts FOR DELETE TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status = 'draft'
    AND (r.requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'super_admin')))));

-- Bulan forecast harus di dalam periode permohonan
CREATE OR REPLACE FUNCTION public.budget_topup_forecast_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_start date; v_end date;
BEGIN
  SELECT p.start_date, p.end_date INTO v_start, v_end
    FROM budget_topup_requests r JOIN budget_periods p ON p.id = r.period_id WHERE r.id = NEW.topup_id;
  IF v_start IS NOT NULL AND (NEW.month_start < date_trunc('month', v_start)::date OR NEW.month_start > v_end) THEN
    RAISE EXCEPTION 'Bulan forecast harus berada di dalam periode anggaran';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS budget_topup_forecast_guard ON public.budget_topup_forecasts;
CREATE TRIGGER budget_topup_forecast_guard BEFORE INSERT OR UPDATE ON public.budget_topup_forecasts
  FOR EACH ROW EXECUTE FUNCTION public.budget_topup_forecast_guard();

-- ── Dokumen (surat bertanda tangan + file forecast) ───────────────────
CREATE TABLE IF NOT EXISTS public.budget_topup_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topup_id uuid NOT NULL REFERENCES public.budget_topup_requests(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('signed_letter', 'forecast')),
  file_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text,
  file_size bigint,
  fingerprint text,
  uploaded_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS budget_topup_documents_topup_idx ON public.budget_topup_documents (topup_id);
CREATE UNIQUE INDEX IF NOT EXISTS budget_topup_documents_one_letter
  ON public.budget_topup_documents (topup_id) WHERE doc_type = 'signed_letter';

GRANT SELECT, INSERT, DELETE ON public.budget_topup_documents TO authenticated;
GRANT ALL ON public.budget_topup_documents TO service_role;
ALTER TABLE public.budget_topup_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "topup docs session" ON public.budget_topup_documents;
CREATE POLICY "topup docs session" ON public.budget_topup_documents AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select public.check_session_valid())) WITH CHECK ((select public.check_session_valid()));
DROP POLICY IF EXISTS "topup docs view" ON public.budget_topup_documents;
CREATE POLICY "topup docs view" ON public.budget_topup_documents FOR SELECT TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests));
DROP POLICY IF EXISTS "topup docs insert" ON public.budget_topup_documents;
CREATE POLICY "topup docs insert" ON public.budget_topup_documents FOR INSERT TO authenticated
  WITH CHECK (uploaded_by = (select auth.uid())
    AND file_path LIKE topup_id::text || '/%'
    AND topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status = 'draft'
      AND (r.requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'super_admin')))));
DROP POLICY IF EXISTS "topup docs delete" ON public.budget_topup_documents;
CREATE POLICY "topup docs delete" ON public.budget_topup_documents FOR DELETE TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status = 'draft'
    AND (r.requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'super_admin')))));

-- Surat bertanda tangan dikunci ke isi permohonan saat diunggah
CREATE OR REPLACE FUNCTION public.budget_topup_document_before_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r budget_topup_requests%ROWTYPE;
BEGIN
  SELECT * INTO r FROM budget_topup_requests WHERE id = NEW.topup_id;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Permohonan tidak ditemukan'; END IF;
  IF r.status <> 'draft' THEN RAISE EXCEPTION 'Dokumen hanya bisa diunggah saat permohonan masih Draft'; END IF;
  IF NEW.file_path NOT LIKE NEW.topup_id::text || '/%' THEN RAISE EXCEPTION 'Lokasi file tidak valid'; END IF;
  NEW.fingerprint := CASE WHEN NEW.doc_type = 'signed_letter'
    THEN public.budget_topup_fingerprint(r.id, r.title, r.reason) ELSE NULL END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS budget_topup_document_before_insert ON public.budget_topup_documents;
CREATE TRIGGER budget_topup_document_before_insert BEFORE INSERT ON public.budget_topup_documents
  FOR EACH ROW EXECUTE FUNCTION public.budget_topup_document_before_insert();

-- ── Storage bucket privat ─────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('budget-topup-documents', 'budget-topup-documents', false, 10485760,
        ARRAY['application/pdf','image/jpeg','image/png','image/webp',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              'application/vnd.ms-excel','text/csv'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Budget topup files: upload" ON storage.objects;
CREATE POLICY "Budget topup files: upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'budget-topup-documents' AND auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.budget_topup_requests r
      WHERE r.id::text = (storage.foldername(name))[1] AND r.status = 'draft'
        AND (r.requester_id = auth.uid() OR public.has_role(auth.uid(), 'super_admin'))));
DROP POLICY IF EXISTS "Budget topup files: view" ON storage.objects;
CREATE POLICY "Budget topup files: view" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'budget-topup-documents' AND auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.budget_topup_documents d WHERE d.file_path = storage.objects.name));
DROP POLICY IF EXISTS "Budget topup files: delete" ON storage.objects;
CREATE POLICY "Budget topup files: delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'budget-topup-documents' AND auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.budget_topup_requests r
      WHERE r.id::text = (storage.foldername(name))[1] AND r.status = 'draft'
        AND (r.requester_id = auth.uid() OR public.has_role(auth.uid(), 'super_admin'))));

-- ── Pengajuan wajib menyertakan surat bertanda tangan yang sesuai isi ──
CREATE OR REPLACE FUNCTION public.budget_topup_before_write() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_code text; v_year int; v_seq int; v_fp text; v_has_letter boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'draft';
    NEW.approved_at := NULL;
    NEW.approved_by := NULL;
    NEW.rejected_at := NULL;
    NEW.rejected_by := NULL;
    SELECT code INTO v_code FROM divisions WHERE id = NEW.division_id;
    SELECT year INTO v_year FROM budget_periods WHERE id = NEW.period_id;
    PERFORM pg_advisory_xact_lock(hashtext('topup:' || NEW.division_id || ':' || v_year));
    SELECT COALESCE(MAX(NULLIF(split_part(topup_number, '/', 4), '')::int), 0) + 1 INTO v_seq
      FROM budget_topup_requests
      WHERE division_id = NEW.division_id AND split_part(topup_number, '/', 3) = v_year::text;
    NEW.topup_number := 'TOP/' || v_code || '/' || v_year || '/' || lpad(v_seq::text, 4, '0');
    RETURN NEW;
  END IF;

  IF current_setting('kemika.topup_rpc', true) = 'on' THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF NEW.status NOT IN ('draft', 'submitted') OR OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'Status permohonan top up hanya bisa diubah melalui persetujuan Super Admin';
  END IF;

  NEW.topup_number := OLD.topup_number;
  NEW.requester_id := OLD.requester_id;
  NEW.division_id := OLD.division_id;
  NEW.approved_at := OLD.approved_at;
  NEW.approved_by := OLD.approved_by;
  NEW.total_amount := COALESCE((SELECT SUM(amount) FROM budget_topup_items WHERE topup_id = NEW.id), 0);

  IF NEW.status = 'submitted' THEN
    IF NEW.total_amount <= 0 THEN
      RAISE EXCEPTION 'Tambahkan minimal satu pos anggaran sebelum mengajukan';
    END IF;
    IF length(trim(NEW.reason)) < 10 THEN
      RAISE EXCEPTION 'Alasan permohonan minimal 10 karakter';
    END IF;

    SELECT true, d.fingerprint INTO v_has_letter, v_fp
      FROM budget_topup_documents d WHERE d.topup_id = NEW.id AND d.doc_type = 'signed_letter';
    IF v_has_letter IS NOT TRUE THEN
      RAISE EXCEPTION 'Unggah surat permohonan yang sudah ditandatangani sebelum mengajukan';
    END IF;
    IF v_fp IS DISTINCT FROM public.budget_topup_fingerprint(NEW.id, NEW.title, NEW.reason) THEN
      RAISE EXCEPTION 'Isi permohonan berubah setelah surat ditandatangani. Cetak ulang surat, tanda tangani, lalu unggah ulang';
    END IF;

    NEW.submitted_at := now();

    -- The item-total trigger must not update this request again while its
    -- submission UPDATE is still in progress (Postgres TM_SelfModified).
    PERFORM set_config('kemika.topup_snapshot', 'on', true);
    UPDATE budget_topup_items i
      SET allocated_before = db.allocated_amount,
          used_before = db.used_amount
      FROM division_budgets db
      WHERE db.id = i.division_budget_id AND i.topup_id = NEW.id;
    PERFORM set_config('kemika.topup_snapshot', '', true);
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END
$$;
