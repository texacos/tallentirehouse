CREATE TABLE public.receipt_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Receipt',
  is_active boolean NOT NULL DEFAULT true,
  paper_width_mm integer NOT NULL DEFAULT 80,
  logo_path text NOT NULL DEFAULT '',
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.receipt_templates TO authenticated;
GRANT ALL ON public.receipt_templates TO service_role;
ALTER TABLE public.receipt_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in read receipt designs" ON public.receipt_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins insert receipt designs" ON public.receipt_templates FOR INSERT TO authenticated WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update receipt designs" ON public.receipt_templates FOR UPDATE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete receipt designs" ON public.receipt_templates FOR DELETE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER receipt_templates_updated BEFORE UPDATE ON public.receipt_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
INSERT INTO public.receipt_templates (name) VALUES ('Shop receipt');

CREATE TABLE public.label_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  width_mm numeric NOT NULL DEFAULT 50,
  height_mm numeric NOT NULL DEFAULT 20,
  is_default boolean NOT NULL DEFAULT false,
  offset_x_mm numeric NOT NULL DEFAULT 0,
  offset_y_mm numeric NOT NULL DEFAULT 0,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.label_templates TO authenticated;
GRANT ALL ON public.label_templates TO service_role;
ALTER TABLE public.label_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in read label designs" ON public.label_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins insert label designs" ON public.label_templates FOR INSERT TO authenticated WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update label designs" ON public.label_templates FOR UPDATE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete label designs" ON public.label_templates FOR DELETE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER label_templates_updated BEFORE UPDATE ON public.label_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
INSERT INTO public.label_templates (name, width_mm, height_mm, is_default) VALUES ('Small 50×20', 50, 20, true);

CREATE TABLE public.label_print_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid REFERENCES public.label_templates(id) ON DELETE SET NULL,
  printed_by uuid,
  printed_at timestamptz NOT NULL DEFAULT now(),
  items jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX label_print_jobs_template_idx ON public.label_print_jobs (template_id);
GRANT SELECT ON public.label_print_jobs TO authenticated;
GRANT ALL ON public.label_print_jobs TO service_role;
ALTER TABLE public.label_print_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read label print jobs" ON public.label_print_jobs FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.product_import_batches (
  id uuid PRIMARY KEY,
  imported_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.product_import_batches TO authenticated;
GRANT ALL ON public.product_import_batches TO service_role;
ALTER TABLE public.product_import_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read import batches" ON public.product_import_batches FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins record import batches" ON public.product_import_batches FOR INSERT TO authenticated WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));

ALTER TABLE public.products ADD COLUMN import_batch_id uuid;
CREATE INDEX products_import_batch_idx ON public.products (import_batch_id);
ALTER TABLE public.product_variants ADD COLUMN label_printed_at timestamptz;