import { describe, expect, it } from "vitest";
import { calculatedProduct, validVariantPrice, variantCalculations } from "./variant-calculations";
const variants = [{ size:"50x50",price:39,weight_kg:0.17 },{ size:"60x60",price:45,weight_kg:0.25 },{ size:"60x40",price:38,weight_kg:0.19 }];
describe("approved variant calculations",()=>{
 it("calculates USD38 and 0.25kg",()=>{expect(variantCalculations(variants)).toMatchObject({minimum:38,weight:0.25});});
 it("recalculates 38 to 42 as USD39",()=>{expect(variantCalculations(variants.map(v=>({...v,price:v.price===38?42:v.price}))).minimum).toBe(39);});
 it("recalculates 0.25 to 0.28",()=>{expect(variantCalculations(variants.map(v=>({...v,weight_kg:v.weight_kg===0.25?0.28:v.weight_kg}))).weight).toBe(0.28);});
 it("excludes inactive variants",()=>{expect(variantCalculations([...variants.slice(0,2),{...variants[2]!,is_active:false}]).minimum).toBe(39);});
 it("excludes missing and unconfirmed zero",()=>{expect(variantCalculations([{price:null},{price:0},{price:0,attributes:{price_source:"missing"}},...variants]).minimum).toBe(38);});
 it("accepts explicitly confirmed zero",()=>{expect(validVariantPrice({price:0,attributes:{zero_price_confirmed:"true"}})).toBe(true);});
 it("retains valid fallback without explicit weights",()=>{expect(calculatedProduct({price:115,weight_kg:0.5,price_mode:"automatic",weight_mode:"automatic",variants:[{price:115,weight_kg:0}]}).weight_kg).toBe(0.5);});
 it("manual modes survive edits",()=>{expect(calculatedProduct({price:99,weight_kg:0.8,price_mode:"manual",weight_mode:"manual",variants})).toMatchObject({price:99,weight_kg:0.8});});
 it("returning to automatic recalculates",()=>{expect(calculatedProduct({price:99,weight_kg:0.8,price_mode:"automatic",weight_mode:"automatic",variants})).toMatchObject({price:38,weight_kg:0.25});});
 it("does not rewrite inherited variant weights",()=>{const v=[{price:39,weight_kg:0}];calculatedProduct({price:0,weight_kg:0.5,price_mode:"automatic",weight_mode:"automatic",variants:v});expect(v[0]!.weight_kg).toBe(0);});
 it("simple product behaviour stays unchanged",()=>{expect(calculatedProduct({price:120,weight_kg:0.5,price_mode:"automatic",weight_mode:"automatic",variants:[]})).toMatchObject({price:120,weight_kg:0.5});});
});