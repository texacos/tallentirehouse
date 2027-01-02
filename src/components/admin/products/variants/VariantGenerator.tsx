import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AdminVariant } from "@/lib/admin-products.types";
import { adminCheckVariantSkus } from "@/lib/variant-admin.functions";
import { attributeCode, combinations, proposeVariantSku, splitValues, variantKey, type Abbreviation, type SkuAttribute } from "@/lib/variant-rules";
import { draftVariant, reactivated, variantLabel, type InactiveVariant } from "./draft";

const KINDS: Array<{ kind: SkuAttribute; label: string; hint: string }> = [
  { kind: "size", label: "Sizes", hint: "XS, S, M, L, XL" },
  { kind: "colour", label: "Colours", hint: "Indigo, Charcoal, Natural" },
  { kind: "material", label: "Materials", hint: "Cotton" },
];

export function VariantGenerator({
  productId, parentSku, productColour, productPrice, existing, inactive, abbreviations, onAdd, onClose,
}: {
  productId: string | null;
  parentSku: string;
  productColour: string;
  productPrice: number;
  existing: AdminVariant[];
  inactive: InactiveVariant[];
  abbreviations: Abbreviation[];
  onAdd: (rows: AdminVariant[]) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState<Record<SkuAttribute, string>>({ size: "", colour: "", material: "" });
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [attributes, setAttributes] = useState<SkuAttribute[]>(["size", "colour"]);
  const [price, setPrice] = useState("");
  const [weight, setWeight] = useState("");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const values = { size: splitValues(text.size), colour: splitValues(text.colour), material: splitValues(text.material) };

  const rows = useMemo(() => {
    const local: Abbreviation[] = Object.entries(codes).flatMap(([k, code]) => {
      const [kind, ...rest] = k.split(":");
      return code.trim() ? [{ kind: kind as SkuAttribute, value: rest.join(":"), code }] : [];
    });
    const taken = new Set(existing.map((v) => v.sku.toUpperCase()).filter(Boolean));
    const seen = new Set<string>();
    return combinations(values.size, values.colour, values.material).map((fields) => {
      const key = variantKey(fields);
      const sku = proposeVariantSku(parentSku, fields, { attributes, abbreviations: [...local, ...abbreviations], productColour });
      const duplicate = !!sku && (taken.has(sku.toUpperCase()) || seen.has(sku.toUpperCase()));
      if (sku) seen.add(sku.toUpperCase());
      const status = existing.some((v) => variantKey(v) === key) ? ("exists" as const) : inactive.some((v) => variantKey(v) === key) ? ("inactive" as const) : ("new" as const);
      return { key, fields, sku, duplicate, status };
    });
  }, [text, codes, attributes, existing, inactive, abbreviations, parentSku, productColour]); // eslint-disable-line react-hooks/exhaustive-deps

  const fresh = rows.filter((r) => r.status === "new" && r.sku && !r.duplicate);
  const checkFn = useServerFn(adminCheckVariantSkus);
  const skuList = fresh.map((r) => r.sku).join("|");
  const clashes = useQuery({
    queryKey: ["variant-sku-check", productId, "generator", skuList],
    queryFn: () => checkFn({ data: { productId, entries: fresh.map((r) => ({ sku: r.sku, original: "" })) } }),
    enabled: fresh.length > 0,
    staleTime: 10_000,
  });
  const clash = (sku: string) => (clashes.data ?? []).find((c) => c.sku.toUpperCase() === sku.toUpperCase())?.reason;

  const chosen = rows.filter((r) => r.status !== "exists" && !excluded.has(r.key));
  const toCreate = chosen.filter((r) => r.status === "new");
  const toReactivate = chosen.filter((r) => r.status === "inactive");
  const blocked = toCreate.some((r) => r.duplicate || (r.sku && clash(r.sku)));

  const confirm = () => {
    const weightValue = Number(weight) > 0 ? Number(weight) : 0;
    onAdd([
      ...toReactivate.flatMap((r) => {
        const match = inactive.find((v) => variantKey(v) === r.key);
        return match ? [reactivated(match)] : [];
      }),
      ...toCreate.map((r) => draftVariant({ ...r.fields, sku: r.sku, price: price.trim() ? Number(price) : 0, attributes: { price_source: price.trim() ? "explicit" : "missing" }, weight_kg: weightValue })),
    ]);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-3xl overflow-auto">
        <DialogHeader>
          <DialogTitle>Generate variants</DialogTitle>
          <DialogDescription>Enter values separated by commas. Every combination is previewed; nothing is saved until you save the product.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          {KINDS.map(({ kind, label, hint }) => (
            <div key={kind} className="space-y-1.5">
              <Label htmlFor={`gen-${kind}`}>{label}</Label>
              <Input id={`gen-${kind}`} value={text[kind]} placeholder={hint} onChange={(e) => setText({ ...text, [kind]: e.target.value })} />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Checkbox checked={attributes.includes(kind)} onCheckedChange={(on) => setAttributes(on ? [...attributes, kind] : attributes.filter((a) => a !== kind))} />
                Use in SKU
              </label>
            </div>
          ))}
        </div>
        {KINDS.some(({ kind }) => attributes.includes(kind) && values[kind].length > 0) && (
          <fieldset className="space-y-2 rounded-md border border-border p-3">
            <legend className="px-1 text-xs text-muted-foreground">SKU codes (edit to override)</legend>
            <div className="flex flex-wrap gap-2">
              {KINDS.filter(({ kind }) => attributes.includes(kind)).flatMap(({ kind }) =>
                values[kind].map((value) => (
                  <label key={`${kind}:${value}`} className="flex items-center gap-1.5 text-xs">
                    <span className="max-w-32 truncate" title={value}>{value}</span>
                    <Input aria-label={`SKU code for ${value}`} className="h-8 w-20 font-mono text-xs uppercase" maxLength={20}
                      value={codes[`${kind}:${value}`] ?? attributeCode(kind, value, abbreviations)}
                      onChange={(e) => setCodes({ ...codes, [`${kind}:${value}`]: e.target.value })} />
                  </label>
                )),
              )}
            </div>
          </fieldset>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="gen-price">Apply common price (USD)</Label><Input id="gen-price" type="number" min={0} step={0.5} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="gen-weight">Default weight (kg)</Label><Input id="gen-weight" type="number" min={0} step={0.01} value={weight} placeholder="Use product weight" onChange={(e) => setWeight(e.target.value)} /></div>
          <p className="self-end text-xs text-muted-foreground">New variants start with no stock and use the main product image.</p>
        </div>

        {rows.length > 0 && (
          <div className="max-h-72 overflow-auto rounded-md border border-border">
            <table className="w-full text-sm" aria-label="Variant combinations">
              <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                <tr><th className="w-8 p-2" /><th className="p-2 font-normal">Variant</th><th className="p-2 font-normal">SKU</th><th className="p-2 font-normal">Status</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const problem = r.status === "new" ? (r.duplicate ? "SKU already used in this product" : r.sku ? clash(r.sku) : undefined) : undefined;
                  return (
                    <tr key={r.key} className="border-t border-border">
                      <td className="p-2">
                        <Checkbox aria-label={`Include ${variantLabel(r.fields)}`} disabled={r.status === "exists"} checked={r.status !== "exists" && !excluded.has(r.key)}
                          onCheckedChange={(on) => { const next = new Set(excluded); if (on) next.delete(r.key); else next.add(r.key); setExcluded(next); }} />
                      </td>
                      <td className="p-2">{variantLabel(r.fields)}</td>
                      <td className="p-2 font-mono text-xs">{r.status === "new" ? r.sku || <span className="font-sans text-muted-foreground">Enter after adding</span> : "—"}</td>
                      <td className={problem ? "p-2 text-xs text-destructive" : "p-2 text-xs text-muted-foreground"}>
                        {problem ?? (r.status === "exists" ? "Already exists — skipped" : r.status === "inactive" ? "Inactive variant — will be reactivated" : "New")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" role="status">
            {rows.length} combination{rows.length === 1 ? "" : "s"} · <strong>{toCreate.length} new variant{toCreate.length === 1 ? "" : "s"} will be added</strong>
            {toReactivate.length > 0 && ` · ${toReactivate.length} reactivated`}
            {rows.length - chosen.length > 0 && ` · ${rows.length - chosen.length} skipped`}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" disabled={chosen.length === 0 || blocked} onClick={confirm}>Add {chosen.length} variant{chosen.length === 1 ? "" : "s"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
