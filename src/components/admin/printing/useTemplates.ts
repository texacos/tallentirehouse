import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { normalizeLabel, normalizeReceipt, type LabelSettings, type ReceiptSettings } from "@/lib/print-templates";

export type ReceiptTemplate = { id: string; paper_width_mm: number; logo_path: string; settings: ReceiptSettings };
export type LabelTemplate = {
  id: string; name: string; width_mm: number; height_mm: number; is_default: boolean;
  offset_x_mm: number; offset_y_mm: number; settings: LabelSettings;
};

export const RECEIPT_KEY = ["print", "receipt-template"] as const;
export const LABELS_KEY = ["print", "label-templates"] as const;

/** The one active receipt design; falls back to defaults so the till always prints. */
export function useReceiptTemplate() {
  return useQuery({
    queryKey: RECEIPT_KEY,
    staleTime: 60_000,
    queryFn: async (): Promise<ReceiptTemplate> => {
      const { data } = await supabase.from("receipt_templates").select("id,paper_width_mm,logo_path,settings").eq("is_active", true).order("created_at").limit(1).maybeSingle();
      return {
        id: data?.id ?? "",
        paper_width_mm: data?.paper_width_mm ?? 80,
        logo_path: data?.logo_path ?? "",
        settings: normalizeReceipt(data?.settings),
      };
    },
  });
}

export function useLabelTemplates() {
  return useQuery({
    queryKey: LABELS_KEY,
    queryFn: async (): Promise<LabelTemplate[]> => {
      const { data, error } = await supabase.from("label_templates").select("*").order("created_at");
      if (error) throw new Error("Could not load label designs.");
      return (data ?? []).map((t) => ({
        id: t.id, name: t.name, width_mm: Number(t.width_mm), height_mm: Number(t.height_mm), is_default: t.is_default,
        offset_x_mm: Number(t.offset_x_mm), offset_y_mm: Number(t.offset_y_mm), settings: normalizeLabel(t.settings),
      }));
    },
  });
}
