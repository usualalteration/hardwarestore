// Reusable product card: image (or initials fallback), name, SKU, brand,
// price and stock state. Used by the POS grid and anywhere a product needs a
// compact visual representation.

import { Badge } from "@/components/ui/badge";
import type { CatalogProduct } from "@/lib/catalogApi";
import { cn, currency } from "@/lib/utils";

export function ProductImageBox({
  product,
  className,
}: {
  product: Pick<CatalogProduct, "image" | "name">;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-center overflow-hidden rounded-sm bg-muted/60", className)}>
      {product.image ? (
        <img
          src={product.image}
          alt={product.name}
          className="h-full w-full object-contain"
          loading="lazy"
        />
      ) : (
        <span className="font-display text-xl font-bold text-muted-foreground/70">
          {product.name.slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  );
}

export function ProductCard({
  product,
  onClick,
  selected = false,
  className,
}: {
  product: CatalogProduct;
  onClick?: (product: CatalogProduct) => void;
  selected?: boolean;
  className?: string;
}) {
  const outOfStock = product.stock <= 0;
  const low = !outOfStock && product.stock <= product.reorder_level;
  const disabled = outOfStock && !!onClick;

  return (
    <button
      type="button"
      onClick={onClick ? () => onClick(product) : undefined}
      disabled={disabled}
      aria-label={`${product.name}${outOfStock ? " (out of stock)" : ""}`}
      className={cn(
        "group flex flex-col rounded-md border bg-card p-3 text-left shadow-stamped transition-all",
        onClick && "hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-raised active:translate-y-0 active:shadow-none",
        selected && "border-primary ring-2 ring-primary/30",
        disabled && "cursor-not-allowed opacity-50 hover:translate-y-0 hover:border-border hover:shadow-stamped",
        className,
      )}
    >
      <div className="relative">
        <ProductImageBox product={product} className="mb-2.5 h-16" />
        {outOfStock && (
          <span className="absolute right-0 top-0">
            <Badge variant="destructive">Out</Badge>
          </span>
        )}
        {low && (
          <span className="absolute right-0 top-0">
            <Badge variant="warning">Low</Badge>
          </span>
        )}
      </div>
      <p className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-tight">{product.name}</p>
      <p className="tnum mt-1 truncate text-xs text-muted-foreground">
        {product.sku}
        {product.brand ? ` · ${product.brand}` : ""}
      </p>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="signage tnum text-xl font-bold text-primary">{currency(product.sale_price)}</span>
        {!outOfStock && (
          <span className="tnum text-xs text-muted-foreground">{product.stock} left</span>
        )}
      </div>
    </button>
  );
}
