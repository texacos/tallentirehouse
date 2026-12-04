CREATE OR REPLACE FUNCTION private.variant_barcode_from_sku()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE prev record;
BEGIN
  NEW.barcode := NEW.sku;
  -- A throwaway code written during a SKU rename is not a real barcode: never keep it as an old code.
  IF TG_OP = 'UPDATE'
     AND OLD.sku IS DISTINCT FROM NEW.sku
     AND COALESCE(OLD.sku,'') <> ''
     AND left(OLD.sku, 10) <> '__RENAME__'
  THEN
    INSERT INTO public.variant_barcode_aliases (code, variant_id) VALUES (OLD.sku, NEW.id)
      ON CONFLICT (code) DO UPDATE SET variant_id = EXCLUDED.variant_id, retired_at = now();
    NEW.label_reprint_needed := true;
  END IF;
  -- An active code always wins over an alias with the same text.
  DELETE FROM public.variant_barcode_aliases WHERE code = NEW.sku AND variant_id <> NEW.id;
  -- A code an item currently uses is never an "old code" of that same item.
  DELETE FROM public.variant_barcode_aliases WHERE code = NEW.sku AND variant_id = NEW.id;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION private.variant_barcode_from_sku() FROM public, anon, authenticated;

DELETE FROM public.variant_barcode_aliases a
 WHERE a.code = (SELECT v.sku FROM public.product_variants v WHERE v.id = a.variant_id);