import * as React from "react";
import { Link } from "react-router-dom";
import { Boxes, AlertTriangle, PackageX, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyRow, FilterSelect, PageHeader, StatCard, StatusBadge, Toolbar } from "@/components/erp";
import { products, currency } from "@/lib/mockData";
import { cn } from "@/lib/utils";

export default function Inventory() {
  const [search, setSearch] = React.useState("");
  const [level, setLevel] = React.useState("all");

  const low = products.filter((p) => p.stock > 0 && p.stock <= p.reorderLevel);
  const out = products.filter((p) => p.stock === 0);
  const healthy = products.filter((p) => p.stock > p.reorderLevel);
  const stockValue = products.reduce((s, p) => s + p.stock * p.costPrice, 0);

  const filtered = products.filter((p) => {
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term || p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term) || p.location.toLowerCase().includes(term);
    const matchesLevel =
      level === "all" ||
      (level === "low" && p.stock > 0 && p.stock <= p.reorderLevel) ||
      (level === "out" && p.stock === 0) ||
      (level === "healthy" && p.stock > p.reorderLevel);
    return matchesSearch && matchesLevel;
  });

  return (
    <div>
      <PageHeader title="Inventory" description="Live stock levels across shop floor and yard" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Stock value (cost)" value={currency(stockValue)} icon={<Warehouse className="h-4 w-4" />} />
        <StatCard title="Healthy items" value={String(healthy.length)} hint="Above reorder level" tone="positive" icon={<Boxes className="h-4 w-4" />} />
        <StatCard title="Low stock" value={String(low.length)} hint="Reorder soon" tone="warning" icon={<AlertTriangle className="h-4 w-4" />} />
        <StatCard title="Out of stock" value={String(out.length)} hint="Blocked in POS" tone="negative" icon={<PackageX className="h-4 w-4" />} />
      </div>

      <div className="mt-4">
        <Toolbar
          searchPlaceholder="Search product, SKU or location…"
          search={search}
          onSearchChange={setSearch}
          filters={
            <FilterSelect id="filter-inv-level" value={level} onValueChange={setLevel} options={["healthy", "low", "out"]} allLabel="Any stock level" />
          }
        >
          <span className="text-sm text-muted-foreground">{filtered.length} items</span>
        </Toolbar>
      </div>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Location</TableHead>
              <TableHead className="text-right">On hand</TableHead>
              <TableHead className="w-48">Level</TableHead>
              <TableHead className="text-right">Reorder at</TableHead>
              <TableHead className="text-right">Stock value</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={8} message="No inventory items match the current filters." />}
            {filtered.map((p) => {
              const pct = Math.min(100, (p.stock / Math.max(p.reorderLevel * 3, 1)) * 100);
              const state = p.stock === 0 ? "out" : p.stock <= p.reorderLevel ? "low" : "ok";
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link to={`/products/${p.id}`} className="font-medium hover:text-primary hover:underline">
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.sku}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{p.location}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold">{p.stock}</TableCell>
                  <TableCell>
                    <div className="h-2 w-full rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                      <div
                        className={cn(
                          "h-2 rounded-full",
                          state === "out" ? "bg-red-500" : state === "low" ? "bg-amber-500" : "bg-emerald-500",
                        )}
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">{p.reorderLevel}</TableCell>
                  <TableCell className="text-right">{currency(p.stock * p.costPrice)}</TableCell>
                  <TableCell>
                    {state === "out" ? (
                      <StatusBadge status="out of stock" className="bg-red-100 text-red-800" />
                    ) : state === "low" ? (
                      <StatusBadge status="low stock" className="bg-amber-100 text-amber-800" />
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

      <p className="mt-4 text-xs text-muted-foreground">
        Stock levels update automatically from sales, goods receipts, returns and manual adjustments.
        Reorder suggestions appear on the <Link to="/purchase-orders" className="text-primary underline">Purchase Orders</Link> page.
      </p>
    </div>
  );
}