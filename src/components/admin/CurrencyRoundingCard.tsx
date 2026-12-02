import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Row = { currency: string; increment: number; mode: string };

export function CurrencyRoundingCard() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["currency-rounding"],
    queryFn: async () => {
      const { data, error } = await supabase.from("currency_rounding").select("currency,increment,mode").order("currency");
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, increment: Number(r.increment) })) as Row[];
    },
  });
  const [rows, setRows] = useState<Row[]>([]);
  const [newCode, setNewCode] = useState("");
  useEffect(() => setRows(q.data ?? []), [q.data]);

  const save = useMutation({
    mutationFn: async (list: Row[]) => {
      const { error } = await supabase.from("currency_rounding").upsert(list);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Rounding rules saved");
      qc.invalidateQueries({ queryKey: ["currency-rounding"] });
    },
    onError: () => toast.error("Could not save rounding rules"),
  });

  const update = (i: number, patch: Partial<Row>) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="mt-10 border border-border">
      <div className="border-b border-border px-4 py-3">
        <h2 className="font-display text-xl">Price rounding per currency</h2>
        <p className="text-sm text-muted-foreground">Prices converted from USD are rounded to these steps.</p>
      </div>
      <div className="divide-y divide-border">
        {rows.map((r, i) => (
          <div key={r.currency} className="grid grid-cols-[4rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 px-4 py-3">
            <span className="font-medium">{r.currency}</span>
            <label className="text-sm">
              <span className="sr-only">Round to nearest ({r.currency})</span>
              <Input
                aria-label={`Rounding step ${r.currency}`}
                type="number"
                min="0.01"
                step="0.01"
                value={r.increment}
                onChange={(e) => update(i, { increment: Number(e.target.value) })}
              />
            </label>
            <select
              aria-label={`Rounding direction ${r.currency}`}
              className="h-9 border border-input bg-background px-2 text-sm"
              value={r.mode}
              onChange={(e) => update(i, { mode: e.target.value })}
            >
              <option value="nearest">Closest</option>
              <option value="up">Always up</option>
              <option value="down">Always down</option>
            </select>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3">
        <Input
          aria-label="New currency code"
          placeholder="e.g. GBP"
          className="w-28"
          maxLength={3}
          value={newCode}
          onChange={(e) => setNewCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
        />
        <Button
          variant="outline"
          disabled={newCode.length !== 3 || rows.some((r) => r.currency === newCode)}
          onClick={() => {
            setRows((r) => [...r, { currency: newCode, increment: 1, mode: "nearest" }]);
            setNewCode("");
          }}
        >
          Add currency
        </Button>
        <Button
          className="ml-auto"
          disabled={save.isPending || rows.some((r) => !(r.increment > 0))}
          onClick={() => save.mutate(rows)}
        >
          Save rounding
        </Button>
      </div>
    </div>
  );
}
