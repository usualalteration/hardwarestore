// Reusable product selector: API-driven search + category filter + product
// card grid. Pressing Enter with an exact barcode match resolves the product
// directly (point-of-sale scan flow); otherwise the term filters the grid.

import * as React from "react";
import { Barcode, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ProductCard } from "@/components/ProductCard";
import { useBarcodeLookup, useCategories, useProducts } from "@/hooks/useCatalog";
import type { CatalogProduct } from "@/lib/catalogApi";
import { useDebounced } from "@/components/Pagination";
import { cn } from "@/lib/utils";

export function ProductSelector({
  onSelect,
  autoFocus = false,
  placeholder = "Scan barcode or search name / SKU…",
  className,
}: {
  onSelect: (product: CatalogProduct) => void;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const searchRef = React.useRef<HTMLInputElement>(null);
  const debouncedSearch = useDebounced(search.trim());
  const barcodeLookup = useBarcodeLookup();

  const { data, isLoading, isError, error } = useProducts({
    q: debouncedSearch || undefined,
    category: category === "all" ? undefined : category,
    status: "active",
    page_size: 200,
    sort_by: "name",
  });
  const categories = useCategories();

  React.useEffect(() => {
    if (autoFocus) searchRef.current?.focus();
  }, [autoFocus]);

  const resolveScan = async () => {
    const term = search.trim();
    if (!term || barcodeLookup.isPending) return;
    try {
      const result = await barcodeLookup.mutateAsync(term);
      if (result?.product) {
        onSelect(result.product);
        setSearch("");
        return;
      }
    } catch {
      // Not a barcode — fall through to the text filter (already applied).
    }
    toast.error(`No product matches “${term}”.`);
  };

  const items = data?.items ?? [];

  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-80">
          <Barcode className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="product-selector-search"
            name="product-selector-search"
            ref={searchRef}
            className="pl-8"
            placeholder={placeholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void resolveScan();
              }
            }}
          />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger id="product-selector-category" name="product-selector-category" className="w-full sm:w-52" aria-label="Category filter">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {(categories.data?.items ?? []).map((c) => (
              <SelectItem key={c.id} value={c.name}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {search.trim() && (
          <Button variant="ghost" size="sm" onClick={() => setSearch("")}>
            Clear
          </Button>
        )}
      </div>

      <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto pb-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
        {isLoading && (
          <p className="col-span-full flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading products…
          </p>
        )}
        {isError && (
          <p className="col-span-full py-12 text-center text-sm text-destructive">
            Could not load products: {(error as Error)?.message}
          </p>
        )}
        {!isLoading &&
          !isError &&
          items.map((p) => <ProductCard key={p.id} product={p} onClick={onSelect} />)}
        {!isLoading && !isError && items.length === 0 && (
          <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
            No products match “{search}”.
          </p>
        )}
      </div>
    </div>
  );
}
