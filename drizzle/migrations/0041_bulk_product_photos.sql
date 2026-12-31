CREATE TABLE public.product_photo_imports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
 target_id uuid NOT NULL,
 kind text NOT NULL CHECK (kind IN ('product','variant')),
 sku text NOT NULL,
 filename text NOT NULL,
 sequence integer NOT NULL CHECK (sequence > 0),
 source_hash text NOT NULL CHECK (source_hash ~ '^[a-f0-9]{64}$'),
 image_id uuid NOT NULL,
 image_url text NOT NULL,
 state text NOT NULL DEFAULT 'staged' CHECK (state IN ('staged','linked')),
 actor_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 linked_at timestamptz,
 UNIQUE(kind,target_id,filename),
 UNIQUE(kind,target_id,source_hash)
);
CREATE INDEX product_photo_imports_product_idx ON public.product_photo_imports(product_id);
GRANT SELECT ON public.product_photo_imports TO authenticated;
GRANT ALL ON public.product_photo_imports TO service_role;
ALTER TABLE public.product_photo_imports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators read photo import records" ON public.product_photo_imports FOR SELECT TO authenticated USING ((select private.has_role((select auth.uid()),'admin')));

CREATE FUNCTION public.register_product_photo(p_data jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $fn$
DECLARE old public.product_photo_imports%ROWTYPE; pid uuid := (p_data->>'product_id')::uuid; tid uuid := (p_data->>'target_id')::uuid; k text := p_data->>'kind'; s text := p_data->>'sku'; rec public.product_photo_imports%ROWTYPE;
BEGIN
 PERFORM 1 FROM products WHERE id=pid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product no longer exists'; END IF;
 IF k='product' THEN
  IF tid<>pid OR NOT EXISTS(SELECT 1 FROM products WHERE id=pid AND sku=s) THEN RAISE EXCEPTION 'Product SKU changed; validate again'; END IF;
 ELSIF k='variant' THEN
  IF NOT EXISTS(SELECT 1 FROM product_variants WHERE id=tid AND product_id=pid AND sku=s AND is_active AND NOT is_default) THEN RAISE EXCEPTION 'Variant SKU changed; validate again'; END IF;
 ELSE RAISE EXCEPTION 'Invalid image target'; END IF;
 SELECT * INTO old FROM product_photo_imports WHERE kind=k AND target_id=tid AND filename=p_data->>'filename';
 IF FOUND AND old.source_hash<>p_data->>'source_hash' THEN RETURN jsonb_build_object('status','conflict','message','This filename was previously uploaded with different content.'); END IF;
 SELECT * INTO old FROM product_photo_imports WHERE kind=k AND target_id=tid AND source_hash=p_data->>'source_hash';
 IF FOUND THEN RETURN jsonb_build_object('status',old.state,'id',old.id,'url',old.image_url,'imageId',old.image_id); END IF;
 INSERT INTO product_photo_imports(product_id,target_id,kind,sku,filename,sequence,source_hash,image_id,image_url,actor_id)
 VALUES(pid,tid,k,s,p_data->>'filename',(p_data->>'sequence')::integer,p_data->>'source_hash',(p_data->>'image_id')::uuid,p_data->>'image_url',(p_data->>'actor_id')::uuid) RETURNING * INTO rec;
 RETURN jsonb_build_object('status','staged','id',rec.id,'url',rec.image_url,'imageId',rec.image_id);
END $fn$;
REVOKE ALL ON FUNCTION public.register_product_photo(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.register_product_photo(jsonb) TO service_role;

CREATE FUNCTION public.attach_product_photos(p_ids uuid[], p_replace boolean, p_expected jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $fn$
DECLARE firstrow public.product_photo_imports%ROWTYPE; r public.product_photo_imports%ROWTYPE; beforep jsonb; afterp jsonb; beforev jsonb; afterv jsonb; oldimages text[]; oldalts text[]; newurls text[]; pv public.product_variants%ROWTYPE; rows_count integer; oldskip text; updatedvariants jsonb;
BEGIN
 IF cardinality(p_ids) IS NULL OR cardinality(p_ids)<1 OR cardinality(p_ids)>30 THEN RAISE EXCEPTION 'Select between 1 and 30 photographs for one product'; END IF;
 SELECT * INTO firstrow FROM product_photo_imports WHERE id=p_ids[1];
 IF NOT FOUND THEN RAISE EXCEPTION 'Photo upload record not found'; END IF;
 SELECT to_jsonb(p),p.images,p.image_alts INTO beforep,oldimages,oldalts FROM products p WHERE id=firstrow.product_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Product no longer exists'; END IF;
 SELECT count(*) INTO rows_count FROM product_photo_imports WHERE id=ANY(p_ids) AND product_id=firstrow.product_id AND kind=firstrow.kind AND target_id=firstrow.target_id;
 IF rows_count<>cardinality(p_ids) THEN RAISE EXCEPTION 'Photographs must belong to the same product or variant'; END IF;
 IF firstrow.kind='product' AND beforep->>'sku'<>firstrow.sku THEN RAISE EXCEPTION 'Product SKU changed; validate again'; END IF;
 IF firstrow.kind='variant' THEN
  SELECT * INTO pv FROM product_variants WHERE id=firstrow.target_id AND product_id=firstrow.product_id AND sku=firstrow.sku AND is_active AND NOT is_default FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Variant changed; validate again'; END IF;
  beforev:=to_jsonb(pv);
 END IF;
 SELECT array_agg(image_url ORDER BY sequence,filename) INTO newurls FROM product_photo_imports WHERE id=ANY(p_ids) AND state='staged';
 IF newurls IS NULL THEN RETURN jsonb_build_object('status','linked','count',0); END IF;
 oldskip:=current_setting('app.skip_inventory_sync',true);
 PERFORM set_config('app.skip_inventory_sync','on',true);
 IF firstrow.kind='product' THEN
  IF p_replace AND to_jsonb(COALESCE(oldimages,'{}'::text[])) IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'Product pictures changed since validation; validate again before replacing'; END IF;
  IF NOT p_replace AND cardinality(COALESCE(oldimages,'{}'::text[]))+cardinality(newurls)>30 THEN RAISE EXCEPTION 'A product can have at most 30 photographs'; END IF;
  IF p_replace THEN
   UPDATE products SET images=newurls,image_alts=array_fill(''::text,ARRAY[cardinality(newurls)]) WHERE id=firstrow.product_id;
  ELSE
   SELECT array_agg(COALESCE(oldalts[i],'')) INTO oldalts FROM generate_series(1,COALESCE(cardinality(oldimages),0)) i;
   UPDATE products SET images=COALESCE(oldimages,'{}'::text[])||newurls,image_alts=COALESCE(oldalts,'{}'::text[])||array_fill(''::text,ARRAY[cardinality(newurls)]) WHERE id=firstrow.product_id;
  END IF;
 ELSE
  IF cardinality(newurls)<>1 THEN RAISE EXCEPTION 'A variant supports only one photograph'; END IF;
  IF NOT p_replace AND COALESCE(pv.image,'')<>'' THEN RAISE EXCEPTION 'Variant already has a photograph; select REPLACE explicitly'; END IF;
  IF p_replace AND to_jsonb(COALESCE(pv.image,'')) IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'Variant photograph changed since validation'; END IF;
  SELECT jsonb_agg(CASE WHEN e->>'sku'=firstrow.sku THEN jsonb_set(e,'{image}',to_jsonb(newurls[1])) ELSE e END ORDER BY o) INTO updatedvariants FROM jsonb_array_elements(COALESCE(beforep->'variants','[]'::jsonb)) WITH ORDINALITY t(e,o);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(beforep->'variants','[]'::jsonb)) e WHERE e->>'sku'=firstrow.sku) THEN RAISE EXCEPTION 'Variant details changed; validate again'; END IF;
  UPDATE product_variants SET image=newurls[1] WHERE id=firstrow.target_id;
  UPDATE products SET variants=updatedvariants WHERE id=firstrow.product_id;
  SELECT to_jsonb(v) INTO afterv FROM product_variants v WHERE id=firstrow.target_id;
  IF (beforev-'image'-'updated_at') IS DISTINCT FROM (afterv-'image'-'updated_at') THEN RAISE EXCEPTION 'Image update would change unrelated variant data'; END IF;
 END IF;
 SELECT to_jsonb(p) INTO afterp FROM products p WHERE id=firstrow.product_id;
 IF (beforep-'images'-'image_alts'-'variants'-'updated_at') IS DISTINCT FROM (afterp-'images'-'image_alts'-'variants'-'updated_at') THEN RAISE EXCEPTION 'Image update would change unrelated product data'; END IF;
 IF firstrow.kind='product' AND beforep->'variants' IS DISTINCT FROM afterp->'variants' THEN RAISE EXCEPTION 'Image update would change variants'; END IF;
 IF firstrow.kind='variant' AND (SELECT jsonb_agg(e-'image' ORDER BY o) FROM jsonb_array_elements(beforep->'variants') WITH ORDINALITY t(e,o)) IS DISTINCT FROM (SELECT jsonb_agg(e-'image' ORDER BY o) FROM jsonb_array_elements(afterp->'variants') WITH ORDINALITY t(e,o)) THEN RAISE EXCEPTION 'Image update would change variant attributes'; END IF;
 UPDATE product_photo_imports SET state='linked',linked_at=now() WHERE id=ANY(p_ids) AND state='staged';
 PERFORM set_config('app.skip_inventory_sync',COALESCE(oldskip,''),true);
 RETURN jsonb_build_object('status','linked','count',cardinality(newurls));
END $fn$;
REVOKE ALL ON FUNCTION public.attach_product_photos(uuid[],boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.attach_product_photos(uuid[],boolean,jsonb) TO service_role;