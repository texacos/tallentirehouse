CREATE OR REPLACE FUNCTION public.transfer_product_stock(p_variant uuid, p_from text, p_quantity numeric) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_product uuid; v_unit text; v_from uuid; v_to uuid; v_available numeric; v_held numeric; v_ref text:=gen_random_uuid()::text;
BEGIN
 IF auth.uid() IS NULL OR NOT private.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only administrators can transfer stock'; END IF;
 IF p_from IS NULL OR p_from NOT IN ('STUDIO','SHOP') OR p_quantity IS NULL OR p_quantity<=0 OR p_quantity::text IN ('NaN','Infinity','-Infinity') OR p_quantity<>round(p_quantity,1) THEN RAISE EXCEPTION 'Enter a valid transfer quantity and location'; END IF;
 SELECT product_id INTO v_product FROM public.product_variants WHERE id=p_variant AND is_active;
 IF v_product IS NULL THEN RAISE EXCEPTION 'Product variant is unavailable'; END IF;
 PERFORM id FROM public.products WHERE id=v_product FOR UPDATE;
 SELECT unit INTO v_unit FROM public.product_variants WHERE id=p_variant AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product variant is unavailable'; END IF;
 IF v_unit<>'metre' AND p_quantity<>trunc(p_quantity) THEN RAISE EXCEPTION 'Piece quantities must be whole numbers'; END IF;
 SELECT id INTO STRICT v_from FROM public.locations WHERE code=p_from AND is_active;
 SELECT id INTO STRICT v_to FROM public.locations WHERE code=CASE WHEN p_from='STUDIO' THEN 'SHOP' ELSE 'STUDIO' END AND is_active;
 INSERT INTO public.inventory_levels (variant_id,location_id,on_hand) VALUES(p_variant,v_from,0),(p_variant,v_to,0) ON CONFLICT(variant_id,location_id) DO NOTHING;
 PERFORM location_id FROM public.inventory_levels WHERE variant_id=p_variant AND location_id IN (v_from,v_to) ORDER BY location_id FOR UPDATE;
 SELECT COALESCE(sum(quantity),0) INTO v_held FROM public.stock_holds WHERE variant_id=p_variant AND location_id=v_from AND expires_at>now();
 SELECT on_hand-reserved-damaged-v_held INTO v_available FROM public.inventory_levels WHERE variant_id=p_variant AND location_id=v_from;
 IF p_quantity>v_available THEN RAISE EXCEPTION 'Not enough available stock at the source location'; END IF;
 UPDATE public.inventory_levels SET on_hand=on_hand-p_quantity,updated_at=now() WHERE variant_id=p_variant AND location_id=v_from;
 UPDATE public.inventory_levels SET on_hand=on_hand+p_quantity,updated_at=now() WHERE variant_id=p_variant AND location_id=v_to;
 INSERT INTO public.inventory_movements (variant_id,location_id,kind,quantity,reference_type,reference_id,note,actor_id) VALUES (p_variant,v_from,'transfer_out',-p_quantity,'stock_transfer',v_ref,'Transfer between Studio and Shop',auth.uid()),(p_variant,v_to,'transfer_in',p_quantity,'stock_transfer',v_ref,'Transfer between Studio and Shop',auth.uid());
 INSERT INTO public.admin_audit_log(actor_id,actor_label,action,entity,entity_id,summary,details) VALUES(auth.uid(),COALESCE(auth.jwt()->>'email','admin'),'inventory.transfer','product',v_product::text,'Transferred stock between Studio and Shop',jsonb_build_object('variant',p_variant,'from',p_from,'quantity',p_quantity,'reference',v_ref));
END $function$;