ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS label_reprint_needed boolean NOT NULL DEFAULT false;

CREATE TABLE public.variant_barcode_aliases (
  code text PRIMARY KEY,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  retired_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX variant_barcode_aliases_variant_idx ON public.variant_barcode_aliases (variant_id);
GRANT SELECT ON public.variant_barcode_aliases TO authenticated;
GRANT ALL ON public.variant_barcode_aliases TO service_role;
ALTER TABLE public.variant_barcode_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can read barcode aliases" ON public.variant_barcode_aliases
  FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION private.variant_barcode_from_sku()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE prev record;
BEGIN
  NEW.barcode := NEW.sku;
  IF TG_OP = 'UPDATE' AND OLD.sku IS DISTINCT FROM NEW.sku AND COALESCE(OLD.sku,'') <> '' THEN
    INSERT INTO public.variant_barcode_aliases (code, variant_id) VALUES (OLD.sku, NEW.id)
      ON CONFLICT (code) DO UPDATE SET variant_id = EXCLUDED.variant_id, retired_at = now();
    NEW.label_reprint_needed := true;
  END IF;
  -- An active code always wins over an alias with the same text.
  DELETE FROM public.variant_barcode_aliases WHERE code = NEW.sku AND variant_id <> NEW.id;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION private.variant_barcode_replacement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE prev record;
BEGIN
  -- A new SKU for an existing item creates a new row and deactivates the old one; keep the old code scannable.
  FOR prev IN
    SELECT id, sku FROM public.product_variants
     WHERE product_id = NEW.product_id AND id <> NEW.id AND NOT is_active
       AND size = NEW.size AND colour = NEW.colour AND sku <> NEW.sku
  LOOP
    INSERT INTO public.variant_barcode_aliases (code, variant_id) VALUES (prev.sku, NEW.id)
      ON CONFLICT (code) DO UPDATE SET variant_id = EXCLUDED.variant_id, retired_at = now();
    UPDATE public.variant_barcode_aliases SET variant_id = NEW.id WHERE variant_id = prev.id;
    UPDATE public.product_variants SET label_reprint_needed = true WHERE id = NEW.id AND NOT label_reprint_needed;
  END LOOP;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION private.variant_barcode_on_deactivate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE repl uuid;
BEGIN
  SELECT id INTO repl FROM public.product_variants
   WHERE product_id = NEW.product_id AND is_active AND id <> NEW.id
     AND size = NEW.size AND colour = NEW.colour
   ORDER BY created_at DESC LIMIT 1;
  IF repl IS NOT NULL THEN
    INSERT INTO public.variant_barcode_aliases (code, variant_id) VALUES (NEW.sku, repl)
      ON CONFLICT (code) DO UPDATE SET variant_id = EXCLUDED.variant_id, retired_at = now();
    UPDATE public.variant_barcode_aliases SET variant_id = repl WHERE variant_id = NEW.id;
    UPDATE public.product_variants SET label_reprint_needed = true WHERE id = repl AND NOT label_reprint_needed;
  END IF;
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION private.variant_barcode_from_sku() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION private.variant_barcode_replacement() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION private.variant_barcode_on_deactivate() FROM public, anon, authenticated;

UPDATE public.product_variants SET barcode = sku WHERE barcode IS DISTINCT FROM sku;

CREATE TRIGGER product_variants_barcode_from_sku
  BEFORE INSERT OR UPDATE OF sku, barcode ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION private.variant_barcode_from_sku();
CREATE TRIGGER product_variants_barcode_replacement
  AFTER INSERT ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION private.variant_barcode_replacement();
CREATE TRIGGER product_variants_barcode_on_deactivate
  AFTER UPDATE OF is_active ON public.product_variants
  FOR EACH ROW WHEN (OLD.is_active AND NOT NEW.is_active)
  EXECUTE FUNCTION private.variant_barcode_on_deactivate();

COMMENT ON COLUMN public.products.barcode IS 'DEPRECATED: barcodes live on product_variants and always equal the variant SKU';