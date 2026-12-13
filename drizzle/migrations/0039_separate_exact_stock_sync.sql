CREATE OR REPLACE FUNCTION private.sync_product_inventory() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  loc uuid; v jsonb; vid uuid; target numeric; cur numeric; i int := 0; unit_kind text; skus text[] := '{}';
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
  UPDATE public.product_variants SET is_active=false WHERE product_id=NEW.id AND NOT (sku = ANY(skus)) AND is_active;
  RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER products_sync_inventory
AFTER INSERT OR UPDATE OF variants, stock, price, sku, weight_kg, colour, categories
ON public.products FOR EACH ROW EXECUTE FUNCTION private.sync_product_inventory();

CREATE OR REPLACE FUNCTION private.sync_exact_product_stock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  loc uuid; vid uuid; target numeric; cur numeric; unit_kind text;
BEGIN
  IF current_setting('app.skip_inventory_sync', true) = 'on' THEN RETURN NEW; END IF;
  IF jsonb_array_length(COALESCE(NEW.variants,'[]'::jsonb)) <> 0 OR NEW.stock_exact IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.stock_exact IS NOT DISTINCT FROM OLD.stock_exact THEN RETURN NEW; END IF;
  unit_kind := CASE
    WHEN EXISTS (SELECT 1 FROM public.categories c WHERE c.slug = ANY(NEW.categories) AND c.unit = 'metre') THEN 'metre'
    WHEN EXISTS (SELECT 1 FROM public.categories c WHERE c.slug = ANY(NEW.categories) AND c.unit = 'unique') THEN 'unique'
    ELSE 'piece' END;
  SELECT id INTO loc FROM public.locations WHERE code = NEW.location;
  INSERT INTO public.product_variants AS pv (product_id,sku,is_default,size,colour,material,attributes,barcode,price_usd,weight_kg,image,unit,sort_order,is_active)
  VALUES (NEW.id,NEW.sku,true,'',COALESCE(NEW.colour,''),'','{}'::jsonb,COALESCE(NEW.barcode,''),NEW.price,NEW.weight_kg,'',unit_kind,1,true)
  ON CONFLICT (sku) DO UPDATE SET product_id=EXCLUDED.product_id,is_default=true,colour=EXCLUDED.colour,
    barcode=EXCLUDED.barcode,price_usd=EXCLUDED.price_usd,weight_kg=EXCLUDED.weight_kg,unit=EXCLUDED.unit,is_active=true
  RETURNING id INTO vid;
  target := GREATEST(NEW.stock_exact,0);
  SELECT COALESCE(sum(on_hand),0) INTO cur FROM public.inventory_levels WHERE variant_id = vid;
  IF target <> cur THEN
    INSERT INTO public.inventory_levels (variant_id,location_id,on_hand) VALUES (vid,loc,target - cur)
    ON CONFLICT (variant_id,location_id) DO UPDATE SET on_hand = public.inventory_levels.on_hand + EXCLUDED.on_hand, updated_at = now();
    INSERT INTO public.inventory_movements (variant_id,location_id,kind,quantity,reference_type,reference_id,note)
    VALUES (vid,loc,CASE WHEN TG_OP='INSERT' THEN 'opening' ELSE 'sync' END,target-cur,'product',NEW.id::text,'Exact product stock');
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sync_exact_product_stock() FROM PUBLIC,anon,authenticated;

CREATE TRIGGER products_sync_exact_inventory
AFTER INSERT OR UPDATE OF stock_exact ON public.products
FOR EACH ROW EXECUTE FUNCTION private.sync_exact_product_stock();