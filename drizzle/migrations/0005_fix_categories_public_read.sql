DROP POLICY "Anyone reads active categories" ON public.categories;
CREATE POLICY "Visitors read active categories" ON public.categories FOR SELECT TO anon USING (is_active);
CREATE POLICY "Signed-in read categories" ON public.categories FOR SELECT TO authenticated
  USING (is_active OR (select private.has_role((select auth.uid()), 'admin')));