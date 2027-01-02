import { expect,it } from "vitest";
import { resolveWebsiteVariant,sameBasketLine } from "./website-variant";
const rows=[{id:"red",sku:"R",size:"M",colour:"Red",price:39},{id:"blue",sku:"B",size:"M",colour:"Blue",price:45}];
it("same sizes never resolve by label when ambiguous",()=>expect(resolveWebsiteVariant(rows,{size:"M"})).toBeUndefined());
it("saved identity resolves exact colour and price",()=>expect(resolveWebsiteVariant(rows,{variantId:"blue",size:"M"})).toEqual(rows[1]));
it("wrong identity never falls back to matching size",()=>expect(resolveWebsiteVariant(rows,{variantId:"other",size:"M"})).toBeUndefined());
it("unambiguous older baskets resolve",()=>expect(resolveWebsiteVariant(rows.slice(0,1),{size:"M"})).toEqual(rows[0]));
it("quantity and removal target only the exact saved identity",()=>{expect(sameBasketLine({slug:"p",size:"M",variantId:"red"},"p","M","blue")).toBe(false);expect(sameBasketLine({slug:"p",size:"M",variantId:"blue"},"p","M","blue")).toBe(true);});