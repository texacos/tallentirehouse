DO $do$
DECLARE definition text; marker text := 'IF newurls IS NULL THEN RETURN jsonb_build_object(''status'',''linked'',''count'',0); END IF;'; addition text;
BEGIN
 SELECT pg_get_functiondef('public.attach_product_photos(uuid[],boolean,jsonb)'::regprocedure) INTO definition;
 IF position(marker IN definition)=0 THEN RAISE EXCEPTION 'Photo attachment source did not match'; END IF;
 addition:=marker || E'\n IF p_replace AND ((firstrow.kind=''product'' AND COALESCE(oldimages,''{}''::text[])=newurls) OR (firstrow.kind=''variant'' AND cardinality(newurls)=1 AND pv.image=newurls[1])) THEN\n UPDATE product_photo_imports SET state=''linked'',linked_at=COALESCE(linked_at,now()) WHERE id=ANY(p_ids);\n RETURN jsonb_build_object(''status'',''linked'',''count'',0);\n END IF;';
 EXECUTE replace(definition,marker,addition);
END $do$;
REVOKE ALL ON FUNCTION public.attach_product_photos(uuid[],boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.attach_product_photos(uuid[],boolean,jsonb) TO service_role;