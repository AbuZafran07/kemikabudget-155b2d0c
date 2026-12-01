-- =====================================================================
-- 0009_budget_line_commitments_view
-- Ringkasan dana per pos untuk halaman Rencana Anggaran:
--   pending_amount          : dana yang sedang diajukan (Pengajuan Dana submitted/under_review
--                             + CA yang belum direalisasi: submitted s.d. partially_settled)
--                             = sama dengan perhitungan kunci budget (budget_line_claims)
--   approved_unpaid_amount  : Pengajuan Dana yang sudah disetujui tapi belum dibayar
--                             (sudah termasuk di "Terpakai")
--   held_amount             : plafon yang masih ditahan Rem Budget
-- Hanya membaca. Akses mengikuti hak lihat divisi (can_access_division).
-- =====================================================================
CREATE OR REPLACE FUNCTION public.get_budget_line_commitments(p_period_id uuid DEFAULT NULL)
RETURNS TABLE(budget_id uuid, pending_amount numeric, pending_request_amount numeric, pending_ca_amount numeric,
              approved_unpaid_amount numeric, held_amount numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.check_session_valid() THEN
    RAISE EXCEPTION 'Sesi tidak valid';
  END IF;
  RETURN QUERY
  SELECT db.id,
         COALESCE(r.pending, 0) + COALESCE(c.open_ca, 0),
         COALESCE(r.pending, 0),
         COALESCE(c.open_ca, 0),
         COALESCE(r.approved_unpaid, 0),
         GREATEST(db.allocated_amount - public.budget_line_open_amount(db.id), 0)
  FROM public.division_budgets db
  JOIN public.budget_periods bp ON bp.id = db.period_id
  LEFT JOIN LATERAL (
    SELECT SUM(x.amount) FILTER (WHERE x.status::text IN ('submitted', 'under_review')) AS pending,
           SUM(COALESCE(x.approved_amount, x.amount)) FILTER (WHERE x.status::text = 'approved') AS approved_unpaid
    FROM public.requests x
    WHERE x.division_id = db.division_id AND x.category_id = db.category_id
      AND (x.period_id = db.period_id OR (x.period_id IS NULL AND bp.is_active))
      AND x.status::text IN ('submitted', 'under_review', 'approved')
  ) r ON true
  LEFT JOIN LATERAL (
    SELECT SUM(i.amount) AS open_ca
    FROM public.cash_advances ca JOIN public.cash_advance_items i ON i.cash_advance_id = ca.id
    WHERE ca.division_id = db.division_id AND i.category_id = db.category_id
      AND ca.status::text IN ('submitted', 'under_review', 'approved', 'paid', 'partially_settled')
      AND (ca.period_id = db.period_id OR (ca.period_id IS NULL AND bp.is_active))
  ) c ON true
  WHERE (p_period_id IS NULL OR db.period_id = p_period_id)
    AND public.can_access_division(v_uid, db.division_id);
END $$;
REVOKE ALL ON FUNCTION public.get_budget_line_commitments(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_budget_line_commitments(uuid) TO authenticated, service_role;
