import * as React from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Banknote,
  Boxes,
  AlertTriangle,
  TrendingUp,
  Warehouse,
  ScanBarcode,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader, StatCard, StatusBadge } from "@/components/erp";
import { BarChart, DonutChart } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSales } from "@/hooks/useSales";
import { useProducts } from "@/hooks/useCatalog";
import { currency } from "@/lib/utils";

const today = () => new Date().toISOString().slice(0, 10);

const PALETTE = [
  "hsl(24 94% 46%)",
  "hsl(222 20% 30%)",
  "hsl(207 72% 45%)",
  "hsl(152 58% 40%)",
  "hsl(36 92% 44%)",
  "hsl(220 12% 60%)",
];

export default function Dashboard() {
  // Two requests power the whole board: the register history and the active
  // catalog. Low-stock rows and the category mix are derived client-side
  // from the same product list.
  const sales = useSales({ page_size: 200, sort_by: "occurred_at", sort_dir: "desc" });
  const allProducts = useProducts({ status: "active", page_size: 200, sort_by: "name" });

  const saleItems = React.useMemo(() => sales.data?.items ?? [], [sales.data]);
  const products = React.useMemo(() => allProducts.data?.items ?? [], [allProducts.data]);
  const lowStockItems = React.useMemo(
    () => products.filter((p) => p.stock <= p.reorder_level),
    [products],
  );

  const day = today();
  const todaySales = saleItems.filter((s) => s.sale_date === day && s.status !== "cancelled");
  const todayTotal = todaySales.reduce((sum, s) => sum + s.total, 0);
  const monthPrefix = day.slice(0, 7);
  const monthSales = saleItems.filter((s) => s.sale_date.startsWith(monthPrefix) && s.status !== "cancelled");
  const monthTotal = monthSales.reduce((sum, s) => sum + s.total, 0);
  const stockValue = products.reduce((s, p) => s + p.stock * p.cost_price, 0);

  // Revenue by day for the last 7 days (zero-filled).
  const weekSeries = React.useMemo(() => {
    const byDate = new Map<string, number>();
    for (const s of saleItems) {
      if (s.status === "cancelled") continue;
      byDate.set(s.sale_date, (byDate.get(s.sale_date) ?? 0) + s.total);
    }
    const out: { label: string; value: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      out.push({
        label: d.toLocaleDateString("en-GB", { weekday: "short" }),
        value: Math.round(byDate.get(iso) ?? 0),
      });
    }
    return out;
  }, [saleItems]);

  // Catalog mix by category (product counts), top 6 + other.
  const categoryMix = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      const key = p.category ?? "Uncategorised";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5).map(([label, value], i) => ({ label, value, color: PALETTE[i] }));
    const rest = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
    if (rest > 0) top.push({ label: "Other", value: rest, color: PALETTE[5] });
    return top;
  }, [products]);

  const hasSales = saleItems.length > 0;

  return (
    <div>
      <PageHeader
        kicker="Operations · overview"
        title="Dashboard"
        description={`${new Date().toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })} · store activity at a glance`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/reports">View reports</Link>
            </Button>
            <Button asChild>
              <Link to="/pos">
                <ScanBarcode className="h-4 w-4" /> Open register
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Sales today"
          value={currency(todayTotal)}
          hint={`${todaySales.length} transaction(s) · live from the register`}
          icon={<Banknote className="h-4 w-4" />}
          tone="positive"
        />
        <StatCard
          title="Revenue this month"
          value={currency(monthTotal)}
          hint={`${monthSales.length} sale(s) since the 1st`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="accent"
        />
        <StatCard
          title="Stock value at cost"
          value={currency(stockValue)}
          hint={`${products.length} active product(s) on the floor`}
          icon={<Warehouse className="h-4 w-4" />}
        />
        <StatCard
          title="Low-stock items"
          value={String(lowStockItems.length)}
          hint="At or below reorder level"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={lowStockItems.length > 0 ? "warning" : "positive"}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Revenue · last 7 days</CardTitle>
              <p className="plate-label mt-1">Gross, VAT included</p>
            </div>
            <Badge variant={hasSales ? "success" : "muted"} withDot={hasSales}>
              {hasSales ? "Live data" : "Awaiting first sale"}
            </Badge>
          </CardHeader>
          <CardContent>
            {hasSales ? (
              <BarChart data={weekSeries} formatValue={(v) => `€${v}`} />
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Boxes className="h-8 w-8 text-muted-foreground/50" aria-hidden="true" />
                <p className="plate-label mt-3">No sales recorded yet</p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Chart fills in as soon as the register completes its first sale.
                </p>
                <Button size="sm" className="mt-4" asChild>
                  <Link to="/pos">Open the register</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Catalog mix</CardTitle>
            <p className="plate-label mt-1">Active products by category</p>
          </CardHeader>
          <CardContent>
            {categoryMix.length > 0 ? (
              <DonutChart data={categoryMix} centerLabel="products" centerValue={String(products.length)} />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">Loading catalog…</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent sales</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/sales">
                All sales <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sale</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {saleItems.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-10 text-center">
                      <p className="plate-label">No sales yet — open the register to record the first one.</p>
                    </td>
                  </tr>
                )}
                {saleItems.slice(0, 5).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="tnum font-medium">{s.number}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{s.customer ?? "Walk-in"}</TableCell>
                    <TableCell className="text-right tnum">{currency(s.total)}</TableCell>
                    <TableCell>
                      <StatusBadge status={s.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Low stock alerts</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/inventory">
                Inventory <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead className="text-right">On hand</TableHead>
                  <TableHead className="text-right">Reorder at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStockItems.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-10 text-center">
                      <p className="plate-label">All stock above reorder levels.</p>
                    </td>
                  </tr>
                )}
                {lowStockItems.slice(0, 5).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-[220px] truncate">
                      <Link to={`/products/${p.id}`} className="font-medium hover:text-primary hover:underline">
                        {p.name}
                      </Link>
                    </TableCell>
                    <TableCell className="tnum text-muted-foreground">{p.sku}</TableCell>
                    <TableCell className="text-right">
                      <span className={p.stock === 0 ? "tnum font-bold text-destructive" : "tnum font-bold text-warning"}>
                        {p.stock}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tnum text-muted-foreground">{p.reorder_level}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Live figures come from the PostgreSQL catalog and sales registers ·{" "}
        {new Set(products.map((p) => p.category).filter(Boolean)).size} categories in the mix.
      </p>
    </div>
  );
}
