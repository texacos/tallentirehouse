CREATE OR REPLACE FUNCTION public.categories_check_depth() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE up int := 0; down int := 0; cur uuid := NEW.parent_id;
BEGIN
  WHILE cur IS NOT NULL LOOP
    IF cur = NEW.id THEN RAISE EXCEPTION 'A category cannot be placed inside itself'; END IF;
    up := up + 1;
    SELECT parent_id INTO cur FROM public.categories WHERE id = cur;
  END LOOP;
  IF EXISTS (SELECT 1 FROM public.categories c WHERE c.parent_id = NEW.id) THEN
    down := 1;
    IF EXISTS (SELECT 1 FROM public.categories c JOIN public.categories g ON g.parent_id = c.id WHERE c.parent_id = NEW.id) THEN down := 2; END IF;
  END IF;
  IF up + down > 2 THEN RAISE EXCEPTION 'Categories can be nested at most three levels deep'; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.categories_check_depth() FROM public, anon, authenticated;
CREATE TRIGGER categories_check_depth BEFORE INSERT OR UPDATE OF parent_id ON public.categories
FOR EACH ROW EXECUTE FUNCTION public.categories_check_depth();