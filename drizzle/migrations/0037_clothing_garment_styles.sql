UPDATE public.categories SET label = 'Taylored Living Clothing' WHERE slug = 'group-clothing';

INSERT INTO public.categories (slug, label, parent_id, sort_order, unit, is_active)
SELECT v.slug, v.label, p.id, v.sort_order, 'piece', true
FROM (VALUES
  ('women-dresses','Dresses','women',1),
  ('women-tops-shirts','Tops & Shirts','women',2),
  ('women-trousers-shorts','Trousers & Shorts','women',3),
  ('women-jackets','Jackets','women',4),
  ('women-loungewear','Loungewear','women',5),
  ('men-shirts','Shirts','men',1),
  ('men-trousers-shorts','Trousers & Shorts','men',2),
  ('men-loungewear','Loungewear','men',3)
) AS v(slug,label,parent,sort_order)
JOIN public.categories p ON p.slug = v.parent
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE public.garment_styles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  image_url text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  name_story text NOT NULL DEFAULT '',
  size_fit text NOT NULL DEFAULT '',
  measurements jsonb NOT NULL DEFAULT '{"columns":[],"rows":[]}'::jsonb,
  category_slugs text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX garment_styles_category_slugs_idx ON public.garment_styles USING gin (category_slugs);
GRANT SELECT ON public.garment_styles TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.garment_styles TO authenticated;
GRANT ALL ON public.garment_styles TO service_role;
ALTER TABLE public.garment_styles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Visitors read visible garment styles" ON public.garment_styles FOR SELECT TO anon USING (is_active);
CREATE POLICY "Signed-in read garment styles" ON public.garment_styles FOR SELECT TO authenticated
  USING (is_active OR (select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins insert garment styles" ON public.garment_styles FOR INSERT TO authenticated
  WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update garment styles" ON public.garment_styles FOR UPDATE TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete garment styles" ON public.garment_styles FOR DELETE TO authenticated
  USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER garment_styles_updated_at BEFORE UPDATE ON public.garment_styles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.products
  ADD COLUMN garment_style_id uuid REFERENCES public.garment_styles(id) ON DELETE SET NULL,
  ADD COLUMN textile_technique text NOT NULL DEFAULT '';
CREATE INDEX products_garment_style_id_idx ON public.products (garment_style_id);

INSERT INTO public.garment_styles (slug, name, category_slugs, sort_order, description, size_fit) VALUES
  ('esme-dress','Esme Dress','{women-dresses}',1,'Placeholder: describe the Esme Dress silhouette and design features.','Placeholder: size and fit notes.'),
  ('jo-dress','Jo Dress','{women-dresses}',2,'Placeholder: describe the Jo Dress silhouette and design features.','Placeholder: size and fit notes.'),
  ('fiona-sundress','Fiona Sundress','{women-dresses}',3,'Placeholder: describe the Fiona Sundress silhouette and design features.','Placeholder: size and fit notes.'),
  ('priscilla-kaftan','Priscilla Kaftan','{women-dresses,women-loungewear}',4,'Placeholder: describe the Priscilla Kaftan silhouette and design features.','Placeholder: size and fit notes.'),
  ('agnes-frill-shirt','Agnes Frill Shirt','{women-tops-shirts}',5,'Placeholder: describe the Agnes Frill Shirt silhouette and design features.','Placeholder: size and fit notes.'),
  ('mardi-square-neck-top','Mardi Square Neck Top','{women-tops-shirts}',6,'Placeholder: describe the Mardi Square Neck Top silhouette and design features.','Placeholder: size and fit notes.'),
  ('lottie-top','Lottie Top','{women-tops-shirts}',7,'Placeholder: describe the Lottie Top silhouette and design features.','Placeholder: size and fit notes.'),
  ('rosa-camisole','Rosa Camisole','{women-tops-shirts}',8,'Placeholder: describe the Rosa Camisole silhouette and design features.','Placeholder: size and fit notes.'),
  ('nell-side-tie-top','Nell Side Tie Top','{women-tops-shirts}',9,'Placeholder: describe the Nell Side Tie Top silhouette and design features.','Placeholder: size and fit notes.'),
  ('beth-lounge-pants','Beth Lounge Pants','{women-trousers-shorts,women-loungewear}',10,'Placeholder: describe the Beth Lounge Pants silhouette and design features.','Placeholder: size and fit notes.'),
  ('phyllis-dressing-gown','Phyllis Dressing Gown','{women-loungewear}',11,'Placeholder: describe the Phyllis Dressing Gown silhouette and design features.','Placeholder: size and fit notes.'),
  ('penny-pyjamas','Penny Pyjamas','{women-loungewear}',12,'Placeholder: describe the Penny Pyjamas silhouette and design features.','Placeholder: size and fit notes.'),
  ('grace-sleep-set','Grace Sleep Set','{women-loungewear}',13,'Placeholder: describe the Grace Sleep Set silhouette and design features.','Placeholder: size and fit notes.'),
  ('norman-boxer-shorts','Norman Boxer Shorts','{women-loungewear,men-loungewear}',14,'Placeholder: describe the Norman Boxer Shorts silhouette and design features.','Placeholder: size and fit notes.'),
  ('bill-short-sleeved-shirt','Bill Short-Sleeved Shirt','{men-shirts}',15,'Placeholder: describe the Bill Short-Sleeved Shirt silhouette and design features.','Placeholder: size and fit notes.'),
  ('wolfe-long-sleeved-shirt','Wolfe Long-Sleeved Shirt','{men-shirts}',16,'Placeholder: describe the Wolfe Long-Sleeved Shirt silhouette and design features.','Placeholder: size and fit notes.'),
  ('enzo-shorts','Enzo Shorts','{men-trousers-shorts}',17,'Placeholder: describe the Enzo Shorts silhouette and design features.','Placeholder: size and fit notes.'),
  ('paddy-lounge-pants','Paddy Lounge Pants','{men-trousers-shorts,men-loungewear}',18,'Placeholder: describe the Paddy Lounge Pants silhouette and design features.','Placeholder: size and fit notes.'),
  ('wilfred-dressing-gown','Wilfred Dressing Gown','{men-loungewear}',19,'Placeholder: describe the Wilfred Dressing Gown silhouette and design features.','Placeholder: size and fit notes.');