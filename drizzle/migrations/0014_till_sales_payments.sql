CREATE SEQUENCE public.till_receipt_seq START 1001;
CREATE TABLE public.till_sales (
  id uuid PRIMARY KEY,
  receipt_no text NOT NULL UNIQUE,
  register_id uuid NOT NULL REFERENCES public.registers(id) ON DELETE RESTRICT,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  staff_user_id uuid NOT NULL,
  staff_name text NOT NULL DEFAULT '',
  payment_method text NOT NULL CHECK (payment_method IN ('cash','card','bank_transfer')),
  currency text NOT NULL CHECK (currency IN ('LKR','USD','EUR')),
  total numeric(14,2) NOT NULL CHECK (total >= 0),
  card_fee numeric(14,2) NOT NULL DEFAULT 0,
  vat_applied boolean NOT NULL DEFAULT false,
  vat_rate numeric(6,4) NOT NULL DEFAULT 0.18,
  vat_base numeric(14,2) NOT NULL DEFAULT 0,
  vat_amount numeric(14,2) NOT NULL DEFAULT 0,
  tendered numeric(14,2),
  change_due numeric(14,2),
  payment_reference text NOT NULL DEFAULT '',
  customer_name text NOT NULL DEFAULT '',
  lines jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX till_sales_created_idx ON public.till_sales (created_at DESC);
GRANT SELECT ON public.till_sales TO authenticated;
GRANT SELECT, INSERT ON public.till_sales TO service_role;
ALTER TABLE public.till_sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read till sales" ON public.till_sales FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
GRANT USAGE ON SEQUENCE public.till_receipt_seq TO service_role;

DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('private.sync_product_inventory()'::regprocedure) INTO d;
 d := replace(d, E'BEGIN\n  unit_kind :=', E'BEGIN\n  IF current_setting(''app.skip_inventory_sync'', true) = ''on'' THEN RETURN NEW; END IF;\n  unit_kind :=');
 IF position('app.skip_inventory_sync' IN d)=0 THEN RAISE EXCEPTION 'sync function start not found'; END IF;
 EXECUTE d;
END $$;

CREATE OR REPLACE FUNCTION public.post_till_sale(p_sale jsonb) RETURNS text
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id uuid := (p_sale->>'id')::uuid; v_receipt text; v_loc uuid := (p_sale->>'location_id')::uuid;
  l jsonb; v_qty numeric; v_avail numeric; v_total numeric; v_sku text; v_prod uuid; v_variants jsonb;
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
    -- keep the legacy product stock figure equal to the physical total without re-syncing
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
  INSERT INTO public.till_sales(id,receipt_no,register_id,location_id,staff_user_id,staff_name,payment_method,currency,total,card_fee,
    vat_applied,vat_rate,vat_base,vat_amount,tendered,change_due,payment_reference,customer_name,lines)
  VALUES (v_id, v_receipt, (p_sale->>'register_id')::uuid, v_loc, (p_sale->>'staff_user_id')::uuid, COALESCE(p_sale->>'staff_name',''),
    p_sale->>'payment_method', p_sale->>'currency', (p_sale->>'total')::numeric, COALESCE((p_sale->>'card_fee')::numeric,0),
    COALESCE((p_sale->>'vat_applied')::boolean,false), COALESCE((p_sale->>'vat_rate')::numeric,0.18), COALESCE((p_sale->>'vat_base')::numeric,0),
    COALESCE((p_sale->>'vat_amount')::numeric,0), NULLIF(p_sale->>'tendered','')::numeric, NULLIF(p_sale->>'change_due','')::numeric,
    COALESCE(p_sale->>'payment_reference',''), COALESCE(p_sale->>'customer_name',''), p_sale->'lines');
  RETURN v_receipt;
END $$;
REVOKE ALL ON FUNCTION public.post_till_sale(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_till_sale(jsonb) TO service_role;