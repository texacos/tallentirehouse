CREATE TABLE public.till_unlock_sessions (
 token_hash text PRIMARY KEY, host_user_id uuid NOT NULL, staff_user_id uuid NOT NULL REFERENCES public.staff_profiles(user_id), register_id uuid NOT NULL REFERENCES public.registers(id), expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.till_unlock_sessions TO service_role;
ALTER TABLE public.till_unlock_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX till_unlock_sessions_register_idx ON public.till_unlock_sessions(register_id);
CREATE TABLE public.till_held_baskets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), register_id uuid NOT NULL REFERENCES public.registers(id), staff_user_id uuid NOT NULL REFERENCES public.staff_profiles(user_id), name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80), lines jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.till_held_baskets TO service_role;
ALTER TABLE public.till_held_baskets ENABLE ROW LEVEL SECURITY;
CREATE INDEX till_held_baskets_register_idx ON public.till_held_baskets(register_id,created_at);
CREATE OR REPLACE FUNCTION public.finish_till_pin_attempt(p_staff uuid,p_host uuid,p_register uuid,p_expected_hash text,p_verified boolean,p_token_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.staff_profiles%ROWTYPE; attempts integer;
BEGIN
 SELECT * INTO s FROM public.staff_profiles WHERE user_id=p_staff FOR UPDATE;
 IF NOT FOUND OR NOT s.is_active OR s.pin_hash IS NULL OR s.pin_hash IS DISTINCT FROM p_expected_hash THEN RETURN 'invalid'; END IF;
 IF s.locked_until > now() THEN RETURN 'locked'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_staff AND role::text IN ('admin','owner','manager','assistant')) THEN RETURN 'invalid'; END IF;
 IF NOT p_verified THEN
 attempts := CASE WHEN s.locked_until IS NOT NULL AND s.locked_until <= now() THEN 1 ELSE s.failed_pin_attempts+1 END;
 UPDATE public.staff_profiles SET failed_pin_attempts=attempts, locked_until=CASE WHEN attempts>=5 THEN now()+interval '15 minutes' ELSE NULL END WHERE user_id=p_staff;
 RETURN CASE WHEN attempts>=5 THEN 'locked' ELSE 'invalid' END;
 END IF;
 PERFORM 1 FROM public.registers WHERE id=p_register AND is_active FOR UPDATE;
 IF NOT FOUND THEN RETURN 'invalid'; END IF;
 UPDATE public.staff_profiles SET failed_pin_attempts=0,locked_until=NULL WHERE user_id=p_staff;
 DELETE FROM public.till_unlock_sessions WHERE register_id=p_register OR expires_at<=now();
 INSERT INTO public.till_unlock_sessions(token_hash,host_user_id,staff_user_id,register_id,expires_at) VALUES(p_token_hash,p_host,p_staff,p_register,now()+interval '5 minutes');
 RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION public.finish_till_pin_attempt(uuid,uuid,uuid,text,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_till_pin_attempt(uuid,uuid,uuid,text,boolean,text) TO service_role;