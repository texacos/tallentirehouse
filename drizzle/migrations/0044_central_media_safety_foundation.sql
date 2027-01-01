CREATE TABLE public.media_rollout (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 shared_reuse_enabled boolean NOT NULL DEFAULT false CHECK(NOT shared_reuse_enabled),
 permanent_delete_enabled boolean NOT NULL DEFAULT false CHECK(NOT permanent_delete_enabled),
 automatic_purge_enabled boolean NOT NULL DEFAULT false CHECK(NOT automatic_purge_enabled),
 consolidation_enabled boolean NOT NULL DEFAULT false CHECK(NOT consolidation_enabled),
 previous_version_retention_days integer CHECK(previous_version_retention_days > 0),
 retention_approved_at timestamptz
);
INSERT INTO public.media_rollout(id) VALUES(true);
CREATE TABLE public.media_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('image','video')),
 name text NOT NULL, description text NOT NULL DEFAULT '', alt_text text NOT NULL DEFAULT '',
 tags text[] NOT NULL DEFAULT '{}', state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','recycled')),
 recycled_at timestamptz, created_by uuid, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_assets_kind_state_id ON public.media_assets(kind,state,id);
CREATE INDEX media_assets_tags ON public.media_assets USING gin(tags);
CREATE TABLE public.media_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), asset_id uuid NOT NULL REFERENCES public.media_assets(id),
 version integer NOT NULL CHECK(version>0), original_url text NOT NULL, bucket_id text, object_path text,
 original_filename text, relative_path text, sha256 text CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 bytes bigint CHECK(bytes>=0), mime_type text, width integer, height integer, duration_seconds numeric,
 original_available boolean NOT NULL DEFAULT true, created_by uuid, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(asset_id,version), UNIQUE(bucket_id,object_path), CHECK((bucket_id IS NULL)=(object_path IS NULL))
);
CREATE INDEX media_versions_hash ON public.media_versions(sha256) WHERE sha256 IS NOT NULL;
CREATE TABLE public.media_derivatives (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), version_id uuid NOT NULL REFERENCES public.media_versions(id),
 role text NOT NULL CHECK(role IN ('rendition','thumbnail','poster')), url text NOT NULL,
 bucket_id text, object_path text, bytes bigint CHECK(bytes>=0), mime_type text, width integer, height integer,
 UNIQUE(bucket_id,object_path), CHECK((bucket_id IS NULL)=(object_path IS NULL))
);
CREATE INDEX media_derivatives_version ON public.media_derivatives(version_id);
CREATE TABLE public.media_usages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), asset_id uuid NOT NULL REFERENCES public.media_assets(id),
 version_id uuid NOT NULL REFERENCES public.media_versions(id), context_type text NOT NULL,
 context_id text NOT NULL, slot text NOT NULL, position integer NOT NULL DEFAULT 0 CHECK(position>=0),
 legacy_url text NOT NULL, alt_override text, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(context_type,context_id,slot,position)
);
CREATE INDEX media_usages_asset ON public.media_usages(asset_id);
CREATE INDEX media_usages_version ON public.media_usages(version_id);
CREATE TABLE public.media_aliases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), asset_id uuid NOT NULL REFERENCES public.media_assets(id),
 value text NOT NULL, kind text NOT NULL CHECK(kind IN ('filename','relative_path','url','sku')), UNIQUE(asset_id,kind,value)
);
CREATE INDEX media_aliases_match ON public.media_aliases(kind,value);
CREATE TABLE public.media_folders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), parent_id uuid REFERENCES public.media_folders(id),
 name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), CHECK(parent_id IS DISTINCT FROM id)
);
CREATE INDEX media_folders_parent ON public.media_folders(parent_id);
CREATE TABLE public.media_folder_assets (
 folder_id uuid NOT NULL REFERENCES public.media_folders(id), asset_id uuid NOT NULL REFERENCES public.media_assets(id), PRIMARY KEY(folder_id,asset_id)
);
CREATE INDEX media_folder_assets_asset ON public.media_folder_assets(asset_id);
CREATE TABLE public.media_migration_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mode text NOT NULL CHECK(mode IN ('dry_run','registration')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','running','paused','completed','failed','undone')),
 checkpoint jsonb NOT NULL DEFAULT '{}', summary jsonb NOT NULL DEFAULT '{}', created_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
CREATE TABLE public.media_migration_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES public.media_migration_runs(id),
 source_key text NOT NULL, state text NOT NULL CHECK(state IN ('pending','checked','registered','error','undone')),
 asset_id uuid REFERENCES public.media_assets(id), details jsonb NOT NULL DEFAULT '{}', UNIQUE(run_id,source_key)
);
CREATE INDEX media_migration_items_asset ON public.media_migration_items(asset_id);
CREATE TABLE public.media_safety_snapshots (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_table text NOT NULL, source_key text NOT NULL,
 reason text NOT NULL CHECK(reason IN ('baseline','update','delete')), row_data jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_safety_snapshots_source ON public.media_safety_snapshots(source_table,source_key,created_at);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['media_rollout','media_assets','media_versions','media_derivatives','media_usages','media_aliases','media_folders','media_folder_assets','media_migration_runs','media_migration_items','media_safety_snapshots'] LOOP
 EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
 EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM anon',t);
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY media_admin_read ON public.%I FOR SELECT TO authenticated USING (private.has_role(auth.uid(), ''admin''::public.app_role) OR private.has_role(auth.uid(), ''owner''::public.app_role))',t);
 END LOOP;
END $$;
-- Snapshots are append-only, including for trusted server clients.
REVOKE UPDATE, DELETE, TRUNCATE ON public.media_safety_snapshots FROM service_role;
-- The baseline is inserted only into the newly created safety table.
INSERT INTO public.media_safety_snapshots(source_table,source_key,reason,row_data)
SELECT 'products',id::text,'baseline',to_jsonb(p) FROM public.products p
UNION ALL SELECT 'product_variants',id::text,'baseline',to_jsonb(v) FROM public.product_variants v
UNION ALL SELECT 'inventory_levels',variant_id::text||':'||location_id::text,'baseline',to_jsonb(i) FROM public.inventory_levels i
UNION ALL SELECT 'hero_slides',id::text,'baseline',to_jsonb(h) FROM public.hero_slides h
UNION ALL SELECT 'garment_styles',id::text,'baseline',to_jsonb(g) FROM public.garment_styles g
UNION ALL SELECT 'categories',id::text,'baseline',to_jsonb(c) FROM public.categories c
UNION ALL SELECT 'receipt_templates',id::text,'baseline',to_jsonb(r) FROM public.receipt_templates r
UNION ALL SELECT 'label_templates',id::text,'baseline',to_jsonb(l) FROM public.label_templates l
UNION ALL SELECT 'site_settings',key,'baseline',to_jsonb(s) FROM public.site_settings s;
CREATE FUNCTION private.snapshot_media_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE old_row jsonb; new_row jsonb; cols text[]; k text; changed boolean := false;
BEGIN
 old_row := to_jsonb(OLD);
 IF TG_OP='UPDATE' THEN
  new_row := to_jsonb(NEW);
  cols := string_to_array(TG_ARGV[0],',');
  FOREACH k IN ARRAY cols LOOP
   IF old_row->k IS DISTINCT FROM new_row->k THEN changed := true; END IF;
  END LOOP;
  IF NOT changed THEN RETURN NEW; END IF;
 END IF;
 INSERT INTO public.media_safety_snapshots(source_table,source_key,reason,row_data)
 VALUES(TG_TABLE_NAME,COALESCE(old_row->>'id',old_row->>'key'),lower(TG_OP),old_row);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.snapshot_media_assignment() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER media_snapshot_products BEFORE UPDATE OR DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION private.snapshot_media_assignment('images,image_alts,variants');
CREATE TRIGGER media_snapshot_variants BEFORE UPDATE OR DELETE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION private.snapshot_media_assignment('image');
CREATE TRIGGER media_snapshot_hero BEFORE UPDATE OR DELETE ON public.hero_slides FOR EACH ROW EXECUTE FUNCTION private.snapshot_media_assignment('base_path,master_path,variants,alt_text,title,is_active,sort_order,display_duration,transition');
CREATE TRIGGER media_snapshot_styles BEFORE UPDATE OR DELETE ON public.garment_styles FOR EACH ROW EXECUTE FUNCTION private.snapshot_media_assignment('image_url');
CREATE TRIGGER media_snapshot_categories BEFORE UPDATE OR DELETE ON public.categories FOR EACH ROW EXECUTE FUNCTION private.snapshot_media_assignment('image_url');
CREATE TRIGGER media_snapshot_receipts BEFORE UPDATE OR DELETE ON public.receipt_templates FOR EACH ROW EXECUTE FUNCTION private.snapshot_media_assignment('logo_path,settings');
CREATE TRIGGER media_snapshot_settings BEFORE UPDATE OR DELETE ON public.site_settings FOR EACH ROW EXECUTE FUNCTION private.snapshot_media_assignment('value');
-- Restrictive policies intersect every permissive policy; no alternate admin policy can bypass them.
CREATE POLICY media_protected_files_no_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING(bucket_id NOT IN ('product-images','hero-slides'));
CREATE POLICY media_protected_files_no_overwrite ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated USING(bucket_id NOT IN ('product-images','hero-slides')) WITH CHECK(bucket_id NOT IN ('product-images','hero-slides'));
COMMENT ON TABLE public.media_assets IS 'Phase 1 foundation only; existing-media registration and shared reuse await dry-run acceptance.';
COMMENT ON TABLE public.media_safety_snapshots IS 'Protected baseline and assignment history. Rollback must restore media fields only, never prices, weights, inventory or later unrelated edits.';
COMMENT ON TABLE public.media_rollout IS 'All reuse/destructive actions disabled at schema level until an explicitly approved later phase.';