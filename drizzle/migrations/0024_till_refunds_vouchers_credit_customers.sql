-- Saved customers, store credit, gift vouchers, refunds and manager approvals for the Shop till.

CREATE SEQUENCE public.till_refund_seq START 1001;
CREATE SEQUENCE public.voucher_receipt_seq START 1001;

-- ── Saved customers (store credit lives here as a single balance per customer) ──
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  credit_lkr numeric(14,2) NOT NULL DEFAULT 0 CHECK (credit_lkr >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customers_name_idx ON public.customers (name);
CREATE INDEX customers_phone_idx ON public.customers (phone);
GRANT SELECT, INSERT, UPDATE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage customers" ON public.customers FOR ALL TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── Refunds ──
CREATE TABLE public.till_refunds (
  id uuid PRIMARY KEY,
  refund_no text NOT NULL UNIQUE,
  sale_id uuid REFERENCES public.till_sales(id) ON DELETE RESTRICT,
  receipt_no text NOT NULL DEFAULT '',
  register_id uuid NOT NULL REFERENCES public.registers(id) ON DELETE RESTRICT,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  staff_user_id uuid NOT NULL,
  staff_name text NOT NULL DEFAULT '',
  approver_user_id uuid,
  approver_name text NOT NULL DEFAULT '',
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  destination text NOT NULL CHECK (destination IN ('original','store_credit')),
  method text NOT NULL CHECK (method IN ('cash','card','bank_transfer','store_credit')),
  currency text NOT NULL CHECK (currency IN ('LKR','USD','EUR')),
  total numeric(14,2) NOT NULL CHECK (total >= 0),
  credit_lkr numeric(14,2) NOT NULL DEFAULT 0 CHECK (credit_lkr >= 0),
  card_fee numeric(14,2) NOT NULL DEFAULT 0,
  vat_applied boolean NOT NULL DEFAULT false,
  vat_base numeric(14,2) NOT NULL DEFAULT 0,
  vat_amount numeric(14,2) NOT NULL DEFAULT 0,
  restock text NOT NULL DEFAULT 'sellable' CHECK (restock IN ('sellable','damaged','none')),
  lines jsonb NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX till_refunds_sale_idx ON public.till_refunds (sale_id);
CREATE INDEX till_refunds_created_idx ON public.till_refunds (created_at DESC);
GRANT SELECT ON public.till_refunds TO authenticated;
GRANT SELECT, INSERT ON public.till_refunds TO service_role;
ALTER TABLE public.till_refunds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read refunds" ON public.till_refunds FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
GRANT USAGE ON SEQUENCE public.till_refund_seq TO service_role;

-- ── Store credit ledger (append-only) ──
CREATE TABLE public.credit_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('topup','refund','spend','adjust')),
  amount numeric(14,2) NOT NULL,
  balance_after numeric(14,2) NOT NULL,
  sale_id uuid REFERENCES public.till_sales(id) ON DELETE SET NULL,
  refund_id uuid REFERENCES public.till_refunds(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_movements_customer_idx ON public.credit_movements (customer_id, created_at DESC);
GRANT SELECT ON public.credit_movements TO authenticated;
GRANT SELECT, INSERT ON public.credit_movements TO service_role;
ALTER TABLE public.credit_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read credit history" ON public.credit_movements FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER credit_movements_append_only BEFORE UPDATE OR DELETE ON public.credit_movements
  FOR EACH ROW EXECUTE FUNCTION private.reject_change();

-- ── Gift vouchers (never expire) ──
CREATE TABLE public.gift_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (length(code) BETWEEN 4 AND 40),
  amount_lkr numeric(14,2) NOT NULL CHECK (amount_lkr > 0),
  balance_lkr numeric(14,2) NOT NULL CHECK (balance_lkr >= 0),
  note text NOT NULL DEFAULT '',
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  issued_by uuid,
  sale_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gift_vouchers_customer_idx ON public.gift_vouchers (customer_id);
CREATE INDEX gift_vouchers_sale_idx ON public.gift_vouchers (sale_id);
GRANT SELECT ON public.gift_vouchers TO authenticated;
GRANT ALL ON public.gift_vouchers TO service_role;
ALTER TABLE public.gift_vouchers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read vouchers" ON public.gift_vouchers FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER gift_vouchers_updated_at BEFORE UPDATE ON public.gift_vouchers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── Voucher ledger (append-only) ──
CREATE TABLE public.voucher_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES public.gift_vouchers(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('issued','redeemed','reissued')),
  amount numeric(14,2) NOT NULL,
  balance_after numeric(14,2) NOT NULL,
  sale_id uuid REFERENCES public.till_sales(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX voucher_movements_voucher_idx ON public.voucher_movements (voucher_id, created_at DESC);
GRANT SELECT ON public.voucher_movements TO authenticated;
GRANT SELECT, INSERT ON public.voucher_movements TO service_role;
ALTER TABLE public.voucher_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read voucher history" ON public.voucher_movements FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER voucher_movements_append_only BEFORE UPDATE OR DELETE ON public.voucher_movements
  FOR EACH ROW EXECUTE FUNCTION private.reject_change();

-- ── Voucher sales (money in when a gift voucher is sold) ──
CREATE TABLE public.till_voucher_sales (
  id uuid PRIMARY KEY,
  receipt_no text NOT NULL UNIQUE,
  register_id uuid NOT NULL REFERENCES public.registers(id) ON DELETE RESTRICT,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  staff_user_id uuid NOT NULL,
  staff_name text NOT NULL DEFAULT '',
  payment_method text NOT NULL CHECK (payment_method IN ('cash','card','bank_transfer','split')),
  currency text NOT NULL CHECK (currency IN ('LKR','USD','EUR')),
  amount_lkr numeric(14,2) NOT NULL CHECK (amount_lkr > 0),
  code text NOT NULL,
  payments jsonb NOT NULL DEFAULT '[]'::jsonb,
  tendered numeric(14,2),
  change_due numeric(14,2),
  change_currency text,
  card_fee numeric(14,2) NOT NULL DEFAULT 0,
  vat_applied boolean NOT NULL DEFAULT false,
  vat_base numeric(14,2) NOT NULL DEFAULT 0,
  vat_amount numeric(14,2) NOT NULL DEFAULT 0,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX till_voucher_sales_created_idx ON public.till_voucher_sales (created_at DESC);
GRANT SELECT ON public.till_voucher_sales TO authenticated;
GRANT SELECT, INSERT ON public.till_voucher_sales TO service_role;
ALTER TABLE public.till_voucher_sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read voucher sales" ON public.till_voucher_sales FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
GRANT USAGE ON SEQUENCE public.voucher_receipt_seq TO service_role;

-- ── Single-use manager approvals (PIN confirmed) ──
CREATE TABLE public.till_approvals (
  token_hash text PRIMARY KEY,
  host_user_id uuid NOT NULL,
  staff_user_id uuid NOT NULL,
  action text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX till_approvals_expiry_idx ON public.till_approvals (expires_at);
GRANT ALL ON public.till_approvals TO service_role;
ALTER TABLE public.till_approvals ENABLE ROW LEVEL SECURITY;

-- ── A till sale can now be linked to a saved customer, and paid with voucher/credit ──
ALTER TABLE public.till_sales ADD COLUMN customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL;
ALTER TABLE public.till_sales DROP CONSTRAINT IF EXISTS till_sales_payment_method_check;
ALTER TABLE public.till_sales ADD CONSTRAINT till_sales_payment_method_check
  CHECK (payment_method IN ('cash','card','bank_transfer','split','voucher','store_credit'));

-- ── Posting a till sale: now also draws down gift vouchers and store credit ──
CREATE OR REPLACE FUNCTION public.post_till_sale(p_sale jsonb) RETURNS text
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id uuid := (p_sale->>'id')::uuid; v_receipt text; v_loc uuid := (p_sale->>'location_id')::uuid;
  l jsonb; v_qty numeric; v_avail numeric; v_total numeric; v_sku text; v_prod uuid; v_variants jsonb;
  v_amt numeric; v_bal numeric; v_vid uuid; v_cust uuid := NULLIF(p_sale->>'customer_id','')::uuid;
BEGIN
  SELECT receipt_no INTO v_receipt FROM public.till_sales WHERE id = v_id;
  IF FOUND THEN RETURN v_receipt; END IF;
  PERFORM 1 FROM public.locations WHERE id = v_loc AND code = 'SHOP';
  IF NOT FOUND THEN RAISE EXCEPTION 'Till sales must post to the Shop'; END IF;
  PERFORM p.id FROM public.products p WHERE p.id IN (
    SELECT pv.product_id FROM public.product_variants pv
    WHERE pv.id IN (SELECT (x->>'variantId')::uuid FROM jsonb_array_elements(p_sale->'lines') x)) ORDER BY p.id FOR UPDATE;
  PERFORM 1 FROM public.inventory_levels WHERE location_id = v_loc AND variant_id IN
    (SELECT (x->>'variantId')::uuid FROM jsonb_array_elements(p_sale->'lines') x) ORDER BY variant_id FOR UPDATE;
  v_receipt := 'S-' || lpad(nextval('public.till_receipt_seq')::text, 6, '0');
  FOR l IN SELECT x FROM jsonb_array_elements(p_sale->'lines') x LOOP
    v_qty := (l->>'quantity')::numeric;
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT on_hand - reserved - damaged INTO v_avail FROM public.inventory_levels
      WHERE variant_id = (l->>'variantId')::uuid AND location_id = v_loc;
    IF v_avail IS NULL OR v_qty > v_avail THEN
      RAISE EXCEPTION 'Not enough Shop stock for %', COALESCE(l->>'name','a product');
    END IF;
    UPDATE public.inventory_levels SET on_hand = on_hand - v_qty, updated_at = now()
      WHERE variant_id = (l->>'variantId')::uuid AND location_id = v_loc;
    INSERT INTO public.inventory_movements(variant_id,location_id,kind,quantity,reference_type,reference_id,note,actor_id)
      VALUES ((l->>'variantId')::uuid, v_loc, 'sale', -v_qty, 'till_sale', v_id::text, 'Till sale ' || v_receipt, (p_sale->>'staff_user_id')::uuid);
    SELECT pv.sku, pv.product_id INTO v_sku, v_prod FROM public.product_variants pv WHERE pv.id = (l->>'variantId')::uuid;
    SELECT COALESCE(sum(on_hand),0) INTO v_total FROM public.inventory_levels WHERE variant_id = (l->>'variantId')::uuid;
    PERFORM set_config('app.skip_inventory_sync','on',true);
    SELECT variants INTO v_variants FROM public.products WHERE id = v_prod;
    IF jsonb_array_length(COALESCE(v_variants,'[]'::jsonb)) = 0 THEN
      UPDATE public.products SET stock = round(v_total)::int WHERE id = v_prod;
    ELSE
      UPDATE public.products SET variants = (
        SELECT jsonb_agg(CASE WHEN e->>'sku' = v_sku THEN jsonb_set(e,'{stock}',to_jsonb(v_total)) ELSE e END ORDER BY o)
        FROM jsonb_array_elements(v_variants) WITH ORDINALITY t(e,o)) WHERE id = v_prod;
    END IF;
    PERFORM set_config('app.skip_inventory_sync','off',true);
  END LOOP;
  -- draw down gift vouchers and store credit used as payment
  FOR l IN SELECT x FROM jsonb_array_elements(COALESCE(p_sale->'payments','[]'::jsonb)) x
            WHERE x->>'method' IN ('voucher','store_credit') LOOP
    v_amt := (l->>'amount')::numeric;
    IF v_amt IS NULL OR v_amt <= 0 THEN RAISE EXCEPTION 'Invalid voucher or store credit amount'; END IF;
    IF l->>'method' = 'voucher' THEN
      SELECT id, balance_lkr INTO v_vid, v_bal FROM public.gift_vouchers WHERE code = COALESCE(l->>'code','') FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Gift voucher % was not found.', COALESCE(l->>'code',''); END IF;
      IF v_bal < v_amt THEN RAISE EXCEPTION 'Gift voucher % has only % left.', COALESCE(l->>'code',''), v_bal; END IF;
      UPDATE public.gift_vouchers SET balance_lkr = balance_lkr - v_amt, updated_at = now() WHERE id = v_vid;
      INSERT INTO public.voucher_movements(voucher_id,kind,amount,balance_after,sale_id,note,actor_id)
        VALUES (v_vid,'redeemed',-v_amt, v_bal - v_amt, v_id, 'Till sale ' || v_receipt, (p_sale->>'staff_user_id')::uuid);
    ELSE
      IF v_cust IS NULL THEN RAISE EXCEPTION 'Choose a saved customer to pay with store credit.'; END IF;
      SELECT credit_lkr INTO v_bal FROM public.customers WHERE id = v_cust FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'The saved customer was not found.'; END IF;
      IF v_bal < v_amt THEN RAISE EXCEPTION 'That customer has only % store credit.', v_bal; END IF;
      UPDATE public.customers SET credit_lkr = credit_lkr - v_amt, updated_at = now() WHERE id = v_cust;
      INSERT INTO public.credit_movements(customer_id,kind,amount,balance_after,sale_id,note,actor_id)
        VALUES (v_cust,'spend',-v_amt, v_bal - v_amt, v_id, 'Till sale ' || v_receipt, (p_sale->>'staff_user_id')::uuid);
    END IF;
  END LOOP;
  INSERT INTO public.till_sales(id,receipt_no,register_id,location_id,staff_user_id,staff_name,payment_method,currency,total,discount_total,bill_discount,card_fee,
    vat_applied,vat_rate,vat_base,vat_amount,tendered,change_due,payment_reference,customer_name,customer_id,lines)
  VALUES (v_id, v_receipt, (p_sale->>'register_id')::uuid, v_loc, (p_sale->>'staff_user_id')::uuid, COALESCE(p_sale->>'staff_name',''),
    p_sale->>'payment_method', p_sale->>'currency', (p_sale->>'total')::numeric, COALESCE((p_sale->>'discount_total')::numeric,0), p_sale->'bill_discount',
    COALESCE((p_sale->>'card_fee')::numeric,0), COALESCE((p_sale->>'vat_applied')::boolean,false), COALESCE((p_sale->>'vat_rate')::numeric,0.18), COALESCE((p_sale->>'vat_base')::numeric,0),
    COALESCE((p_sale->>'vat_amount')::numeric,0), NULLIF(p_sale->>'tendered','')::numeric, NULLIF(p_sale->>'change_due','')::numeric,
    COALESCE(p_sale->>'payment_reference',''), COALESCE(p_sale->>'customer_name',''), v_cust, p_sale->'lines');
  RETURN v_receipt;
END $$;
REVOKE ALL ON FUNCTION public.post_till_sale(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_till_sale(jsonb) TO service_role;

-- ── Selling a gift voucher ──
CREATE OR REPLACE FUNCTION public.post_gift_voucher_sale(p_sale jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id uuid := (p_sale->>'id')::uuid; v_no text; v_loc uuid := (p_sale->>'location_id')::uuid;
  v_amt numeric := (p_sale->>'amount_lkr')::numeric; v_code text := COALESCE(p_sale->>'code','');
  v_vid uuid; v_cust uuid := NULLIF(p_sale->>'customer_id','')::uuid;
BEGIN
  SELECT receipt_no INTO v_no FROM public.till_voucher_sales WHERE id = v_id;
  IF FOUND THEN
    RETURN jsonb_build_object('receipt_no', v_no, 'code', COALESCE((SELECT code FROM public.gift_vouchers WHERE sale_id = v_id), v_code));
  END IF;
  IF v_amt IS NULL OR v_amt <= 0 THEN RAISE EXCEPTION 'A gift voucher needs an amount.'; END IF;
  IF v_code = '' THEN RAISE EXCEPTION 'A gift voucher needs a code.'; END IF;
  PERFORM 1 FROM public.locations WHERE id = v_loc AND code = 'SHOP';
  IF NOT FOUND THEN RAISE EXCEPTION 'Gift vouchers are sold at the Shop'; END IF;
  IF EXISTS (SELECT 1 FROM public.gift_vouchers WHERE code = v_code) THEN RAISE EXCEPTION 'That voucher code already exists.'; END IF;
  v_no := 'V-' || lpad(nextval('public.voucher_receipt_seq')::text, 6, '0');
  INSERT INTO public.gift_vouchers(code, amount_lkr, balance_lkr, note, customer_id, issued_by, sale_id)
    VALUES (v_code, v_amt, v_amt, COALESCE(p_sale->>'note',''), v_cust, (p_sale->>'staff_user_id')::uuid, v_id)
    RETURNING id INTO v_vid;
  INSERT INTO public.voucher_movements(voucher_id,kind,amount,balance_after,sale_id,note,actor_id)
    VALUES (v_vid,'issued',v_amt,v_amt,v_id,'Gift voucher '||v_no,(p_sale->>'staff_user_id')::uuid);
  INSERT INTO public.till_voucher_sales(id,receipt_no,register_id,location_id,staff_user_id,staff_name,payment_method,currency,amount_lkr,code,payments,tendered,change_due,change_currency,card_fee,vat_applied,vat_base,vat_amount,customer_id)
    VALUES (v_id, v_no, (p_sale->>'register_id')::uuid, v_loc, (p_sale->>'staff_user_id')::uuid, COALESCE(p_sale->>'staff_name',''),
      COALESCE(p_sale->>'payment_method','cash'), COALESCE(p_sale->>'currency','LKR'), v_amt, v_code,
      COALESCE(p_sale->'payments','[]'::jsonb), NULLIF(p_sale->>'tendered','')::numeric, NULLIF(p_sale->>'change_due','')::numeric,
      NULLIF(p_sale->>'change_currency',''), COALESCE((p_sale->>'card_fee')::numeric,0),
      COALESCE((p_sale->>'vat_applied')::boolean,false), COALESCE((p_sale->>'vat_base')::numeric,0), COALESCE((p_sale->>'vat_amount')::numeric,0),
      v_cust);
  RETURN jsonb_build_object('receipt_no', v_no, 'code', v_code, 'id', v_vid);
END $$;
REVOKE ALL ON FUNCTION public.post_gift_voucher_sale(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_gift_voucher_sale(jsonb) TO service_role;

-- ── Posting a refund / return ──
CREATE OR REPLACE FUNCTION public.post_till_refund(p_refund jsonb) RETURNS text
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id uuid := (p_refund->>'id')::uuid; v_no text; v_loc uuid := (p_refund->>'location_id')::uuid;
  v_sale uuid := NULLIF(p_refund->>'sale_id','')::uuid; s record; l jsonb; v_qty numeric;
  v_sold numeric; v_refunded numeric; v_total numeric; v_sku text; v_prod uuid; v_variants jsonb;
  v_restock text := COALESCE(p_refund->>'restock','sellable');
  v_dest text := COALESCE(p_refund->>'destination','original');
  v_cust uuid := NULLIF(p_refund->>'customer_id','')::uuid;
  v_credit numeric := COALESCE((p_refund->>'credit_lkr')::numeric, 0);
  v_amount numeric := COALESCE((p_refund->>'total')::numeric, 0);
  v_old numeric; v_vat numeric := 0; v_vat_base numeric := 0; v_fee numeric := 0; v_applied boolean := false;
BEGIN
  SELECT refund_no INTO v_no FROM public.till_refunds WHERE id = v_id;
  IF FOUND THEN RETURN v_no; END IF;
  PERFORM 1 FROM public.locations WHERE id = v_loc AND code = 'SHOP';
  IF NOT FOUND THEN RAISE EXCEPTION 'Refunds must post to the Shop'; END IF;
  IF v_amount <= 0 THEN RAISE EXCEPTION 'A refund needs an amount.'; END IF;
  IF jsonb_array_length(COALESCE(p_refund->'lines','[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'A refund needs at least one item.'; END IF;

  IF v_sale IS NOT NULL THEN
    SELECT * INTO s FROM public.till_sales WHERE id = v_sale FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The sale for that receipt was not found.'; END IF;
    IF s.created_at < now() - interval '14 days' THEN
      RAISE EXCEPTION 'This sale is older than 14 days, so it cannot be returned.';
    END IF;
    v_applied := s.vat_applied;
    SELECT COALESCE(sum(total),0) INTO v_old FROM public.till_refunds WHERE sale_id = v_sale;
    IF v_old + v_amount > s.total + 0.01 THEN
      RAISE EXCEPTION 'The refunds for this sale cannot add up to more than the sale total.';
    END IF;
  END IF;

  PERFORM p.id FROM public.products p WHERE p.id IN (
    SELECT pv.product_id FROM public.product_variants pv
    WHERE pv.id IN (SELECT (x->>'variantId')::uuid FROM jsonb_array_elements(p_refund->'lines') x)) ORDER BY p.id FOR UPDATE;
  PERFORM 1 FROM public.inventory_levels WHERE location_id = v_loc AND variant_id IN
    (SELECT (x->>'variantId')::uuid FROM jsonb_array_elements(p_refund->'lines') x) ORDER BY variant_id FOR UPDATE;

  v_no := 'R-' || lpad(nextval('public.till_refund_seq')::text, 6, '0');

  FOR l IN SELECT x FROM jsonb_array_elements(p_refund->'lines') x LOOP
    v_qty := (l->>'quantity')::numeric;
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    IF v_sale IS NOT NULL THEN
      SELECT COALESCE(sum((l0->>'quantity')::numeric),0) INTO v_sold FROM jsonb_array_elements(s.lines) l0
        WHERE (l0->>'variantId')::uuid = (l->>'variantId')::uuid;
      SELECT COALESCE(sum((r0->>'quantity')::numeric),0) INTO v_refunded
        FROM public.till_refunds r, jsonb_array_elements(r.lines) r0
        WHERE r.sale_id = v_sale AND (r0->>'variantId')::uuid = (l->>'variantId')::uuid;
      IF v_qty + v_refunded > v_sold THEN
        RAISE EXCEPTION 'Only % of % can still be returned.', (v_sold - v_refunded), COALESCE(l->>'name','a product');
      END IF;
    END IF;
    IF v_restock IN ('sellable','damaged') THEN
      INSERT INTO public.inventory_levels(variant_id,location_id,on_hand) VALUES ((l->>'variantId')::uuid, v_loc, 0) ON CONFLICT DO NOTHING;
      UPDATE public.inventory_levels
        SET on_hand = on_hand + CASE WHEN v_restock = 'sellable' THEN v_qty ELSE 0 END,
            damaged = damaged + CASE WHEN v_restock = 'damaged' THEN v_qty ELSE 0 END,
            updated_at = now()
        WHERE variant_id = (l->>'variantId')::uuid AND location_id = v_loc;
      INSERT INTO public.inventory_movements(variant_id,location_id,kind,quantity,reference_type,reference_id,note,actor_id)
        VALUES ((l->>'variantId')::uuid, v_loc, 'return', v_qty, 'till_refund', v_id::text, 'Refund ' || v_no, (p_refund->>'staff_user_id')::uuid);
      SELECT pv.sku, pv.product_id INTO v_sku, v_prod FROM public.product_variants pv WHERE pv.id = (l->>'variantId')::uuid;
      SELECT COALESCE(sum(on_hand),0) INTO v_total FROM public.inventory_levels WHERE variant_id = (l->>'variantId')::uuid;
      PERFORM set_config('app.skip_inventory_sync','on',true);
      SELECT variants INTO v_variants FROM public.products WHERE id = v_prod;
      IF jsonb_array_length(COALESCE(v_variants,'[]'::jsonb)) = 0 THEN
        UPDATE public.products SET stock = round(v_total)::int WHERE id = v_prod;
      ELSE
        UPDATE public.products SET variants = (
          SELECT jsonb_agg(CASE WHEN e->>'sku' = v_sku THEN jsonb_set(e,'{stock}',to_jsonb(v_total)) ELSE e END ORDER BY o)
          FROM jsonb_array_elements(v_variants) WITH ORDINALITY t(e,o)) WHERE id = v_prod;
      END IF;
      PERFORM set_config('app.skip_inventory_sync','off',true);
    END IF;
  END LOOP;

  IF v_sale IS NOT NULL AND v_applied AND s.total > 0 THEN
    v_vat := round(s.vat_amount * v_amount / s.total, 2);
    v_vat_base := round(s.vat_base * v_amount / s.total, 2);
    v_fee := round(s.card_fee * v_amount / s.total, 2);
  END IF;

  IF v_dest = 'store_credit' THEN
    IF v_cust IS NULL THEN RAISE EXCEPTION 'Choose a saved customer for store credit.'; END IF;
    IF v_credit <= 0 THEN RAISE EXCEPTION 'Store credit needs an amount.'; END IF;
    PERFORM 1 FROM public.customers WHERE id = v_cust FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The saved customer was not found.'; END IF;
    UPDATE public.customers SET credit_lkr = credit_lkr + v_credit, updated_at = now() WHERE id = v_cust;
    INSERT INTO public.credit_movements(customer_id,kind,amount,balance_after,refund_id,note,actor_id)
      SELECT v_cust,'refund',v_credit,credit_lkr,v_id,'Refund '||v_no,(p_refund->>'staff_user_id')::uuid FROM public.customers WHERE id = v_cust;
  END IF;

  INSERT INTO public.till_refunds(id,refund_no,sale_id,receipt_no,register_id,location_id,staff_user_id,staff_name,approver_user_id,approver_name,
    customer_id,destination,method,currency,total,credit_lkr,card_fee,vat_applied,vat_base,vat_amount,restock,lines,note)
  VALUES (v_id, v_no, v_sale, COALESCE(p_refund->>'receipt_no',''), (p_refund->>'register_id')::uuid, v_loc,
    (p_refund->>'staff_user_id')::uuid, COALESCE(p_refund->>'staff_name',''), NULLIF(p_refund->>'approver_user_id','')::uuid,
    COALESCE(p_refund->>'approver_name',''), v_cust, v_dest, COALESCE(p_refund->>'method','cash'), COALESCE(p_refund->>'currency','LKR'),
    v_amount, v_credit, v_fee, v_applied AND v_vat > 0, v_vat_base, v_vat, v_restock, p_refund->'lines', COALESCE(p_refund->>'note',''));
  RETURN v_no;
END $$;
REVOKE ALL ON FUNCTION public.post_till_refund(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_till_refund(jsonb) TO service_role;

-- ── Manager PIN approval (single use, five minutes) ──
CREATE OR REPLACE FUNCTION public.finish_till_approval_attempt(p_staff uuid, p_host uuid, p_action text, p_expected_hash text, p_verified boolean, p_token_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.staff_profiles%ROWTYPE; attempts integer;
BEGIN
  SELECT * INTO s FROM public.staff_profiles WHERE user_id = p_staff FOR UPDATE;
  IF NOT FOUND OR NOT s.is_active OR s.pin_hash IS NULL OR s.pin_hash IS DISTINCT FROM p_expected_hash THEN RETURN 'invalid'; END IF;
  IF s.locked_until > now() THEN RETURN 'locked'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = p_staff AND role::text IN ('admin','owner','manager')) THEN RETURN 'invalid'; END IF;
  IF NOT p_verified THEN
    attempts := CASE WHEN s.locked_until IS NOT NULL AND s.locked_until <= now() THEN 1 ELSE s.failed_pin_attempts + 1 END;
    UPDATE public.staff_profiles SET failed_pin_attempts = attempts,
      locked_until = CASE WHEN attempts >= 5 THEN now() + interval '15 minutes' ELSE NULL END WHERE user_id = p_staff;
    RETURN CASE WHEN attempts >= 5 THEN 'locked' ELSE 'invalid' END;
  END IF;
  UPDATE public.staff_profiles SET failed_pin_attempts = 0, locked_until = NULL WHERE user_id = p_staff;
  DELETE FROM public.till_approvals WHERE expires_at <= now();
  INSERT INTO public.till_approvals(token_hash, host_user_id, staff_user_id, action, expires_at)
    VALUES (p_token_hash, p_host, p_staff, p_action, now() + interval '5 minutes');
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.finish_till_approval_attempt(uuid,uuid,text,text,boolean,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_till_approval_attempt(uuid,uuid,text,text,boolean,text) TO service_role;