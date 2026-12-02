CREATE OR REPLACE FUNCTION private.default_product_storage(_categories text[]) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
WITH RECURSIVE ancestry AS (
 SELECT id, slug, parent_id FROM public.categories WHERE slug = ANY(_categories)
 UNION
 SELECT c.id,c.slug,c.parent_id FROM public.categories c JOIN ancestry a ON c.id=a.parent_id
)
SELECT CASE WHEN EXISTS(SELECT 1 FROM ancestry WHERE slug='fabric-by-the-metre') THEN 'STUDIO' ELSE 'SHOP' END;
$$;
REVOKE ALL ON FUNCTION private.default_product_storage(text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.default_product_storage(text[]) TO service_role;

CREATE OR REPLACE FUNCTION private.set_product_storage() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.location='Studio, Mihirpenna' THEN NEW.location:='STUDIO'; END IF;
 IF NEW.location='Shop, Galle Fort' THEN NEW.location:='SHOP'; END IF;
 IF COALESCE(trim(NEW.location),'')='' THEN
   NEW.location:=private.default_product_storage(NEW.categories);
 ELSIF TG_OP='UPDATE' THEN
   IF NEW.categories IS DISTINCT FROM OLD.categories AND NEW.location IS NOT DISTINCT FROM OLD.location AND OLD.location=private.default_product_storage(OLD.categories) THEN
     NEW.location:=private.default_product_storage(NEW.categories);
   END IF;
 END IF;
 IF NEW.location NOT IN ('STUDIO','SHOP') THEN RAISE EXCEPTION 'Choose Studio, Mihirpenna or Shop, Galle Fort'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.set_product_storage() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER products_storage_default BEFORE INSERT OR UPDATE OF location,categories ON public.products FOR EACH ROW EXECUTE FUNCTION private.set_product_storage();

CREATE OR REPLACE FUNCTION private.relocate_product_storage() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE loc uuid; r record;
BEGIN
 IF OLD.location IS NOT DISTINCT FROM NEW.location THEN RETURN NEW; END IF;
 SELECT id INTO STRICT loc FROM public.locations WHERE code=NEW.location;
 FOR r IN SELECT il.* FROM public.inventory_levels il JOIN public.product_variants pv ON pv.id=il.variant_id WHERE pv.product_id=NEW.id AND pv.is_active AND il.location_id<>loc ORDER BY il.variant_id,il.location_id FOR UPDATE OF il LOOP
   IF r.reserved<>0 THEN RAISE EXCEPTION 'This product has reserved stock; release reservations before changing storage location'; END IF;
   IF r.on_hand=0 AND r.damaged=0 THEN CONTINUE; END IF;
   INSERT INTO public.inventory_levels(variant_id,location_id,on_hand,damaged) VALUES(r.variant_id,loc,r.on_hand,r.damaged)
   ON CONFLICT(variant_id,location_id) DO UPDATE SET on_hand=public.inventory_levels.on_hand+EXCLUDED.on_hand,damaged=public.inventory_levels.damaged+EXCLUDED.damaged,updated_at=now();
   UPDATE public.inventory_levels SET on_hand=0,damaged=0,updated_at=now() WHERE variant_id=r.variant_id AND location_id=r.location_id;
   INSERT INTO public.inventory_movements(variant_id,location_id,kind,quantity,reference_type,reference_id,note,actor_id) VALUES
   (r.variant_id,r.location_id,'transfer_out',-r.on_hand,'product',NEW.id::text,'Product storage changed',auth.uid()),
   (r.variant_id,loc,'transfer_in',r.on_hand,'product',NEW.id::text,'Product storage changed',auth.uid());
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.relocate_product_storage() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER products_relocate_storage AFTER UPDATE OF location,categories ON public.products FOR EACH ROW EXECUTE FUNCTION private.relocate_product_storage();

-- Keep the existing inventory synchronizer intact except for its target location.
DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('private.sync_product_inventory()'::regprocedure) INTO definition;
 definition:=replace(definition,'WHERE code = CASE WHEN unit_kind = ''metre'' THEN ''STUDIO'' ELSE ''SHOP'' END;', 'WHERE code = NEW.location;');
 IF position('WHERE code = NEW.location;' IN definition)=0 THEN RAISE EXCEPTION 'Inventory synchronizer target was not found'; END IF;
 EXECUTE definition;
END $$;
UPDATE public.products SET location=private.default_product_storage(categories) WHERE COALESCE(trim(location),'')='';
ALTER TABLE public.products ADD CONSTRAINT products_storage_location_check CHECK(location IN ('STUDIO','SHOP'));
COMMENT ON COLUMN public.products.location IS 'Canonical storage location code; validated and defaulted by category ancestry. Storage changes relocate unreserved active variant inventory.';