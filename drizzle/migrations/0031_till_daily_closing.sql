CREATE TABLE public.till_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  register_id uuid NOT NULL REFERENCES public.registers(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  opened_by uuid NOT NULL,
  opened_by_name text NOT NULL DEFAULT '',
  opening_float jsonb NOT NULL DEFAULT '{}'::jsonb,
  closed_at timestamptz,
  closed_by uuid,
  closed_by_name text NOT NULL DEFAULT '',
  counted_cash jsonb NOT NULL DEFAULT '{}'::jsonb,
  card_terminal_total numeric,
  expected jsonb NOT NULL DEFAULT '{}'::jsonb,
  differences jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  note text NOT NULL DEFAULT '',
  approver_user_id uuid,
  approver_name text NOT NULL DEFAULT '',
  float_kept jsonb NOT NULL DEFAULT '{}'::jsonb,
  cash_banked jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.till_days TO authenticated;
GRANT ALL ON public.till_days TO service_role;
ALTER TABLE public.till_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read till days" ON public.till_days FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE UNIQUE INDEX till_days_one_open ON public.till_days(register_id) WHERE status = 'open';
CREATE INDEX till_days_register_opened ON public.till_days(register_id, opened_at DESC);
CREATE TRIGGER till_days_updated_at BEFORE UPDATE ON public.till_days FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.till_sales ADD COLUMN till_day_id uuid REFERENCES public.till_days(id);
ALTER TABLE public.till_refunds ADD COLUMN till_day_id uuid REFERENCES public.till_days(id);
ALTER TABLE public.till_voucher_sales ADD COLUMN till_day_id uuid REFERENCES public.till_days(id);
CREATE INDEX till_sales_day ON public.till_sales(till_day_id);
CREATE INDEX till_refunds_day ON public.till_refunds(till_day_id);
CREATE INDEX till_voucher_sales_day ON public.till_voucher_sales(till_day_id);

CREATE OR REPLACE FUNCTION private.attach_till_day() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d uuid;
BEGIN
  SELECT id INTO d FROM public.till_days WHERE register_id = NEW.register_id AND status = 'open' FOR SHARE;
  IF d IS NULL THEN RAISE EXCEPTION 'TILL_DAY_CLOSED: open the till day first'; END IF;
  NEW.till_day_id := d;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.attach_till_day() FROM public, anon, authenticated;
CREATE TRIGGER till_sales_day BEFORE INSERT ON public.till_sales FOR EACH ROW EXECUTE FUNCTION private.attach_till_day();
CREATE TRIGGER till_refunds_day BEFORE INSERT ON public.till_refunds FOR EACH ROW EXECUTE FUNCTION private.attach_till_day();
CREATE TRIGGER till_voucher_sales_day BEFORE INSERT ON public.till_voucher_sales FOR EACH ROW EXECUTE FUNCTION private.attach_till_day();