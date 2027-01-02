CREATE OR REPLACE FUNCTION private.keep_variant_stock_authoritative() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE physical numeric;
BEGIN
  IF current_setting('app.skip_inventory_sync', true) = 'on' THEN RETURN NEW; END IF;
  IF NEW.variants IS NULL OR jsonb_typeof(NEW.variants) <> 'array' OR jsonb_array_length(NEW.variants) = 0 THEN
    IF EXISTS (SELECT 1 FROM public.product_variants WHERE product_id=NEW.id AND is_default AND is_active) THEN
      SELECT COALESCE(sum(l.on_hand),0) INTO physical FROM public.inventory_levels l JOIN public.product_variants pv ON pv.id=l.variant_id WHERE pv.product_id=NEW.id AND pv.is_default AND pv.is_active;
      NEW.stock := round(physical)::integer; NEW.stock_exact := physical;
    END IF;
    RETURN NEW;
  END IF;
  NEW.variants := (SELECT jsonb_agg(CASE WHEN pv.id IS NULL THEN e ELSE jsonb_set(e,'{stock}',to_jsonb(trim_scale(COALESCE((SELECT sum(l.on_hand) FROM public.inventory_levels l WHERE l.variant_id=pv.id),0)))) END ORDER BY o) FROM jsonb_array_elements(NEW.variants) WITH ORDINALITY t(e,o) LEFT JOIN public.product_variants pv ON pv.product_id=NEW.id AND pv.sku=e->>'sku' AND NOT pv.is_default);
  RETURN NEW;
END $function$;