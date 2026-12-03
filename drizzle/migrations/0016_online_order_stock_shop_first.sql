CREATE OR REPLACE FUNCTION public.post_online_order_stock(p_order uuid) RETURNS void
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE shop uuid; studio uuid; it record; vid uuid; v_sku text; v_prod uuid; need numeric; take numeric; avail numeric; v_total numeric; v_variants jsonb; loc uuid;
BEGIN
  UPDATE public.orders SET stock_applied = true WHERE id = p_order AND NOT stock_applied;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT id INTO shop FROM public.locations WHERE code='SHOP';
  SELECT id INTO studio FROM public.locations WHERE code='STUDIO';
  FOR it IN SELECT oi.*, p.id pid FROM public.order_items oi JOIN public.products p ON p.slug = oi.product_slug
            WHERE oi.order_id = p_order ORDER BY p.id LOOP
    PERFORM 1 FROM public.products WHERE id = it.pid FOR UPDATE;
    SELECT id INTO vid FROM public.product_variants WHERE product_id = it.pid AND is_active
      ORDER BY (sku = it.sku) DESC, (size = it.size) DESC, is_default DESC, sort_order LIMIT 1;
    CONTINUE WHEN vid IS NULL;
    INSERT INTO public.inventory_levels(variant_id,location_id,on_hand) VALUES (vid,shop,0),(vid,studio,0) ON CONFLICT DO NOTHING;
    PERFORM 1 FROM public.inventory_levels WHERE variant_id = vid ORDER BY location_id FOR UPDATE;
    need := it.qty;
    FOREACH loc IN ARRAY ARRAY[shop, studio] LOOP
      EXIT WHEN need <= 0;
      SELECT GREATEST(on_hand - reserved - damaged, 0) INTO avail FROM public.inventory_levels WHERE variant_id = vid AND location_id = loc;
      take := LEAST(need, avail);
      IF take > 0 THEN
        UPDATE public.inventory_levels SET on_hand = on_hand - take, updated_at = now() WHERE variant_id = vid AND location_id = loc;
        INSERT INTO public.inventory_movements(variant_id,location_id,kind,quantity,reference_type,reference_id,note)
          VALUES (vid, loc, 'online_sale', -take, 'order', p_order::text, 'Online order');
        need := need - take;
      END IF;
    END LOOP;
    IF need > 0 THEN
      UPDATE public.inventory_levels SET on_hand = on_hand - need, updated_at = now() WHERE variant_id = vid AND location_id = shop;
      INSERT INTO public.inventory_movements(variant_id,location_id,kind,quantity,reference_type,reference_id,note)
        VALUES (vid, shop, 'online_sale', -need, 'order', p_order::text, 'Online order — oversold, not enough stock');
    END IF;
    SELECT sku, product_id INTO v_sku, v_prod FROM public.product_variants WHERE id = vid;
    SELECT COALESCE(sum(on_hand),0) INTO v_total FROM public.inventory_levels WHERE variant_id = vid;
    PERFORM set_config('app.skip_inventory_sync','on',true);
    SELECT variants INTO v_variants FROM public.products WHERE id = v_prod;
    IF jsonb_array_length(COALESCE(v_variants,'[]'::jsonb)) = 0 THEN
      UPDATE public.products SET stock = GREATEST(round(v_total),0)::int WHERE id = v_prod;
    ELSE
      UPDATE public.products SET variants = (
        SELECT jsonb_agg(CASE WHEN e->>'sku' = v_sku THEN jsonb_set(e,'{stock}',to_jsonb(GREATEST(v_total,0))) ELSE e END ORDER BY o)
        FROM jsonb_array_elements(v_variants) WITH ORDINALITY t(e,o)) WHERE id = v_prod;
    END IF;
    PERFORM set_config('app.skip_inventory_sync','off',true);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.post_online_order_stock(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_online_order_stock(uuid) TO service_role;