ALTER TABLE public.till_sales ADD COLUMN payments jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.till_sales ADD COLUMN change_currency text;
ALTER TABLE public.till_sales DROP CONSTRAINT IF EXISTS till_sales_payment_method_check;
ALTER TABLE public.till_sales ADD CONSTRAINT till_sales_payment_method_check CHECK (payment_method IN ('cash','card','bank_transfer','split'));
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.post_till_sale(jsonb)'::regprocedure) INTO d;
 d := replace(d, 'payment_reference,customer_name,lines)', 'payment_reference,customer_name,lines,payments,change_currency)');
 d := replace(d, 'COALESCE(p_sale->>''customer_name'',''''), p_sale->''lines'');', 'COALESCE(p_sale->>''customer_name'',''''), p_sale->''lines'', COALESCE(p_sale->''payments'',''[]''::jsonb), NULLIF(p_sale->>''change_currency'',''''));');
 IF position('change_currency' IN d)=0 OR position('''payments''' IN d)=0 THEN RAISE EXCEPTION 'post_till_sale insert not found'; END IF;
 EXECUTE d;
END $$;
REVOKE ALL ON FUNCTION public.post_till_sale(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_till_sale(jsonb) TO service_role;