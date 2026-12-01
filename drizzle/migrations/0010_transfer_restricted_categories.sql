-- =====================================================================
-- 0010_transfer_restricted_categories
-- Kategori biaya dapat ditandai "Transfer Anggaran khusus Super Admin".
-- Pos (divisi x kategori) dengan kategori tersebut hanya dapat ditransfer
-- (sebagai pos asal maupun tujuan) oleh Super Admin: membuat, mengubah, dan menyetujui.
-- Pengaturan awal: Fee Penjaja Barang.
-- =====================================================================
ALTER TABLE public.cost_categories
  ADD COLUMN IF NOT EXISTS transfer_super_admin_only boolean NOT NULL DEFAULT false;

UPDATE public.cost_categories
SET transfer_super_admin_only = true
WHERE name ILIKE 'fee penjaja barang%' AND NOT transfer_super_admin_only;

-- Hanya Super Admin yang boleh mengubah tanda ini
CREATE OR REPLACE FUNCTION public.guard_category_transfer_flag() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'super_admin'::public.app_role)
     AND ((TG_OP = 'INSERT' AND NEW.transfer_super_admin_only)
          OR (TG_OP = 'UPDATE' AND NEW.transfer_super_admin_only IS DISTINCT FROM OLD.transfer_super_admin_only)) THEN
    RAISE EXCEPTION 'Hanya Super Admin yang dapat mengubah pengaturan "Transfer Anggaran khusus Super Admin"';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_category_transfer_flag ON public.cost_categories;
CREATE TRIGGER trg_guard_category_transfer_flag BEFORE INSERT OR UPDATE ON public.cost_categories
  FOR EACH ROW EXECUTE FUNCTION public.guard_category_transfer_flag();

-- Penjaga transfer: berlaku saat dibuat, diubah, maupun disetujui (perubahan status)
CREATE OR REPLACE FUNCTION public.guard_transfer_restricted_category() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_name text;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'super_admin'::public.app_role) THEN
    RETURN NEW;
  END IF;
  SELECT cc.name INTO v_name
  FROM public.division_budgets db JOIN public.cost_categories cc ON cc.id = db.category_id
  WHERE db.id IN (NEW.from_budget_id, NEW.to_budget_id) AND cc.transfer_super_admin_only
  LIMIT 1;
  IF v_name IS NOT NULL THEN
    RAISE EXCEPTION 'Pos % hanya dapat ditransfer oleh Super Admin', v_name;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_transfer_restricted_category ON public.budget_transfers;
CREATE TRIGGER trg_guard_transfer_restricted_category BEFORE INSERT OR UPDATE ON public.budget_transfers
  FOR EACH ROW EXECUTE FUNCTION public.guard_transfer_restricted_category();

REVOKE ALL ON FUNCTION public.guard_category_transfer_flag() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_transfer_restricted_category() FROM PUBLIC, anon, authenticated;
