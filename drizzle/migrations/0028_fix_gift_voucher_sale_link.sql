ALTER TABLE public.voucher_movements ADD COLUMN IF NOT EXISTS voucher_sale_id uuid REFERENCES public.till_voucher_sales(id);

CREATE OR REPLACE FUNCTION public.post_gift_voucher_sale(p_sale jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid := (p_sale->>'id')::uuid; v_no text; v_loc uuid := (p_sale->>'location_id')::uuid;
  v_amt numeric := (p_sale->>'amount_lkr')::numeric; v_code text := COALESCE(p_sale->>'code','');
  v_vid uuid; v_cust uuid := NULLIF(p_sale->>'customer_id','')::uuid;
BEGIN
  SELECT receipt_no INTO v_no FROM public.till_voucher_sales WHERE id = v_id;
  IF FOUND THEN
    RETURN jsonb_build_object('receipt_no', v_no, 'code', COALESCE((SELECT code FROM public.gift_vouchers WHERE sale_id = v_id), v_code));
  END IF;
  IF v_amt IS NULL OR v_amt <= 0 THEN RAISE EXCEPTION 'A gift voucher needs an amount.'; END IF;
  IF v_code = '' THEN RAISE EXCEPTION 'A gift voucher needs a code.'; END IF;
  PERFORM 1 FROM public.locations WHERE id = v_loc AND code = 'SHOP';
  IF NOT FOUND THEN RAISE EXCEPTION 'Gift vouchers are sold at the Shop'; END IF;
  IF EXISTS (SELECT 1 FROM public.gift_vouchers WHERE code = v_code) THEN RAISE EXCEPTION 'That voucher code already exists.'; END IF;
  v_no := 'V-' || lpad(nextval('public.voucher_receipt_seq')::text, 6, '0');
  INSERT INTO public.till_voucher_sales(id,receipt_no,register_id,location_id,staff_user_id,staff_name,payment_method,currency,amount_lkr,code,payments,tendered,change_due,change_currency,card_fee,vat_applied,vat_base,vat_amount,customer_id)
    VALUES (v_id, v_no, (p_sale->>'register_id')::uuid, v_loc, (p_sale->>'staff_user_id')::uuid, COALESCE(p_sale->>'staff_name',''),
      COALESCE(p_sale->>'payment_method','cash'), COALESCE(p_sale->>'currency','LKR'), v_amt, v_code,
      COALESCE(p_sale->'payments','[]'::jsonb), NULLIF(p_sale->>'tendered','')::numeric, NULLIF(p_sale->>'change_due','')::numeric,
      NULLIF(p_sale->>'change_currency',''), COALESCE((p_sale->>'card_fee')::numeric,0),
      COALESCE((p_sale->>'vat_applied')::boolean,false), COALESCE((p_sale->>'vat_base')::numeric,0), COALESCE((p_sale->>'vat_amount')::numeric,0),
      v_cust);
  INSERT INTO public.gift_vouchers(code, amount_lkr, balance_lkr, note, customer_id, issued_by, sale_id)
    VALUES (v_code, v_amt, v_amt, COALESCE(p_sale->>'note',''), v_cust, (p_sale->>'staff_user_id')::uuid, v_id)
    RETURNING id INTO v_vid;
  INSERT INTO public.voucher_movements(voucher_id,kind,amount,balance_after,voucher_sale_id,note,actor_id)
    VALUES (v_vid,'issued',v_amt,v_amt,v_id,'Gift voucher '||v_no,(p_sale->>'staff_user_id')::uuid);
  RETURN jsonb_build_object('receipt_no', v_no, 'code', v_code, 'id', v_vid);
END $function$;