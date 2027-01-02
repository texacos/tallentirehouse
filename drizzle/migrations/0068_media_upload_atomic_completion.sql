CREATE FUNCTION public.media_finish_upload(p_version uuid,p_actor uuid,p_token uuid) RETURNS boolean LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(p_version::text,0));
IF NOT EXISTS(SELECT 1 FROM media_upload_leases WHERE version_id=p_version AND actor_id=p_actor AND token=p_token AND expires_at>now()) THEN RETURN false; END IF;
UPDATE media_versions SET upload_state='ready',delivery_manifest_version='step1-v1' WHERE id=p_version;
DELETE FROM media_upload_leases WHERE version_id=p_version AND actor_id=p_actor AND token=p_token;
RETURN true; END $$;
REVOKE ALL ON FUNCTION public.media_finish_upload(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.media_finish_upload(uuid,uuid,uuid) TO service_role;