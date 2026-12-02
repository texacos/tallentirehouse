import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getEuroTillRate,
  saveEuroTillRate,
  refreshEuroTillRate,
} from "@/lib/till-currency.functions";
export function EuroTillRate() {
  const get = useServerFn(getEuroTillRate),
    save = useServerFn(saveEuroTillRate),
    refresh = useServerFn(refreshEuroTillRate),
    qc = useQueryClient();
  const q = useQuery({ queryKey: ["euro-till-rate"], queryFn: () => get() });
  const [rate, setRate] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setRate(q.data ? String(q.data.rate) : "");
  }, [q.data]);
  const update = async (manual: boolean) => {
    setBusy(true);
    try {
      const res = manual ? await save({ data: { rate: Number(rate) } }) : await refresh();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("EUR till rate saved");
      await qc.invalidateQueries({ queryKey: ["euro-till-rate"] });
      void qc.invalidateQueries({ queryKey: ["till-bootstrap"] });
      void qc.invalidateQueries({ queryKey: ["till-catalog"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save rate");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mt-10 border-y border-border py-6">
      <h2 className="text-2xl">Till exchange rate USD/EUR</h2>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          EUR per 1 USD
          <Input
            aria-label="EUR per 1 USD"
            className="mt-2 w-48"
            type="number"
            min="0.000001"
            step="0.000001"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </label>
        <Button
          variant="outline"
          disabled={busy || !(Number(rate) > 0)}
          onClick={() => void update(true)}
        >
          <Save />
          Save rate
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => void update(false)}>
          <RefreshCw className={busy ? "animate-spin" : ""} />
          Refresh from ECB
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {q.data
          ? `${q.data.rate_date} · ${q.data.source}`
          : q.isError
            ? "Could not load the EUR rate."
            : "No EUR rate stored."}
      </p>
    </section>
  );
}
