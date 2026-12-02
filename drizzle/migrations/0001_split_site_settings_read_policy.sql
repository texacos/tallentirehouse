DROP POLICY IF EXISTS "Public display settings are readable" ON public.site_settings;
CREATE POLICY "Public display settings are readable"
ON public.site_settings FOR SELECT TO anon
USING (key IN ('hide_out_of_stock', 'product_shipping_note', 'hero_slider'));
CREATE POLICY "Signed-in read display settings, admins read all"
ON public.site_settings FOR SELECT TO authenticated
USING (
  key IN ('hide_out_of_stock', 'product_shipping_note', 'hero_slider')
  OR (select private.has_role((select auth.uid()), 'admin'::public.app_role))
);