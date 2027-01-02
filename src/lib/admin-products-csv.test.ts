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

describe("CSV photograph instructions", () => {
 it("keeps empty alt positions", () => expect(run([{sku:"A",image_alts:"|Detail"}])[0]).toMatchObject({ok:true,patch:{image_alts:["","Detail"]}}));
 it("blank or omitted variant image does not remove a saved assignment", () => {
  for (const image of [undefined, ""]) {
   const [r]=run([{sku:"A",variants:JSON.stringify([{size:"50",sku:"A-50",price:10,image}])}]);
   expect(r?.ok).toBe(true);
   if(r?.ok)expect((r.patch["variants"] as Array<Record<string,unknown>>)[0]).not.toHaveProperty("image");
  }
 });
 it("explicit inheritance removes only the custom image", () => expect(run([{sku:"A",variants:JSON.stringify([{size:"50",sku:"A-50",price:10,image:"[inherit]"}])}])[0]).toMatchObject({ok:true,patch:{variants:[{image:""}]}}));
 it("filename instructions are accepted only in images and variant image", () => expect(run([{sku:"A",images:"Square.webp",image_filenames:"Ignored.webp",image_media_ids:"media:ignored",variant_media_references:"ignored"}])[0]).toMatchObject({ok:true,patch:{sku:"A",images:["Square.webp"]}}));
});

describe("automatic calculation CSV modes", () => {
 it("accepts independent automatic/manual modes",()=>expect(run([{sku:"A",price_mode:"automatic",weight_mode:"manual"}])[0]).toMatchObject({ok:true,patch:{price_mode:"automatic",weight_mode:"manual"}}));
 it("rejects unknown calculation modes",()=>expect(run([{sku:"A",price_mode:"cheapest"}])[0]).toMatchObject({ok:false}));
 it("omitted variant price remains an omitted update instruction",()=>{const r=run([{sku:"A",variants:JSON.stringify([{size:"M",sku:"A-M",attributes:{Design:"Check"}}])}])[0];expect(r?.ok).toBe(true);if(r?.ok){const v=(r.patch["variants"] as Array<Record<string,unknown>>)[0]!;expect(v).not.toHaveProperty("price");expect(v["attributes"]).toEqual({Design:"Check"});}});
 it("explicit null is a missing price, not a confirmed free price",()=>expect(run([{sku:"A",variants:JSON.stringify([{size:"M",sku:"A-M",price:null}])}])[0]).toMatchObject({ok:true,patch:{variants:[{price:0,attributes:{price_source:"missing"}}]}}));
});
