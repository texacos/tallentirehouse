ALTER POLICY "Signed-in read receipt designs"
ON public.receipt_templates
TO authenticated
USING (
  (select private.has_role((select auth.uid()), 'admin'))
  OR (
    (
      (select private.has_role((select auth.uid()), 'owner'))
      OR (select private.has_role((select auth.uid()), 'manager'))
      OR (select private.has_role((select auth.uid()), 'assistant'))
    )
    AND EXISTS (
      SELECT 1 FROM public.staff_profiles
      WHERE user_id = (select auth.uid()) AND is_active = true
    )
  )
);
COMMENT ON POLICY "Signed-in read receipt designs" ON public.receipt_templates IS 'Receipt designs are shared by administrators and active till staff, not ordinary signed-in customer accounts.';