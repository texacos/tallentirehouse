import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getProductInventory, transferProductStock } from "@/lib/product-inventory.functions";
import { validTransferQuantity } from "@/lib/inventory-transfer";
import { formatStockQuantity } from "@/lib/stock-quantity";

export function ProductInventory({ productId, disabled }: { productId: string; disabled: boolean }) {
  const read = useServerFn(getProductInventory);
  const transfer = useServerFn(transferProductStock);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["product-inventory", productId], queryFn: () => read({ data: { productId } }) });
  const [variantId, setVariantId] = useState("");
  const [from, setFrom] = useState<"STUDIO" | "SHOP">("STUDIO");
  const [quantity, setQuantity] = useState("");
  const variants = query.data ?? [];
  const selected = variants.find((variant) => variant.id === variantId) ?? variants[0];
  const available = selected ? (from === "STUDIO" ? selected.studio.available : selected.shop.available) : 0;
  const mutation = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error("Choose a product variant.");
      return transfer({ data: { variantId: selected.id, from, quantity: Number(quantity) } });
    },
    onSuccess: async () => {
      setQuantity("");
      await client.invalidateQueries({ queryKey: ["product-inventory", productId] });
      await client.invalidateQueries({ queryKey: ["till-catalog"] });
      toast.success("Stock transferred");
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <div className="space-y-4 border-t border-border pt-4 md:col-span-2">
      <h3 className="font-medium">Stock by location</h3>
      {query.isPending ? <Loader2 className="animate-spin" aria-label="Loading inventory" /> : query.isError ? <div className="flex items-center gap-3"><p className="text-destructive">Could not load inventory.</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></div> : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead><tr className="border-b border-border text-left text-muted-foreground"><th className="py-2 pr-3">Variant</th><th className="p-2 text-right">Studio, Mihirpenna</th><th className="p-2 text-right">Shop, Galle Fort</th><th className="py-2 pl-3 text-right">Total</th></tr></thead>
              <tbody>{variants.map((variant) => <tr key={variant.id} className="border-b border-border"><td className="py-3 pr-3">{[variant.size, variant.colour].filter(Boolean).join(" · ") || variant.sku}</td><td className="p-2 text-right">{formatStockQuantity(variant.studio.onHand, variant.unit)}{variant.unit === "metre" ? " m" : ""}</td><td className="p-2 text-right">{formatStockQuantity(variant.shop.onHand, variant.unit)}{variant.unit === "metre" ? " m" : ""}</td><td className="py-3 pl-3 text-right">{formatStockQuantity(variant.studio.onHand + variant.shop.onHand, variant.unit)}{variant.unit === "metre" ? " m" : ""}</td></tr>)}</tbody>
            </table>
          </div>
          {selected && <div className="space-y-3">
            <h4 className="text-sm font-medium">Transfer stock</h4>
            {variants.length > 1 && <Select value={selected.id} onValueChange={setVariantId}><SelectTrigger aria-label="Transfer variant"><SelectValue /></SelectTrigger><SelectContent>{variants.map((variant) => <SelectItem key={variant.id} value={variant.id}>{[variant.size, variant.colour, variant.sku].filter(Boolean).join(" · ")}</SelectItem>)}</SelectContent></Select>}
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-48 flex-1"><Select value={from} onValueChange={(value) => setFrom(value === "SHOP" ? "SHOP" : "STUDIO")}><SelectTrigger aria-label="Transfer direction"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="STUDIO">Studio → Shop</SelectItem><SelectItem value="SHOP">Shop → Studio</SelectItem></SelectContent></Select></div>
              <div className="min-w-32 flex-1"><Input aria-label="Transfer quantity" type="number" min={0} max={available} step={selected.unit === "metre" ? 0.1 : 1} value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder={selected.unit === "metre" ? "Metres" : "Pieces"} /></div>
              <Button disabled={disabled || mutation.isPending || !validTransferQuantity(Number(quantity), selected.unit, available)} onClick={() => mutation.mutate()}>{mutation.isPending ? <Loader2 className="animate-spin" /> : <ArrowRightLeft />}Transfer</Button>
            </div>
            <p className="text-xs text-muted-foreground">Available at {from === "STUDIO" ? "Studio" : "Shop"}: {formatStockQuantity(available, selected.unit)}{selected.unit === "metre" ? " m" : " pieces"}</p>
          </div>}
        </>
      )}
    </div>
  );
}