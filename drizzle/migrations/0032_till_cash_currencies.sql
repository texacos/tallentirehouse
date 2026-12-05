CREATE TABLE public.till_currencies (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  name text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  is_builtin boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.till_currencies TO authenticated;
GRANT ALL ON public.till_currencies TO service_role;
ALTER TABLE public.till_currencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read till currencies" ON public.till_currencies FOR SELECT TO authenticated USING (true);
CREATE TRIGGER till_currencies_updated_at BEFORE UPDATE ON public.till_currencies FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
INSERT INTO public.till_currencies(code, name, is_active, is_builtin, sort_order) VALUES
  ('LKR','Sri Lankan rupee',true,true,1),('USD','US dollar',true,true,2),('EUR','Euro',true,true,3)
ON CONFLICT (code) DO NOTHING;