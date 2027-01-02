CREATE INDEX IF NOT EXISTS media_versions_content_idx ON public.media_versions(sha256,bucket_id,upload_state);
ALTER TABLE public.media_versions ADD COLUMN delivery_manifest_version text;
CREATE TABLE public.media_upload_leases(version_id uuid PRIMARY KEY REFERENCES public.media_versions(id),token uuid NOT NULL,actor_id uuid NOT NULL,expires_at timestamptz NOT NULL);
CREATE INDEX media_upload_leases_actor_idx ON public.media_upload_leases(actor_id);
CREATE TABLE public.media_upload_checkpoints(actor_id uuid NOT NULL,batch_key text NOT NULL,item_key text NOT NULL,content_hash text NOT NULL DEFAULT '',details jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor_id,batch_key,item_key));
CREATE TABLE public.media_upload_operations(actor_id uuid NOT NULL,operation_key text NOT NULL,input jsonb NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor_id,operation_key));
REVOKE ALL ON public.media_upload_leases,public.media_upload_checkpoints,public.media_upload_operations FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.media_upload_leases,public.media_upload_checkpoints,public.media_upload_operations TO service_role;
ALTER TABLE public.media_upload_leases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_upload_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_upload_operations ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.media_claim_upload(p_version uuid,p_actor uuid,p_token uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE lease media_upload_leases; t uuid; BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(p_version::text,0));
SELECT * INTO lease FROM media_upload_leases WHERE version_id=p_version;
IF FOUND AND lease.expires_at>now() AND (lease.token IS DISTINCT FROM p_token OR lease.actor_id<>p_actor) THEN RETURN NULL; END IF;
t:=CASE WHEN lease.actor_id=p_actor AND lease.token=p_token THEN p_token ELSE gen_random_uuid() END;
INSERT INTO media_upload_leases VALUES(p_version,t,p_actor,now()+interval '10 minutes') ON CONFLICT(version_id) DO UPDATE SET token=EXCLUDED.token,actor_id=EXCLUDED.actor_id,expires_at=EXCLUDED.expires_at;
RETURN t; END $$;
REVOKE ALL ON FUNCTION public.media_claim_upload(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.media_claim_upload(uuid,uuid,uuid) TO service_role;
CREATE FUNCTION public.media_attach_upload_once(p_actor uuid,p_key text,p_ids uuid[],p_replace boolean,p_expected jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE prior media_upload_operations; payload jsonb; outcome jsonb; BEGIN
IF length(p_key)>300 OR cardinality(p_ids)<1 THEN RAISE EXCEPTION 'Invalid attachment operation'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(p_actor::text||p_key,0));
payload:=jsonb_build_object('ids',to_jsonb(p_ids),'replace',p_replace,'expected',p_expected);
SELECT * INTO prior FROM media_upload_operations WHERE actor_id=p_actor AND operation_key=p_key;
IF FOUND THEN IF prior.input IS DISTINCT FROM payload THEN RAISE EXCEPTION 'This resumed operation differs from the approved group'; END IF; RETURN prior.result; END IF;
outcome:=public.attach_product_photos(p_ids,p_replace,p_expected);
INSERT INTO media_upload_operations VALUES(p_actor,p_key,payload,outcome,now()); RETURN outcome;
END $$;
REVOKE ALL ON FUNCTION public.media_attach_upload_once(uuid,text,uuid[],boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.media_attach_upload_once(uuid,text,uuid[],boolean,jsonb) TO service_role;