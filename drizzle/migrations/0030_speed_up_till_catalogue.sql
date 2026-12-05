CREATE OR REPLACE FUNCTION public.till_catalog(
  p_shop uuid,
  p_search text DEFAULT '',
  p_categories text[] DEFAULT ARRAY[]::text[],
  p_page integer DEFAULT 0,
  p_ids uuid[] DEFAULT NULL,
  p_include_unstocked boolean DEFAULT false
) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH base AS (
    SELECT v.id, v.product_id, v.sku, v.barcode, v.size, v.colour, v.image,
           v.unit, v.price_usd, v.is_default,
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
    ORDER BY sku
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
      ) ORDER BY sku)
      FROM paged
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.till_catalog(uuid, text, text[], integer, uuid[], boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.till_catalog(uuid, text, text[], integer, uuid[], boolean) TO service_role;

CREATE INDEX IF NOT EXISTS product_variants_sku_trgm_idx
  ON public.product_variants USING gin (sku extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS product_variants_barcode_trgm_idx
  ON public.product_variants USING gin (barcode extensions.gin_trgm_ops) WHERE barcode <> '';