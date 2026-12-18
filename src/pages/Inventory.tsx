import * as React from "react";
import { Link } from "react-router-dom";
import { Boxes, AlertTriangle, PackageX, Warehouse, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  EmptyRow,
  FilterSelect,
  PageHeader,
  StatCard,
  StatusBadge,
  Toolbar,
} from "@/components/erp";
import { Pagination, useDebounced } from "@/components/Pagination";
import { useCategories, useProducts } from "@/hooks/useCatalog";
import { currency } from "@/lib/utils";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 25;

export default function Inventory() {
  const [search, setSearch] = React.useState("");
  const [level, setLevel] = React.useState("all");
  const [category, setCategory] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebounced(search.trim());

  React.useEffect(() => {
    setPage(1);
  }, [debouncedSearch, level, category]);

  const { data, isLoading, isError, error, refetch } = useProducts({
    q: debouncedSearch || undefined,
    category: category === "all" ? undefined : category,
    stock: level === "all" ? undefined : (level as "in" | "out" | "low"),
    status: "active",
    page,
    page_size: PAGE_SIZE,
    sort_by: "name",
  });
  const categories = useCategories();
  // Aggregate snapshot over the whole active catalog for the stat cards.
  const snapshot = useProducts({ status: "active", page_size: 200, sort_by: "name" });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const allProducts = snapshot.data?.items ?? [];

  const lowCount = allProducts.filter((p) => p.stock > 0 && p.stock <= p.reorder_level).length;
  const outCount = allProducts.filter((p) => p.stock <= 0).length;
  const healthyCount = allProducts.length - lowCount - outCount;
  const stockValue = allProducts.reduce((s, p) => s + p.stock * p.cost_price, 0);

  return (
    <div>
      <PageHeader
        kicker="Inventory · stock control"
        title="Inventory"
        description="Live stock levels across shop floor and yard, straight from the register"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Stock value at cost"
          value={currency(stockValue)}
          hint={`${allProducts.length} active product(s)`}
          icon={<Warehouse className="h-4 w-4" />}
        />
        <StatCard
          title="Healthy items"
          value={String(healthyCount)}
          hint="Above reorder level"
          tone="positive"
          icon={<Boxes className="h-4 w-4" />}
        />
        <StatCard
          title="Low stock"
          value={String(lowCount)}
          hint="At or below reorder level"
          tone={lowCount > 0 ? "warning" : "positive"}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <StatCard
          title="Out of stock"
          value={String(outCount)}
          hint="Cannot be sold at the register"
          tone={outCount > 0 ? "negative" : "positive"}
          icon={<PackageX className="h-4 w-4" />}
        />
      </div>

      <div className="mt-6">
        <Toolbar
          searchPlaceholder="Search product, SKU or shelf…"
          search={search}
          onSearchChange={setSearch}
          filters={
            <>
              <FilterSelect
                id="filter-inv-level"
                value={level}
                onValueChange={setLevel}
                options={[
                  { value: "low", label: "Low stock" },
                  { value: "out", label: "Out of stock" },
                  { value: "in", label: "In stock" },
                ]}
                allLabel="Any stock level"
              />
              <FilterSelect
                id="filter-inv-category"
                value={category}
                onValueChange={setCategory}
                options={(categories.data?.items ?? []).map((c) => c.name)}
                allLabel="All categories"
              />
            </>
          }
        >
          <span className="text-sm text-muted-foreground">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : `${total} item(s)`}
          </span>
        </Toolbar>
      </div>

      <div className="rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Shelf</TableHead>
              <TableHead className="text-right">On hand</TableHead>
              <TableHead className="w-48">Level</TableHead>
              <TableHead className="text-right">Reorder at</TableHead>
              <TableHead className="text-right">Value at cost</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={8} message="Loading inventory…" />}
            {isError && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-sm text-destructive">
                  Could not load inventory: {(error as Error)?.message}{" "}
                  <Button variant="link" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </td>
              </tr>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={8} message="No inventory items match the current filters." />
            )}
            {items.map((p) => {
              const pct = Math.min(100, (p.stock / Math.max(p.reorder_level * 3, 1)) * 100);
              const state = p.stock <= 0 ? "out" : p.stock <= p.reorder_level ? "low" : "ok";
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link to={`/products/${p.id}`} className="font-medium hover:text-primary hover:underline">
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell className="tnum text-muted-foreground">{p.sku}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{p.shelf_location || "—"}</Badge>
                  </TableCell>
                  <TableCell className="text-right tnum font-semibold">
                    {p.stock} <span className="text-xs font-normal text-muted-foreground">{p.unit}</span>
                  </TableCell>
                  <TableCell>
                    <div
                      className="h-2 w-full rounded-full bg-muted"
                      role="progressbar"
                      aria-valuenow={Math.round(pct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Stock level for ${p.name}`}
                    >
                      <div
                        className={cn(
                          "h-2 rounded-full transition-all",
                          state === "out" ? "bg-destructive" : state === "low" ? "bg-warning" : "bg-success",
                        )}
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-right tnum text-muted-foreground">{p.reorder_level}</TableCell>
                  <TableCell className="text-right tnum">{currency(p.stock * p.cost_price)}</TableCell>
                  <TableCell>
                    {state === "out" ? (
                      <StatusBadge status="inactive" className="border-destructive/30 bg-destructive/10 text-destructive" />
                    ) : state === "low" ? (
                      <StatusBadge status="pending" />
                    ) : (
                      <StatusBadge status="active" />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {!isLoading && !isError && total > 0 && (
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        Stock updates automatically from register sales, goods receipts and manual adjustments. Reorder
        suggestions appear on the{" "}
        <Link to="/purchase-orders" className="text-primary underline">
          Purchase Orders
        </Link>{" "}
        page.
      </p>
    </div>
  );
}
