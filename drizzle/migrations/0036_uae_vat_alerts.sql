CREATE TABLE public.uae_vat_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sent_at timestamptz NOT NULL DEFAULT now(),
  total_usd numeric NOT NULL,
  threshold_usd numeric NOT NULL
);
GRANT ALL ON public.uae_vat_alerts TO service_role;
ALTER TABLE public.uae_vat_alerts ENABLE ROW LEVEL SECURITY;