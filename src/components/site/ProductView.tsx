import { validVariantPrice } from "@/lib/variant-calculations";
import { resolveWebsiteVariant, variantOptionName } from "@/lib/website-variant";
import { inheritedImage } from "@/lib/media-library";
import { RichText } from "@/components/RichText";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Minus, Plus, Loader2 } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import {
  formatPrice,
  isVariable,
  displayPrice,
  priceSummary,
  isOutOfStock,
  productGalleryImages,
  type Product,
} from "@/lib/products";
import { useProducts } from "@/lib/products-store";
import { useCart } from "@/lib/cart";
import { useCategoryTree } from "@/lib/categories";
import { CLOTHING_GROUP } from "@/lib/clothing";
import { ProductCard } from "@/components/site/ProductCard";
import { submitRestockRequest } from "@/lib/restock.functions";
import { useSiteSettings } from "@/lib/site-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductImage } from "@/components/site/ProductImage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const emailSchema = z.string().trim().toLowerCase().email();

function stockUnit(product: Product, stock: number, unitOf: (slug: string) => string): string {
  const inMetres = product.categories.some((c) => unitOf(c) === "metre");
  return `${stock}${inMetres ? "m" : ""}`;
}

function ProductInfoTabs({ product }: { product: Product }) {
  const sections = [
    { id: "description", label: "DESCRIPTION", content: product.description },
    { id: "care", label: "CARE", content: product.care_instructions },
    { id: "dimensions", label: "SIZE & WEIGHT", content: product.dimensions },
    { id: "how", label: "HOW WE MAKE IT", content: product.how_we_make_it },
  ].filter((s) => s.content?.trim());

  const [openMobile, setOpenMobile] = useState<string[]>(["description"]);

  const toggleMobile = (id: string) => {
    setOpenMobile((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <>
      {/* Desktop / tablet: traditional tab bar */}
      <div className="hidden sm:block">
        <Tabs defaultValue="description">
          <TabsList className="flex flex-wrap">
            <TabsTrigger value="description">DESCRIPTION</TabsTrigger>
            {product.care_instructions?.trim() && (
              <TabsTrigger value="care">CARE</TabsTrigger>
            )}
            {product.dimensions?.trim() && (
              <TabsTrigger value="dimensions">SIZE &amp; WEIGHT</TabsTrigger>
            )}
            {product.how_we_make_it?.trim() && (
              <TabsTrigger value="how">HOW WE MAKE IT</TabsTrigger>
            )}
          </TabsList>
          <TabsContent
            value="description"
            className="pt-4 text-sm leading-relaxed text-foreground/85 whitespace-pre-line"
          >
            <RichText text={product.description} />
          </TabsContent>
          <TabsContent
            value="care"
            className="pt-4 text-sm leading-relaxed text-foreground/85 whitespace-pre-line"
          >
            <RichText text={product.care_instructions} />
          </TabsContent>
          <TabsContent
            value="dimensions"
            className="pt-4 text-sm leading-relaxed text-foreground/85 whitespace-pre-line"
          >
            <RichText text={product.dimensions} />
          </TabsContent>
          <TabsContent
            value="how"
            className="pt-4 text-sm leading-relaxed text-foreground/85 whitespace-pre-line"
          >
            <RichText text={product.how_we_make_it} />
          </TabsContent>
        </Tabs>
      </div>

      {/* Mobile: accordion with DESCRIPTION open by default */}
      <div className="sm:hidden divide-y divide-border border-t border-border">
        {sections.map((section) => {
          const isOpen = openMobile.includes(section.id);
          return (
            <div key={section.id}>
              <button
                onClick={() => toggleMobile(section.id)}
                className="flex w-full items-center justify-between py-3.5 text-left text-xs uppercase tracking-[0.22em]"
                aria-expanded={isOpen}
              >
                <span>{section.label}</span>
                {isOpen ? <Minus size={14} /> : <Plus size={14} />}
              </button>
              {isOpen && (
                <div className="pb-4 text-sm leading-relaxed text-foreground/85 whitespace-pre-line">
                  <RichText text={section.content} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** The product page body, shared by the public page and the admin preview. */
export function ProductView({ product, preview = false }: { product: Product; preview?: boolean }) {
  const allProducts = useProducts();
  const categoryTree = useCategoryTree();
  const unitOf = categoryTree.unitOf;
  const { productShippingNote: shippingNote } = useSiteSettings();


  const { add, openDrawer } = useCart();
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  const variable = product ? isVariable(product) : false;
  const [selectedSize, setSelectedSize] = useState<string | undefined>(
    variable && product.variants.length === 1 ? product.variants[0]?.id : undefined,
  );

  const activeVariant = useMemo(() => {
    if (!product || !variable || !selectedSize) return undefined;
    return resolveWebsiteVariant(product.variants, { ...(selectedSize ? { variantId: selectedSize } : {}) });
  }, [product, variable, selectedSize]);
  const galleryImages = useMemo(() => productGalleryImages(product), [product]);
  const activeImage = galleryImages[activeImg] ?? galleryImages[0];

  const selectSize = (size: string) => {
    setSelectedSize(size);
    const image = inheritedImage(product.images, product.variants.find((v) => v.id === size)?.image);
    const imageIndex = image ? galleryImages.indexOf(image) : -1;
    setActiveImg(imageIndex >= 0 ? imageIndex : 0);
  };

  const [email, setEmail] = useState("");
  const [submittingRestock, setSubmittingRestock] = useState(false);
  const [restockSent, setRestockSent] = useState(false);

  const primaryCategorySlug = product.categories[0];
  const primaryCategory = primaryCategorySlug ? categoryTree.getCategory(primaryCategorySlug) : undefined;
  const categoryPath = categoryTree.ancestry(primaryCategorySlug);
  const isClothing = categoryPath[0]?.slug === CLOTHING_GROUP;

  const related = allProducts.filter(
    (p) => p.slug !== product.slug && p.categories.some((c) => product.categories.includes(c)),
  ).slice(0, 4);

  const unitPrice = activeVariant?.price ?? (variable ? displayPrice(product) : product.price);

  // Stock resolution
  const productOutOfStock = isOutOfStock(product);
  const currentStock = variable
    ? (activeVariant?.stock ?? 0)
    : product.stock ?? 0;
  const variantOutOfStock = variable && !!activeVariant && (activeVariant.stock ?? 0) <= 0;
  const canAdd =
    !productOutOfStock &&
    (!variable || (!!activeVariant && validVariantPrice(activeVariant) && !variantOutOfStock));

  const handleAdd = () => {
    if (!canAdd) return;
    if (variable && !selectedSize) return;
    const cappedQty = Math.min(qty, currentStock || qty);
    add(product.slug, cappedQty, activeVariant?.size, activeVariant?.id);
    openDrawer();
  };

  async function onRestockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      toast.error("Please enter a valid email address");
      return;
    }
    setSubmittingRestock(true);
    try {
      await submitRestockRequest({
        data: {
          productSlug: product.slug,
          productName: product.name,
          email: parsed.data,
        },
      });
      setRestockSent(true);
      setEmail("");
      toast.success("Thank you — we'll be in touch");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmittingRestock(false);
    }
  }

  return (
    <div>
      {preview && <p role="status" className="border-b border-border bg-muted px-6 py-4 text-center text-sm">Admin preview — this does not publish the product. Purchases are disabled.</p>}
      <div className="border-b border-border">
        <nav aria-label="Breadcrumb" className="mx-auto max-w-7xl px-6 lg:px-10 py-4 text-[11px] uppercase tracking-[0.22em] text-foreground/60">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <span className="mx-2">/</span>
          <Link to="/shop" className="hover:text-foreground">Shop</Link>
          {categoryPath.map((category) => (
            <span key={category.slug}>
              <span className="mx-2">/</span>
              {isClothing ? (
                category.slug === CLOTHING_GROUP ? (
                  <Link to="/clothing" className="hover:text-foreground">{category.label}</Link>
                ) : (
                  <Link to="/clothing/$category" params={{ category: category.slug }} className="hover:text-foreground">{category.label}</Link>
                )
              ) : (
                <Link to="/shop" search={{ category: category.slug }} className="hover:text-foreground">{category.label}</Link>
              )}
            </span>
          ))}
        </nav>
      </div>

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-12 lg:py-20">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-16">
          {/* Images */}
          <div>
            <div className="relative bg-muted aspect-square overflow-hidden">
              {activeImage ? (
                <ProductImage
                  src={activeImage}
                  alt={product.name}
                  priority
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  className={`h-full w-full object-cover ${productOutOfStock ? "opacity-80" : ""}`}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No photograph</div>
              )}
              {productOutOfStock && (
                <span className="absolute top-4 left-4 bg-background/95 text-foreground text-[11px] uppercase tracking-[0.22em] px-3 py-1.5 border border-border">
                  Out of stock
                </span>
              )}
            </div>
            {galleryImages.length > 1 && (
              <div className="mt-3 grid grid-cols-5 gap-2">
                {galleryImages.map((src: string, i: number) => (
                  <button
                    key={src}
                    onClick={() => setActiveImg(i)}
                    className={`aspect-square overflow-hidden border ${src === activeImage ? "border-foreground" : "border-transparent opacity-70 hover:opacity-100"}`}
                  >
                    <ProductImage
                      src={src}
                      alt=""
                      sizes="120px"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Details */}
          <div className="lg:py-6">
            {primaryCategory && <p className="eyebrow text-foreground/60">{primaryCategory.label}</p>}
            <h1 className="mt-4 font-display text-4xl md:text-5xl leading-[1.05]">{product.name}</h1>
            <div className="mt-5 text-xl tabular-nums">
              {variable && !activeVariant && priceSummary(product).from && (
                <span className="text-xs uppercase tracking-[0.18em] mr-2 text-foreground/60">from</span>
              )}
              {activeVariant && !validVariantPrice(activeVariant) ? "Price unavailable" : priceSummary(product).priced ? formatPrice(activeVariant?.price ?? (variable ? displayPrice(product) : product.price)) : "Price unavailable"}
            </div>

            {/* Stock indicator (simple products only) */}
            {!variable && (
              <div className="mt-3 text-xs uppercase tracking-[0.18em]">
                {productOutOfStock ? (
                  <span className="text-destructive">Out of stock</span>
                ) : (
                  <span className="text-foreground/70">{stockUnit(product, currentStock, unitOf)} in stock</span>
                )}
              </div>
            )}


            <div className="my-8 rule" />

            <ProductInfoTabs product={product} />

            {variable && (
              <div className="mt-8">
                <p className="eyebrow text-foreground/60 mb-3">Select your product option</p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => {
                    const active = selectedSize === v.id;
                    const vOOS = (v.stock ?? 0) <= 0;
                    return (
                      <button
                        key={v.id ?? v.sku}
                        onClick={() => selectSize(v.id ?? "")}
                        aria-pressed={active}
                        className={`px-4 py-2 text-xs border transition ${
                          active
                            ? "bg-foreground text-background border-foreground"
                            : "border-border hover:border-foreground"
                        } ${vOOS ? "opacity-60" : ""}`}
                      >
                        <span className="font-medium">{variantOptionName(v)}</span>
                        <span className="ml-2 text-[10px] opacity-70">
                          {vOOS ? "· out" : `· ${stockUnit(product, v.stock ?? 0, unitOf)} left`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add to cart OR restock form */}
            {preview ? (
              <p className="mt-10 text-sm text-muted-foreground">Preview only — return to Products to edit or publish this item.</p>
            ) : variable && !activeVariant && !productOutOfStock ? (<p className="mt-10 text-sm" role="status">Select your required product option before adding to your basket.</p>) : canAdd ? (
              <>
                <div className="mt-10 flex items-stretch gap-3">
                  <div className="inline-flex items-center border border-foreground">
                    <button
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="px-3 py-3"
                      aria-label="Decrease"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-10 text-center text-sm tabular-nums">{qty}</span>
                    <button
                      onClick={() =>
                        setQty((q) => Math.min(currentStock || q + 1, q + 1))
                      }
                      className="px-3 py-3"
                      aria-label="Increase"
                      disabled={qty >= currentStock}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <button
                    onClick={handleAdd}
                    disabled={variable && !selectedSize}
                    className="flex-1 bg-foreground text-background px-6 py-4 text-xs uppercase tracking-[0.22em] hover:bg-foreground/85 transition disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {variable && !selectedSize
                      ? "Choose a size"
                      : `Add to basket — ${formatPrice(unitPrice * qty)}`}
                  </button>
                </div>
                {shippingNote ? (
                  <p className="mt-5 text-xs text-muted-foreground whitespace-pre-line">
                    {shippingNote}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="mt-10 border border-border p-6 bg-muted/30">
                {restockSent ? (
                  <>
                    <h2 className="font-display text-xl">Thank you</h2>
                    <p className="mt-2 text-sm text-foreground/80">
                      We've received your request and will get back to you as soon
                      as this piece is available again.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-foreground/85">
                      This product is currently out of stock. If you want us to make
                      it again for you, please submit your email address below and
                      we'll get back to you.
                    </p>
                    <form
                      onSubmit={onRestockSubmit}
                      className="mt-4 flex flex-col sm:flex-row gap-2"
                    >
                      <Input
                        type="email"
                        required
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        maxLength={320}
                        className="flex-1"
                      />
                      <Button type="submit" disabled={submittingRestock}>
                        {submittingRestock ? (
                          <>
                            <Loader2 className="animate-spin" /> Sending…
                          </>
                        ) : (
                          "Submit"
                        )}
                      </Button>
                    </form>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mx-auto max-w-7xl px-6 lg:px-10 pb-24">
          <h2 className="font-display text-3xl mb-10">You may also love</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12">
            {related.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
