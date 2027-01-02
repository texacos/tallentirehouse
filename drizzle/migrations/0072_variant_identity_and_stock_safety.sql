CREATE OR REPLACE FUNCTION private.keep_variant_stock_authoritative() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF current_setting('app.skip_inventory_sync', true) = 'on' THEN RETURN NEW; END IF;
  IF NEW.variants IS NULL OR jsonb_typeof(NEW.variants) <> 'array' OR jsonb_array_length(NEW.variants) = 0 THEN RETURN NEW; END IF;
  NEW.variants := (
    SELECT jsonb_agg(
      CASE WHEN pv.id IS NULL THEN e
           ELSE jsonb_set(e, '{stock}', to_jsonb(trim_scale(COALESCE((SELECT sum(l.on_hand) FROM public.inventory_levels l WHERE l.variant_id = pv.id), 0))))
      END ORDER BY o)
    FROM jsonb_array_elements(NEW.variants) WITH ORDINALITY t(e, o)
    LEFT JOIN public.product_variants pv ON pv.product_id = NEW.id AND pv.sku = e->>'sku' AND NOT pv.is_default);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.keep_variant_stock_authoritative() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER products_authoritative_variant_stock
BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION private.keep_variant_stock_authoritative();

CREATE OR REPLACE FUNCTION private.sync_product_inventory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  loc uuid; v jsonb; vid uuid; target numeric; cur numeric; i int := 0; unit_kind text; skus text[] := '{}'; blocked text;
BEGIN
  IF current_setting('app.skip_inventory_sync', true) = 'on' THEN RETURN NEW; END IF;
  unit_kind := CASE
    WHEN EXISTS (SELECT 1 FROM public.categories c WHERE c.slug = ANY(NEW.categories) AND c.unit = 'metre') THEN 'metre'
    WHEN EXISTS (SELECT 1 FROM public.categories c WHERE c.slug = ANY(NEW.categories) AND c.unit = 'unique') THEN 'unique'
    ELSE 'piece' END;
  SELECT id INTO loc FROM public.locations WHERE code = NEW.location;
  FOR v IN
    SELECT x FROM jsonb_array_elements(
      CASE WHEN jsonb_array_length(COALESCE(NEW.variants,'[]'::jsonb)) = 0
           THEN jsonb_build_array(jsonb_build_object('sku',NEW.sku,'price',NEW.price,'stock',NEW.stock,'weight_kg',NEW.weight_kg,'colour',NEW.colour,'default',true))
           ELSE NEW.variants END) x
  LOOP
    i := i + 1;
    CONTINUE WHEN COALESCE(v->>'sku','') = '';
    skus := skus || (v->>'sku');
    INSERT INTO public.product_variants AS pv (product_id,sku,is_default,size,colour,material,attributes,barcode,price_usd,weight_kg,image,unit,sort_order,is_active)
    VALUES (NEW.id, v->>'sku', COALESCE((v->>'default')::boolean,false), COALESCE(v->>'size',''), COALESCE(v->>'colour',''),
            COALESCE(v->>'material',''), COALESCE(v->'attributes','{}'::jsonb), COALESCE(v->>'barcode',''),
            COALESCE(NULLIF(v->>'price','')::numeric, NEW.price), COALESCE(NULLIF(v->>'weight_kg','')::numeric, NEW.weight_kg),
            COALESCE(v->>'image',''), unit_kind, i, true)
    ON CONFLICT (sku) DO UPDATE SET product_id=EXCLUDED.product_id, is_default=EXCLUDED.is_default, size=EXCLUDED.size,
      colour=EXCLUDED.colour, material=EXCLUDED.material, attributes=EXCLUDED.attributes, barcode=EXCLUDED.barcode,
      price_usd=EXCLUDED.price_usd, weight_kg=EXCLUDED.weight_kg, image=EXCLUDED.image, unit=EXCLUDED.unit,
      sort_order=EXCLUDED.sort_order, is_active=true
    RETURNING id INTO vid;
    target := GREATEST(COALESCE(NULLIF(v->>'stock','')::numeric,0),0);
    SELECT COALESCE(sum(on_hand),0) INTO cur FROM public.inventory_levels WHERE variant_id = vid;
    IF target <> cur AND target <> round(cur) THEN
      INSERT INTO public.inventory_levels (variant_id,location_id,on_hand) VALUES (vid,loc,target - cur)
      ON CONFLICT (variant_id,location_id) DO UPDATE SET on_hand = public.inventory_levels.on_hand + EXCLUDED.on_hand, updated_at = now();
      INSERT INTO public.inventory_movements (variant_id,location_id,kind,quantity,reference_type,reference_id,note)
      VALUES (vid,loc, CASE WHEN TG_OP='INSERT' THEN 'opening' ELSE 'sync' END, target - cur,'product',NEW.id::text,'Mirrored from product stock');
    END IF;
  END LOOP;
  -- A real variant that still holds stock or an active checkout hold is never switched off silently.
  SELECT string_agg(pv.sku, ', ' ORDER BY pv.sort_order) INTO blocked
    FROM public.product_variants pv
   WHERE pv.product_id = NEW.id AND pv.is_active AND NOT pv.is_default AND NOT (pv.sku = ANY(skus))
     AND (EXISTS (SELECT 1 FROM public.inventory_levels l WHERE l.variant_id = pv.id AND (l.on_hand <> 0 OR l.reserved <> 0 OR l.damaged <> 0))
       OR EXISTS (SELECT 1 FROM public.stock_holds h WHERE h.variant_id = pv.id AND h.expires_at > now()));
  IF blocked IS NOT NULL THEN
    RAISE EXCEPTION 'VARIANT_IN_USE: %', blocked;
  END IF;
  UPDATE public.product_variants SET is_active=false WHERE product_id=NEW.id AND NOT (sku = ANY(skus)) AND is_active;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.adjust_variant_stock(p_variant uuid, p_location text, p_quantity numeric, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_product uuid; v_unit text; v_sku text; v_loc uuid; v_cur numeric; v_res numeric; v_dam numeric; v_total numeric; v_variants jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only administrators can correct stock'; END IF;
  IF p_quantity IS NULL OR p_quantity < 0 OR p_quantity::text IN ('NaN','Infinity','-Infinity') OR p_quantity <> round(p_quantity,1) OR p_quantity > 10000000 THEN
    RAISE EXCEPTION 'Enter a valid quantity';
  END IF;
  IF COALESCE(btrim(p_note),'') = '' THEN RAISE EXCEPTION 'A reason is required'; END IF;
  SELECT product_id INTO v_product FROM public.product_variants WHERE id = p_variant AND is_active;
  IF v_product IS NULL THEN RAISE EXCEPTION 'Product variant is unavailable'; END IF;
  PERFORM id FROM public.products WHERE id = v_product FOR UPDATE;
  SELECT unit, sku INTO v_unit, v_sku FROM public.product_variants WHERE id = p_variant AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product variant is unavailable'; END IF;
  IF v_unit <> 'metre' AND p_quantity <> trunc(p_quantity) THEN RAISE EXCEPTION 'Piece quantities must be whole numbers'; END IF;
  SELECT id INTO v_loc FROM public.locations WHERE code = p_location AND is_active;
  IF v_loc IS NULL THEN RAISE EXCEPTION 'Choose a valid location'; END IF;
  INSERT INTO public.inventory_levels (variant_id,location_id,on_hand) VALUES (p_variant,v_loc,0) ON CONFLICT (variant_id,location_id) DO NOTHING;
  SELECT on_hand, reserved, damaged INTO v_cur, v_res, v_dam FROM public.inventory_levels WHERE variant_id = p_variant AND location_id = v_loc FOR UPDATE;
  IF p_quantity < v_res + v_dam THEN RAISE EXCEPTION 'Quantity is below reserved and damaged stock'; END IF;
  IF p_quantity = v_cur THEN RETURN; END IF;
  UPDATE public.inventory_levels SET on_hand = p_quantity, updated_at = now() WHERE variant_id = p_variant AND location_id = v_loc;
  INSERT INTO public.inventory_movements (variant_id,location_id,kind,quantity,reference_type,reference_id,note,actor_id)
  VALUES (p_variant, v_loc, 'count', p_quantity - v_cur, 'stock_count', gen_random_uuid()::text, left(btrim(p_note),300), auth.uid());
  SELECT COALESCE(sum(on_hand),0) INTO v_total FROM public.inventory_levels WHERE variant_id = p_variant;
  PERFORM set_config('app.skip_inventory_sync','on',true);
  SELECT variants INTO v_variants FROM public.products WHERE id = v_product;
  IF jsonb_array_length(COALESCE(v_variants,'[]'::jsonb)) = 0 THEN
    UPDATE public.products SET stock = round(v_total)::int, stock_exact = v_total WHERE id = v_product;
  ELSE
    UPDATE public.products SET variants = (
      SELECT jsonb_agg(CASE WHEN e->>'sku' = v_sku THEN jsonb_set(e,'{stock}',to_jsonb(trim_scale(v_total))) ELSE e END ORDER BY o)
      FROM jsonb_array_elements(v_variants) WITH ORDINALITY t(e,o)) WHERE id = v_product;
  END IF;
  PERFORM set_config('app.skip_inventory_sync','off',true);
  INSERT INTO public.admin_audit_log(actor_id,actor_label,action,entity,entity_id,summary,details)
  VALUES (auth.uid(), COALESCE(auth.jwt()->>'email','admin'), 'inventory.count', 'product', v_product::text, 'Corrected stock at one location',
          jsonb_build_object('variant',p_variant,'sku',v_sku,'location',p_location,'from',v_cur,'to',p_quantity,'reason',left(btrim(p_note),300)));
END $$;
REVOKE ALL ON FUNCTION public.adjust_variant_stock(uuid,text,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_variant_stock(uuid,text,numeric,text) TO authenticated;