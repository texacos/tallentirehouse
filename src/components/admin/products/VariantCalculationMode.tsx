import { useState } from "react";
import type { AdminProductValues } from "@/lib/admin-products.types";
import { calculatedProduct, variantCalculations } from "@/lib/variant-calculations";
import { formatPrice } from "@/lib/products";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function VariantCalculationMode({ values, kind, existing, onChange }: { values: AdminProductValues; kind: "price" | "weight"; existing: boolean; onChange: (p: Partial<AdminProductValues>) => void }) {
  const [proposed, setProposed] = useState<"automatic" | "manual" | null>(null);
  const field = kind === "price" ? "price_mode" : "weight_mode";
  const mode = values[field];
  const c = variantCalculations(values.variants);
  const source = kind === "price" ? c.lowest : c.heaviest;
  const preview = calculatedProduct({ ...values, [field]: proposed ?? mode });
  const amount = (p: AdminProductValues) => kind === "price" ? formatPrice(p.price) : `${p.weight_kg} kg`;
  return <div className="space-y-2 rounded-md border border-border bg-muted/30 p-4 md:col-span-full">
    <Select value={mode} onValueChange={v => { const next = v === "automatic" ? "automatic" : "manual"; if (existing && next === "automatic") setProposed(next); else onChange({ [field]: next }); }}>
      <SelectTrigger aria-label={kind === "price" ? "Pricing mode" : "Shipping weight mode"}><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="automatic">Automatic — {kind === "price" ? "Lowest variant price" : "Heaviest variant weight"}</SelectItem><SelectItem value="manual">Manual — Set product {kind === "price" ? "price" : "weight"}</SelectItem></SelectContent>
    </Select>
    <p className="text-sm">{mode === "automatic" ? "Automatically calculated" : "Manual product value"} · {kind === "price" ? c.minimum == null ? "No valid variant price" : `Variant range: ${formatPrice(c.minimum)} – ${formatPrice(c.maximum ?? c.minimum)}` : `${c.inherited} variants using inherited weight`}</p>
    {source && <p className="text-xs text-muted-foreground">Source variant: {source.size} {source.sku}</p>}
    {kind === "price" && c.missing.length > 0 && <p role="alert" className="text-sm text-destructive">Complete missing prices or confirm intentionally free variants before publication. {c.missing.map(v => v.size || "New variant").join(", ")}</p>}
    {kind === "price" && mode === "manual" && c.minimum != null && (values.price < c.minimum || values.price > (c.maximum ?? c.minimum)) && <p className="text-sm text-destructive">Manual product price is outside the variant price range. Customers pay the selected variant price.</p>}
    {kind === "weight" && c.weight == null && <p role="alert" className="text-sm text-destructive">No explicit variant weight source. {values.weight_kg > 0 ? `Retaining product fallback of ${values.weight_kg} kg.` : "Enter a valid manual product weight or explicit variant weight."}</p>}
    <p className="text-xs text-muted-foreground">{kind === "price" ? "The automatic price is the lowest valid active regular variant price, independent of stock and promotions. Product sale prices do not apply to genuine variants." : "Only positive explicit variant weights are calculated. Zero or missing variant weights inherit the product weight dynamically."}</p>
    {proposed && <Dialog open onOpenChange={o => { if (!o) setProposed(null); }}><DialogContent><DialogHeader><DialogTitle>Review automatic {kind === "price" ? "pricing" : "weight"}</DialogTitle></DialogHeader><p>Existing: {amount(values)} → Proposed: {amount(preview)}</p><p>Individual prices, weights, inventory and identities stay unchanged. Parent-level margin or inherited shipping weights may change.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setProposed(null)}>Cancel</Button><Button onClick={() => { onChange({ [field]: proposed }); setProposed(null); }}>Confirm automatic mode</Button></div></DialogContent></Dialog>}
  </div>;
}