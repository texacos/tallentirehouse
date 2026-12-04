import { describe, expect, it } from "vitest";
import { autoMap, validateRows } from "./admin-products-csv";

const run = (rows: Array<Record<string, string>>) => validateRows(rows, autoMap(Object.keys(rows[0]!)));

describe("product CSV import rows", () => {
  it("leaves empty cells out so existing data is kept", () => {
    const [r] = run([{ sku: "CC-1", name: "", price: "25", description: "" }]);
    expect(r).toMatchObject({ ok: true, isNew: false, patch: { sku: "CC-1", price: 25 } });
    expect(r && r.ok && "description" in r.patch).toBe(false);
  });
  it("treats a row without SKU as a new product", () => {
    const [r] = run([{ sku: "", name: "New bag", categories: "bags", price: "10" }]);
    expect(r).toMatchObject({ ok: true, isNew: true });
  });
  it("reads website visibility as sell_online", () => {
    const [r] = run([{ sku: "CC-1", website_visibility: "false" }]);
    expect(r).toMatchObject({ ok: true, patch: { sell_online: false } });
    const [bad] = run([{ sku: "CC-1", website_visibility: "maybe" }]);
    expect(bad?.ok).toBe(false);
  });
  it("rejects a new product without a name", () => {
    const [r] = run([{ sku: "", name: "", categories: "bags", price: "10" }]);
    expect(r?.ok).toBe(false);
  });
  it("never imports stock", () => {
    const [r] = run([{ sku: "CC-1", price: "5", stock: "99" }]);
    expect(r && r.ok && "stock" in r.patch).toBe(false);
  });
  it("rejects a SKU repeated in the file", () => {
    const res = run([{ sku: "CC-1", price: "5" }, { sku: "cc-1", price: "6" }]);
    expect(res[1]?.ok).toBe(false);
  });
});
