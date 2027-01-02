import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Minus, Plus, Printer, ScanBarcode, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useCategoryTree } from "@/lib/categories";
import { defaultLabelQuantity, labelHtml, money2, type LabelRates, type LabelRow, type LabelSearch } from "@/lib/print-templates";
import { labelSearch, markLabelsPrinted } from "@/lib/printing.functions";
import { useLabelTemplates } from "./useTemplates";
import { LabelPreview } from "./LabelPreview";
import { Choice } from "./Choice";
import { loadBarcodeRenderer, printLabels } from "./barcode";

type ListItem = LabelRow & { qty: number };

export function LabelPrint({ initialSkus }: { initialSkus?: string[] } = {}) {
  const searchFn = useServerFn(labelSearch);
  const markFn = useServerFn(markLabelsPrinted);
  const tree = useCategoryTree();
  const templates = useLabelTemplates().data ?? [];
  const [templateId, setTemplateId] = useState<string | null>(null);
  const template = templates.find((t) => t.id === templateId) ?? templates.find((t) => t.is_default) ?? templates[0];
  const [text, setText] = useState("");
  const [category, setCategory] = useState("");
  const [minUsd, setMinUsd] = useState("");
  const [maxUsd, setMaxUsd] = useState("");
  const [location, setLocation] = useState<"any" | "SHOP" | "STUDIO">("any");
  const [inStock, setInStock] = useState(false);
  const [preset, setPreset] = useState<"none" | "reprint" | "latestImport">("none");
  const [results, setResults] = useState<{ rows: LabelRow[]; batchAt: string | null; truncated: boolean } | null>(null);
  const [rates, setRates] = useState<LabelRates>({ lkr: null, lkrDate: null, increment: 50, mode: "nearest" });
  const [list, setList] = useState<ListItem[]>([]);
  const [scan, setScan] = useState("");
  const [scanMsg, setScanMsg] = useState("");
  const scanRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const resize = () => {
      if (window.innerWidth < 768) {
        workspace.style.removeProperty("height");
        return;
      }
      const headerBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const top = Math.max(headerBottom, workspace.getBoundingClientRect().top);
      workspace.style.height = `${Math.max(300, window.innerHeight - top - 8)}px`;
    };
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", resize, { passive: true });
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", resize);
    };
  }, []);

  const query = useMemo((): LabelSearch => {
    const q: LabelSearch = { location, inStock, preset };
    if (text.trim()) q.search = text.trim();
    const cats = category ? tree.resolve(category) : null;
    if (cats?.length) q.categories = cats;
    const mn = Number(minUsd), mx = Number(maxUsd);
    if (minUsd && Number.isFinite(mn)) q.minUsd = mn;
    if (maxUsd && Number.isFinite(mx)) q.maxUsd = mx;
    return q;
  }, [text, category, minUsd, maxUsd, location, inStock, preset, tree]);

  const search = useMutation({
    mutationFn: (q: LabelSearch) => searchFn({ data: q }),
    onSuccess: (r) => { setResults(r); setRates(r.rates); },
    onError: () => toast.error("Could not search the products."),
  });
  useEffect(() => {
    const h = setTimeout(() => search.mutate(query), 250);
    return () => clearTimeout(h);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (rows: LabelRow[], qty?: number) => setList((prev) => {
    const next = [...prev];
    for (const r of rows) {
      const i = next.findIndex((x) => x.variantId === r.variantId);
      if (i >= 0) next[i] = { ...next[i]!, qty: Math.min(500, next[i]!.qty + (qty ?? 1)) };
      else next.push({ ...r, qty: qty ?? defaultLabelQuantity(r.shop, r.unit) });
    }
    return next;
  });

  async function onScan() {
    const code = scan.trim();
    setScan("");
    if (!code) return;
    try {
      const r = await searchFn({ data: { code } });
      setRates(r.rates);
      const hit = r.rows[0];
      if (!hit) { setScanMsg(`No product found for “${code}”.`); return; }
      const exists = list.some((x) => x.variantId === hit.variantId);
      add([hit], exists ? 1 : undefined);
      setScanMsg(`${exists ? "1 more label" : "Added"}: ${hit.name}${hit.variant ? ` (${hit.variant})` : ""}`);
    } catch { setScanMsg("Scan could not be checked. Try again."); }
    scanRef.current?.focus();
  }

  // Opened from a product's Variants tab: the chosen saved variants are listed ready to print.
  const preselected = useRef(false);
  useEffect(() => {
    if (preselected.current || !initialSkus?.length) return;
    preselected.current = true;
    void (async () => {
      const found: LabelRow[] = [];
      for (const code of initialSkus) {
        try {
          const r = await searchFn({ data: { code } });
          setRates(r.rates);
          if (r.rows[0]) found.push(r.rows[0]);
        } catch { /* reported below */ }
      }
      add(found);
      setScanMsg(found.length === initialSkus.length ? `${found.length} selected variant${found.length === 1 ? "" : "s"} added.` : `${found.length} of ${initialSkus.length} selected variants could be added.`);
    })();
  }, [initialSkus]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalLabels = list.reduce((n, x) => n + x.qty, 0);
  const mark = useMutation({ mutationFn: (d: { templateId: string | null; items: { variantId: string; quantity: number }[] }) => markFn({ data: d }) });

  async function print() {
    if (!template || !list.length) return;
    const bc = await loadBarcodeRenderer();
    const labels = list.flatMap((x) => Array.from({ length: x.qty }, () => labelHtml(template, x, rates, bc)));
    await printLabels(template.width_mm, template.height_mm, labels);
    if (window.confirm("Did the labels print correctly? Choose OK to clear them from the reprint list.")) {
      try {
        await mark.mutateAsync({ templateId: template.id, items: list.map((x) => ({ variantId: x.variantId, quantity: x.qty })) });
        toast.success(`${totalLabels} labels recorded as printed.`);
        setList([]);
        search.mutate(query);
      } catch { toast.error("The labels printed, but could not be recorded."); }
    }
  }

  const rows = results?.rows ?? [];
  const catOptions = [
    ...tree.groups.map((g) => ({ slug: g.slug, label: g.label, depth: 0 })),
    ...tree.categories.map((c) => ({ slug: c.slug, label: c.label, depth: c.depth ?? 1 })),
  ];

  return (
    <div ref={workspaceRef} className="grid min-h-0 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:gap-8">
      <section aria-label="Products for labels" tabIndex={0} className="min-h-0 min-w-0 space-y-5 md:overflow-y-auto md:overscroll-contain md:pr-2">
        <div className="flex items-center gap-2 rounded-md border bg-muted/30 p-3">
          <ScanBarcode className="shrink-0" />
          <Input ref={scanRef} aria-label="Scan barcode" placeholder="Scan a barcode or type a SKU and press Enter" value={scan}
            onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void onScan(); } }} />
        </div>
        {scanMsg && <p role="status" className="text-sm">{scanMsg}</p>}

        <div className="flex flex-wrap gap-2">
          <span className="self-center text-sm text-muted-foreground">Quick selection</span>
          {([["none", "All products"], ["latestImport", "Latest CSV import"], ["reprint", "Needs reprint"]] as const).map(([v, l]) => (
            <Button key={v} size="sm" variant={preset === v ? "default" : "outline"} onClick={() => setPreset(v)}>{l}</Button>
          ))}
        </div>
        {preset === "latestImport" && (
          <p className="text-xs text-muted-foreground">{results?.batchAt ? `Products from the import on ${new Date(results.batchAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.` : "No CSV import has been recorded yet."}</p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative min-w-0 sm:col-span-2">
            <Input ref={searchRef} aria-label="Search products" placeholder="Name, SKU, colour, collection…" value={text} onChange={(e) => setText(e.target.value)} className="pr-10" />
            {text && <Button size="icon" variant="ghost" aria-label="Clear product search" title="Clear search" className="absolute right-0 top-0 h-9 w-9" onClick={() => { setText(""); searchRef.current?.focus(); }}><X className="size-4" /></Button>}
          </div>
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm">
            <option value="">All categories</option>
            {catOptions.map((c) => <option key={`${c.depth}-${c.slug}`} value={c.slug}>{"\u00A0\u00A0".repeat(c.depth)}{c.label}</option>)}
          </select>
          <div className="flex items-center gap-1">
            <Input aria-label="Minimum USD price" placeholder="USD from" inputMode="decimal" value={minUsd} onChange={(e) => setMinUsd(e.target.value.replace(/[^\d.]/g, ""))} />
            <Input aria-label="Maximum USD price" placeholder="to" inputMode="decimal" value={maxUsd} onChange={(e) => setMaxUsd(e.target.value.replace(/[^\d.]/g, ""))} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Choice label="Stored at" value={location} onChange={(v) => setLocation(v as typeof location)} options={[{ value: "any", label: "Anywhere" }, { value: "SHOP", label: "Shop" }, { value: "STUDIO", label: "Studio" }]} />
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={inStock} onCheckedChange={(v) => setInStock(v === true)} /> In stock only</label>
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{search.isPending && !results ? "Searching…" : `${rows.length} found${results?.truncated ? " (narrow the search to see more)" : ""}`}</p>
          <Button size="sm" variant="outline" disabled={!rows.length} onClick={() => add(rows)}>Add all shown</Button>
        </div>
        <div className={`divide-y rounded-md border ${search.isPending ? "opacity-60" : ""}`}>
          {rows.map((r) => (
            <div key={r.variantId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 sm:flex">
              <div className="min-w-0 sm:flex-1">
                <p className="truncate text-sm font-medium">{r.name}{r.variant && <span className="text-muted-foreground"> · {r.variant}</span>}</p>
                <p className="text-xs text-muted-foreground">{r.sku} · USD {money2(r.usd)}{r.unit === "metre" ? " / m" : ""} · Shop {r.shop} · Studio {r.studio}{r.reprint ? " · needs reprint" : ""}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => add([r])}>Add</Button>
            </div>
          ))}
          {results && !rows.length && <p className="px-3 py-6 text-center text-sm text-muted-foreground">No products match.</p>}
        </div>
      </section>

      <aside aria-label="Print list" className="flex min-h-0 min-w-0 flex-col gap-3 border-t pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
        <div className="flex shrink-0 items-center justify-between">
          <h2 className="font-display text-2xl">Print list</h2>
          {list.length > 0 && <Button size="sm" variant="ghost" onClick={() => setList([])}>Clear</Button>}
        </div>
        {templates.length > 1 && (
          <Choice label="Label" value={template?.id ?? ""} onChange={setTemplateId} options={templates.map((t) => ({ value: t.id, label: t.name }))} />
        )}
        {template && list[0] && <details className="shrink-0"><summary className="cursor-pointer text-xs text-muted-foreground">Label preview</summary><div className="mt-2 overflow-x-auto"><LabelPreview template={template} item={list[0]} rates={rates} scale={1.5} /></div></details>}
        {!rates.lkr && <p className="text-xs text-destructive">No USD/LKR rate is saved, so the LKR price is left off.</p>}
        <ul aria-label="Selected labels" tabIndex={0} className="min-h-0 max-h-[45vh] flex-1 divide-y overflow-y-auto overscroll-contain rounded-md border md:max-h-none">
          {list.map((x) => (
            <li key={x.variantId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2">
              <div className="min-w-0"><p className="truncate text-sm">{x.name}</p><p className="truncate text-xs text-muted-foreground">{x.variant || x.sku}</p></div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="icon" variant="ghost" aria-label="One label less" onClick={() => setList((p) => p.map((y) => y.variantId === x.variantId ? { ...y, qty: Math.max(1, y.qty - 1) } : y))}><Minus /></Button>
                <Input aria-label={`Labels for ${x.name}`} className="h-8 w-14 text-center" inputMode="numeric" value={x.qty}
                  onChange={(e) => { const n = Math.min(500, Math.max(1, Math.floor(Number(e.target.value.replace(/\D/g, "")) || 1))); setList((p) => p.map((y) => y.variantId === x.variantId ? { ...y, qty: n } : y)); }} />
                <Button size="icon" variant="ghost" aria-label="One label more" onClick={() => setList((p) => p.map((y) => y.variantId === x.variantId ? { ...y, qty: Math.min(500, y.qty + 1) } : y))}><Plus /></Button>
                <Button size="icon" variant="ghost" aria-label="Remove" onClick={() => setList((p) => p.filter((y) => y.variantId !== x.variantId))}><X /></Button>
              </div>
            </li>
          ))}
          {!list.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Add products or scan barcodes.</li>}
        </ul>
        <p className="shrink-0 text-xs text-muted-foreground">Choose the Zebra ZD230 in the print dialog, with paper size {template ? `${template.width_mm} × ${template.height_mm} mm` : "matching the label"} and no margins.</p>
        <Button className="h-11 w-full shrink-0" disabled={!list.length || !template} onClick={() => void print()}>
          <Printer /> Print {totalLabels} label{totalLabels === 1 ? "" : "s"}
        </Button>
      </aside>
    </div>
  );
}
