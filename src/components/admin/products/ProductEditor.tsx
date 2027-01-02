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
import { VariantTable } from "@/components/admin/products/variants/VariantTable";
import { ApplyTemplateDialog, useVariantTemplates } from "@/components/admin/products/variants/VariantTemplates";
import { newKey, variantLabel } from "@/components/admin/products/variants/draft";
import { adminRegenerateSku, adminSkuRegenerationPreview, adminSuggestSku, adminVariantOverview } from "@/lib/variant-admin.functions";
import { variantPriceWarnings, publicationPriceReviewNeeded } from "@/lib/product-duplication";
import { calculatedProduct } from "@/lib/variant-calculations";
import { VariantCalculationMode } from "./VariantCalculationMode";
import { templatesForCategories } from "@/lib/variant-rules";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

function toValues(p: AdminProduct | null): AdminProductValues {
  if (!p) return emptyProduct();
  const { id: _id, total_stock: _ts, created_at: _c, updated_at: _u, ...rest } = p;
  const values = adminProductSchema.parse(rest);
  // Every saved variant carries its saved SKU as identity, so edits never depend on row position.
  return { ...values, variants: values.variants.map((v) => ({ ...v, original_sku: v.sku, key: newKey() })) };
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
  draft,
  onClose,
  onSaved,
  className,
  initialTab,
  focusedVariant,
}: {
  initial: AdminProduct | null;
  draft?: AdminProductValues | undefined;
  onClose: () => void;
  onSaved: (values: AdminProductValues) => void;
  className?: string;
  initialTab?: string;
  focusedVariant?: string;
}) {
  const [tab,setTab]=useState(["general","inventory","pricing","shipping","images","variants","seo","history"].includes(initialTab??"")?initialTab!:"general");
  const [values, setValues] = useState<AdminProductValues>(() => draft ?? toValues(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(!!draft);
  const [autosave, setAutosave] = useState(!!initial);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!!initial || !!draft);
  const save = useSaveProduct();
  const bulk = useBulkAction();
  const revisions = useRevisions(initial?.id ?? null);
  const categoryTree = useCategoryTree();
  const { categories: CATEGORIES } = categoryTree;
  const readInventory = useServerFn(adminVariantOverview);
  const simpleInventory = useQuery({ queryKey: ["product-inventory", initial?.id, "variant-overview"], queryFn: () => readInventory({ data: { productId: initial!.id } }), enabled: !!initial && values.variants.length === 0 });
  const physicalSimpleStock = simpleInventory.data?.variants.filter(v => v.isActive).reduce((n, v) => n + v.onHand, 0);

  const patch = useCallback((p: Partial<AdminProductValues>) => {
    setValues((v) => calculatedProduct({ ...v, ...p }));
    setDirty(true);
  }, []);

  const [renameConfirm, setRenameConfirm] = useState<Array<{ label: string; from: string; to: string }> | null>(null);
  const [savedSkus, setSavedSkus] = useState<string[]>(() => (initial?.variants ?? []).map((v) => v.sku));
  // Adding, removing, reactivating or renaming variants waits for an explicit Save.
  const variantStructureChanged = useMemo(() => {
    const list = values.variants ?? [];
    const originals = list.map((v) => v.original_sku ?? "").filter(Boolean);
    return (
      list.some((v) => !v.original_sku || v.reactivate || v.sku.trim().toUpperCase() !== (v.original_sku ?? "").toUpperCase()) ||
      savedSkus.some((sku) => !originals.includes(sku))
    );
  }, [values.variants, savedSkus]);

  const [zeroPriceConfirm, setZeroPriceConfirm] = useState<{ warnings: string[]; renamesConfirmed: boolean } | null>(null);
  const [lastPriceValues, setLastPriceValues] = useState<AdminProductValues | null>(() => initial ? toValues(initial) : null);
  const commit = useCallback(
    async (silent = false, confirmed = false, zeroConfirmed = false) => {
      const renames = (values.variants ?? [])
        .filter((v) => v.original_sku && v.sku.trim() && v.sku.trim().toUpperCase() !== v.original_sku.toUpperCase())
        .map((v) => ({ label: variantLabel(v), from: v.original_sku!, to: v.sku.trim() }));
      if ((values.variants ?? []).some((v) => !v.size.trim())) {
        setErrors({ variants: "Every variant needs a size or label." });
        if (!silent) { setTab("variants"); toast.error("Every variant needs a size or label"); }
        return false;
      }
      if (renames.length && !confirmed) {
        // A saved SKU only changes after the administrator has seen exactly what changes.
        if (!silent) setRenameConfirm(renames);
        return false;
      }
      const priceWarnings = variantPriceWarnings(values);
      if (silent && priceWarnings.length) return false; // Incomplete typing never overwrites established prices through autosave.
      if (publicationPriceReviewNeeded(values, lastPriceValues) && priceWarnings.length && !zeroConfirmed) {
        if (!silent) setZeroPriceConfirm({ warnings: priceWarnings, renamesConfirmed: confirmed });
        return false;
      }
      const parsed = adminProductSchema.safeParse({
        ...values,
        ...(renames.length ? { confirm_sku_changes: true } : {}),
        ...(zeroConfirmed ? { confirm_zero_prices: true } : {}),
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
        setLastPriceValues(saved);
        setLastSaved(new Date().toLocaleTimeString());
        // The server assigns the SKU of a new product and of new variants; saved ones come back unchanged.
        const sent = parsed.data.variants;
        const { confirm_sku_changes: _confirmed, ...clean } = parsed.data;
        const nextValues = { ...clean, sku: saved.sku || clean.sku };
        setValues((v) => ({
          ...v,
          sku: saved.sku || v.sku,
          variants: (v.variants ?? []).map((row) => {
            const index = sent.findIndex((x) => x.key === row.key);
            const stored = index >= 0 ? saved.variants[index] : undefined;
            if (!stored) return row;
            const { reactivate: _r, ...rest } = row;
            const untouched = row.sku.trim().toUpperCase() === (sent[index]?.sku ?? "").trim().toUpperCase();
            return { ...rest, sku: untouched ? stored.sku : row.sku, original_sku: stored.sku, stock: stored.stock, ...(row.price === sent[index]?.price && JSON.stringify(row.attributes) === JSON.stringify(sent[index]?.attributes) ? { attributes: stored.attributes } : {}) };
          }),
        }));
        setSavedSkus(saved.variants.map((x) => x.sku));
        onSaved(nextValues);

        if (!silent) toast.success("Product saved");
        return true;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not save the product");
        return false;
      }
    },
    [values, save, onSaved, CATEGORIES, lastPriceValues],
  );

  // Autosave (existing products only)
  useEffect(() => {
    if (!autosave || !dirty || !initial || variantStructureChanged) return;
    const t = setTimeout(() => void commit(true), 1500);
    return () => clearTimeout(t);
  }, [autosave, dirty, initial, commit, variantStructureChanged]);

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

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // New products: the suggested SKU follows category, design and colour until it is typed over or saved.
  const suggestSku = useServerFn(adminSuggestSku);
  const [skuTouched, setSkuTouched] = useState(false);
  const skuBasis = `${values.categories[0] ?? ""}|${values.brand ?? ""}|${values.colour ?? ""}`;
  useEffect(() => {
    if (initial || skuTouched) return;
    let stale = false;
    const t = setTimeout(() => {
      void suggestSku({ data: { categories: values.categories, colour: values.colour ?? "", brand: values.brand ?? "" } })
        .then((r) => { if (!stale && r.sku) setValues((v) => (v.sku === r.sku ? v : { ...v, sku: r.sku })); })
        .catch(() => undefined);
    }, 350);
    return () => { stale = true; clearTimeout(t); };
  }, [skuBasis, initial, skuTouched]); // eslint-disable-line react-hooks/exhaustive-deps

  // Saved products: the SKU only changes through this previewed, confirmed action.
  const regenPreviewFn = useServerFn(adminSkuRegenerationPreview);
  const regenApplyFn = useServerFn(adminRegenerateSku);
  const [regen, setRegen] = useState<Awaited<ReturnType<typeof adminSkuRegenerationPreview>> | null>(null);
  const [regenPrefixes, setRegenPrefixes] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const openRegen = async () => {
    if (dirty) { toast.error("Save your changes first, then regenerate the SKU."); return; }
    try {
      const preview = await regenPreviewFn({ data: { slug: values.slug } });
      if (!preview.changed) { toast.message("The SKU already matches this product's category, design and colour."); return; }
      setRegenPrefixes(false);
      setRegen(preview);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not prepare the SKU preview");
    }
  };
  const applyRegen = async () => {
    if (!regen) return;
    setRegenBusy(true);
    try {
      const saved = await regenApplyFn({ data: { slug: values.slug, expected: regen.proposed, updateVariantPrefixes: regenPrefixes } });
      setValues((v) => ({ ...v, sku: saved.sku, variants: saved.variants.map((x, i) => ({ ...x, original_sku: x.sku, key: v.variants[i]?.key ?? newKey() })) }));
      setSavedSkus(saved.variants.map((x) => x.sku));
      void queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      void queryClient.invalidateQueries({ queryKey: ["product-inventory"] });
      void queryClient.invalidateQueries({ queryKey: ["till-catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["barcode-aliases"] });
      setRegen(null);
      toast.success(`SKU changed to ${saved.sku}. Old barcodes keep scanning; print new labels.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not regenerate the SKU");
    } finally {
      setRegenBusy(false);
    }
  };

  // New products: offer (never apply) templates linked to the chosen category.
  const templateQuery = useVariantTemplates(!initial);
  const [templateOffer, setTemplateOffer] = useState<string | null>(null);
  const [dismissedTemplates, setDismissedTemplates] = useState(false);
  const offered = !initial && !dismissedTemplates && (values.variants ?? []).length === 0
    ? templatesForCategories(templateQuery.data?.templates ?? [], values.categories, categoryTree.ancestry)
    : [];

  const printLabels = (skus: string[]) => {
    if (dirty) { toast.error("Save your changes first. Labels are printed from saved data."); return; }
    if (!skus.length) return;
    void navigate({ to: "/admin/printing", search: { tab: "print", skus: skus.join(",") } });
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

      {offered.length > 0 && (
        <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-4 py-3" role="region" aria-label="Variant template suggestion">
          <div className="min-w-0 text-sm">
            <p className="font-medium">{offered.length === 1 ? `Apply ${offered[0]!.name} template?` : "Apply a variant template?"}</p>
            <p className="text-muted-foreground">
              {offered.length === 1
                ? `${offered[0]!.rows.length} predefined variant${offered[0]!.rows.length === 1 ? "" : "s"}: ${offered[0]!.rows.map((r) => r.label).join(", ")}. You review them before anything is added.`
                : `${offered.length} templates match this category. Choose one and review it before anything is added.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {offered.slice(0, 4).map((t) => (
              <Button key={t.id} type="button" size="sm" onClick={() => setTemplateOffer(t.id)}>{offered.length === 1 ? "Apply Template" : t.name}</Button>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => setDismissedTemplates(true)}>No Thanks</Button>
          </div>
        </div>
      )}
      {templateOffer && (
        <ApplyTemplateDialog
          productId={null}
          parentSku={values.sku ?? ""}
          productColour={values.colour ?? ""}
          productPrice={Number(values.price) || 0}
          productWeight={Number(values.weight_kg) || 0}
          existing={variants}
          inactive={[]}
          initialTemplateId={templateOffer}
          onApply={(rows, weight) => { patch({ variants: [...variants, ...rows], ...(weight != null ? { weight_kg: weight } : {}) }); setTab("variants"); }}
          onManage={() => undefined}
          onClose={() => setTemplateOffer(null)}
        />
      )}
      {renameConfirm && (
        <Dialog open onOpenChange={(open) => { if (!open) setRenameConfirm(null); }}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-lg">
            <DialogHeader>
              <DialogTitle>Confirm SKU change</DialogTitle>
              <DialogDescription>Saved SKUs are permanent. These change only because you edited them.</DialogDescription>
            </DialogHeader>
            <table className="w-full text-sm" aria-label="SKU changes">
              <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1 font-normal">Variant</th><th className="py-1 font-normal">Current SKU and barcode</th><th className="py-1 font-normal">New</th></tr></thead>
              <tbody>{renameConfirm.map((r) => <tr key={r.from} className="border-t border-border"><td className="py-1.5 pr-2">{r.label}</td><td className="py-1.5 pr-2 font-mono text-xs">{r.from}</td><td className="py-1.5 font-mono text-xs">{r.to}</td></tr>)}</tbody>
            </table>
            <p className="text-xs text-muted-foreground">Each variant keeps its stock and history. The old barcode keeps scanning at the till, and a new label is flagged for printing.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRenameConfirm(null)}>Cancel</Button>
              <Button onClick={() => { setRenameConfirm(null); void commit(false, true); }}>Change {renameConfirm.length} SKU{renameConfirm.length === 1 ? "" : "s"} and save</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {regen && (
        <Dialog open onOpenChange={(open) => { if (!open) setRegen(null); }}>
          <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto">
            <DialogHeader>
              <DialogTitle>Regenerate SKU</DialogTitle>
              <DialogDescription>Rebuilds the SKU from this product's current category, design and colour. Nothing changes until you confirm.</DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Existing SKU</dt><dd className="font-mono">{regen.current}</dd>
              <dt className="text-muted-foreground">Proposed SKU</dt><dd className="font-mono font-medium">{regen.proposed}</dd>
            </dl>
            {regen.variants.length > 0 ? (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={regenPrefixes} onCheckedChange={setRegenPrefixes} />
                  Also update variant SKUs that start with the product SKU
                </label>
                <table className="w-full text-sm" aria-label="Affected variant SKUs">
                  <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1 font-normal">Variant</th><th className="py-1 font-normal">SKU and barcode now</th><th className="py-1 font-normal">After</th></tr></thead>
                  <tbody>
                    {regen.variants.map((v) => (
                      <tr key={v.sku} className="border-t border-border">
                        <td className="py-1.5 pr-2">{v.label}</td>
                        <td className="py-1.5 pr-2 font-mono text-xs">{v.sku}</td>
                        <td className="py-1.5 font-mono text-xs">{regenPrefixes && v.proposed ? v.proposed : <span className="font-sans text-muted-foreground">{v.proposed ? "Kept" : "Kept (independent SKU)"}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <p className="text-sm">Barcode: <span className="font-mono">{regen.current}</span> → <span className="font-mono">{regen.proposed}</span></p>
            )}
            <p className="text-xs text-muted-foreground">
              {regen.variants.length === 0 || regenPrefixes
                ? "Every changed SKU gets a new barcode. Old barcodes keep scanning, and each changed item is flagged for a new label."
                : "Variant barcodes and labels stay as they are."}
              {" "}Stock, history and product identity are kept.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRegen(null)}>Cancel</Button>
              <Button disabled={regenBusy} onClick={() => void applyRegen()}>{regenBusy ? <Loader2 className="animate-spin" /> : null} Change SKU to {regen.proposed}</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {zeroPriceConfirm && <Dialog open onOpenChange={o => { if (!o) setZeroPriceConfirm(null); }}><DialogContent><DialogHeader><DialogTitle>Review variant prices before publishing</DialogTitle><DialogDescription>Zero-priced variants are intentionally free. Missing prices must be entered before publishing.</DialogDescription></DialogHeader><ul className="space-y-1 text-sm">{zeroPriceConfirm.warnings.map(x => <li key={x}>{x}</li>)}</ul><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setZeroPriceConfirm(null); setTab("variants"); }}>Review prices</Button><Button disabled={values.variants.some(v => v.attributes["price_source"] === "missing")} onClick={() => { setZeroPriceConfirm(null); void commit(false, zeroPriceConfirm.renamesConfirmed, true); }}>Confirm intentionally zero-priced variants</Button></div></DialogContent></Dialog>}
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
            hint={initial
              ? "Permanent once saved. It does not change when the category, design or colour changes; use Regenerate SKU to change it on purpose."
              : "Suggested from the primary category, design and colour. You can type your own; it becomes permanent when you save."}
          >
            <div className="flex flex-wrap gap-2">
              <Input
                id="p-sku"
                value={values.sku ?? ""}
                maxLength={60}
                readOnly={!!initial}
                placeholder="Generated on save"
                className={cn("min-w-40 flex-1 font-mono", initial && "bg-muted/50 text-muted-foreground")}
                onChange={(e) => { setSkuTouched(true); patch({ sku: e.target.value.toUpperCase().replace(/\s+/g, "") }); }}
              />
              {initial && <Button type="button" variant="outline" onClick={() => void openRegen()}><RotateCcw /> Regenerate SKU</Button>}
              {!initial && skuTouched && <Button type="button" variant="ghost" onClick={() => setSkuTouched(false)}>Use suggestion</Button>}
            </div>
            {variants.length === 0 && <BarcodePreview code={values.sku ?? ""} />}
          </Field>

          {variants.length > 0 ? (
            <div className="space-y-2 text-sm">
              <p className="font-medium">Variant stock</p>
              <p className="text-muted-foreground">
                Stock is kept per variant and location. View, transfer or correct it from the Stock column in the Variants tab, or in “Stock by location” below.
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => setTab("variants")}>Open Variants</Button>
            </div>
          ) : (
            <Field
              label="Stock"
              hint={initial ? "Read-only physical total. Use Stock by location below to correct a count or transfer stock." : simpleStockUnit === "metre" ? "Metres on hand" : "Whole units on hand"}
              htmlFor="p-stock"
              error={errors.stock}
            >
              <Input
                id="p-stock"
                readOnly={!!initial || !!draft}
                type="number"
                min={0}
                step={simpleStockUnit === "metre" ? 0.1 : 1}
                value={initial ? physicalSimpleStock ?? values.stock : values.stock}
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
          {variants.length > 0 && <VariantCalculationMode values={values} kind="price" existing={!!initial} onChange={patch} />}
          <Field label="Regular price (USD)" error={errors.price} htmlFor="p-price">
            <Input
              id="p-price"
              type="number"
              min={0}
              step={0.5}
              value={values.price}
              readOnly={variants.length > 0 && values.price_mode === "automatic"}
              onChange={(e) => patch({ price: Number(e.target.value) })}
            />
          </Field>
          <Field label="Sale price (USD)" htmlFor="p-sale">
            <Input
              id="p-sale"
              type="number"
              min={0}
              step={0.5}
              disabled={variants.length > 0}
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
          {variants.length > 0 && <VariantCalculationMode values={values} kind="weight" existing={!!initial} onChange={patch} />}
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
              readOnly={variants.length > 0 && values.weight_mode === "automatic"}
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
          <VariantTable
            productId={initial?.id ?? null}
            parentSku={values.sku ?? ""}
            productColour={values.colour ?? ""}
            productPrice={Number(values.price) || 0}
            productWeight={Number(values.weight_kg) || 0}
            mainImage={values.images?.[0] ?? ""}
            unit={simpleStockUnit}
            categories={values.categories}
            variants={variants}
            onChange={setVariants}
            onProductWeight={(weight_kg) => patch({ weight_kg })}
            onPrintLabels={printLabels}
            onOpenInventory={() => setTab("inventory")}
            focusedVariant={focusedVariant}
            unsaved={dirty}
            error={errors.variants}
          />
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
