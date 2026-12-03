CREATE TABLE public.stock_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id),
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_holds_order_idx ON public.stock_holds(order_id);
CREATE INDEX stock_holds_variant_idx ON public.stock_holds(variant_id, location_id, expires_at);
GRANT ALL ON public.stock_holds TO service_role;
ALTER TABLE public.stock_holds ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.held_stock(p_variant uuid, p_location uuid, p_except uuid DEFAULT NULL) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(sum(quantity),0) FROM public.stock_holds
  WHERE variant_id = p_variant AND location_id = p_location AND expires_at > now()
    AND (p_except IS NULL OR order_id <> p_except)
$$;

CREATE OR REPLACE FUNCTION public.release_order_holds(p_order uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.stock_holds WHERE order_id = p_order OR expires_at < now() - interval '1 day';
$$;

CREATE OR REPLACE FUNCTION public.hold_order_stock(p_order uuid, p_minutes int DEFAULT 15) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE shop uuid; studio uuid; it record; vid uuid; need numeric; take numeric; avail numeric; loc uuid;
BEGIN
  SELECT id INTO shop FROM public.locations WHERE code='SHOP';
  SELECT id INTO studio FROM public.locations WHERE code='STUDIO';
  FOR it IN SELECT oi.*, p.id pid FROM public.order_items oi JOIN public.products p ON p.slug = oi.product_slug
            WHERE oi.order_id = p_order ORDER BY p.id LOOP
    PERFORM 1 FROM public.products WHERE id = it.pid FOR UPDATE;
    SELECT id INTO vid FROM public.product_variants WHERE product_id = it.pid AND is_active
      ORDER BY (sku = it.sku) DESC, (size = it.size) DESC, is_default DESC, sort_order LIMIT 1;
    IF vid IS NULL THEN RAISE EXCEPTION 'HOLD:% is no longer available.', it.product_name; END IF;
    INSERT INTO public.inventory_levels(variant_id,location_id,on_hand) VALUES (vid,shop,0),(vid,studio,0) ON CONFLICT DO NOTHING;
    PERFORM 1 FROM public.inventory_levels WHERE variant_id = vid ORDER BY location_id FOR UPDATE;
    need := it.qty;
    FOREACH loc IN ARRAY ARRAY[shop, studio] LOOP
      EXIT WHEN need <= 0;
      SELECT GREATEST(on_hand - reserved - damaged - public.held_stock(vid, loc), 0) INTO avail
        FROM public.inventory_levels WHERE variant_id = vid AND location_id = loc;
      take := LEAST(need, avail);
      IF take > 0 THEN
        INSERT INTO public.stock_holds(order_id,variant_id,location_id,quantity,expires_at)
          VALUES (p_order, vid, loc, take, now() + make_interval(mins => p_minutes));
        need := need - take;
      END IF;
    END LOOP;
    IF need > 0 THEN RAISE EXCEPTION 'HOLD:Not enough stock left of %.', it.product_name; END IF;
  END LOOP;
  RETURN 'ok';
END $$;

-- Website availability ignores units held by other shoppers' active checkouts
CREATE OR REPLACE FUNCTION public.catalog_availability()
 RETURNS TABLE(product_id uuid, sku text, is_default boolean, available numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT v.product_id, v.sku, v.is_default,
         GREATEST(COALESCE(sum(i.on_hand - i.reserved - public.held_stock(i.variant_id, i.location_id)) FILTER (WHERE l.stock_counts_online AND l.is_active), 0), 0)
  FROM public.product_variants v
  JOIN public.products p ON p.id = v.product_id
  LEFT JOIN public.inventory_levels i ON i.variant_id = v.id
  LEFT JOIN public.locations l ON l.id = i.location_id
  WHERE v.is_active
    AND (p.status = 'published' OR (p.status = 'scheduled' AND p.published_at IS NOT NULL AND p.published_at <= now())
         OR (select private.has_role((select auth.uid()), 'admin')))
  GROUP BY v.product_id, v.sku, v.is_default
$function$;

-- Paid orders: drop their hold before deducting
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.post_online_order_stock(uuid)'::regprocedure) INTO d;
 d := replace(d, E'  IF NOT FOUND THEN RETURN; END IF;\n', E'  IF NOT FOUND THEN RETURN; END IF;\n  PERFORM public.release_order_holds(p_order);\n');
 IF position('release_order_holds' IN d)=0 THEN RAISE EXCEPTION 'post_online_order_stock start not found'; END IF;
 EXECUTE d;
END $$;

-- Till sales may not take units held for an online checkout
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.post_till_sale(jsonb)'::regprocedure) INTO d;
 d := replace(d, 'SELECT on_hand - reserved - damaged INTO v_avail', 'SELECT on_hand - reserved - damaged - public.held_stock(variant_id, location_id) INTO v_avail');
 IF position('held_stock' IN d)=0 THEN RAISE EXCEPTION 'post_till_sale check not found'; END IF;
 EXECUTE d;
END $$;

REVOKE ALL ON FUNCTION public.release_order_holds(uuid), public.hold_order_stock(uuid,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_order_holds(uuid), public.hold_order_stock(uuid,int) TO service_role;
REVOKE ALL ON FUNCTION public.held_stock(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.held_stock(uuid,uuid,uuid) TO service_role;