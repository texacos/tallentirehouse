DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('private.sync_product_inventory()'::regprocedure) INTO d;
 d := replace(d, 'IF target <> cur THEN', 'IF target <> cur AND target <> round(cur) THEN');
 IF position('target <> round(cur)' IN d)=0 THEN RAISE EXCEPTION 'sync comparison not found'; END IF;
 EXECUTE d;
END $$;