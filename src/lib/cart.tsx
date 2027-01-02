import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { isVariable, type Product, type ProductVariant } from "./products";
import { useProductsOptional } from "./products-store";
import { resolveWebsiteVariant, sameBasketLine, purchasableVariant } from "./website-variant";

export type CartItem = { slug: string; size?: string; variantId?: string; qty: number };
export type DetailedCartItem = CartItem & { product: Product; variant?: ProductVariant; unitPrice: number; lineTotal: number; availableStock: number; selectionRequired: boolean };
type CartCtx = {
  items: CartItem[]; detailed: DetailedCartItem[]; count: number; subtotal: number;
  add: (slug: string, qty?: number, size?: string, variantId?: string) => void;
  remove: (slug: string, size?: string, variantId?: string) => void;
  setQty: (slug: string, qty: number, size?: string, variantId?: string) => void;
  clear: () => void; openDrawer: () => void; closeDrawer: () => void; isOpen: boolean;
};
const Ctx = createContext<CartCtx | null>(null);
const STORAGE_KEY = "th_cart_v2";
function stockFor(p: Product, item: Pick<CartItem,"size" | "variantId">): number {
  if (!isVariable(p)) return Math.max(0,p.stock ?? 0);
  const v=resolveWebsiteVariant(p.variants,item);
  return v && purchasableVariant(v) ? Math.max(0,v.stock ?? 0) : 0;
}
export function CartProvider({ children }: { children: ReactNode }) {
  const [items,setItems]=useState<CartItem[]>([]);
  const [isOpen,setIsOpen]=useState(false);
  const [hydrated,setHydrated]=useState(false);
  const products=useProductsOptional();
  useEffect(()=>{
    try { const raw=localStorage.getItem(STORAGE_KEY);const saved:unknown=raw?JSON.parse(raw):[]; if(Array.isArray(saved)) setItems(saved.filter((v):v is CartItem=>!!v && typeof v.slug==="string" && Number.isFinite(v.qty) && v.qty>0 && v.qty<=99 && (v.variantId==null || typeof v.variantId==="string") && (v.size==null || typeof v.size==="string"))); } catch { /* damaged older basket */ }
    setHydrated(true);
  },[]);
  useEffect(()=>{if(hydrated)localStorage.setItem(STORAGE_KEY,JSON.stringify(items));},[items,hydrated]);
  useEffect(()=>{
    if(!hydrated || !products.length)return;
    setItems(prev=>{
      const next=prev.map(i=>{
        const p=products.find(p=>p.slug===i.slug);if(!p)return i;
        const v=isVariable(p)?resolveWebsiteVariant(p.variants,i):undefined;
        if(isVariable(p) && !v)return i; // ambiguous legacy baskets require re-selection, never a guessed variant
        const stock=stockFor(p,i);
        return {...i,...(v?.id?{variantId:v.id,size:v.size}:{}),qty:stock>0?Math.min(i.qty,stock):i.qty};
      });
      return JSON.stringify(next)===JSON.stringify(prev)?prev:next;
    });
  },[products,hydrated]);
  const value=useMemo<CartCtx>(()=>{
    const detailed:DetailedCartItem[]=items.flatMap(i=>{
      const product=products.find(p=>p.slug===i.slug);if(!product)return [];
      const variant=isVariable(product)?resolveWebsiteVariant(product.variants,i):undefined;
      const selectionRequired=isVariable(product)&&(!variant || !purchasableVariant(variant));
      const unitPrice=selectionRequired?0:variant?.price??product.price;
      return [{...i,product,...(variant?{variant}:{}),unitPrice,lineTotal:unitPrice*i.qty,availableStock:stockFor(product,i),selectionRequired}];
    });
    const add:CartCtx["add"]=(slug,qty=1,size,variantId)=>{
      const p=products.find(p=>p.slug===slug);if(!p)return;
      const v=isVariable(p)?resolveWebsiteVariant(p.variants,{...(size?{size}:{}),...(variantId?{variantId}:{})}):undefined;
      if(isVariable(p)&&(!v?.id || !purchasableVariant(v))){toast.error("Select an available product option before adding to your basket.");return;}
      const identity=v?.id;
      const selectedSize=v?.size??size;
      const stock=stockFor(p,{...(selectedSize?{size:selectedSize}:{}),...(identity?{variantId:identity}:{})});
      if(stock<=0){toast.error(`${p.name} is out of stock.`);return;}
      setItems(prev=>{
        const found=prev.find(i=>sameBasketLine(i,slug,selectedSize,identity));
        const desired=(found?.qty??0)+qty;const capped=Math.min(desired,stock,99);
        if(capped<desired)toast.warning(`Only ${stock} in stock. Quantity limited to available stock.`);
        return found?prev.map(i=>sameBasketLine(i,slug,selectedSize,identity)?{...i,qty:capped}:i):[...prev,{slug,qty:capped,...(selectedSize?{size:selectedSize}:{}),...(identity?{variantId:identity}:{})}];
      });
    };
    const remove:CartCtx["remove"]=(slug,size,variantId)=>setItems(prev=>prev.filter(i=>!sameBasketLine(i,slug,size,variantId)));
    const setQty:CartCtx["setQty"]=(slug,qty,size,variantId)=>{
      if(qty<=0){remove(slug,size,variantId);return;}
      const p=products.find(p=>p.slug===slug);if(!p)return;
      const stock=stockFor(p,{...(size?{size}:{}),...(variantId?{variantId}:{})});
      if(stock<=0){toast.error("Re-select an available product option.");return;}
      setItems(prev=>prev.map(i=>sameBasketLine(i,slug,size,variantId)?{...i,qty:Math.min(qty,stock,99)}:i));
    };
    return {items,detailed,count:items.reduce((s,i)=>s+i.qty,0),subtotal:detailed.reduce((s,i)=>s+i.lineTotal,0),add,remove,setQty,clear:()=>setItems([]),openDrawer:()=>setIsOpen(true),closeDrawer:()=>setIsOpen(false),isOpen};
  },[items,isOpen,products]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useCart(){const ctx=useContext(Ctx);if(!ctx)throw new Error("useCart must be used inside CartProvider");return ctx;}
