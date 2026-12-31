DO $do$
DECLARE definition text; oldtext text := 'FROM product_photo_imports WHERE id=ANY(p_ids) AND state=''staged'';'; newtext text := 'FROM product_photo_imports WHERE id=ANY(p_ids) AND (p_replace OR (firstrow.kind=''product'' AND NOT (image_url=ANY(COALESCE(oldimages,''{}''::text[])))) OR (firstrow.kind=''variant'' AND image_url IS DISTINCT FROM COALESCE(pv.image,'''')) );';
BEGIN
 SELECT pg_get_functiondef('public.attach_product_photos(uuid[],boolean,jsonb)'::regprocedure) INTO definition;
 IF position(oldtext IN definition)=0 THEN RAISE EXCEPTION 'Photo attachment source did not match expected function'; END IF;
 definition:=replace(definition,oldtext,newtext);
 definition:=replace(definition,'WHERE id=ANY(p_ids) AND state=''staged'';','WHERE id=ANY(p_ids);');
 EXECUTE definition;
END $do$;
REVOKE ALL ON FUNCTION public.attach_product_photos(uuid[],boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.attach_product_photos(uuid[],boolean,jsonb) TO service_role;