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
    <div className={cn("flex items-center justify-center overflow-hidden rounded-md bg-muted", className)}>
      {product.image ? (
        <img
          src={product.image}
          alt={product.name}
          className="h-full w-full object-contain"
          loading="lazy"
        />
      ) : (
        <span className="text-2xl font-black text-muted-foreground">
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
  const disabled = outOfStock && !!onClick;

  return (
    <button
      type="button"
      onClick={onClick ? () => onClick(product) : undefined}
      disabled={disabled}
      aria-label={product.name}
      className={cn(
        "flex flex-col rounded-lg border bg-card p-3 text-left shadow-sm transition-all",
        onClick && "hover:border-primary hover:shadow-md",
        selected && "border-primary ring-1 ring-primary",
        disabled && "cursor-not-allowed opacity-50 hover:border-border hover:shadow-sm",
        className,
      )}
    >
      <ProductImageBox product={product} className="mb-2 h-16" />
      <p className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-tight">{product.name}</p>
      <p className="mt-1 truncate text-xs text-muted-foreground">
        {product.sku}
        {product.brand ? ` · ${product.brand}` : ""}
      </p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-base font-bold text-primary">{currency(product.sale_price)}</span>
        {outOfStock ? (
          <Badge variant="destructive">Out of stock</Badge>
        ) : (
          <span className="text-xs text-muted-foreground">{product.stock} in stock</span>
        )}
      </div>
    </button>
  );
}