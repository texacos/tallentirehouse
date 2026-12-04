import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Display-only Code 128 rendering of a stored code (barcode = SKU). Never saved. */
export function BarcodePreview({ code }: { code: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !code) return;
    let cancelled = false;
    void import("jsbarcode")
      .then(({ default: JsBarcode }) => {
        if (!cancelled) JsBarcode(el, code, { format: "CODE128", height: 40, width: 1.6, fontSize: 12, margin: 4 });
      })
      .catch(() => {
        // Only the picture is missing; scanning is unaffected.
      });
    return () => {
      cancelled = true;
    };
  }, [code]);
  const aliases = useQuery({
    queryKey: ["barcode-aliases", code],
    enabled: Boolean(code),
    queryFn: async () => {
      const { data: v } = await supabase
        .from("product_variants")
        .select("id,label_reprint_needed")
        .eq("barcode", code)
        .eq("is_active", true)
        .limit(1);
      const variant = v?.[0];
      if (!variant) return { codes: [] as string[], reprint: false };
      const { data } = await supabase
        .from("variant_barcode_aliases")
        .select("code")
        .eq("variant_id", variant.id)
        .order("retired_at", { ascending: false })
        .limit(20);
      return { codes: (data ?? []).map((a) => a.code), reprint: variant.label_reprint_needed };
    },
  });
  if (!code) return null;
  return (
    <div className="mt-2 min-w-0 space-y-1" data-testid="barcode-preview">
      <svg ref={ref} role="img" aria-label={`Barcode ${code}`} className="h-14 max-w-full bg-white" />
      {(aliases.data?.reprint || (aliases.data?.codes.length ?? 0) > 0) && (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
          {aliases.data?.reprint && (
            <span className="shrink-0 rounded-sm bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800">
              Reprint label
            </span>
          )}
          {aliases.data && aliases.data.codes.length > 0 && (
            <span
              className="min-w-0 truncate text-muted-foreground"
              title={`Old codes (still scan): ${aliases.data.codes.join(", ")}`}
            >
              Old: {aliases.data.codes.join(", ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
