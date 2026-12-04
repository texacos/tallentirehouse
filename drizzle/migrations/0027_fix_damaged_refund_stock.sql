CREATE OR REPLACE FUNCTION public.post_till_refund(p_refund jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
        SET on_hand = on_hand + v_qty,
            damaged = damaged + CASE WHEN v_restock = 'damaged' THEN v_qty ELSE 0 END,
            updated_at = now()
        WHERE variant_id = (l->>'variantId')::uuid AND location_id = v_loc;
      INSERT INTO public.inventory_movements(variant_id,location_id,kind,quantity,reference_type,reference_id,note,actor_id)
        VALUES ((l->>'variantId')::uuid, v_loc, 'return', v_qty, 'till_refund', v_id::text, 'Refund ' || v_no || CASE WHEN v_restock = 'damaged' THEN ' (set aside as damaged)' ELSE '' END, (p_refund->>'staff_user_id')::uuid);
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
END $function$;