ALTER TABLE public.products ADD COLUMN sell_online boolean NOT NULL DEFAULT true;
DROP POLICY "Live products are viewable by everyone" ON public.products;
CREATE POLICY "Live products are viewable by everyone" ON public.products FOR SELECT TO anon, authenticated
USING (sell_online AND ((status = 'published') OR (status = 'scheduled' AND published_at IS NOT NULL AND published_at <= now())));