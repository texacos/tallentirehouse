CREATE OR REPLACE FUNCTION private.reject_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.product_variants WHERE id = OLD.variant_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'This record is append-only';
END $$;
REVOKE EXECUTE ON FUNCTION private.reject_change() FROM public, anon, authenticated;