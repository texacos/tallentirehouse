ALTER TABLE public.customers
  ADD COLUMN first_name text NOT NULL DEFAULT '',
  ADD COLUMN family_name text NOT NULL DEFAULT '',
  ADD COLUMN company_name text NOT NULL DEFAULT '';
COMMENT ON COLUMN public.customers.name IS 'Display name for customer lists and receipts; new customer saves derive it from company_name or first_name and family_name.';