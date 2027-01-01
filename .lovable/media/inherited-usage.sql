CREATE VIEW public.media_human_usages WITH (security_invoker=true) AS
SELECT asset_id,logical_key,title,label,product_id,product_sku,variant_sku,variant_name,context_type,context_id,position FROM media_logical_usages
UNION ALL
SELECT u.asset_id,'product:'||p.id||':variant:'||COALESCE(NULLIF(v.e->>'sku',''),v.e->>'size',v.o::text),p.name,COALESCE(NULLIF(v.e->>'size',''),'Variant')||' · inherited main photograph',p.id,p.sku,v.e->>'sku',concat_ws(' · ',nullif(v.e->>'size',''),nullif(v.e->>'colour','')),'inherited_variant',p.id::text,v.o::integer FROM media_usages u JOIN products p ON p.id::text=u.context_id CROSS JOIN LATERAL jsonb_array_elements(p.variants) WITH ORDINALITY v(e,o) WHERE u.context_type='product' AND u.position=1 AND COALESCE(v.e->>'image','')='';
REVOKE ALL ON public.media_human_usages FROM PUBLIC,anon,authenticated; GRANT SELECT ON public.media_human_usages TO service_role;
DO $$ DECLARE d text; BEGIN SELECT pg_get_viewdef('public.media_visual_documents'::regclass,true) INTO d; d:=replace(d,'media_logical_usages','media_human_usages'); EXECUTE 'CREATE OR REPLACE VIEW public.media_visual_documents WITH (security_invoker=true) AS '||d; END $$;
