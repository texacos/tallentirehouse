import { describe, expect, it } from "vitest";
import {
  VariantSaveError, applyBulkEdit, attributeCode, clothingSuffix, combinations, dimensionSuffix, heaviestVariantWeight,
  matchCsvVariants, planVariantSave, prefixRenames, proposeVariantSku, splitValues, suffixOf, templateDrafts, templateRowsFrom,
  templatesForCategories, visibleVariantColumns, weightState,
} from "./variant-rules";

const v = (size: string, sku = "", extra: Record<string, unknown> = {}) => ({ size, colour: "", material: "", sku, ...extra });
const row = (sku: string, size: string, is_active = true) => ({ sku, size, colour: "", material: "", is_active });

describe("SKU suffixes for new variants", () => {
  it("reads metric cushion sizes and ignores a recognised imperial measurement", () => {
    expect(dimensionSuffix('50 x 50 cm / 20" x 20"')).toBe("50X50");
    expect(dimensionSuffix('60 x 60cm / 24" x 24"')).toBe("60X60");
    expect(dimensionSuffix('60 x 40 cm / 24" x 16"')).toBe("60X40");
    expect(proposeVariantSku("CC-F-FR-15", v('50 x 50 cm / 20" x 20"'))).toBe("CC-F-FR-15-50X50");
  });
  it("does not strip text after a slash or in brackets unless it is a measurement", () => {
    expect(dimensionSuffix("50 x 50 cm / deluxe")).toBeNull();
    expect(attributeCode("size", "Large / gift (boxed)")).toBe("");
    expect(proposeVariantSku("P-1", v("Large / gift (boxed)"))).toBe("");
  });
  it("handles combined clothing sizes", () => {
    const cases: Array<[string, string]> = [["XS", "XS"], ["S/M", "SM"], ["M/L", "ML"], ["L/XL", "LXL"], ["XL", "XL"], ["XXL", "XXL"], ["One Size", "OS"]];
    for (const [label, code] of cases) expect(clothingSuffix(label)).toBe(code);
  });
  it("keeps a name followed by a measurement short", () => {
    expect(attributeCode("size", "Small (18x11x2cm)")).toBe("S");
  });
  it("lets explicit suffixes and abbreviations win, and leaves out a colour already in the product", () => {
    expect(proposeVariantSku("WD-1", v("M"), { suffix: "med" })).toBe("WD-1-MED");
    const abbreviations = [{ kind: "colour" as const, value: "Indigo", code: "IND" }];
    expect(proposeVariantSku("WD-1", { size: "M", colour: "Indigo", material: "" }, { abbreviations })).toBe("WD-1-M-IND");
    expect(proposeVariantSku("CC-F-FR-15", { size: "50 x 50 cm", colour: "Fuchsia Red", material: "" }, { productColour: "Fuchsia Red" })).toBe("CC-F-FR-15-50X50");
    expect(proposeVariantSku("CC-F-FR-15", { size: "50 x 50 cm", colour: "Indigo", material: "" }, { attributes: ["size"] })).toBe("CC-F-FR-15-50X50");
  });
  it("never truncates: an over-long SKU gives no suggestion", () => {
    expect(proposeVariantSku("P".repeat(58), v("XL"))).toBe("");
  });
  it("finds which variant SKUs would follow a parent SKU", () => {
    expect(suffixOf("CC-F-FR-15", "CC-F-FR-15-50X50")).toBe("50X50");
    expect(prefixRenames("A-1", "B-2", ["A-1-S", "INDEPENDENT"])).toEqual([{ from: "A-1-S", to: "B-2-S" }]);
  });
});

describe("saving variants keeps identity", () => {
  const rows = [row("CC-F-FR-15-50X520X20", '50 x 50cm / 20" x 20"'), row("CC-F-FR-15-60X624X24", '60 x 60cm / 24" x 24"')];
  const saved = rows.map((r) => ({ ...v(r.size, r.sku), original_sku: r.sku }));

  it("an unchanged save keeps every saved SKU, even ones the new rules would build differently", () => {
    const plan = planVariantSave({ parentSku: "CC-F-FR-15", rows, incoming: saved });
    expect(plan.variants.map((x) => x.sku)).toEqual(rows.map((r) => r.sku));
    expect(plan).toMatchObject({ renames: [], created: [], removed: [], reactivated: [] });
  });
  it("changing a size label does not change the saved SKU", () => {
    const plan = planVariantSave({ parentSku: "CC-F-FR-15", rows, incoming: [{ ...saved[0]!, size: "50 x 50 cm" }, saved[1]!] });
    expect(plan.variants[0]!.sku).toBe("CC-F-FR-15-50X520X20");
    expect(plan.renames).toEqual([]);
  });
  it("a changed parent SKU does not move variant SKUs", () => {
    expect(planVariantSave({ parentSku: "NEW-PARENT-9", rows, incoming: saved }).variants.map((x) => x.sku)).toEqual(rows.map((r) => r.sku));
  });
  it("reordering keeps identities and removes nothing", () => {
    const plan = planVariantSave({ parentSku: "CC-F-FR-15", rows, incoming: [saved[1]!, saved[0]!] });
    expect(plan.variants.map((x) => x.sku)).toEqual([rows[1]!.sku, rows[0]!.sku]);
    expect(plan.removed).toEqual([]);
  });
  it("a blank SKU on a saved variant never replaces it", () => {
    expect(planVariantSave({ parentSku: "CC-F-FR-15", rows, incoming: [{ ...saved[0]!, sku: "" }, saved[1]!] }).variants[0]!.sku).toBe(rows[0]!.sku);
  });
  it("a rename needs confirmation and is then in place, never a new variant", () => {
    const incoming = [{ ...saved[0]!, sku: "CC-F-FR-15-50X50" }, saved[1]!];
    expect(() => planVariantSave({ parentSku: "CC-F-FR-15", rows, incoming })).toThrow(VariantSaveError);
    const plan = planVariantSave({ parentSku: "CC-F-FR-15", rows, incoming, confirmSkuChanges: true });
    expect(plan.renames).toEqual([{ from: "CC-F-FR-15-50X520X20", to: "CC-F-FR-15-50X50" }]);
    expect(plan.created).toEqual([]);
    expect(plan.removed).toEqual([]);
  });
  it("new variants get the new rules; missing saved variants are reported as removed", () => {
    const plan = planVariantSave({ parentSku: "CC-F-FR-15", rows, incoming: [saved[0]!, v('60 x 40 cm / 24" x 16"')] });
    expect(plan.created).toEqual(["CC-F-FR-15-60X40"]);
    expect(plan.removed).toEqual(["CC-F-FR-15-60X624X24"]);
  });
  it("refuses duplicates and never numbers them", () => {
    expect(() => planVariantSave({ parentSku: "P-1", rows: [], incoming: [v("S"), v("S")] })).toThrow(/more than one variant/);
  });
  it("asks for a SKU when none can be suggested reliably", () => {
    expect(() => planVariantSave({ parentSku: "P-1", rows: [], incoming: [v("Gift set #2")] })).toThrow(/Enter a SKU/);
  });
  it("never recreates an inactive variant; it is reactivated with its own SKU", () => {
    const withInactive = [row("P-1-S", "S", false)];
    expect(() => planVariantSave({ parentSku: "P-1", rows: withInactive, incoming: [v("S")] })).toThrow(/Reactivate it/);
    expect(() => planVariantSave({ parentSku: "P-1", rows: withInactive, incoming: [v("S", "P-1-S")] })).toThrow(/inactive variant/);
    const plan = planVariantSave({ parentSku: "P-1", rows: withInactive, incoming: [{ ...v("S", "P-1-S"), original_sku: "P-1-S", reactivate: true }] });
    expect(plan.reactivated).toEqual(["P-1-S"]);
    expect(plan.created).toEqual([]);
  });
});

describe("CSV variant matching", () => {
  const existing = [v("S/M", "WD-1-SM"), v("M/L", "WD-1-ML")];
  it("keeps supplied SKUs and file order", () => {
    const r = matchCsvVariants(existing, [v("M/L", "WD-1-ML"), v("S/M", "WD-1-SM")]);
    expect(r.ok && r.variants.map((x) => x.original_sku)).toEqual(["WD-1-ML", "WD-1-SM"]);
  });
  it("matches a blank SKU by label, not by position", () => {
    const r = matchCsvVariants(existing, [v("M/L"), v("S/M")]);
    expect(r.ok && r.variants.map((x) => x.sku)).toEqual(["WD-1-ML", "WD-1-SM"]);
  });
  it("flags a blank SKU that cannot be matched while saved variants are unaccounted for", () => {
    expect(matchCsvVariants(existing, [v("Small/Medium"), v("M/L")])).toMatchObject({ ok: false });
  });
  it("refuses to drop a saved variant", () => {
    const r = matchCsvVariants(existing, [v("S/M", "WD-1-SM")]);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toMatch(/WD-1-ML/);
  });
  it("accepts a genuinely new variant next to all saved ones", () => {
    const r = matchCsvVariants(existing, [v("S/M", "WD-1-SM"), v("M/L", "WD-1-ML"), v("L/XL")]);
    expect(r.ok && r.variants[2]).toMatchObject({ sku: "", original_sku: "" });
  });
});

describe("generator, bulk edits, weights, columns and templates", () => {
  it("builds 15 combinations from five sizes and three colours", () => {
    const list = combinations(splitValues("XS, S, M, L, XL"), splitValues("Indigo, Charcoal, Natural"), splitValues("Cotton"));
    expect(list).toHaveLength(15);
    expect(new Set(list.map((x) => `${x.size}|${x.colour}`)).size).toBe(15);
    expect(splitValues("S, s, M")).toEqual(["S", "M"]);
  });
  it("bulk edits change only the chosen field of the selected variants", () => {
    const list = [{ ...v("S"), price: 10, weight_kg: 0.2, image: "a", stock: 3 }, { ...v("M"), price: 20, weight_kg: 0, image: "", stock: 5 }];
    const next = applyBulkEdit(list, (_x, i) => i === 1, { type: "price_percent", percent: 10 });
    expect(next[0]).toBe(list[0]);
    expect(next[1]).toEqual({ ...list[1], price: 22, attributes: { zero_price_confirmed: "" } });
    expect(applyBulkEdit(list, () => true, { type: "image", value: "" }).map((x) => x.stock)).toEqual([3, 5]);
  });
  it("tells entered, inherited and missing weights apart without writing the inherited one", () => {
    expect(weightState(0.17, 0.25)).toBe("explicit");
    expect(weightState(0, 0.25)).toBe("inherited");
    expect(weightState(0, 0)).toBe("missing");
    expect(heaviestVariantWeight([{ weight_kg: 0.17 }, { weight_kg: 0.25 }, { weight_kg: 0 }])).toBe(0.25);
    expect(heaviestVariantWeight([{ weight_kg: 0 }])).toBeNull();
  });
  it("shows Colour and Material only when used, unless the administrator chose otherwise", () => {
    expect(visibleVariantColumns([v("S")], [])).not.toContain("colour");
    expect(visibleVariantColumns([{ ...v("S"), colour: "Indigo" }], [])).toContain("colour");
    expect(visibleVariantColumns([{ ...v("S"), colour: "Indigo" }], ["-colour"])).not.toContain("colour");
    expect(visibleVariantColumns([v("S")], ["+material"])).toContain("material");
    expect(visibleVariantColumns([v("S")], ["-colour"], ["colour"])).toContain("colour");
  });
  it("a cushion template gives three ordered drafts with clean SKUs, no stock and no photographs", () => {
    const rows = [["50 x 50 cm", '20" x 20"'], ["60 x 60 cm", '24" x 24"'], ["60 x 40 cm", '24" x 16"']].map(([label, imperial]) => ({ label: label!, imperial: imperial!, colour: "", material: "", sku_suffix: "", price: null, weight_kg: null }));
    const drafts = templateDrafts(rows, { parentSku: "CC-F-FR-15", productPrice: 39, attributes: ["size"] });
    expect(drafts.map((d) => d.sku)).toEqual(["CC-F-FR-15-50X50", "CC-F-FR-15-60X60", "CC-F-FR-15-60X40"]);
    expect(drafts.map((d) => d.size)[0]).toBe('50 x 50 cm / 20" x 20"');
    expect(drafts.every((d) => d.stock === 0 && d.image === "" && d.price === 39)).toBe(true);
  });
  it("a template saved from a product copies only ticked details and never a full SKU", () => {
    const rows = templateRowsFrom([{ ...v('50 x 50cm / 20" x 20"', "CC-F-FR-15-50X520X20"), price: 39, weight_kg: 0.17 }], "CC-F-FR-15", { colour: false, material: false, sku_suffix: true, price: false, weight: true });
    expect(rows[0]).toEqual({ label: "50 x 50cm", imperial: '20" x 20"', colour: "", material: "", sku_suffix: "50X520X20", price: null, weight_kg: 0.17 });
    expect(JSON.stringify(rows)).not.toContain("CC-F-FR-15-");
  });
  it("offers templates for a category or its parent, never archived ones", () => {
    const templates = [{ name: "A", category_slugs: ["cushions"], is_archived: false }, { name: "B", category_slugs: ["cushions"], is_archived: true }, { name: "C", category_slugs: ["bags"], is_archived: false }];
    const ancestry = (slug: string) => (slug === "cotton-cushions" ? [{ slug: "home" }, { slug: "cushions" }, { slug }] : [{ slug }]);
    expect(templatesForCategories(templates, ["cotton-cushions"], ancestry).map((t) => t.name)).toEqual(["A"]);
  });
});
