DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['media_rollout','media_assets','media_versions','media_derivatives','media_usages','media_aliases','media_folders','media_folder_assets','media_migration_runs','media_migration_items','media_safety_snapshots'] LOOP
 EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',t);
 EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
 END LOOP;
END $$;
REVOKE UPDATE,DELETE,TRUNCATE ON public.media_safety_snapshots FROM service_role;