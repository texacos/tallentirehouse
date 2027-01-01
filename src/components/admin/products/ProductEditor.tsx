import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ProductView } from "@/components/site/ProductView";
import { BarcodePreview } from "./BarcodePreview";
import { FormattedTextarea } from "./FormattedTextarea";
import { toast } from "sonner";
import {
  Loader2,
  Plus,
  Trash2,
  X,
  Copy,
  RotateCcw,
  Save,
  ExternalLink,

} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { defaultProductLocation, productLocationValue, PRODUCT_LOCATIONS } from "@/lib/product-location";
import { formatStockQuantity } from "@/lib/stock-quantity";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { formatPrice, slugify } from "@/lib/products";
import { useCategoryTree } from "@/lib/categories";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListGarmentStyles } from "@/lib/garment-styles.functions";
import { adminPreviewProduct } from "@/lib/admin-products.functions";
import {
  PRODUCT_STATUSES,
  STATUS_LABEL,
  adminProductSchema,
  adminVariantSchema,
  emptyProduct,
  margin,
  validSimpleProductStock,
  type AdminProduct,
  type AdminProductValues,
  type AdminVariant,
} from "@/lib/admin-products.types";
import { useBulkAction, useRevisions, useSaveProduct } from "@/lib/admin-products-client";
import { ImageUploader } from "@/components/admin/products/ImageUploader";
import { ProductInventory } from "@/components/admin/products/ProductInventory";

function toValues(p: AdminProduct | null): AdminProductValues {
  if (!p) return emptyProduct();
  const { id: _id, total_stock: _ts, created_at: _c, updated_at: _u, ...rest } = p;
  return adminProductSchema.parse(rest);
}

function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function ProductEditor({
  initial,
  onClose,
  onSaved,
  className,
  initialTab,
  focusedVariant,
}: {
  initial: AdminProduct | null;
  onClose: () => void;
  onSaved: (values: AdminProductValues) => void;
  className?: string;
  initialTab?: string;
  focusedVariant?: string;
}) {
  const [tab,setTab]=useState(["general","inventory","pricing","shipping","images","variants","seo","history"].includes(initialTab??"")?initialTab!:"general");
  useEffect(()=>{if(tab==="variants"&&focusedVariant)document.getElementById(`variant-${focusedVariant}`)?.scrollIntoView({block:"center"});},[tab,focusedVariant]);
  const [values, setValues] = useState<AdminProductValues>(() => toValues(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [autosave, setAutosave] = useState(!!initial);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const save = useSaveProduct();
  const bulk = useBulkAction();
  const revisions = useRevisions(initial?.id ?? null);
  const categoryTree = useCategoryTree();
  const { categories: CATEGORIES } = categoryTree;

  const patch = useCallback((p: Partial<AdminProductValues>) => {
    setValues((v) => ({ ...v, ...p }));
    setDirty(true);
  }, []);

  const commit = useCallback(
    async (silent = false) => {
      const parsed = adminProductSchema.safeParse({
        ...values,
        location: productLocationValue(values.location, defaultProductLocation(values.categories, CATEGORIES)),
      });
      if (!parsed.success) {
        const next: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "form");
          if (!next[key]) next[key] = issue.message;
        }
        setErrors(next);
        if (!silent) toast.error("Please fix the highlighted fields");
        return false;
      }
      const stockUnit = categoryTree.unitOf(parsed.data.categories[0] ?? "") === "metre" ? "metre" : "piece";
      const validStock = parsed.data.variants.length === 0
        ? validSimpleProductStock(parsed.data.stock, stockUnit)
        : parsed.data.variants.every((variant) => validSimpleProductStock(variant.stock, stockUnit));
      if (!validStock) {
        setErrors(parsed.data.variants.length === 0 ? {
          stock: stockUnit === "metre"
            ? "Enter metres with at most one decimal place"
            : "Stock must be a whole number for this product",
        } : {
          variants: stockUnit === "metre"
            ? "Enter variant stock in metres with at most one decimal place"
            : "Variant stock must be whole numbers for this product",
        });
        if (!silent) toast.error("Please fix the highlighted fields");
        return false;
      }
      setErrors({});
      try {
        const saved = await save.mutateAsync(parsed.data);
        setDirty(false);
        setLastSaved(new Date().toLocaleTimeString());
        // The server may regenerate the SKU (category/design/colour changes).
        const nextValues =
          saved && saved.sku && saved.sku !== parsed.data.sku
            ? { ...parsed.data, sku: saved.sku }
            : parsed.data;
        if (nextValues !== parsed.data) setValues((v) => ({ ...v, sku: saved.sku }));
        onSaved(nextValues);

        if (!silent) toast.success("Product saved");
        return true;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not save the product");
        return false;
      }
    },
    [values, save, onSaved, CATEGORIES],
  );

  // Autosave (existing products only)
  useEffect(() => {
    if (!autosave || !dirty || !initial) return;
    const t = setTimeout(() => void commit(true), 1500);
    return () => clearTimeout(t);
  }, [autosave, dirty, initial, commit]);

  // Dirty-state guard
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const attemptClose = () => {
    if (dirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    onClose();
  };

  // Shown inside this page from one small request: a new tab or an embedded
  // copy of the site has to start the whole shop again and sign in afresh.
  const [previewOpen, setPreviewOpen] = useState(false);
  const fetchPreview = useServerFn(adminPreviewProduct);
  const previewQuery = useQuery({
    queryKey: ["admin-product-preview", values.slug],
    queryFn: () => fetchPreview({ data: { slug: values.slug } }),
    enabled: previewOpen,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const preview = async () => {
    const ok = await commit(true);
    if (!ok) {
      toast.error("Please fix the highlighted fields before previewing");
      return;
    }
    setPreviewOpen(true);
  };

  const remove = async () => {
    if (!initial) return;
    if (
      !window.confirm(
        `Delete "${initial.name}"? Its stored images will be retained for recovery.`,
      )
    )
      return;
    try {
      await bulk.mutateAsync({ ids: [initial.id], action: { type: "delete" } });
      setDirty(false);
      toast.success("Product deleted", {
        description: "Its stored images and derivatives were retained for recovery.",
      });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete the product");
    }
  };





  const categoryPath = useMemo(() => {
    const bySlug = new Map(CATEGORIES.map((c) => [c.slug, c]));
    return (slug: string) => {
      const c = bySlug.get(slug);
      if (!c) return slug;
      const parent = c.depth === 2 && c.parent ? bySlug.get(c.parent) : undefined;
      return parent ? `${parent.label} › ${c.label}` : c.label;
    };
  }, [CATEGORIES]);
  const sortedCategories = useMemo(
    () => [...CATEGORIES].sort((a, b) => categoryPath(a.slug).localeCompare(categoryPath(b.slug))),
    [CATEGORIES, categoryPath],
  );
  const listStyles = useServerFn(adminListGarmentStyles);
  const { data: garmentStyles = [] } = useQuery({ queryKey: ["admin", "garment-styles"], queryFn: () => listStyles() });
  const setCategories = (categories: string[]) => {
    const previousDefault = defaultProductLocation(values.categories, CATEGORIES);
    patch({
      categories,
      location: productLocationValue(values.location, previousDefault) === previousDefault
        ? defaultProductLocation(categories, CATEGORIES)
        : values.location,
    });
  };

  const variants = (values.variants ?? []) as AdminVariant[];
  const simpleStockUnit = categoryTree.unitOf(values.categories[0] ?? "") === "metre" ? "metre" : "piece";
  const setVariants = (next: AdminVariant[]) => patch({ variants: next });
  const updateVariant = (i: number, p: Partial<AdminVariant>) =>
    setVariants(variants.map((v, idx) => (idx === i ? { ...v, ...p } : v)));

  const m = margin({
    price: Number(values.price) || 0,
    sale_price: values.sale_price == null ? null : Number(values.sale_price),
    cost_price: values.cost_price == null ? null : Number(values.cost_price),
  });

  return (
    <section className={cn("rounded-md border border-border bg-card", className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="font-display text-2xl">
            {initial ? `Edit — ${initial.name}` : "New product"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {dirty ? "Unsaved changes" : lastSaved ? `Saved at ${lastSaved}` : "Up to date"}
            {save.isPending && " · saving…"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {initial && (
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Switch checked={autosave} onCheckedChange={setAutosave} />
              Autosave
            </label>
          )}
          <Button onClick={() => void commit()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
          <Button variant="outline" onClick={() => void preview()} disabled={save.isPending}>
            <ExternalLink /> Preview
          </Button>
          <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
            <DialogContent className="flex h-[92vh] w-[96vw] max-w-6xl flex-col gap-0 p-0">
              <DialogHeader className="border-b border-border px-5 py-3 text-left">
                <DialogTitle className="font-display text-xl">Product preview</DialogTitle>
                <DialogDescription>How this product looks on the website. Close to return to editing.</DialogDescription>
              </DialogHeader>
              {/* Links are switched off so a click cannot leave the editor. */}
              <div
                className="min-h-0 flex-1 overflow-y-auto"
                onClickCapture={(e) => {
                  if (e.target instanceof Element && e.target.closest("a")) {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
              >
                {previewQuery.isFetching ? (
                  <p role="status" className="px-6 py-24 text-center text-sm text-muted-foreground">Loading product preview…</p>
                ) : previewQuery.data ? (
                  <Suspense fallback={<p role="status" className="px-6 py-24 text-center text-sm text-muted-foreground">Loading product preview…</p>}>
                    <ProductView key={previewQuery.dataUpdatedAt} product={previewQuery.data} preview />
                  </Suspense>
                ) : (
                  <p role="alert" className="px-6 py-24 text-center text-sm">Could not load the preview. Please try again.</p>
                )}
              </div>
            </DialogContent>
          </Dialog>
          {initial && (
            <Button
              variant="destructive"
              size="icon"
              aria-label={`Delete ${initial.name}`}
              title="Delete product"
              onClick={() => void remove()}
              disabled={bulk.isPending || save.isPending}
            >
              {bulk.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />}
            </Button>
          )}

          <Button variant="ghost" size="icon" aria-label="Close editor" onClick={attemptClose}>
            <X />
          </Button>
        </div>
      </header>

      <Tabs value={tab} onValueChange={setTab} className="px-5 py-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="pricing">Pricing</TabsTrigger>
          <TabsTrigger value="shipping">Shipping</TabsTrigger>
          <TabsTrigger value="images">Images</TabsTrigger>
          <TabsTrigger value="variants">Variants</TabsTrigger>
          <TabsTrigger value="seo">SEO</TabsTrigger>
          {initial && <TabsTrigger value="history">History</TabsTrigger>}
        </TabsList>

        {/* GENERAL */}
        <TabsContent value="general" className="grid gap-5 pt-4 md:grid-cols-2">
          <Field label="Name" error={errors.name} htmlFor="p-name">
            <Input
              id="p-name"
              value={values.name}
              maxLength={160}
              onChange={(e) => {
                const name = e.target.value;
                patch(slugTouched ? { name } : { name, slug: slugify(name) || "new-product" });
              }}
            />
          </Field>
          <Field label="Slug" error={errors.slug} hint="Used in the product URL" htmlFor="p-slug">
            <Input
              id="p-slug"
              value={values.slug}
              maxLength={120}
              onChange={(e) => {
                setSlugTouched(true);
                patch({ slug: e.target.value });
              }}
            />
          </Field>
          <Field label="Status" htmlFor="p-status">
            <select
              id="p-status"
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={values.status}
              onChange={(e) =>
                patch({ status: e.target.value as AdminProductValues["status"] })
              }
            >
              {PRODUCT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Publish date"
            hint="Used when the status is Scheduled"
            htmlFor="p-published"
          >
            <Input
              id="p-published"
              type="datetime-local"
              value={values.published_at ? String(values.published_at).slice(0, 16) : ""}
              onChange={(e) =>
                patch({
                  published_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                })
              }
            />
          </Field>
          <Field label="Design" htmlFor="p-brand">
            <Input
              id="p-brand"
              value={values.brand ?? ""}
              maxLength={80}
              placeholder="e.g. Indigo Block Print"
              onChange={(e) => patch({ brand: e.target.value })}
            />
          </Field>
          <Field label="Collection" htmlFor="p-collection">
            <Input
              id="p-collection"
              value={values.collection ?? ""}
              maxLength={80}
              onChange={(e) => patch({ collection: e.target.value })}
            />
          </Field>
          <Field label="Colour" htmlFor="p-colour">
            <Input
              id="p-colour"
              value={values.colour ?? ""}
              maxLength={60}
              placeholder="e.g. Misty Rose"
              onChange={(e) => patch({ colour: e.target.value })}
            />
          </Field>
          <Field label="Textile technique" htmlFor="p-technique">
            <Input
              id="p-technique"
              value={values.textile_technique ?? ""}
              maxLength={80}
              placeholder="e.g. Block print"
              onChange={(e) => patch({ textile_technique: e.target.value })}
            />
          </Field>
          <Field label="Garment style" hint="Clothing only. Manage styles in Admin → Garment styles." htmlFor="p-style">
            <select
              id="p-style"
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={values.garment_style_id ?? ""}
              onChange={(e) => patch({ garment_style_id: e.target.value || null })}
            >
              <option value="">No garment style</option>
              {garmentStyles.map((g) => (
                <option key={g.id} value={g.id}>{g.name}{g.is_active ? "" : " (hidden)"}</option>
              ))}
            </select>
          </Field>
          <Field label="Supplier" htmlFor="p-supplier">
            <Input
              id="p-supplier"
              value={values.supplier ?? ""}
              maxLength={80}
              onChange={(e) => patch({ supplier: e.target.value })}
            />
          </Field>
          <Field label="Tags" hint="Comma separated" htmlFor="p-tags">
            <Input
              id="p-tags"
              value={(values.tags ?? []).join(", ")}
              onChange={(e) =>
                patch({
                  tags: e.target.value
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
                    .slice(0, 50),
                })
              }
            />
          </Field>
          <div className="md:col-span-2 space-y-2">
            <Label>Description</Label>
            <Tabs defaultValue="desc">
              <TabsList className="flex flex-wrap">
                <TabsTrigger value="desc">DESCRIPTION</TabsTrigger>
                <TabsTrigger value="care">CARE</TabsTrigger>
                <TabsTrigger value="dims">SIZE &amp; WEIGHT</TabsTrigger>
                <TabsTrigger value="how">HOW WE MAKE IT</TabsTrigger>
              </TabsList>
              <TabsContent value="desc" className="pt-3">
                <Field
                  label="Product description"
                  error={errors.description}
                  htmlFor="p-desc"
                >
                  <FormattedTextarea
                    id="p-desc"
                    rows={6}
                    maxLength={8000}
                    value={values.description ?? ""}
                    onValueChange={(v) => patch({ description: v })}
                  />
                </Field>
              </TabsContent>
              <TabsContent value="care" className="pt-3">
                <Field
                  label="Care instructions"
                  hint="Washing, drying and general care guidance"
                  error={errors.care_instructions}
                  htmlFor="p-care"
                >
                  <FormattedTextarea
                    id="p-care"
                    rows={6}
                    maxLength={8000}
                    value={values.care_instructions ?? ""}
                    onValueChange={(v) => patch({ care_instructions: v })}
                  />
                </Field>
              </TabsContent>
              <TabsContent value="dims" className="pt-3">
                <Field
                  label="Size & dimensions"
                  hint="Measurements, fit and materials"
                  error={errors.dimensions}
                  htmlFor="p-dims"
                >
                  <FormattedTextarea
                    id="p-dims"
                    rows={6}
                    maxLength={8000}
                    value={values.dimensions ?? ""}
                    onValueChange={(v) => patch({ dimensions: v })}
                  />
                </Field>
              </TabsContent>
              <TabsContent value="how" className="pt-3">
                <Field
                  label="How we make it"
                  hint="Production process, craftsmanship story, materials origin"
                  error={errors.how_we_make_it}
                  htmlFor="p-how"
                >
                  <FormattedTextarea
                    id="p-how"
                    rows={6}
                    maxLength={8000}
                    value={values.how_we_make_it ?? ""}
                    onValueChange={(v) => patch({ how_we_make_it: v })}
                  />
                </Field>
              </TabsContent>
            </Tabs>
          </div>
          <div className="md:col-span-2">
            <Field
              label="Main category"
              error={errors.categories}
              hint="Sets the SKU. Extra categories below only add where the product is shown."
              htmlFor="p-main-category"
            >
              <select
                id="p-main-category"
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                value={values.categories[0] ?? ""}
                onChange={(e) => {
                  const main = e.target.value;
                  setCategories(main ? [main, ...values.categories.filter((x) => x !== main)] : values.categories.slice(1));
                }}
              >
                <option value="">Choose a main category…</option>
                {sortedCategories.map((c) => (
                  <option key={c.slug} value={c.slug}>{categoryPath(c.slug)}</option>
                ))}
              </select>
            </Field>
            <div className="mt-4">
            <Field
              label="Extra categories"
              hint={`${Math.max(0, values.categories.length - 1)} selected`}
            >
              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto rounded-md border border-border p-3 md:grid-cols-3">
                {sortedCategories.filter((c) => c.slug !== values.categories[0]).map((c) => {
                  const checked = values.categories.includes(c.slug);
                  return (
                    <label
                      key={c.slug}
                      className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs ${
                        checked ? "bg-accent text-accent-foreground" : "hover:bg-accent/40"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="accent-foreground"
                        checked={checked}
                        onChange={() =>
                          // Extra categories are added after the main one, so the SKU never changes.
                          setCategories(checked ? values.categories.filter((x) => x !== c.slug) : [...values.categories, c.slug])
                        }
                      />
                      <span className="truncate">{categoryPath(c.slug)}</span>
                    </label>
                  );
                })}
              </div>
            </Field>
            </div>
          </div>
        </TabsContent>

        {/* INVENTORY */}
        <TabsContent value="inventory" className="grid gap-5 pt-4 md:grid-cols-2">
          <Field
            label="SKU"
            htmlFor="p-sku"
              hint="Generated automatically from the primary category, design, colour and running number when you save."
          >
            <Input
              id="p-sku"
              value={values.sku ?? ""}
              maxLength={60}
                readOnly
              placeholder={initial ? "" : "Generated on save"}
                className="bg-muted/50 text-muted-foreground"
            />
            {variants.length === 0 && <BarcodePreview code={values.sku ?? ""} />}
          </Field>

          {variants.length > 0 ? (
            <div className="space-y-3">
              {variants.map((variant, i) => (
                <Field
                  key={i}
                  label={`Stock — ${[variant.size, variant.colour].filter(Boolean).join(" · ")}`}
                  htmlFor={`p-variant-stock-${i}`}
                  error={errors.variants}
                >
                  <Input
                    id={`p-variant-stock-${i}`}
                    type="number"
                    min={0}
                    step={simpleStockUnit === "metre" ? 0.1 : 1}
                    value={variant.stock}
                    onChange={(e) => updateVariant(i, { stock: Number(e.target.value) })}
                  />
                </Field>
              ))}
              <p className="text-sm text-muted-foreground">
                Total stock: {formatStockQuantity(variants.reduce((total, variant) => total + variant.stock, 0), simpleStockUnit)}{simpleStockUnit === "metre" ? " m" : ""}
              </p>
            </div>
          ) : (
            <Field
              label="Stock"
              hint={simpleStockUnit === "metre" ? "Metres on hand" : "Whole units on hand"}
              htmlFor="p-stock"
              error={errors.stock}
            >
              <Input
                id="p-stock"
                type="number"
                min={0}
                step={simpleStockUnit === "metre" ? 0.1 : 1}
                value={values.stock}
                onChange={(e) => patch({ stock: Number(e.target.value) })}
              />
            </Field>
          )}
          <Field label="Reorder level" hint="Low-stock warnings below this" htmlFor="p-reorder">
            <Input
              id="p-reorder"
              type="number"
              min={0}
              step={1}
              value={values.reorder_level ?? 0}
              onChange={(e) => patch({ reorder_level: Number(e.target.value) })}
            />
          </Field>
          <Field label="Default receiving location" htmlFor="p-location">
            <Select
              value={productLocationValue(values.location, defaultProductLocation(values.categories, CATEGORIES))}
              onValueChange={(location) => patch({ location })}
            >
              <SelectTrigger id="p-location"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PRODUCT_LOCATIONS.map((location) => (
                  <SelectItem key={location.value} value={location.value}>{location.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="flex items-center gap-6 pt-6">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Switch
                checked={values.track_inventory !== false}
                onCheckedChange={(v) => patch({ track_inventory: v })}
              />
              Track inventory
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Switch
                checked={values.backorders === true}
                onCheckedChange={(v) => patch({ backorders: v })}
              />
              Allow backorders
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Switch
                checked={values.sell_online !== false}
                onCheckedChange={(v) => patch({ sell_online: v })}
              />
              Sell on website
            </label>
          </div>
          {initial && <ProductInventory productId={initial.id} disabled={dirty || save.isPending} />}
        </TabsContent>

        {/* PRICING */}
        <TabsContent value="pricing" className="grid gap-5 pt-4 md:grid-cols-3">
          <Field label="Regular price (USD)" error={errors.price} htmlFor="p-price">
            <Input
              id="p-price"
              type="number"
              min={0}
              step={0.5}
              value={values.price}
              onChange={(e) => patch({ price: Number(e.target.value) })}
            />
          </Field>
          <Field label="Sale price (USD)" htmlFor="p-sale">
            <Input
              id="p-sale"
              type="number"
              min={0}
              step={0.5}
              value={values.sale_price ?? ""}
              onChange={(e) =>
                patch({ sale_price: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </Field>
          <Field label="Cost price (USD)" htmlFor="p-cost">
            <Input
              id="p-cost"
              type="number"
              min={0}
              step={0.5}
              value={values.cost_price ?? ""}
              onChange={(e) =>
                patch({ cost_price: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </Field>
          <div className="md:col-span-3 rounded-md border border-border bg-muted/30 px-4 py-3 text-sm">
            {m ? (
              <>
                Profit <strong>{formatPrice(Math.round(m.profit * 100) / 100)}</strong> · Margin{" "}
                <strong>{m.marginPct.toFixed(1)}%</strong> · Markup{" "}
                <strong>{m.markupPct.toFixed(1)}%</strong>
              </>
            ) : (
              <span className="text-muted-foreground">
                Add a cost price to see margin and markup.
              </span>
            )}
          </div>
        </TabsContent>

        {/* SHIPPING */}
        <TabsContent value="shipping" className="grid gap-5 pt-4 md:grid-cols-2">
          <Field
            label="Weight (kg)"
            hint="Used by the shipping calculator at checkout"
            htmlFor="p-weight"
          >
            <Input
              id="p-weight"
              type="number"
              min={0}
              step={0.01}
              value={values.weight_kg}
              onChange={(e) => patch({ weight_kg: Number(e.target.value) })}
            />
          </Field>
        </TabsContent>

        {/* IMAGES */}
        <TabsContent value="images" className="space-y-4 pt-4">
          <ImageUploader
            suggestedSku={values.sku ?? ""}
            images={values.images ?? []}
            alts={values.image_alts ?? []}
            onChange={(images, image_alts) => patch({ images, image_alts })}
            max={30}
          />
        </TabsContent>

        {/* VARIANTS */}
        <TabsContent value="variants" className="space-y-4 pt-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setVariants([
                  ...variants,
                  adminVariantSchema.parse({
                    size: `Variant ${variants.length + 1}`,
                    price: Number(values.price) || 0,
                    stock: 0,
                  }),
                ])
              }
            >
              <Plus /> Add variant
            </Button>
            {variants.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {variants.length} variants · {formatStockQuantity(variants.reduce((n, v) => n + v.stock, 0), simpleStockUnit)}{simpleStockUnit === "metre" ? " m" : " units"}
              </span>
            )}
          </div>

          {variants.map((v, i) => (
            <div key={i} id={`variant-${v.sku}`} className={`space-y-3 rounded-md border border-border p-4 ${focusedVariant===v.sku?"ring-2 ring-primary":""}`}>
              <div className="grid gap-3 md:grid-cols-4">
              <Field label="Size / label" htmlFor={`v-size-${i}`}>
                <Input
                  id={`v-size-${i}`}
                  value={v.size}
                  onChange={(e) => updateVariant(i, { size: e.target.value })}
                />
              </Field>
              <Field label="Colour" htmlFor={`v-colour-${i}`}>
                <Input
                  id={`v-colour-${i}`}
                  value={v.colour}
                  onChange={(e) => updateVariant(i, { colour: e.target.value })}
                />
              </Field>
              <Field label="Material" htmlFor={`v-material-${i}`}>
                <Input
                  id={`v-material-${i}`}
                  value={v.material}
                  onChange={(e) => updateVariant(i, { material: e.target.value })}
                />
              </Field>
              <Field label="SKU" htmlFor={`v-sku-${i}`}>
                <Input
                  id={`v-sku-${i}`}
                  value={v.sku}
                  onChange={(e) => updateVariant(i, { sku: e.target.value })}
                />
              </Field>
              <Field label="Price (USD)" htmlFor={`v-price-${i}`}>
                <Input
                  id={`v-price-${i}`}
                  type="number"
                  min={0}
                  step={0.5}
                  value={v.price}
                  onChange={(e) => updateVariant(i, { price: Number(e.target.value) })}
                />
              </Field>
              <Field label="Stock" htmlFor={`v-stock-${i}`}>
                <Input
                  id={`v-stock-${i}`}
                  type="number"
                  min={0}
                  step={simpleStockUnit === "metre" ? 0.1 : 1}
                  value={v.stock}
                  onChange={(e) => updateVariant(i, { stock: Number(e.target.value) })}
                />
              </Field>
              <Field label="Weight (kg)" htmlFor={`v-weight-${i}`}>
                <Input
                  id={`v-weight-${i}`}
                  type="number"
                  min={0}
                  step={0.01}
                  value={v.weight_kg}
                  onChange={(e) => updateVariant(i, { weight_kg: Number(e.target.value) })}
                />
              </Field>
              </div>
              <div className="grid gap-4 border-t border-border pt-3 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] md:items-start">
              <div className="min-w-0">
                <Label>Variant image</Label>
                <Button type="button" variant="outline" size="sm" className="ml-2" onClick={()=>updateVariant(i,{image:""})}>Use main product image</Button>
                {!v.image&&values.images?.[0]&&<img src={values.images[0]} alt="Currently inherited main product photograph" width={120} height={120} className="mt-2 size-24 object-contain bg-muted/20"/>}
                {!v.image && <p className="text-xs text-muted-foreground">Inherits the main product photograph dynamically. Choose a shared image to make this variant explicit.</p>}
                <div className="mt-1.5">
                  <ImageUploader
                    suggestedSku={v.sku || values.sku || ""}
                    images={v.image ? [v.image] : []}
                    onChange={(imgs) => updateVariant(i, { image: imgs[0] ?? "" })}
                    max={1}
                    withAlts={false}
                    compact
                    label="Drop a variant image here, or"
                  />
                </div>
              </div>
              <div className="min-w-0">
                <Label>Barcode</Label>
                <BarcodePreview code={v.sku} />
              </div>
              <div className="flex gap-2 md:flex-col md:items-stretch">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setVariants([
                      ...variants.slice(0, i + 1),
                      { ...v, size: `${v.size} copy`, sku: "", barcode: "" },
                      ...variants.slice(i + 1),
                    ])
                  }
                >
                  <Copy /> Clone
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setVariants(variants.filter((_, idx) => idx !== i))}
                >
                  <Trash2 /> Remove
                </Button>
              </div>
              </div>
            </div>
          ))}
        </TabsContent>

        {/* SEO */}
        <TabsContent value="seo" className="grid gap-5 pt-4">
          <Field
            label="SEO title"
            hint={`${(values.seo_title ?? "").length}/60 recommended`}
            htmlFor="p-seotitle"
          >
            <Input
              id="p-seotitle"
              maxLength={160}
              value={values.seo_title ?? ""}
              onChange={(e) => patch({ seo_title: e.target.value })}
            />
          </Field>
          <Field
            label="Meta description"
            hint={`${(values.seo_description ?? "").length}/160 recommended`}
            htmlFor="p-seodesc"
          >
            <Textarea
              id="p-seodesc"
              rows={3}
              maxLength={320}
              value={values.seo_description ?? ""}
              onChange={(e) => patch({ seo_description: e.target.value })}
            />
          </Field>
        </TabsContent>

        {/* HISTORY */}
        {initial && (
          <TabsContent value="history" className="space-y-3 pt-4">
            {revisions.isLoading && (
              <p className="text-sm text-muted-foreground">Loading history…</p>
            )}
            {revisions.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
            )}
            {(revisions.data ?? []).map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm">
                    <strong>{r.action}</strong> by {r.actor_label} ·{" "}
                    {new Date(r.created_at).toLocaleString()}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    Changed: {r.changed_fields.join(", ") || "—"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    try {
                      const snap = JSON.parse(r.snapshotJson) as Record<string, unknown>;
                      if (!snap || !Object.keys(snap).length) {
                        toast.error("This revision has no snapshot to restore");
                        return;
                      }
                      const parsed = adminProductSchema.safeParse({
                        ...snap,
                        id: undefined,
                        slug: values.slug,
                      });
                      if (!parsed.success) {
                        toast.error("This revision cannot be restored");
                        return;
                      }
                      setValues(parsed.data);
                      setDirty(true);
                      toast.success("Revision loaded — review and save");
                    } catch {
                      toast.error("This revision cannot be restored");
                    }
                  }}
                >
                  <RotateCcw /> Roll back
                </Button>
              </div>
            ))}
          </TabsContent>
        )}
      </Tabs>
    </section>
  );
}
