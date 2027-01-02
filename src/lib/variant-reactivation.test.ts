import { expect,it } from "vitest";
import { reactivated } from "../components/admin/products/variants/draft";
import { validVariantPrice } from "./variant-calculations";
it("reactivation retains explicit price and original identity",()=>{const v=reactivated({sku:"P-M",size:"M",colour:"",material:"",price:38,weight_kg:.19,image:"",onHand:0});expect(v.original_sku).toBe("P-M");expect(validVariantPrice(v)).toBe(true);});
it("reactivation retains missing and confirmed-zero price states",()=>{const v={sku:"P-M",size:"M",colour:"",material:"",price:0,weight_kg:0,image:"",onHand:0};expect(validVariantPrice(reactivated({...v,attributes:{price_source:"missing"}}))).toBe(false);expect(validVariantPrice(reactivated({...v,attributes:{zero_price_confirmed:"true"}}))).toBe(true);});