CREATE OR REPLACE FUNCTION public.catalog_availability()
 RETURNS TABLE(product_id uuid, sku text, is_default boolean, available numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH a AS (SELECT (select private.has_role((select auth.uid()), 'admin')) AS is_admin)
  SELECT v.product_id, v.sku, v.is_default,
         GREATEST(COALESCE(sum(i.on_hand - i.reserved - CASE WHEN a.is_admin THEN 0 ELSE public.held_stock(i.variant_id, i.location_id) END)
           FILTER (WHERE l.stock_counts_online AND l.is_active), 0), 0)
  FROM a, public.product_variants v
  JOIN public.products p ON p.id = v.product_id
  LEFT JOIN public.inventory_levels i ON i.variant_id = v.id
  LEFT JOIN public.locations l ON l.id = i.location_id
  WHERE v.is_active
    AND (p.status = 'published' OR (p.status = 'scheduled' AND p.published_at IS NOT NULL AND p.published_at <= now()) OR a.is_admin)
  GROUP BY v.product_id, v.sku, v.is_default
$function$;