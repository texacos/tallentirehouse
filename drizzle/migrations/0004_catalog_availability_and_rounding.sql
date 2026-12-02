CREATE OR REPLACE FUNCTION public.catalog_availability()
RETURNS TABLE (product_id uuid, sku text, is_default boolean, available numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT v.product_id, v.sku, v.is_default,
         GREATEST(COALESCE(sum(i.on_hand - i.reserved) FILTER (WHERE l.stock_counts_online AND l.is_active), 0), 0)
  FROM public.product_variants v
  JOIN public.products p ON p.id = v.product_id
  LEFT JOIN public.inventory_levels i ON i.variant_id = v.id
  LEFT JOIN public.locations l ON l.id = i.location_id
  WHERE v.is_active
    AND (p.status = 'published' OR (p.status = 'scheduled' AND p.published_at IS NOT NULL AND p.published_at <= now())
         OR (select private.has_role((select auth.uid()), 'admin')))
  GROUP BY v.product_id, v.sku, v.is_default
$$;
REVOKE EXECUTE ON FUNCTION public.catalog_availability() FROM public;
GRANT EXECUTE ON FUNCTION public.catalog_availability() TO anon, authenticated, service_role;

CREATE TABLE public.currency_rounding (
  currency text PRIMARY KEY CHECK (currency ~ '^[A-Z]{3}$'),
  increment numeric(12,2) NOT NULL CHECK (increment > 0),
  mode text NOT NULL DEFAULT 'nearest' CHECK (mode IN ('nearest','up','down')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.currency_rounding TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.currency_rounding TO authenticated;
GRANT ALL ON public.currency_rounding TO service_role;
ALTER TABLE public.currency_rounding ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads rounding" ON public.currency_rounding FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins insert rounding" ON public.currency_rounding FOR INSERT TO authenticated WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update rounding" ON public.currency_rounding FOR UPDATE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete rounding" ON public.currency_rounding FOR DELETE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER currency_rounding_updated_at BEFORE UPDATE ON public.currency_rounding FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
INSERT INTO public.currency_rounding (currency, increment) VALUES ('LKR',50),('EUR',1),('USD',0.5);