import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle, ChevronDown, ChevronRight, Columns3, Copy, GripVertical, Layers, Link2, MoreHorizontal, Pencil, Plus, Printer, Sparkles, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MediaSelector } from "@/components/admin/media/MediaLibrary";
import { BarcodePreview } from "@/components/admin/products/BarcodePreview";
import { useAdminPrefs, useSavePrefs } from "@/lib/admin-products-client";
import type { AdminVariant } from "@/lib/admin-products.types";
import { mediaUrl } from "@/lib/media-library";
import { formatAmountNumber, parseAmountInput, sanitizeAmountInput } from "@/lib/money-input";
import { formatStockQuantity } from "@/lib/stock-quantity";
import { adminCheckVariantSkus, adminVariantOverview, adminVariantRemovalCheck } from "@/lib/variant-admin.functions";
import {
  OPTIONAL_VARIANT_COLUMNS, applyBulkEdit, heaviestVariantWeight, proposeVariantSku, visibleVariantColumns, weightState,
  type BulkEdit, type VariantColumn,
} from "@/lib/variant-rules";
import { cn } from "@/lib/utils";
import { draftVariant, reactivated, rowKey, variantLabel, type InactiveVariant } from "./draft";
import { VariantGenerator } from "./VariantGenerator";
import { VariantImageCell } from "./VariantImageCell";
import { VariantStockPanel } from "./VariantStockPanel";
import { ApplyTemplateDialog, SaveTemplateDialog, TemplateManagerDialog, useVariantTemplates } from "./VariantTemplates";

const COLUMN_LABEL: Record<VariantColumn, string> = { image: "Image", size: "Size / Label", colour: "Colour", material: "Material", sku: "SKU", price: "Price (USD)", stock: "Stock", weight: "Weight (kg)" };
const COLUMN_WIDTH: Record<VariantColumn, string> = { image: "64px", size: "minmax(150px,2fr)", colour: "minmax(90px,1fr)", material: "minmax(90px,1fr)", sku: "minmax(170px,2fr)", price: "92px", stock: "76px", weight: "136px" };

/** Enter confirms the field without saving the product; Escape puts back the value it had on focus. */
function CellInput({ value, onChange, className, ...rest }: Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & { value: string; onChange: (value: string) => void }) {
  const before = useRef(value);
  return (
    <Input
      {...rest}
      value={value}
      className={cn("h-9 px-2", className)}
      onFocus={() => { before.current = value; }}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onChange(before.current); e.currentTarget.blur(); }
      }}
    />
  );
}

/** Money is shown as 1,234.00 and parsed back when the field is left. */
function MoneyCell({ value, onChange, ...rest }: Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & { value: number | null; onChange: (value: number, missing: boolean) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <CellInput
      {...rest}
      inputMode="decimal"
      className="text-right tabular-nums"
      value={text ?? (value == null ? "" : formatAmountNumber(value))}
      onChange={(next) => { setText(sanitizeAmountInput(next)); onChange(parseAmountInput(next), next.trim() === ""); }}
      onBlur={() => setText(null)}
    />
  );
}

export type VariantTableProps = {
  productId: string | null;
  parentSku: string;
  productColour: string;
  productPrice: number;
  productWeight: number;
  mainImage: string;
  unit: "metre" | "piece";
  categories: string[];
  variants: AdminVariant[];
  onChange: (next: AdminVariant[]) => void;
  onProductWeight: (weight: number) => void;
  onPrintLabels: (skus: string[]) => void;
  onOpenInventory: () => void;
  focusedVariant?: string | undefined;
  unsaved: boolean;
  error?: string | undefined;
};

export function VariantTable(props: VariantTableProps) {
  const { productId, parentSku, productColour, productPrice, productWeight, mainImage, unit, variants, onChange } = props;
  const overviewFn = useServerFn(adminVariantOverview);
  const overview = useQuery({
    queryKey: ["product-inventory", productId, "variant-overview"],
    queryFn: () => overviewFn({ data: { productId: productId! } }),
    enabled: !!productId,
  });
  const templates = useVariantTemplates();
  const abbreviations = useMemo(() => (templates.data?.abbreviations ?? []).filter((a) => a.is_active), [templates.data]);
  const prefs = useAdminPrefs();
  const savePrefs = useSavePrefs();
  const savedColumns = prefs.data?.variant_columns ?? [];
  const columns = visibleVariantColumns(variants, savedColumns);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [manualSku, setManualSku] = useState<Set<string>>(new Set());
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set());
  const [highlight, setHighlight] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [dialog, setDialog] = useState<null | "generate" | "apply" | "save" | "manage" | "bulk" | "weight">(null);
  const [stockFor, setStockFor] = useState<string | null>(null);
  const [barcodeFor, setBarcodeFor] = useState<string | null>(null);
  const [removal, setRemoval] = useState<null | { keys: string[]; blocks: Array<{ sku: string; reasons: string[] }> }>(null);
  const dragKey = useRef<string | null>(null);

  const keys = variants.map(rowKey);
  const saved = (v: AdminVariant) => !!v.original_sku && !v.reactivate;
  const bySku = useMemo(() => new Map((overview.data?.variants ?? []).map((v) => [v.sku, v])), [overview.data]);
  const inactive: InactiveVariant[] = (overview.data?.variants ?? [])
    .filter((v) => !v.isActive && !v.isDefault && !variants.some((x) => (x.original_sku || x.sku).toUpperCase() === v.sku.toUpperCase()))
    .map((v) => ({ sku: v.sku, size: v.size, colour: v.colour, material: v.material, price: v.price, weight_kg: v.weight_kg, image: v.image, onHand: v.onHand, attributes: v.attributes }));
  const stockOf = (v: AdminVariant) => (v.original_sku ? bySku.get(v.original_sku)?.onHand ?? v.stock : v.stock);
  const fmtStock = (n: number) => `${formatStockQuantity(n, unit)}${unit === "metre" ? " m" : ""}`;

  // Deep link from the Media Library: open the variant it points to.
  useEffect(() => {
    if (!props.focusedVariant) return;
    const index = variants.findIndex((v) => v.sku === props.focusedVariant);
    const v = variants[index];
    if (!v) return;
    setExpanded(rowKey(v, index));
    setHighlight(rowKey(v, index));
    document.getElementById(`variant-${props.focusedVariant}`)?.scrollIntoView({ block: "center" });
  }, [props.focusedVariant]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focusKey) return;
    document.getElementById(`v-size-${focusKey}`)?.focus();
    setFocusKey(null);
  }, [focusKey]);

  const suggest = (v: AdminVariant) => proposeVariantSku(parentSku, v, { abbreviations, productColour, ...(v.duplicate_suffix ? { suffix: v.duplicate_suffix } : {}) });

  // Unsaved rows follow the product SKU while it is still a suggestion; saved SKUs never move.
  useEffect(() => {
    let changed = false;
    const next = variants.map((v, i) => {
      if (v.original_sku || manualSku.has(rowKey(v, i)) || !v.size.trim()) return v;
      const sku = suggest(v);
      if (sku === v.sku) return v;
      changed = true;
      return { ...v, sku };
    });
    if (changed) onChange(next);
  }, [parentSku, abbreviations]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (key: string, patch: Partial<AdminVariant>) =>
    onChange(variants.map((v, i) => {
      if (rowKey(v, i) !== key) return v;
      const next = { ...v, ...patch };
      if (!v.original_sku && !manualSku.has(key) && !("sku" in patch) && ("size" in patch || "colour" in patch || "material" in patch)) next.sku = suggest(next);
      return next;
    }));
  const typeSku = (key: string, sku: string) => {
    setManualSku(new Set(manualSku).add(key));
    update(key, { sku: sku.toUpperCase().replace(/\s+/g, "") });
  };

  const add = () => {
    const row = draftVariant();
    onChange([...variants, row]);
    setFocusKey(row.key ?? null);
    setHighlight(row.key ?? null);
  };
  const duplicate = (index: number) => {
    const source = variants[index];
    if (!source) return;
    // A copy is a new variant: no identity, no stock, no barcode. The photograph reference is shared, not copied.
    const copy = draftVariant({ size: source.size, colour: source.colour, material: source.material, price: source.price, weight_kg: source.weight_kg, image: source.image, attributes: { ...source.attributes } });
    copy.sku = suggest(copy);
    onChange([...variants.slice(0, index + 1), copy, ...variants.slice(index + 1)]);
    setFocusKey(copy.key ?? null);
    setHighlight(copy.key ?? null);
    toast.message("Duplicate added", { description: "Change its label so it differs from the original, then check its SKU." });
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= variants.length || from === to) return;
    const next = [...variants];
    const [row] = next.splice(from, 1);
    if (row) next.splice(to, 0, row);
    onChange(next);
  };

  const removalFn = useServerFn(adminVariantRemovalCheck);
  const askRemove = async (removeKeys: string[]) => {
    const rows = variants.filter((v, i) => removeKeys.includes(rowKey(v, i)));
    const existing = rows.filter(saved);
    if (!existing.length) {
      // Unsaved rows hold nothing yet.
      onChange(variants.filter((v, i) => !removeKeys.includes(rowKey(v, i))));
      setSelected(new Set());
      return;
    }
    try {
      const blocks = productId ? await removalFn({ data: { productId, skus: existing.map((v) => v.original_sku!) } }) : [];
      setRemoval({ keys: removeKeys, blocks });
    } catch {
      toast.error("Could not check whether these variants can be deactivated.");
    }
  };

  // SKU clashes: inside this product at once, elsewhere after a short pause.
  const toCheck = variants.filter((v) => v.sku.trim() && (!v.original_sku || v.sku.toUpperCase() !== v.original_sku.toUpperCase()));
  const checkKey = toCheck.map((v) => `${v.original_sku ?? ""}>${v.sku}`).join("|");
  const [debounced, setDebounced] = useState(checkKey);
  useEffect(() => { const t = setTimeout(() => setDebounced(checkKey), 400); return () => clearTimeout(t); }, [checkKey]);
  const checkFn = useServerFn(adminCheckVariantSkus);
  const clashes = useQuery({
    queryKey: ["variant-sku-check", productId, "table", debounced],
    queryFn: () => checkFn({ data: { productId, entries: toCheck.map((v) => ({ sku: v.sku.trim(), original: v.original_sku ?? "" })) } }),
    enabled: debounced === checkKey && toCheck.length > 0,
    staleTime: 10_000,
  });
  const counts = new Map<string, number>();
  for (const v of variants) if (v.sku.trim()) counts.set(v.sku.trim().toUpperCase(), (counts.get(v.sku.trim().toUpperCase()) ?? 0) + 1);
  const skuProblem = (v: AdminVariant): string | undefined => {
    const sku = v.sku.trim();
    if (!sku) return v.size.trim() ? "Enter a SKU for this variant" : undefined;
    if ((counts.get(sku.toUpperCase()) ?? 0) > 1) return `SKU "${sku}" is used by more than one variant`;
    if (sku.toUpperCase() === parentSku.trim().toUpperCase()) return "A variant cannot use the product's own SKU";
    return (clashes.data ?? []).find((c) => c.sku.toUpperCase() === sku.toUpperCase())?.reason;
  };

  const total = variants.reduce((n, v) => n + stockOf(v), 0);
  const selectedRows = variants.filter((v, i) => selected.has(rowKey(v, i)));
  const printable = (rows: AdminVariant[]) => rows.filter(saved).map((v) => v.original_sku!);
  const toggleColumn = (c: VariantColumn, on: boolean) =>
    savePrefs.mutate({ variant_columns: [...savedColumns.filter((x) => x !== `+${c}` && x !== `-${c}`), `${on ? "+" : "-"}${c}`] });
  const template = `28px 20px 28px ${columns.map((c) => COLUMN_WIDTH[c]).join(" ")} 36px`;
  const heaviest = heaviestVariantWeight(variants);
  const stockVariant = stockFor ? bySku.get(stockFor) : undefined;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={add}><Plus /> Add Variant</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setDialog("generate")}><Sparkles /> Generate Variants</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setDialog("apply")}><Layers /> Apply Template</Button>
        <Button type="button" variant="outline" size="sm" disabled={variants.length === 0} onClick={() => setDialog("save")}>Save as Template</Button>
        <Button type="button" variant="outline" size="sm" disabled={selected.size === 0} title={selected.size ? undefined : "Tick the variants to change first"} onClick={() => setDialog("bulk")}><Pencil /> Bulk Edit</Button>
        <Button type="button" variant="outline" size="sm" disabled={printable(selected.size ? selectedRows : variants).length === 0} onClick={() => props.onPrintLabels(printable(selected.size ? selectedRows : variants))}><Printer /> Print Labels</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button type="button" variant="outline" size="sm"><Columns3 /> Columns</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Optional columns</DropdownMenuLabel>
            {OPTIONAL_VARIANT_COLUMNS.map((c) => (
              <DropdownMenuCheckboxItem key={c} checked={columns.includes(c)} onCheckedChange={(on) => toggleColumn(c, on)} onSelect={(e) => e.preventDefault()}>{COLUMN_LABEL[c]}</DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={savedColumns.length === 0} onSelect={() => savePrefs.mutate({ variant_columns: [] })}>Reset to automatic</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span role="status">{variants.length} variant{variants.length === 1 ? "" : "s"} · {fmtStock(total)} in stock</span>
        <span className="flex flex-wrap items-center gap-3">
          {props.unsaved && <span className="flex items-center gap-1.5 font-medium text-foreground"><span className="size-2 rounded-full bg-primary" aria-hidden />Unsaved changes</span>}
          {heaviest != null && heaviest !== productWeight && <button type="button" className="underline underline-offset-2" onClick={() => setDialog("weight")}>Set product weight to heaviest variant</button>}
        </span>
      </div>
      {props.error && <p className="text-sm text-destructive" role="alert">{props.error}</p>}
      {productWeight <= 0 && variants.some((v) => v.weight_kg <= 0) && (
        <p className="flex items-center gap-2 text-sm text-destructive" role="alert"><AlertTriangle className="size-4" />Some variants have no weight and the product has none either; shipping cannot be calculated for them.</p>
      )}

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm" role="toolbar" aria-label="Selected variants">
          <span className="font-medium">{selected.size} selected</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setDialog("bulk")}>Bulk edit</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onChange(applyBulkEdit(variants, (v, i) => selected.has(rowKey(v, i)), { type: "image", value: "" }))}>Revert to main image</Button>
          <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={() => void askRemove([...selected])}>Remove</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}><X /> Clear</Button>
        </div>
      )}

      {variants.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">This product has no variants. Add one, generate a set, or apply a template.</p>
      ) : (
        <div className="rounded-md border border-border" style={{ "--variant-cols": template } as React.CSSProperties}>
          <div className="sticky top-0 z-10 hidden items-center gap-2 border-b border-border bg-card px-2 py-2 text-xs text-muted-foreground md:grid md:grid-cols-(--variant-cols)" role="row">
            <Checkbox aria-label="Select all variants" checked={selected.size === variants.length ? true : selected.size ? "indeterminate" : false}
              onCheckedChange={(on) => setSelected(on ? new Set(keys) : new Set())} />
            <span /><span />
            {columns.map((c) => <span key={c} className={cn(["price", "stock"].includes(c) && "text-right")}>{COLUMN_LABEL[c]}</span>)}
            <span />
          </div>
          {variants.map((v, i) => {
            const key = rowKey(v, i);
            const label = variantLabel(v);
            const isSaved = saved(v);
            const open = expanded === key;
            const problem = skuProblem(v);
            const renamed = !!v.original_sku && v.sku.trim().toUpperCase() !== v.original_sku.toUpperCase();
            const skuLocked = !!v.original_sku && !unlocked.has(key);
            const weight = weightState(v.weight_kg, productWeight);
            const live = v.original_sku ? bySku.get(v.original_sku) : undefined;
            const field = (c: VariantColumn, detail = false) => {
              const id = `v-${c}-${key}${detail ? "-d" : ""}`;
              switch (c) {
                case "image":
                  return <VariantImageCell label={label} image={v.image} mainImage={mainImage} suggestedSku={v.sku || parentSku} onChange={(image) => update(key, { image })} size={detail ? 200 : 60} />;
                case "size":
                  return <CellInput id={id} aria-label={`Size / Label for ${label}`} aria-invalid={!v.size.trim()} value={v.size} maxLength={60} placeholder="e.g. 50 x 50 cm" onChange={(size) => update(key, { size })} />;
                case "colour":
                  return <CellInput id={id} aria-label={`Colour for ${label}`} value={v.colour} maxLength={60} onChange={(colour) => update(key, { colour })} />;
                case "material":
                  return <CellInput id={id} aria-label={`Material for ${label}`} value={v.material} maxLength={60} onChange={(material) => update(key, { material })} />;
                case "sku":
                  return (
                    <div className="min-w-0">
                      <CellInput id={id} aria-label={`SKU for ${label}`} aria-invalid={!!problem} readOnly={skuLocked} title={skuLocked ? "Saved SKUs are permanent. Use “Change SKU” in the row menu to change it on purpose." : undefined}
                        className={cn("font-mono text-xs", skuLocked && "bg-muted/50 text-muted-foreground", problem && "border-destructive")} value={v.sku} maxLength={60} placeholder="Suggested from the label" onChange={(sku) => typeSku(key, sku)} />
                      {problem ? <p className="mt-0.5 text-xs text-destructive" role="alert">{problem}</p> : renamed ? <p className="mt-0.5 truncate text-xs text-muted-foreground" title={`Was ${v.original_sku}`}>Was {v.original_sku} · confirm on save</p> : null}
                    </div>
                  );
                case "price":
                  return <MoneyCell id={id} aria-label={`Price (USD) for ${label}`} placeholder="Not specified" title={v.attributes["price_source"] === "product" ? "Price copied from the product when applying the template." : undefined} value={v.attributes["price_source"] === "missing" ? null : v.price} onChange={(price, missing) => update(key, { price, attributes: { ...v.attributes, price_source: missing ? "missing" : "explicit", zero_price_confirmed: "" } })} />;
                case "stock":
                  return v.original_sku ? (
                    <button type="button" className="h-9 w-full rounded-md border border-transparent px-2 text-right text-sm tabular-nums underline decoration-dotted underline-offset-4 hover:border-border" aria-label={`Stock for ${label}: ${fmtStock(stockOf(v))}. View by location`}
                      title="Stock is kept per location. Click to view, transfer or correct it." onClick={() => setStockFor(v.original_sku!)}>{fmtStock(stockOf(v))}</button>
                  ) : (
                    <CellInput id={id} aria-label={`Opening stock for ${label}`} type="number" min={0} step={unit === "metre" ? 0.1 : 1} className="text-right tabular-nums" value={String(v.stock)} onChange={(stock) => update(key, { stock: Math.max(0, Number(stock) || 0) })} />
                  );
                case "weight":
                  return (
                    <div className="relative min-w-0">
                      <CellInput id={id} aria-label={`Weight (kg) for ${label}`} type="number" min={0} step={0.01} className={cn("text-right tabular-nums", weight === "inherited" && "pr-7 text-muted-foreground")} value={v.weight_kg > 0 ? String(v.weight_kg) : ""} placeholder={productWeight > 0 ? String(productWeight) : "—"}
                        onChange={(w) => update(key, { weight_kg: Math.max(0, Number(w) || 0) })} />
                      {weight === "inherited" && <Popover><PopoverTrigger asChild><button type="button" className="absolute right-1 top-1.5 rounded p-1 text-muted-foreground" aria-label={`Inherited weight for ${label}: ${productWeight} kg`} title={`Using product weight (${productWeight} kg). Enter a weight to override.`}><Link2 className="size-3" /></button></PopoverTrigger><PopoverContent className="w-64 text-sm">Shipping uses the product weight of {productWeight} kg. Enter a positive weight for this variant to override it. Clear it or enter zero to inherit again.</PopoverContent></Popover>}
                      {weight === "missing" && <p className="mt-0.5 flex items-center gap-1 text-[11px] text-destructive"><AlertTriangle className="size-3 shrink-0" />No weight</p>}
                    </div>
                  );
              }
            };
            return (
              <div key={key} id={`variant-${v.sku}`} data-variant-row
                className={cn("border-b border-border last:border-b-0 focus-within:bg-muted/40", highlight === key && "bg-accent/40", !isSaved && "border-l-2 border-l-primary")}
                onDragOver={(e) => { if (dragKey.current) e.preventDefault(); }}
                onDrop={() => { const from = keys.indexOf(dragKey.current ?? ""); dragKey.current = null; if (from >= 0) move(from, i); }}>
                <div role="row" aria-label={label} className="grid grid-cols-[auto_auto_60px_minmax(0,1fr)_auto] items-center gap-2 px-2 py-1 md:min-h-[68px] md:grid-cols-(--variant-cols)">
                  <Checkbox aria-label={`Select ${label}`} checked={selected.has(key)} onCheckedChange={(on) => { const next = new Set(selected); if (on) next.add(key); else next.delete(key); setSelected(next); }} />
                  <button type="button" draggable onDragStart={(e) => { dragKey.current = key; e.dataTransfer.setData("text/plain", key); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { dragKey.current = null; }} className="hidden cursor-grab text-muted-foreground md:block" title="Drag to reorder" aria-label={`Drag to reorder ${label}`}><GripVertical className="size-4" /></button>
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} details for ${label}`} onClick={() => setExpanded(open ? null : key)}>{open ? <ChevronDown /> : <ChevronRight />}</Button>
                  {columns.map((c) => <div key={c} className={cn("min-w-0", c !== "image" && "hidden md:block")}>{field(c)}</div>)}
                  {!columns.includes("image") && <div className="md:hidden">{field("image")}</div>}
                  <div className="min-w-0 md:hidden">
                    <p className="truncate text-sm font-medium">{label}</p>
                    <p className="truncate text-xs text-muted-foreground">USD {formatAmountNumber(v.price)} · {fmtStock(stockOf(v))} in stock{!isSaved && " · not saved"}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${label}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setExpanded(key)}>Edit full details</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => duplicate(i)}><Copy /> Duplicate variant</DropdownMenuItem>
                      <DropdownMenuItem disabled={!v.sku} onSelect={() => setBarcodeFor(v.sku)}>View barcode</DropdownMenuItem>
                      <DropdownMenuItem disabled={!isSaved} onSelect={() => props.onPrintLabels([v.original_sku!])}>Print barcode label</DropdownMenuItem>
                      <DropdownMenuItem disabled={!v.sku} onSelect={() => { void navigator.clipboard?.writeText(v.sku); toast.success("SKU copied"); }}>Copy SKU</DropdownMenuItem>
                      {skuLocked && <DropdownMenuItem onSelect={() => { setUnlocked(new Set(unlocked).add(key)); toast.message("SKU unlocked", { description: "The old barcode keeps scanning and a new label will be needed. You confirm the change when you save." }); }}>Change SKU…</DropdownMenuItem>}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem disabled={i === 0} onSelect={() => move(i, i - 1)}>Move up</DropdownMenuItem>
                      <DropdownMenuItem disabled={i === variants.length - 1} onSelect={() => move(i, i + 1)}>Move down</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-destructive" onSelect={() => void askRemove([key])}><Trash2 /> Remove variant</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {open && (
                  <div className="grid gap-4 border-t border-border bg-muted/20 px-4 py-3 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,15rem)]">
                    <div>{field("image", true)}</div>
                    <div className="grid content-start gap-3 sm:grid-cols-2">
                      {(["size", "colour", "material", "sku", "price", "stock", "weight"] as const).map((c) => (
                        <div key={c} className={cn("space-y-1", columns.includes(c) && "md:hidden")}>
                          <Label htmlFor={`v-${c}-${key}-d`} className="text-xs text-muted-foreground">{COLUMN_LABEL[c]}</Label>
                          {field(c, true)}
                        </div>
                      ))}
                      <p className="text-xs text-muted-foreground sm:col-span-2">
                        {!v.original_sku ? "New variant — created when you save the product. It starts with the stock you enter here, at the product's default location."
                          : v.reactivate ? "Inactive variant — reactivated with its original SKU, stock record and history when you save."
                          : `${weight === "explicit" ? `Weight ${v.weight_kg} kg entered for this variant.` : weight === "inherited" ? `Using product weight (${productWeight} kg).` : "No weight at variant or product level."}${live ? ` Available: ${fmtStock(live.available)}.` : ""}${live?.reprintNeeded ? " A new label is needed." : ""}`}
                      </p>
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-muted-foreground">Barcode</p>
                      {v.sku ? <BarcodePreview code={v.sku} /> : <p className="text-sm text-muted-foreground">Created from the SKU.</p>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {variants.length > 0 ? <Button type="button" variant="ghost" size="sm" onClick={add}><Plus /> Add another variant</Button> : <span />}
        {inactive.length > 0 && <Button type="button" variant="ghost" size="sm" aria-expanded={showInactive} onClick={() => setShowInactive(!showInactive)}>{showInactive ? "Hide" : "Show"} inactive variants ({inactive.length})</Button>}
      </div>
      {showInactive && inactive.length > 0 && (
        <ul className="divide-y divide-border rounded-md border border-dashed border-border text-sm" aria-label="Inactive variants">
          {inactive.map((v) => (
            <li key={v.sku} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0"><span className="text-muted-foreground">{variantLabel(v)}</span> <span className="font-mono text-xs">{v.sku}</span></span>
              <Button type="button" variant="outline" size="sm" onClick={() => { const row = reactivated(v); onChange([...variants, row]); setHighlight(row.key ?? null); }}>Reactivate</Button>
            </li>
          ))}
        </ul>
      )}

      {dialog === "generate" && <VariantGenerator productId={productId} parentSku={parentSku} productColour={productColour} productPrice={productPrice} existing={variants} inactive={inactive} abbreviations={abbreviations} onAdd={(rows) => onChange([...variants, ...rows])} onClose={() => setDialog(null)} />}
      {dialog === "apply" && <ApplyTemplateDialog productId={productId} parentSku={parentSku} productColour={productColour} productPrice={productPrice} productWeight={productWeight} existing={variants} inactive={inactive}
        onApply={(rows, weight) => { onChange([...variants, ...rows]); if (weight != null) props.onProductWeight(weight); }} onManage={() => setDialog("manage")} onClose={() => setDialog((d) => (d === "apply" ? null : d))} />}
      {dialog === "save" && <SaveTemplateDialog variants={variants} parentSku={parentSku} categories={props.categories} onClose={() => setDialog(null)} />}
      {dialog === "manage" && <TemplateManagerDialog onClose={() => setDialog(null)} />}
      {dialog === "bulk" && <BulkDialog variants={variants} isSelected={(v, i) => selected.has(rowKey(v, i))} parentSku={parentSku} onApply={(edit) => { onChange(applyBulkEdit(variants, (v, i) => selected.has(rowKey(v, i)), edit)); setDialog(null); }} onClose={() => setDialog(null)} />}
      {dialog === "weight" && heaviest != null && (
        <Dialog open onOpenChange={(o) => { if (!o) setDialog(null); }}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-md">
            <DialogHeader><DialogTitle>Set product weight to heaviest variant</DialogTitle><DialogDescription>Variants without their own weight use the product weight for shipping.</DialogDescription></DialogHeader>
            <p className="text-sm">Product weight: <strong>{productWeight} kg → {heaviest} kg</strong></p>
            <p className="text-xs text-muted-foreground">Variant weights are not changed. The new product weight is saved with the product.</p>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button><Button type="button" onClick={() => { props.onProductWeight(heaviest); setDialog(null); }}>Set to {heaviest} kg</Button></div>
          </DialogContent>
        </Dialog>
      )}
      {stockVariant && overview.data && <VariantStockPanel variant={stockVariant} locations={overview.data.locations} onClose={() => setStockFor(null)} onOpenInventory={() => { setStockFor(null); props.onOpenInventory(); }} />}
      {barcodeFor && (
        <Dialog open onOpenChange={(o) => { if (!o) setBarcodeFor(null); }}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-sm">
            <DialogHeader><DialogTitle>Barcode</DialogTitle><DialogDescription>The barcode is always the SKU. It is drawn when printed, never stored as a picture.</DialogDescription></DialogHeader>
            <BarcodePreview code={barcodeFor} />
          </DialogContent>
        </Dialog>
      )}
      {removal && (
        <Dialog open onOpenChange={(o) => { if (!o) setRemoval(null); }}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-lg">
            <DialogHeader>
              <DialogTitle>{removal.blocks.length ? "These variants cannot be deactivated" : "Deactivate variant?"}</DialogTitle>
              <DialogDescription>{removal.blocks.length ? "Move or correct the stock, or finish the open orders, then try again." : "The variant is switched off when you save. Its SKU, stock record and history are kept, and it can be reactivated under “Show inactive variants”."}</DialogDescription>
            </DialogHeader>
            {removal.blocks.length > 0 && (
              <ul className="space-y-2 text-sm" aria-label="Reasons">
                {removal.blocks.map((b) => <li key={b.sku}><span className="font-mono text-xs">{b.sku}</span>: {b.reasons.join("; ")}</li>)}
              </ul>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRemoval(null)}>{removal.blocks.length ? "Close" : "Cancel"}</Button>
              {!removal.blocks.length && <Button type="button" variant="destructive" onClick={() => { onChange(variants.filter((v, i) => !removal.keys.includes(rowKey(v, i)))); setSelected(new Set()); setRemoval(null); }}>Deactivate on save</Button>}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

const BULK: Array<{ id: BulkEdit["type"] | "price_down"; label: string; kind: "number" | "text" | "image" }> = [
  { id: "price", label: "Set price (USD)", kind: "number" },
  { id: "price_percent", label: "Increase price by %", kind: "number" },
  { id: "price_down", label: "Decrease price by %", kind: "number" },
  { id: "weight", label: "Set weight (kg)", kind: "number" },
  { id: "colour", label: "Set colour", kind: "text" },
  { id: "material", label: "Set material", kind: "text" },
  { id: "image", label: "Assign a shared photograph", kind: "image" },
];

function BulkDialog({ variants, isSelected, parentSku, onApply, onClose }: { variants: AdminVariant[]; isSelected: (v: AdminVariant, i: number) => boolean; parentSku: string; onApply: (edit: BulkEdit) => void; onClose: () => void }) {
  const [id, setId] = useState<(typeof BULK)[number]["id"]>("price");
  const [value, setValue] = useState("");
  const action = BULK.find((b) => b.id === id)!;
  const n = Number(value);
  const edit: BulkEdit | null =
    action.kind === "number" ? (value.trim() === "" || !Number.isFinite(n) || n < 0 ? null
      : id === "price" ? { type: "price", value: n } : id === "weight" ? { type: "weight", value: n } : { type: "price_percent", percent: id === "price_down" ? -n : n })
    : action.kind === "text" ? (id === "colour" ? { type: "colour", value } : { type: "material", value })
    : value ? { type: "image", value } : null;
  const after = edit ? applyBulkEdit(variants, isSelected, edit) : variants;
  const show = (v: AdminVariant) => (id === "weight" ? (v.weight_kg > 0 ? `${v.weight_kg} kg` : "Product weight") : id === "colour" ? v.colour || "—" : id === "material" ? v.material || "—" : id === "image" ? (v.image ? "Own photograph" : "Main image") : `USD ${formatAmountNumber(v.price)}`);
  const count = variants.filter(isSelected).length;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto">
        <DialogHeader><DialogTitle>Bulk edit {count} variant{count === 1 ? "" : "s"}</DialogTitle><DialogDescription>Only the chosen field of the selected variants changes. Stock is never changed here.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-52 flex-1">
            <Select value={id} onValueChange={(next) => { setId(next as typeof id); setValue(""); }}>
              <SelectTrigger aria-label="Change"><SelectValue /></SelectTrigger>
              <SelectContent>{BULK.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {action.kind === "image" ? (
            <MediaSelector query={parentSku} onSelect={(asset) => setValue(mediaUrl(asset))} label={value ? "Choose another photograph" : "Choose from Media Library"} />
          ) : (
            <Input aria-label="New value" className="w-36" type={action.kind === "number" ? "number" : "text"} min={0} step={id === "weight" ? 0.01 : 0.5} value={value} onChange={(e) => setValue(e.target.value)} />
          )}
        </div>
        <table className="w-full text-sm" aria-label="Preview of changes">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1 font-normal">Variant</th><th className="py-1 font-normal">Now</th><th className="py-1 font-normal">After</th></tr></thead>
          <tbody>
            {variants.map((v, i) => isSelected(v, i) && (
              <tr key={rowKey(v, i)} className="border-t border-border"><td className="py-1.5 pr-2">{variantLabel(v)}</td><td className="py-1.5 pr-2 tabular-nums text-muted-foreground">{show(v)}</td><td className="py-1.5 tabular-nums">{edit ? show(after[i] ?? v) : "—"}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="button" disabled={!edit} onClick={() => edit && onApply(edit)}>Apply to {count} variant{count === 1 ? "" : "s"}</Button></div>
      </DialogContent>
    </Dialog>
  );
}
