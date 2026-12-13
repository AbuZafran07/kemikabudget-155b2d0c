CREATE OR REPLACE FUNCTION public.budget_topup_before_write() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_code text; v_year int; v_seq int;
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

CREATE OR REPLACE FUNCTION public.budget_topup_item_total() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid := COALESCE(NEW.topup_id, OLD.topup_id);
BEGIN
  -- Submission already calculated total_amount in budget_topup_before_write.
  -- Skip only the nested recalculation caused by snapshotting item balances.
  IF current_setting('kemika.topup_snapshot', true) = 'on' THEN
    RETURN NULL;
  END IF;

  PERFORM set_config('kemika.topup_rpc', 'on', true);
  UPDATE budget_topup_requests
    SET total_amount = COALESCE((SELECT SUM(amount) FROM budget_topup_items WHERE topup_id = v_id), 0)
    WHERE id = v_id;
  PERFORM set_config('kemika.topup_rpc', '', true);
  RETURN NULL;
END
$$;