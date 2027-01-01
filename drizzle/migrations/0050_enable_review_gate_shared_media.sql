ALTER TABLE public.media_rollout DROP CONSTRAINT media_rollout_shared_reuse_enabled_check;
UPDATE public.media_rollout SET shared_reuse_enabled=true WHERE id=true;
COMMENT ON TABLE public.media_rollout IS 'Shared reuse enabled for approved Phases 3–5 administrator review. Destructive deletion, consolidation and automatic purging remain disabled by database constraints.';