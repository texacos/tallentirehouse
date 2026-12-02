ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'owner';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'manager';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'accountant';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'assistant';

-- Categories
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  label text NOT NULL,
  parent_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  image_url text,
  unit text NOT NULL DEFAULT 'piece' CHECK (unit IN ('piece','metre','unique')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX categories_parent_idx ON public.categories (parent_id, sort_order);
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads active categories" ON public.categories FOR SELECT TO anon, authenticated
  USING (is_active OR (select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins insert categories" ON public.categories FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update categories" ON public.categories FOR UPDATE TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete categories" ON public.categories FOR DELETE TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER categories_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.categories (slug,label,sort_order) VALUES
 ('group-clothing','Clothing',1),('group-home','Home',2),('group-bags-travel','Bags & Travel',3),('group-one-of-a-kind','One of a Kind',4);
INSERT INTO public.categories (slug,label,parent_id,sort_order,unit)
SELECT v.slug,v.label,(SELECT id FROM public.categories WHERE slug=v.parent),v.ord,v.unit FROM (VALUES
 ('women','Women','group-clothing',1,'piece'),('men','Men','group-clothing',2,'piece'),
 ('shawls-scarves','Shawls & Scarves','group-clothing',3,'piece'),('bespoke','Bespoke','group-clothing',4,'piece'),
 ('fabric-by-the-metre','Fabric by the Metre','group-home',1,'metre'),('cushions','Cushions','group-home',2,'piece'),
 ('quilts-throws-bedspreads','Quilts, Throws & Bedspreads','group-home',3,'piece'),('lighting','Lighting','group-home',4,'piece'),
 ('ceramics-tableware','Ceramics & Tableware','group-home',5,'piece'),
 ('bags','Bags','group-bags-travel',1,'piece'),('purses-small-accessories','Purses & Small Accessories','group-bags-travel',2,'piece'),
 ('vintage-pieces','Vintage Pieces','group-one-of-a-kind',1,'unique'),('contemporary-pieces','Contemporary Pieces','group-one-of-a-kind',2,'unique')
) AS v(slug,label,parent,ord,unit);

-- Locations & registers
CREATE TABLE public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  sells_in_person boolean NOT NULL DEFAULT false,
  fulfils_online boolean NOT NULL DEFAULT false,
  stock_counts_online boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.locations TO authenticated;
GRANT ALL ON public.locations TO service_role;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read locations" ON public.locations FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins insert locations" ON public.locations FOR INSERT TO authenticated WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update locations" ON public.locations FOR UPDATE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER locations_updated_at BEFORE UPDATE ON public.locations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
INSERT INTO public.locations (code,name,address,sells_in_person,fulfils_online) VALUES
 ('SHOP','The Shop','Galle Fort, Sri Lanka',true,false),
 ('STUDIO','The Studio','Mihiripenna, Sri Lanka',false,true);

CREATE TABLE public.registers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX registers_location_idx ON public.registers (location_id);
GRANT SELECT, INSERT, UPDATE ON public.registers TO authenticated;
GRANT ALL ON public.registers TO service_role;
ALTER TABLE public.registers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read registers" ON public.registers FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins insert registers" ON public.registers FOR INSERT TO authenticated WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update registers" ON public.registers FOR UPDATE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER registers_updated_at BEFORE UPDATE ON public.registers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
INSERT INTO public.registers (location_id,code,name) SELECT id,'SHOP-1','Shop till' FROM public.locations WHERE code='SHOP';

-- Variants
CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text NOT NULL UNIQUE,
  is_default boolean NOT NULL DEFAULT false,
  size text NOT NULL DEFAULT '',
  colour text NOT NULL DEFAULT '',
  material text NOT NULL DEFAULT '',
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  barcode text NOT NULL DEFAULT '',
  price_usd numeric(14,2) NOT NULL,
  weight_kg numeric(10,3) NOT NULL DEFAULT 0,
  image text NOT NULL DEFAULT '',
  unit text NOT NULL DEFAULT 'piece' CHECK (unit IN ('piece','metre','unique')),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_variants_product_idx ON public.product_variants (product_id, sort_order);
CREATE INDEX product_variants_barcode_idx ON public.product_variants (barcode) WHERE barcode <> '';
GRANT SELECT ON public.product_variants TO authenticated;
GRANT ALL ON public.product_variants TO service_role;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read variants" ON public.product_variants FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER product_variants_updated_at BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Inventory
CREATE TABLE public.inventory_levels (
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  on_hand numeric(12,3) NOT NULL DEFAULT 0,
  reserved numeric(12,3) NOT NULL DEFAULT 0,
  damaged numeric(12,3) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (variant_id, location_id)
);
CREATE INDEX inventory_levels_location_idx ON public.inventory_levels (location_id);
GRANT SELECT ON public.inventory_levels TO authenticated;
GRANT ALL ON public.inventory_levels TO service_role;
ALTER TABLE public.inventory_levels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read stock levels" ON public.inventory_levels FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('opening','sale','online_sale','return','transfer_out','transfer_in','adjustment','damage','count','sync')),
  quantity numeric(12,3) NOT NULL,
  reference_type text,
  reference_id text,
  note text NOT NULL DEFAULT '',
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_movements_variant_idx ON public.inventory_movements (variant_id, created_at DESC);
CREATE INDEX inventory_movements_location_idx ON public.inventory_movements (location_id, created_at DESC);
GRANT SELECT ON public.inventory_movements TO authenticated;
GRANT SELECT, INSERT ON public.inventory_movements TO service_role;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read stock history" ON public.inventory_movements FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));

-- Staff
CREATE TABLE public.staff_profiles (
  user_id uuid PRIMARY KEY,
  display_name text NOT NULL,
  home_location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  pin_hash text,
  failed_pin_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX staff_profiles_location_idx ON public.staff_profiles (home_location_id);
GRANT SELECT ON public.staff_profiles TO authenticated;
GRANT ALL ON public.staff_profiles TO service_role;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read own, admins read all" ON public.staff_profiles FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select private.has_role((select auth.uid()), 'admin')));
REVOKE SELECT (pin_hash) ON public.staff_profiles FROM authenticated;

-- Sync from products (until the webshop reads variants directly)
CREATE OR REPLACE FUNCTION private.sync_product_inventory() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  loc uuid; v jsonb; vid uuid; target numeric; cur numeric; i int := 0; unit_kind text; skus text[] := '{}';
BEGIN
  SELECT id INTO loc FROM public.locations
   WHERE code = CASE WHEN 'fabric-by-the-metre' = ANY(NEW.categories) THEN 'STUDIO' ELSE 'SHOP' END;
  unit_kind := CASE WHEN 'fabric-by-the-metre' = ANY(NEW.categories) THEN 'metre'
                    WHEN NEW.categories && ARRAY['vintage-pieces','contemporary-pieces'] THEN 'unique' ELSE 'piece' END;
  IF jsonb_array_length(COALESCE(NEW.variants,'[]'::jsonb)) = 0 THEN
    v := jsonb_build_object('sku',NEW.sku,'price',NEW.price,'stock',NEW.stock,'weight_kg',NEW.weight_kg,'colour',NEW.colour,'default',true);
    NEW.variants := NEW.variants; -- no-op
    PERFORM 1;
    FOR v IN SELECT v LOOP END LOOP;
  END IF;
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
    IF target <> cur THEN
      INSERT INTO public.inventory_levels (variant_id,location_id,on_hand) VALUES (vid,loc,target - cur)
      ON CONFLICT (variant_id,location_id) DO UPDATE SET on_hand = public.inventory_levels.on_hand + EXCLUDED.on_hand, updated_at = now();
      INSERT INTO public.inventory_movements (variant_id,location_id,kind,quantity,reference_type,reference_id,note)
      VALUES (vid,loc, CASE WHEN TG_OP='INSERT' THEN 'opening' ELSE 'sync' END, target - cur,'product',NEW.id::text,'Mirrored from product stock');
    END IF;
  END LOOP;
  UPDATE public.product_variants SET is_active=false WHERE product_id=NEW.id AND NOT (sku = ANY(skus)) AND is_active;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION private.sync_product_inventory() FROM public, anon, authenticated;

CREATE TRIGGER products_sync_inventory AFTER INSERT OR UPDATE OF variants, stock, price, sku, weight_kg, colour, categories
  ON public.products FOR EACH ROW EXECUTE FUNCTION private.sync_product_inventory();

-- Backfill
UPDATE public.products SET stock = stock;

-- Append-only history
CREATE OR REPLACE FUNCTION private.reject_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'This record is append-only'; END $$;
CREATE TRIGGER inventory_movements_append_only BEFORE UPDATE OR DELETE ON public.inventory_movements
  FOR EACH ROW EXECUTE FUNCTION private.reject_change();

COMMENT ON COLUMN public.products.variants IS 'DEPRECATED source of truth: mirrored into product_variants/inventory_levels; webshop still reads it until migration completes';