import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRightLeft, ClipboardCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { transferProductStock } from "@/lib/product-inventory.functions";
import { adminAdjustVariantStock } from "@/lib/variant-admin.functions";
import { validTransferQuantity, suggestedTransferSource, transferableStock } from "@/lib/inventory-transfer";
import { formatStockQuantity } from "@/lib/stock-quantity";

export type StockVariant = {
  id: string;
  sku: string;
  size: string;
  unit: string;
  levels: Array<{ code: string; name: string; onHand: number; reserved: number; damaged: number; held?: number }>;
  onHand: number;
  held: number;
  available: number;
};

/** Read-only stock by location for one saved variant, with the existing transfer and a recorded count correction. */
export function VariantStockPanel({
  variant,
  locations,
  onClose,
  onOpenInventory,
}: {
  variant: StockVariant;
  locations: Array<{ code: string; name: string }>;
  onClose: () => void;
  onOpenInventory: () => void;
}) {
  const client = useQueryClient();
  const transferFn = useServerFn(transferProductStock);
  const adjustFn = useServerFn(adminAdjustVariantStock);
  const transferable = (code: string) => variant.levels.filter(l => l.code === code).reduce((n, l) => n + transferableStock(l), 0);
  const [chosenFrom, setFrom] = useState<"STUDIO" | "SHOP" | null>(null);
  const from = chosenFrom ?? suggestedTransferSource(transferable("STUDIO"), transferable("SHOP"));
  const [moveQty, setMoveQty] = useState("");
  const [location, setLocation] = useState(locations[0]?.code ?? "SHOP");
  const [count, setCount] = useState("");
  const [note, setNote] = useState("");
  const fmt = (n: number) => `${formatStockQuantity(n, variant.unit)}${variant.unit === "metre" ? " m" : ""}`;
  const level = (code: string) => variant.levels.find((l) => l.code === code) ?? { code, name: "", onHand: 0, reserved: 0, damaged: 0 };
  const source = level(from);
  const movable = transferableStock(source);
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ["product-inventory"] });
    await client.invalidateQueries({ queryKey: ["till-catalog"] });
    await client.invalidateQueries({ queryKey: ["admin-products"] });
  };
  const transfer = useMutation({
    mutationFn: () => transferFn({ data: { variantId: variant.id, from, quantity: Number(moveQty) } }),
    onSuccess: async () => { setFrom(from); setMoveQty(""); await refresh(); toast.success("Stock transferred"); },
    onError: (e) => toast.error(e.message),
  });
  const adjust = useMutation({
    mutationFn: () => adjustFn({ data: { variantId: variant.id, location, quantity: Number(count), note } }),
    onSuccess: async () => { setCount(""); setNote(""); await refresh(); toast.success("Stock count recorded"); },
    onError: (e) => toast.error(e.message),
  });
  const step = variant.unit === "metre" ? 0.1 : 1;
  const validCount = count !== "" && Number.isFinite(Number(count)) && Number(count) >= 0 && (variant.unit === "metre" || Number.isInteger(Number(count)));

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-xl">
        <DialogHeader>
          <DialogTitle>Stock — {variant.size || variant.sku}</DialogTitle>
          <DialogDescription>{variant.sku} · quantities come from the stock records of each location.</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums" aria-label="Stock by location">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-3 font-normal">Location</th>
                <th className="p-2 text-right font-normal">On hand</th>
                <th className="p-2 text-right font-normal">Reserved</th>
                <th className="p-2 text-right font-normal">Damaged</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((l) => {
                const row = level(l.code);
                return (
                  <tr key={l.code} className="border-b border-border">
                    <td className="py-2 pr-3">{l.name}</td>
                    <td className="p-2 text-right">{fmt(row.onHand)}</td>
                    <td className="p-2 text-right">{fmt(row.reserved)}</td>
                    <td className="p-2 text-right">{fmt(row.damaged)}</td>
                  </tr>
                );
              })}
              <tr className="font-medium">
                <td className="py-2 pr-3">Total</td>
                <td className="p-2 text-right">{fmt(variant.onHand)}</td>
                <td colSpan={2} className="p-2 text-right text-xs font-normal text-muted-foreground">
                  Available {fmt(variant.available)}{variant.held > 0 ? ` · ${fmt(variant.held)} held by checkouts` : ""}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="text-sm font-medium">Transfer between locations</h3>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1">
              <Select value={from} onValueChange={(v) => setFrom(v === "SHOP" ? "SHOP" : "STUDIO")}>
                <SelectTrigger aria-label="Transfer direction"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="STUDIO">Studio → Shop</SelectItem><SelectItem value="SHOP">Shop → Studio</SelectItem></SelectContent>
              </Select>
            </div>
            <Input aria-label="Transfer quantity" className="w-28" type="number" min={0} max={movable} step={step} value={moveQty} onChange={(e) => setMoveQty(e.target.value)} placeholder="Quantity" />
            <Button type="button" variant="outline" disabled={transfer.isPending || !validTransferQuantity(Number(moveQty), variant.unit, movable)} onClick={() => transfer.mutate()}>
              {transfer.isPending ? <Loader2 className="animate-spin" /> : <ArrowRightLeft />} Transfer
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Available to move: {fmt(movable)}</p>
        </div>

        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="text-sm font-medium">Correct the count at one location</h3>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1">
              <Select value={location} onValueChange={setLocation}>
                <SelectTrigger aria-label="Count location"><SelectValue /></SelectTrigger>
                <SelectContent>{locations.map((l) => <SelectItem key={l.code} value={l.code}>{l.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Input aria-label="Counted quantity" className="w-28" type="number" min={0} step={step} value={count} onChange={(e) => setCount(e.target.value)} placeholder={`Now ${fmt(level(location).onHand)}`} />
          </div>
          <Input aria-label="Reason for the correction" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Reason, e.g. stock count 2 January" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Recorded in the stock ledger and the audit log.</p>
            <Button type="button" variant="outline" disabled={adjust.isPending || !validCount || note.trim().length < 3} onClick={() => adjust.mutate()}>
              {adjust.isPending ? <Loader2 className="animate-spin" /> : <ClipboardCheck />} Record count
            </Button>
          </div>
        </div>
        <div className="flex justify-between gap-2 border-t border-border pt-3">
          <Button type="button" variant="ghost" size="sm" onClick={onOpenInventory}>Open Inventory tab</Button>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
