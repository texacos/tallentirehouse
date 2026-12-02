DROP POLICY IF EXISTS "Country rules readable by everyone" ON public.shipping_country_rules;
DROP POLICY IF EXISTS "Rate groups readable by everyone" ON public.shipping_rate_groups;
DROP POLICY IF EXISTS "Rate tiers readable by everyone" ON public.shipping_rate_tiers;
DROP POLICY IF EXISTS "Surcharges readable by everyone" ON public.shipping_surcharges;

DROP POLICY IF EXISTS "Settings viewable by everyone" ON public.site_settings;
CREATE POLICY "Public display settings are readable"
ON public.site_settings FOR SELECT TO anon, authenticated
USING (
  key IN ('hide_out_of_stock', 'product_shipping_note', 'hero_slider')
  OR (select private.has_role((select auth.uid()), 'admin'::public.app_role))
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS access_token text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');