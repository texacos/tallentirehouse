import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ProductCard } from "@/components/site/ProductCard";
import type { Product } from "@/lib/products";
import type { GarmentStyle } from "@/lib/garment-styles";

/** Neutral stand-in until campaign photography is added in Admin. */
export function PhotoOrPlaceholder({ src, label, className = "" }: { src?: string | null; label: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-muted ${className}`}>
      {src ? (
        <img src={src} alt={label} loading="lazy" className="h-full w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-[1.04]" />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-secondary">
          <span className="px-4 text-center font-display text-xl text-foreground/40">{label}</span>
        </div>
      )}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      {eyebrow && <p className="eyebrow text-foreground/60">{eyebrow}</p>}
      <h1 className="mt-3 font-display text-4xl md:text-6xl leading-[1.05]">{title}</h1>
      {children && <div className="mt-5 text-base leading-relaxed text-foreground/75">{children}</div>}
    </div>
  );
}

export function CategoryTile({ to, label, image, note }: { to: string; label: string; image?: string; note?: string }) {
  return (
    <Link to="/clothing/$category" params={{ category: to }} className="group block">
      <PhotoOrPlaceholder src={image} label={label} className="aspect-[4/5]" />
      <p className="mt-4 font-display text-xl">{label}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </Link>
  );
}

export function StyleTiles({ styles, showEmptyNote }: { styles: GarmentStyle[]; showEmptyNote?: (s: GarmentStyle) => boolean }) {
  if (styles.length === 0) return null;
  return (
    <section className="mt-16">
      <h2 className="eyebrow text-foreground/60">Styles</h2>
      <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {styles.map((s) => (
          <Link key={s.id} to="/clothing/style/$slug" params={{ slug: s.slug }} className="group block">
            <PhotoOrPlaceholder src={s.image_url} label={s.name} className="aspect-[4/5]" />
            <p className="mt-4 font-display text-lg">{s.name}</p>
            {showEmptyNote?.(s) && <p className="mt-1 text-xs text-muted-foreground">No products yet · hidden from visitors</p>}
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ProductGrid({ products, title = "All pieces" }: { products: Product[]; title?: string }) {
  return (
    <section className="mt-16">
      <h2 className="eyebrow text-foreground/60">{title} <span className="ml-2 tabular-nums">{products.length}</span></h2>
      {products.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">New pieces are on their way.</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => <ProductCard key={p.slug} product={p} />)}
        </div>
      )}
    </section>
  );
}
