import { expect,it } from "vitest";
import { priceSummary, type Product } from "./products";
const p = (prices: Array<{price:number;stock:number}>) => ({price:38,variants:prices} as Product);
it("available starting price excludes sold-out cheapest without rewriting stored price",()=>{const product=p([{price:38,stock:0},{price:39,stock:2},{price:45,stock:2}]);expect(priceSummary(product)).toEqual({price:39,from:true,priced:true});expect(product.price).toBe(38);});
it("equal purchasable prices remove From",()=>expect(priceSummary(p([{price:39,stock:1},{price:39,stock:3}])).from).toBe(false));
it("one available price removes From",()=>expect(priceSummary(p([{price:38,stock:0},{price:45,stock:1}]))).toMatchObject({price:45,from:false}));
it("all sold out retains valid price information",()=>expect(priceSummary(p([{price:38,stock:0},{price:45,stock:0}]))).toMatchObject({price:38,priced:true}));
it("missing prices never become purchasable minimum",()=>expect(priceSummary({...p([{price:39,stock:1}]),variants:[{size:"M",price:0,stock:10,attributes:{price_source:"missing"}},{size:"L",price:39,stock:1}]})).toMatchObject({price:39,from:false}));