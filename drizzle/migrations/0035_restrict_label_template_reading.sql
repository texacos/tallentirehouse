DROP POLICY "Signed-in read label designs" ON public.label_templates;

CREATE POLICY "Signed-in read label designs"
ON public.label_templates
FOR SELECT
TO authenticated
USING (
  (SELECT private.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (SELECT private.has_role((SELECT auth.uid()), 'owner'::public.app_role))
  OR (
    (SELECT private.has_role((SELECT auth.uid()), 'manager'::public.app_role))
    AND EXISTS (
      SELECT 1
      FROM public.staff_profiles
      WHERE staff_profiles.user_id = (SELECT auth.uid())
        AND staff_profiles.is_active = true
    )
  )
);