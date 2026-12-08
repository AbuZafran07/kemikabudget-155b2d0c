CREATE OR REPLACE FUNCTION public.allocate_medical_budget(p_employee_id uuid, p_year integer, p_entitlement numeric, p_performed_by uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_hrga_division_id uuid;
  v_welfare_category_id uuid;
  v_division_budget_id uuid;
  v_budget_period_id uuid;
  v_current_allocated numeric;
  v_current_used numeric;
  v_remaining_budget numeric;
  v_existing_budget_id uuid;
  v_existing_entitlement numeric;
  v_difference numeric;
  v_performer_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'super_admin'::public.app_role) OR NOT public.check_session_valid() THEN
    RETURN json_build_object('success', false, 'error', 'Only Super Admin can allocate medical budgets');
  END IF;
  IF p_entitlement IS NULL OR p_entitlement < 0 OR p_entitlement > 1000000000 THEN
    RETURN json_build_object('success', false, 'error', 'Invalid entitlement amount');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_employee_id AND is_active) THEN
    RETURN json_build_object('success', false, 'error', 'Employee not found');
  END IF;
  v_performer_id := auth.uid();

  SELECT id INTO v_hrga_division_id FROM divisions WHERE code = 'HRGA' AND is_active = true;
  IF v_hrga_division_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'HRGA division not found');
  END IF;

  SELECT id INTO v_welfare_category_id FROM cost_categories WHERE code = 'HR_WELFARE' AND is_active = true;
  IF v_welfare_category_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'HR Welfare category not found');
  END IF;

  SELECT id INTO v_budget_period_id FROM budget_periods WHERE year = p_year AND is_active = true;
  IF v_budget_period_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'No active budget period for year ' || p_year);
  END IF;

  SELECT id, allocated_amount, used_amount
  INTO v_division_budget_id, v_current_allocated, v_current_used
  FROM division_budgets
  WHERE division_id = v_hrga_division_id AND category_id = v_welfare_category_id AND period_id = v_budget_period_id;
  IF v_division_budget_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'HRGA Welfare budget does not exist for this year');
  END IF;

  v_remaining_budget := v_current_allocated - v_current_used;

  SELECT id, total_entitlement INTO v_existing_budget_id, v_existing_entitlement
  FROM employee_medical_budgets WHERE employee_id = p_employee_id AND year = p_year;

  IF v_existing_budget_id IS NOT NULL THEN
    v_difference := p_entitlement - v_existing_entitlement;
  ELSE
    v_difference := p_entitlement;
  END IF;

  IF v_difference > 0 AND v_difference > v_remaining_budget THEN
    RETURN json_build_object('success', false,
      'error', 'Insufficient HRGA welfare budget. Available: ' || v_remaining_budget || ', Required: ' || v_difference);
  END IF;

  IF v_existing_budget_id IS NOT NULL THEN
    UPDATE employee_medical_budgets
    SET total_entitlement = p_entitlement, source_division_budget_id = v_division_budget_id, updated_at = now()
    WHERE id = v_existing_budget_id;
  ELSE
    INSERT INTO employee_medical_budgets (employee_id, year, total_entitlement, used_amount, status, source_division_budget_id)
    VALUES (p_employee_id, p_year, p_entitlement, 0, 'active', v_division_budget_id);
  END IF;

  IF v_difference > 0 THEN
    UPDATE division_budgets SET used_amount = used_amount + v_difference, updated_at = now() WHERE id = v_division_budget_id;
    INSERT INTO budget_ledger (division_budget_id, entry_type, amount, reference_type, reference_id, description, performed_by)
    VALUES (v_division_budget_id, 'actual_add', v_difference, 'medical_budget', p_employee_id, 'Medical budget allocation for employee', v_performer_id);
  ELSIF v_difference < 0 THEN
    UPDATE division_budgets SET used_amount = used_amount + v_difference, updated_at = now() WHERE id = v_division_budget_id;
    INSERT INTO budget_ledger (division_budget_id, entry_type, amount, reference_type, reference_id, description, performed_by)
    VALUES (v_division_budget_id, 'actual_release', ABS(v_difference), 'medical_budget', p_employee_id, 'Medical budget adjustment refund', v_performer_id);
  END IF;

  RETURN json_build_object('success', true,
    'deducted_from_hrga', GREATEST(v_difference, 0),
    'remaining_hrga_budget', v_remaining_budget - GREATEST(v_difference, 0));
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.allocate_medical_budget(uuid, integer, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.allocate_medical_budget(uuid, integer, numeric, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_active_user(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND is_active = true)
$$;
REVOKE EXECUTE ON FUNCTION public.is_active_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_user(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.check_session_valid()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_active_user(auth.uid()) THEN
    RETURN false;
  END IF;
  RETURN NOT EXISTS (
    SELECT 1 FROM public.user_sessions
    WHERE user_id = auth.uid() AND is_revoked = true
      AND last_active_at > NOW() - INTERVAL '1 hour'
  );
END;
$$;

DROP POLICY IF EXISTS "active_user_required" ON public.adjustments;
CREATE POLICY "active_user_required" ON public.adjustments AS RESTRICTIVE FOR ALL TO public
  USING (public.check_session_valid()) WITH CHECK (public.check_session_valid());
DROP POLICY IF EXISTS "active_user_required" ON public.cash_advances;
CREATE POLICY "active_user_required" ON public.cash_advances AS RESTRICTIVE FOR ALL TO public
  USING (public.check_session_valid()) WITH CHECK (public.check_session_valid());

DROP POLICY IF EXISTS "Authenticated users can view periods" ON public.budget_periods;
CREATE POLICY "Active users can view periods" ON public.budget_periods FOR SELECT TO authenticated
  USING (public.is_active_user(auth.uid()));

REVOKE EXECUTE ON FUNCTION public.check_otp_rate_limit(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_otp_failure(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reset_otp_rate_limit(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_otp_rate_limit(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_otp_failure(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.reset_otp_rate_limit(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.can_access_division(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_division(uuid, uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.can_use_division_budget(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_use_division_budget(uuid, uuid, uuid) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.category_requires_nominative(p_category_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT requires_nominative FROM public.cost_categories
    WHERE id = p_category_id AND (is_active OR public.has_role(auth.uid(), 'super_admin'::public.app_role))), false)
$$;
REVOKE EXECUTE ON FUNCTION public.category_requires_nominative(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.category_requires_nominative(uuid) TO authenticated, service_role;

ALTER FUNCTION public.entertainment_entries_fingerprint(uuid) SECURITY INVOKER;
REVOKE EXECUTE ON FUNCTION public.entertainment_entries_fingerprint(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.entertainment_entries_fingerprint(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_budget_brake_overview(p_period_id uuid)
 RETURNS TABLE(budget_id uuid, division_id uuid, division_code text, division_name text, category_id uuid, category_code text, category_name text, release_mode text, allocated numeric, initial_release numeric, released numeric, used numeric, reserved numeric, available numeric, held numeric, auto_target numeric)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_all boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.check_session_valid() OR NOT (public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'finance'::public.app_role)
     OR public.has_role(auth.uid(), 'executive'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Akses tidak diizinkan';
  END IF;
  v_all := public.has_role(auth.uid(), 'super_admin'::public.app_role) OR public.has_role(auth.uid(), 'finance'::public.app_role)
     OR public.has_role(auth.uid(), 'executive'::public.app_role);
  RETURN QUERY
  SELECT db.id, d.id, d.code::text, d.name::text, cc.id, cc.code::text, cc.name::text,
         db.release_mode, db.allocated_amount::numeric, db.initial_release_amount::numeric,
         public.budget_line_open_amount(db.id), db.used_amount::numeric, c.claims,
         public.budget_line_open_amount(db.id) - db.used_amount - c.claims,
         GREATEST(db.allocated_amount - public.budget_line_open_amount(db.id), 0),
         CASE WHEN db.release_mode = 'sales' THEN public.budget_line_sales_target(db.id) END
  FROM public.division_budgets db
  JOIN public.divisions d ON d.id = db.division_id
  JOIN public.cost_categories cc ON cc.id = db.category_id
  CROSS JOIN LATERAL (SELECT public.budget_line_claims(db.id) AS claims) c
  WHERE db.period_id = p_period_id
    AND (v_all OR db.division_id = public.get_user_division_id(auth.uid()))
  ORDER BY d.code, cc.code;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_profile_division_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.division_id IS DISTINCT FROM OLD.division_id
     AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RAISE EXCEPTION 'Hanya Super Admin yang dapat mengubah divisi pengguna';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_profile_division_change ON public.profiles;
CREATE TRIGGER trg_guard_profile_division_change BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_division_change();

CREATE OR REPLACE FUNCTION public.guard_request_attachment_path()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.file_path IS NULL OR NEW.file_path NOT LIKE NEW.uploaded_by::text || '/' || NEW.request_id::text || '/%'
     OR NEW.file_path LIKE '%..%' OR array_length(string_to_array(NEW.file_path, '/'), 1) <> 3 THEN
    RAISE EXCEPTION 'Invalid attachment path';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_request_attachment_path ON public.request_attachments;
CREATE TRIGGER trg_guard_request_attachment_path BEFORE INSERT OR UPDATE OF file_path, request_id, uploaded_by ON public.request_attachments
  FOR EACH ROW EXECUTE FUNCTION public.guard_request_attachment_path();

CREATE OR REPLACE FUNCTION public.normalize_ca_item_amount()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.quantity IS NULL OR NEW.quantity <= 0 OR NEW.unit_price IS NULL OR NEW.unit_price < 0 THEN
    RAISE EXCEPTION 'Jumlah dan harga satuan tidak valid';
  END IF;
  NEW.amount := NEW.quantity * NEW.unit_price;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_normalize_ca_item_amount ON public.cash_advance_items;
CREATE TRIGGER trg_normalize_ca_item_amount BEFORE INSERT OR UPDATE ON public.cash_advance_items
  FOR EACH ROW EXECUTE FUNCTION public.normalize_ca_item_amount();

CREATE OR REPLACE FUNCTION public.guard_cash_advance_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_sa boolean;
BEGIN
  IF v_uid IS NULL THEN RETURN NEW; END IF;
  v_sa := public.has_role(v_uid, 'super_admin'::public.app_role);
  IF TG_OP = 'INSERT' THEN
    IF NOT v_sa AND (NEW.status <> 'draft' OR NEW.approved_by IS NOT NULL OR NEW.paid_by IS NOT NULL OR NEW.approved_at IS NOT NULL OR NEW.paid_at IS NOT NULL) THEN
      RAISE EXCEPTION 'Kas bon baru harus berstatus draft';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' AND NOT v_sa THEN
    IF NOT public.has_role(v_uid, 'admin'::public.app_role) OR NEW.division_id IS DISTINCT FROM public.get_user_division_id(v_uid) THEN
      RAISE EXCEPTION 'Tidak berwenang menyetujui kas bon divisi ini';
    END IF;
    IF NEW.requester_id = v_uid THEN
      RAISE EXCEPTION 'Tidak dapat menyetujui kas bon sendiri';
    END IF;
  END IF;
  IF NEW.status = 'paid' AND OLD.status = 'approved' AND NOT v_sa THEN
    IF NOT (public.has_role(v_uid, 'finance'::public.app_role) OR public.has_role(v_uid, 'admin'::public.app_role)) THEN
      RAISE EXCEPTION 'Tidak berwenang membayar kas bon';
    END IF;
    IF NEW.requester_id = v_uid OR OLD.approved_by = v_uid THEN
      RAISE EXCEPTION 'Pemohon atau penyetuju tidak dapat membayar kas bon ini';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_cash_advance_status ON public.cash_advances;
CREATE TRIGGER trg_guard_cash_advance_status BEFORE INSERT OR UPDATE ON public.cash_advances
  FOR EACH ROW EXECUTE FUNCTION public.guard_cash_advance_status();

CREATE OR REPLACE FUNCTION public.guard_settlement_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RETURN NEW; END IF;
  IF NEW.status IN ('draft', 'submitted') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status THEN RETURN NEW; END IF;
  IF public.has_role(v_uid, 'super_admin'::public.app_role) THEN RETURN NEW; END IF;
  IF NOT (public.has_role(v_uid, 'finance'::public.app_role) OR public.has_role(v_uid, 'admin'::public.app_role))
     OR NEW.created_by = v_uid THEN
    RAISE EXCEPTION 'Tidak berwenang mengubah status realisasi ini';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_settlement_status ON public.cash_advance_settlements;
CREATE TRIGGER trg_guard_settlement_status BEFORE INSERT OR UPDATE ON public.cash_advance_settlements
  FOR EACH ROW EXECUTE FUNCTION public.guard_settlement_status();

CREATE OR REPLACE FUNCTION public.guard_medical_claim_self_action()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR public.has_role(v_uid, 'super_admin'::public.app_role) THEN RETURN NEW; END IF;
  IF NEW.status IN ('approved', 'paid') AND NEW.status IS DISTINCT FROM OLD.status
     AND (NEW.employee_id = v_uid OR NEW.created_by = v_uid) THEN
    RAISE EXCEPTION 'Tidak dapat menyetujui atau membayar klaim medis sendiri';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_medical_claim_self_action ON public.medical_claims;
CREATE TRIGGER trg_guard_medical_claim_self_action BEFORE UPDATE ON public.medical_claims
  FOR EACH ROW EXECUTE FUNCTION public.guard_medical_claim_self_action();

REVOKE EXECUTE ON FUNCTION public.guard_profile_division_change(), public.guard_cash_advance_status(), public.guard_settlement_status(), public.guard_medical_claim_self_action() FROM PUBLIC, anon, authenticated;