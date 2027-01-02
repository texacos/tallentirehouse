ALTER TABLE public.media_assets DROP CONSTRAINT media_assets_name_source_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_name_source_check CHECK (name_source IN ('legacy','manual','original','association'));

DO $do$ DECLARE def text;
 a text := 'd.name_source = ANY (ARRAY[''manual''::text, ''original''::text])';
 b text := '(name_source = ''legacy''::text) AND (name <> display_name)';
BEGIN
 SELECT pg_get_viewdef('public.media_visual_documents'::regclass) INTO def;
 IF position(a in def)=0 OR position(b in def)=0 THEN RAISE EXCEPTION 'Unexpected media document definition'; END IF;
 def:=replace(def,a,'d.name_source = ANY (ARRAY[''manual''::text, ''original''::text, ''association''::text])');
 def:=replace(def,b,'((name_source = ''legacy''::text) AND (name <> display_name)) OR (name_source = ''association''::text)');
 EXECUTE 'CREATE OR REPLACE VIEW public.media_visual_documents WITH (security_invoker=true) AS '||def;
END $do$;

DO $do$ DECLARE def text;
 a text := 'OR EXISTS(SELECT 1 FROM media_folders f WHERE d.folders ? f.id::text';
BEGIN
 SELECT pg_get_functiondef('public.media_browse(jsonb)'::regprocedure) INTO def;
 IF position(a in def)=0 OR position('sp.brand ILIKE' in def)>0 THEN RAISE EXCEPTION 'Unexpected browse definition'; END IF;
 def:=replace(def,a,'OR EXISTS(SELECT 1 FROM products sp WHERE (sp.brand ILIKE ''%''||(p->>''q'')||''%'' OR sp.colour ILIKE ''%''||(p->>''q'')||''%'') AND d.logical_usages @> jsonb_build_array(jsonb_build_object(''product_id'',sp.id))) '||a);
 EXECUTE def;
END $do$;

CREATE FUNCTION public.media_apply_association_names(p_items jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path TO 'public','pg_temp' AS $f$
DECLARE it jsonb; a media_assets; target uuid; base text; n integer; cand text; taken text[]; applied jsonb := '[]'::jsonb;
BEGIN
 IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)>30 THEN RAISE EXCEPTION 'Invalid naming request'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('media-association-name',0));
 SELECT COALESCE(array_agg(lower(d.display_name)),'{}'::text[]) INTO taken FROM media_visual_documents d
  WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) i WHERE btrim(COALESCE(i->>'base',''))<>'' AND starts_with(lower(d.display_name),lower(btrim(i->>'base'))||' – '));
 FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
  base:=btrim(COALESCE(it->>'base','')); n:=GREATEST(COALESCE((it->>'start')::integer,1),1);
  IF base='' OR length(base)>220 THEN CONTINUE; END IF;
  SELECT visual_id INTO target FROM media_visual_members WHERE id=(it->>'asset')::uuid;
  IF target IS NULL THEN CONTINUE; END IF;
  -- Only a photograph that is attached and still carries its SKU-style upload name is named.
  SELECT * INTO a FROM media_assets WHERE id=target AND name_source='legacy' AND state='active' AND name ~* '^[A-Za-z0-9-]+_[0-9]{2,}\.jpe?g$' FOR UPDATE;
  IF NOT FOUND THEN CONTINUE; END IF;
  IF NOT EXISTS(SELECT 1 FROM media_usages u JOIN media_visual_members m ON m.id=u.asset_id WHERE m.visual_id=target AND u.context_type IN ('product','variant','product_variant_json')) THEN CONTINUE; END IF;
  LOOP cand:=base||' – '||lpad(n::text,2,'0'); EXIT WHEN NOT (lower(cand)=ANY(taken)); n:=n+1; END LOOP;
  UPDATE media_assets SET name=cand,name_source='association' WHERE id=a.id;
  taken:=taken||lower(cand); applied:=applied||jsonb_build_object('asset',a.id,'name',cand);
 END LOOP;
 RETURN applied;
END $f$;
REVOKE ALL ON FUNCTION public.media_apply_association_names(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.media_apply_association_names(jsonb) TO service_role;