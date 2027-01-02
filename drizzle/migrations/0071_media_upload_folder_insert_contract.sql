CREATE OR REPLACE FUNCTION public.media_ensure_upload_folder(p_name text,p_parent uuid,p_actor uuid) RETURNS uuid LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ DECLARE ident uuid; matches integer; BEGIN
IF length(p_name)<1 OR length(p_name)>255 THEN RAISE EXCEPTION 'Invalid folder name'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(COALESCE(p_parent::text,'root')||':'||p_name,0));
SELECT count(*) INTO matches FROM media_folders WHERE name=p_name AND parent_id IS NOT DISTINCT FROM p_parent;
IF matches>1 THEN RAISE EXCEPTION 'More than one folder has this name. Select a distinct destination'; END IF;
SELECT id INTO ident FROM media_folders WHERE name=p_name AND parent_id IS NOT DISTINCT FROM p_parent;
IF ident IS NULL THEN INSERT INTO media_folders(name,parent_id) VALUES(p_name,p_parent) RETURNING id INTO ident; END IF;
RETURN ident; END $$;