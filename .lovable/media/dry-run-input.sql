-- Read-only inventory. Run with the database read tool, never as a migration.
-- For larger catalogues, page each source by its stable primary key before
-- combining the JSON pages for dry-run.py. This initial gate has 155 objects.
WITH refs AS (
 SELECT 'product'::text context_type,p.id::text context_id,p.sku,'gallery'::text slot,i.o::integer position,i.url
 FROM public.products p CROSS JOIN LATERAL unnest(COALESCE(p.images,'{}')) WITH ORDINALITY i(url,o)
 UNION ALL SELECT 'product_variant_json',p.id::text,COALESCE(v.e->>'sku',''),'variant',v.o::integer,v.e->>'image'
 FROM public.products p CROSS JOIN LATERAL jsonb_array_elements(COALESCE(p.variants,'[]')) WITH ORDINALITY v(e,o) WHERE COALESCE(v.e->>'image','')<>''
 UNION ALL SELECT 'variant',v.id::text,v.sku,'image',0,v.image FROM public.product_variants v WHERE COALESCE(v.image,'')<>''
 UNION ALL SELECT 'hero',h.id::text,'','master',h.sort_order,'/api/public/hero-images/'||h.master_path FROM public.hero_slides h
 UNION ALL SELECT 'hero',h.id::text,'','rendition',v.o::integer,'/api/public/hero-images/'||(v.e->>'path')
 FROM public.hero_slides h CROSS JOIN LATERAL jsonb_array_elements(COALESCE(h.variants,'[]')) WITH ORDINALITY v(e,o)
 UNION ALL SELECT 'style',id::text,'','image',0,image_url FROM public.garment_styles WHERE COALESCE(image_url,'')<>''
 UNION ALL SELECT 'category',id::text,slug,'image',0,image_url FROM public.categories WHERE COALESCE(image_url,'')<>''
 UNION ALL SELECT 'receipt',id::text,'','logo',0,logo_path FROM public.receipt_templates WHERE COALESCE(logo_path,'')<>''
), objects AS (SELECT bucket_id,name,metadata FROM storage.objects WHERE bucket_id IN ('product-images','hero-slides'))
SELECT jsonb_build_object('captured_at',now(),
 'objects',COALESCE((SELECT jsonb_agg(to_jsonb(o) ORDER BY bucket_id,name) FROM objects o),'[]'),
 'references',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY context_type,context_id,slot,position) FROM refs r),'[]'),
 'counts',jsonb_build_object('products',(SELECT count(*) FROM products),
 'explicit_variants',(SELECT count(*) FROM product_variants WHERE NOT is_default AND COALESCE(image,'')<>''),
 'inheriting_variants',(SELECT count(*) FROM product_variants WHERE NOT is_default AND is_active AND COALESCE(image,'')=''),
 'bulk_photo_records',(SELECT count(*) FROM product_photo_imports),'hero_slides',(SELECT count(*) FROM hero_slides)))::text AS audit_json;