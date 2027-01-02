import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminVariantOverview } from "@/lib/variant-admin.functions";
import { formatStockQuantity } from "@/lib/stock-quantity";
import { VariantStockPanel } from "./variants/VariantStockPanel";

/** Simple and variable products share the same authoritative location records and count/transfer panel. */
export function ProductInventory({ productId, disabled }: { productId: string; disabled: boolean }) {
  const read = useServerFn(adminVariantOverview);
  const query = useQuery({ queryKey: ["product-inventory", productId, "variant-overview"], queryFn: () => read({ data: { productId } }) });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const variants = (query.data?.variants ?? []).filter(v => v.isActive);
  const selected = variants.find(v => v.id === selectedId);
  const total = variants.reduce((n, v) => n + v.onHand, 0);
  return <div className="space-y-4 border-t border-border pt-4 md:col-span-2">
    <h3 className="font-medium">Stock by location</h3>
    {query.isPending ? <Loader2 className="animate-spin" aria-label="Loading inventory" /> : query.isError ? <div className="flex items-center gap-3"><p className="text-destructive">Could not load inventory.</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></div> : <>
      <p className="text-sm">Authoritative total stock: <strong>{formatStockQuantity(total, variants[0]?.unit ?? "piece")}</strong></p>
      <div className="overflow-x-auto"><table className="w-full text-sm tabular-nums" aria-label="Product stock by location"><thead><tr className="border-b border-border text-left text-muted-foreground"><th className="py-2 pr-3">Variant</th>{query.data?.locations.map(l => <th key={l.code} className="p-2 text-right">{l.name}</th>)}<th className="p-2 text-right">Total</th><th className="p-2">Actions</th></tr></thead><tbody>{variants.map(v => <tr key={v.id} className="border-b border-border"><td className="py-3 pr-3">{[v.size, v.colour].filter(Boolean).join(" · ") || v.sku}</td>{query.data?.locations.map(l => <td key={l.code} className="p-2 text-right">{formatStockQuantity(v.levels.filter(x => x.code === l.code).reduce((n, x) => n + x.onHand, 0), v.unit)}</td>)}<td className="p-2 text-right">{formatStockQuantity(v.onHand, v.unit)}</td><td className="p-2"><Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setSelectedId(v.id)}>Correct / transfer stock</Button></td></tr>)}</tbody></table></div>
      <p className="text-xs text-muted-foreground">Totals are read-only. Corrections require a location and reason; transfers preserve the total and existing stock history. Save product detail changes before opening stock actions.</p>
    </>}
    {selected && query.data && <VariantStockPanel variant={selected} locations={query.data.locations} onClose={() => setSelectedId(null)} onOpenInventory={() => setSelectedId(null)} />}
  </div>;
}
