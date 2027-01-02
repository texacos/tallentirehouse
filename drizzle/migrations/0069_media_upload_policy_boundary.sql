DO $$ DECLARE definition text; old_sql text:='created_by,upload_state) VALUES(a.id,1,loc'; new_sql text:='created_by,upload_state,delivery_manifest_version) VALUES(a.id,1,loc'; BEGIN
SELECT pg_get_functiondef('public.media_reserve_upload(text,text,text,text,uuid,text)'::regprocedure) INTO definition;
IF position(old_sql IN definition)=0 THEN RAISE EXCEPTION 'Unexpected reservation definition'; END IF;
definition:=replace(definition,old_sql,new_sql);
definition:=replace(definition,'p_hash,p_actor,''pending'') RETURNING','p_hash,p_actor,''pending'',''step1-v1'') RETURNING');
EXECUTE definition; END $$;