-- =====================================================================
-- 0013_admin_control_center — Paket B (Super Admin)
-- Daftar laporan realisasi CA yang terlambat / segera jatuh tempo untuk semua karyawan.
-- Hanya membaca. Akses: Super Admin, Finance, Executive.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.get_ca_report_watchlist(p_within_days int DEFAULT 3)
RETURNS TABLE(ca_id uuid, ca_number text, requester_id uuid, requester_name text, division_code text,
              total_amount numeric, activity_end_date date, settlement_due_date date, days_left int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT (public.has_role(v_uid, 'super_admin'::public.app_role)
      OR public.has_role(v_uid, 'finance'::public.app_role) OR public.has_role(v_uid, 'executive'::public.app_role)) THEN
    RAISE EXCEPTION 'Akses tidak diizinkan';
  END IF;
  RETURN QUERY
  SELECT ca.id, ca.ca_number::text, ca.requester_id, p.full_name::text, d.code::text, ca.total_amount::numeric,
         ca.activity_end_date, (ca.activity_end_date + s.settlement_due_days)::date,
         ((ca.activity_end_date + s.settlement_due_days) - public.ca_today())::int
  FROM public.cash_advances ca
  CROSS JOIN public.ca_policy_settings s
  LEFT JOIN public.profiles p ON p.id = ca.requester_id
  LEFT JOIN public.divisions d ON d.id = ca.division_id
  WHERE ca.status IN ('paid'::public.cash_advance_status, 'partially_settled'::public.cash_advance_status)
    AND ca.activity_end_date IS NOT NULL
    AND (ca.activity_end_date + s.settlement_due_days) - public.ca_today() <= GREATEST(p_within_days, 0)
    AND NOT EXISTS (
      SELECT 1 FROM public.cash_advance_settlements st
      WHERE st.cash_advance_id = ca.id
        AND st.status IN ('submitted'::public.settlement_status, 'approved'::public.settlement_status))
  ORDER BY 9, 2;
END $$;
REVOKE ALL ON FUNCTION public.get_ca_report_watchlist(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ca_report_watchlist(int) TO authenticated, service_role;
