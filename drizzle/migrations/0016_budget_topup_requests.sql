ALTER TABLE public.budget_movements DROP CONSTRAINT budget_movements_movement_type_check;
ALTER TABLE public.budget_movements ADD CONSTRAINT budget_movements_movement_type_check CHECK (movement_type = ANY (ARRAY['allocation','deduction','transfer_in','transfer_out','adjustment','reversal','top_up']));

CREATE TABLE public.budget_topup_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topup_number text NOT NULL DEFAULT '',
  division_id uuid NOT NULL REFERENCES public.divisions(id),
  period_id uuid NOT NULL REFERENCES public.budget_periods(id),
  title text NOT NULL,
  reason text NOT NULL,
  reference_number text,
  total_amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected')),
  requester_id uuid NOT NULL DEFAULT auth.uid(),
  submitted_at timestamptz, approved_at timestamptz, approved_by uuid, approval_note text,
  rejected_at timestamptz, rejected_by uuid, rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.budget_topup_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topup_id uuid NOT NULL REFERENCES public.budget_topup_requests(id) ON DELETE CASCADE,
  division_budget_id uuid NOT NULL REFERENCES public.division_budgets(id),
  amount numeric NOT NULL CHECK (amount > 0),
  notes text,
  allocated_before numeric, used_before numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topup_id, division_budget_id)
);
CREATE INDEX ON public.budget_topup_requests (division_id, created_at DESC);
CREATE INDEX ON public.budget_topup_requests (period_id);
CREATE INDEX ON public.budget_topup_requests (requester_id);
CREATE INDEX ON public.budget_topup_requests (status);
CREATE INDEX ON public.budget_topup_items (topup_id);
CREATE INDEX ON public.budget_topup_items (division_budget_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.budget_topup_requests, public.budget_topup_items TO authenticated;
GRANT ALL ON public.budget_topup_requests, public.budget_topup_items TO service_role;
ALTER TABLE public.budget_topup_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_topup_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "topup session valid" ON public.budget_topup_requests AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select public.check_session_valid()) AND (select public.is_active_user((select auth.uid()))))
  WITH CHECK ((select public.check_session_valid()) AND (select public.is_active_user((select auth.uid()))));
CREATE POLICY "topup view" ON public.budget_topup_requests FOR SELECT TO authenticated USING (
  (select public.has_role((select auth.uid()),'super_admin')) OR (select public.has_role((select auth.uid()),'finance'))
  OR (select public.has_role((select auth.uid()),'executive')) OR public.can_access_division((select auth.uid()), division_id));
CREATE POLICY "topup insert" ON public.budget_topup_requests FOR INSERT TO authenticated WITH CHECK (
  requester_id = (select auth.uid()) AND status = 'draft' AND (
    (select public.has_role((select auth.uid()),'super_admin'))
    OR ((select public.has_role((select auth.uid()),'admin')) AND division_id = (select public.get_user_division_id((select auth.uid()))))));
CREATE POLICY "topup update" ON public.budget_topup_requests FOR UPDATE TO authenticated
  USING (status = 'draft' AND (requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()),'super_admin'))))
  WITH CHECK (status IN ('draft','submitted') AND (requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()),'super_admin'))));
CREATE POLICY "topup delete" ON public.budget_topup_requests FOR DELETE TO authenticated
  USING (status = 'draft' AND (requester_id = (select auth.uid()) OR (select public.has_role((select auth.uid()),'super_admin'))));

CREATE POLICY "topup items session" ON public.budget_topup_items AS RESTRICTIVE FOR ALL TO authenticated
  USING ((select public.check_session_valid())) WITH CHECK ((select public.check_session_valid()));
CREATE POLICY "topup items view" ON public.budget_topup_items FOR SELECT TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests));
CREATE POLICY "topup items insert" ON public.budget_topup_items FOR INSERT TO authenticated
  WITH CHECK (topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status='draft' AND (r.requester_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'super_admin')))));
CREATE POLICY "topup items update" ON public.budget_topup_items FOR UPDATE TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status='draft' AND (r.requester_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'super_admin')))));
CREATE POLICY "topup items delete" ON public.budget_topup_items FOR DELETE TO authenticated
  USING (topup_id IN (SELECT id FROM public.budget_topup_requests r WHERE r.status='draft' AND (r.requester_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'super_admin')))));

-- Numbering + guards
CREATE OR REPLACE FUNCTION public.budget_topup_before_write() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_code text; v_year int; v_seq int;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'draft'; NEW.approved_at := NULL; NEW.approved_by := NULL; NEW.rejected_at := NULL; NEW.rejected_by := NULL;
    SELECT code INTO v_code FROM divisions WHERE id = NEW.division_id;
    SELECT year INTO v_year FROM budget_periods WHERE id = NEW.period_id;
    PERFORM pg_advisory_xact_lock(hashtext('topup:'||NEW.division_id||':'||v_year));
    SELECT COALESCE(MAX(NULLIF(split_part(topup_number,'/',4),'')::int),0)+1 INTO v_seq
      FROM budget_topup_requests WHERE division_id = NEW.division_id AND split_part(topup_number,'/',3) = v_year::text;
    NEW.topup_number := 'TOP/'||v_code||'/'||v_year||'/'||lpad(v_seq::text,4,'0');
    RETURN NEW;
  END IF;
  IF current_setting('kemika.topup_rpc', true) = 'on' THEN NEW.updated_at := now(); RETURN NEW; END IF;
  IF NEW.status NOT IN ('draft','submitted') OR OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'Status permohonan top up hanya bisa diubah melalui persetujuan Super Admin';
  END IF;
  NEW.topup_number := OLD.topup_number; NEW.requester_id := OLD.requester_id; NEW.division_id := OLD.division_id;
  NEW.approved_at := OLD.approved_at; NEW.approved_by := OLD.approved_by;
  NEW.total_amount := COALESCE((SELECT SUM(amount) FROM budget_topup_items WHERE topup_id = NEW.id),0);
  IF NEW.status = 'submitted' THEN
    IF NEW.total_amount <= 0 THEN RAISE EXCEPTION 'Tambahkan minimal satu pos anggaran sebelum mengajukan'; END IF;
    IF length(trim(NEW.reason)) < 10 THEN RAISE EXCEPTION 'Alasan permohonan minimal 10 karakter'; END IF;
    NEW.submitted_at := now();
    UPDATE budget_topup_items i SET allocated_before = db.allocated_amount, used_before = db.used_amount
      FROM division_budgets db WHERE db.id = i.division_budget_id AND i.topup_id = NEW.id;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER budget_topup_before_write BEFORE INSERT OR UPDATE ON public.budget_topup_requests FOR EACH ROW EXECUTE FUNCTION public.budget_topup_before_write();

CREATE OR REPLACE FUNCTION public.budget_topup_item_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r budget_topup_requests%ROWTYPE; db division_budgets%ROWTYPE; v_id uuid;
BEGIN
  v_id := COALESCE(NEW.topup_id, OLD.topup_id);
  SELECT * INTO r FROM budget_topup_requests WHERE id = v_id;
  IF TG_OP <> 'DELETE' THEN
    SELECT * INTO db FROM division_budgets WHERE id = NEW.division_budget_id;
    IF db.division_id <> r.division_id OR db.period_id <> r.period_id THEN
      RAISE EXCEPTION 'Pos anggaran harus milik divisi dan periode permohonan';
    END IF;
  END IF;
  UPDATE budget_topup_requests SET total_amount = 0 WHERE false; -- no-op
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER budget_topup_item_guard BEFORE INSERT OR UPDATE OR DELETE ON public.budget_topup_items FOR EACH ROW EXECUTE FUNCTION public.budget_topup_item_guard();

CREATE OR REPLACE FUNCTION public.budget_topup_item_total() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid := COALESCE(NEW.topup_id, OLD.topup_id);
BEGIN
  PERFORM set_config('kemika.topup_rpc','on',true);
  UPDATE budget_topup_requests SET total_amount = COALESCE((SELECT SUM(amount) FROM budget_topup_items WHERE topup_id = v_id),0) WHERE id = v_id;
  PERFORM set_config('kemika.topup_rpc','',true);
  RETURN NULL;
END $$;
CREATE TRIGGER budget_topup_item_total AFTER INSERT OR UPDATE OR DELETE ON public.budget_topup_items FOR EACH ROW EXECUTE FUNCTION public.budget_topup_item_total();

CREATE OR REPLACE FUNCTION public.approve_budget_topup(p_topup_id uuid, p_note text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); r budget_topup_requests%ROWTYPE; it record; db division_budgets%ROWTYPE; v_rem numeric;
BEGIN
  IF NOT has_role(v_uid,'super_admin') THEN RAISE EXCEPTION 'Hanya Super Admin yang dapat menyetujui top up'; END IF;
  SELECT * INTO r FROM budget_topup_requests WHERE id = p_topup_id FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Permohonan tidak ditemukan'; END IF;
  IF r.status <> 'submitted' THEN RAISE EXCEPTION 'Permohonan tidak dalam status Diajukan'; END IF;
  PERFORM 1 FROM division_budgets WHERE id IN (SELECT division_budget_id FROM budget_topup_items WHERE topup_id = r.id) ORDER BY id FOR UPDATE;
  FOR it IN SELECT * FROM budget_topup_items WHERE topup_id = r.id LOOP
    SELECT * INTO db FROM division_budgets WHERE id = it.division_budget_id;
    v_rem := db.allocated_amount - db.used_amount;
    UPDATE division_budgets SET allocated_amount = allocated_amount + it.amount, updated_at = now() WHERE id = db.id;
    PERFORM public.budget_line_after_transfer(NULL, db.id, it.amount, r.id);
    INSERT INTO budget_movements (division_budget_id, movement_type, amount, balance_before, balance_after, performed_by, description)
    VALUES (db.id, 'top_up', it.amount, v_rem, v_rem + it.amount, v_uid,
      'Top Up '||r.topup_number||': '||r.title||COALESCE(' — '||it.notes,''));
  END LOOP;
  PERFORM set_config('kemika.topup_rpc','on',true);
  UPDATE budget_topup_requests SET status='approved', approved_at=now(), approved_by=v_uid, approval_note=NULLIF(trim(p_note),'') WHERE id = r.id;
  PERFORM set_config('kemika.topup_rpc','',true);
  INSERT INTO audit_logs (user_id, event_type, entity_type, entity_id, description, metadata)
  VALUES (v_uid,'approve','budget_topup',r.id,'Top up anggaran '||r.topup_number||' disetujui',
    jsonb_build_object('total', r.total_amount, 'reason', r.reason, 'note', p_note));
  RETURN jsonb_build_object('success', true);
END $$;

CREATE OR REPLACE FUNCTION public.reject_budget_topup(p_topup_id uuid, p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); r budget_topup_requests%ROWTYPE;
BEGIN
  IF NOT has_role(v_uid,'super_admin') THEN RAISE EXCEPTION 'Hanya Super Admin yang dapat menolak top up'; END IF;
  IF p_reason IS NULL OR length(trim(p_reason)) < 5 THEN RAISE EXCEPTION 'Alasan penolakan minimal 5 karakter'; END IF;
  SELECT * INTO r FROM budget_topup_requests WHERE id = p_topup_id FOR UPDATE;
  IF r.status IS DISTINCT FROM 'submitted' THEN RAISE EXCEPTION 'Permohonan tidak dalam status Diajukan'; END IF;
  PERFORM set_config('kemika.topup_rpc','on',true);
  UPDATE budget_topup_requests SET status='rejected', rejected_at=now(), rejected_by=v_uid, rejection_reason=trim(p_reason) WHERE id = r.id;
  PERFORM set_config('kemika.topup_rpc','',true);
  INSERT INTO audit_logs (user_id, event_type, entity_type, entity_id, description, metadata)
  VALUES (v_uid,'reject','budget_topup',r.id,'Top up anggaran '||r.topup_number||' ditolak', jsonb_build_object('reason', p_reason));
  RETURN jsonb_build_object('success', true);
END $$;

REVOKE EXECUTE ON FUNCTION public.approve_budget_topup(uuid,text), public.reject_budget_topup(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_budget_topup(uuid,text), public.reject_budget_topup(uuid,text) TO authenticated;