CREATE TABLE public.variant_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  category_slugs text[] NOT NULL DEFAULT '{}',
  rows jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(rows) = 'array'),
  sku_attributes text[] NOT NULL DEFAULT '{size}',
  inherit_image boolean NOT NULL DEFAULT true,
  is_archived boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX variant_templates_categories_idx ON public.variant_templates USING gin (category_slugs);
GRANT SELECT, INSERT, UPDATE ON public.variant_templates TO authenticated;
GRANT ALL ON public.variant_templates TO service_role;
ALTER TABLE public.variant_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read variant templates" ON public.variant_templates FOR SELECT TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins add variant templates" ON public.variant_templates FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins change variant templates" ON public.variant_templates FOR UPDATE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE TRIGGER variant_templates_updated_at BEFORE UPDATE ON public.variant_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.variant_abbreviations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('size','colour','material')),
  value text NOT NULL CHECK (char_length(btrim(value)) BETWEEN 1 AND 80),
  code text NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9./]{0,19}$'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX variant_abbreviations_value_idx ON public.variant_abbreviations (kind, lower(btrim(value)));
GRANT SELECT, INSERT, UPDATE ON public.variant_abbreviations TO authenticated;
GRANT ALL ON public.variant_abbreviations TO service_role;
ALTER TABLE public.variant_abbreviations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read variant abbreviations" ON public.variant_abbreviations FOR SELECT TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins add variant abbreviations" ON public.variant_abbreviations FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins change variant abbreviations" ON public.variant_abbreviations FOR UPDATE TO authenticated
  USING ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE TRIGGER variant_abbreviations_updated_at BEFORE UPDATE ON public.variant_abbreviations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.admin_preferences ADD COLUMN variant_columns text[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.till_catalog(p_shop uuid, p_search text DEFAULT ''::text, p_categories text[] DEFAULT ARRAY[]::text[], p_page integer DEFAULT 0, p_ids uuid[] DEFAULT NULL::uuid[], p_include_unstocked boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH base AS (
    SELECT v.id, v.product_id, v.sku, v.barcode, v.size, v.colour, v.image,
           v.unit, v.price_usd, v.is_default, v.sort_order, p.sku AS product_sku,
           p.name, p.categories, p.images, p.price, p.sale_price,
           p.barcode AS product_barcode
    FROM public.product_variants v
    JOIN public.products p ON p.id = v.product_id
    WHERE v.is_active
      AND p.status = 'published'
      AND (p_ids IS NULL OR v.id = ANY(p_ids))
      AND (COALESCE(cardinality(p_categories), 0) = 0 OR p.categories && p_categories)
      AND (
        p_search = ''
        OR p.name ILIKE '%' || p_search || '%'
        OR v.sku ILIKE '%' || p_search || '%'
        OR v.barcode ILIKE '%' || p_search || '%'
      )
  ),
  stock AS (
    SELECT b.id AS variant_id,
      COALESCE(sum(i.on_hand - i.reserved - i.damaged) FILTER (WHERE i.location_id = p_shop), 0) AS shop_physical,
      COALESCE(sum(i.on_hand - i.reserved - i.damaged) FILTER (WHERE i.location_id <> p_shop), 0) AS studio_physical
    FROM base b
    LEFT JOIN public.inventory_levels i ON i.variant_id = b.id
    GROUP BY b.id
  ),
  holds AS (
    SELECT b.id AS variant_id,
      COALESCE(sum(h.quantity) FILTER (WHERE h.location_id = p_shop), 0) AS shop_held,
      COALESCE(sum(h.quantity) FILTER (WHERE h.location_id <> p_shop), 0) AS studio_held
    FROM base b
    LEFT JOIN public.stock_holds h ON h.variant_id = b.id AND h.expires_at > now()
    GROUP BY b.id
  ),
  available AS (
    SELECT b.*, s.shop_physical, s.studio_physical,
      GREATEST(s.shop_physical - h.shop_held, 0) AS shop,
      GREATEST(s.studio_physical - h.studio_held, 0) AS studio
    FROM base b
    JOIN stock s ON s.variant_id = b.id
    JOIN holds h ON h.variant_id = b.id
  ),
  filtered AS (
    SELECT * FROM available
    WHERE p_ids IS NOT NULL OR p_include_unstocked OR shop_physical > 0
  ),
  paged AS (
    SELECT * FROM filtered
    ORDER BY product_sku, sort_order, sku
    LIMIT CASE WHEN p_ids IS NULL THEN 60 ELSE 200 END
    OFFSET CASE WHEN p_ids IS NULL THEN GREATEST(p_page, 0) * 60 ELSE 0 END
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id,
        'productId', product_id,
        'name', name,
        'sku', sku,
        'barcode', COALESCE(NULLIF(barcode, ''), NULLIF(product_barcode, '')),
        'size', size,
        'colour', colour,
        'image', COALESCE(NULLIF(image, ''), NULLIF(images[1], '')),
        'categories', categories,
        'unit', unit,
        'usd', CASE WHEN is_default THEN COALESCE(sale_price, price_usd, price) ELSE COALESCE(price_usd, price) END,
        'shop', shop,
        'studio', studio
      ) ORDER BY product_sku, sort_order, sku)
      FROM paged
    ), '[]'::jsonb)
  );
$function$;
