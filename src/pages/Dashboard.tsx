import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Euro,
  ShoppingCart,
  Boxes,
  AlertTriangle,
  TrendingUp,
} from "lucide-react";
import { PageHeader, StatCard, StatusBadge } from "@/components/erp";
import { BarChart, DonutChart, LineChart } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  currency,
  sales,
  salesTrend,
  monthlyRevenue,
  categoryShare,
  topProducts,
  products,
  saleReturns,
  purchaseOrders,
} from "@/lib/mockData";

export default function Dashboard() {
  const lowStock = products.filter((p) => p.stock <= p.reorderLevel);
  const todaySales = sales.filter((s) => s.date.startsWith("2025-06-14") || s.date.startsWith("2025-06-15"));
  const todayTotal = todaySales.reduce((sum, s) => sum + s.total, 0);
  const pendingReturns = saleReturns.filter((r) => r.status === "pending").length;
  const openPOs = purchaseOrders.filter((p) => p.status === "ordered" || p.status === "partial").length;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Saturday, 15 June 2025 · Store overview and today's activity"
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/reports">View reports</Link>
            </Button>
            <Button asChild>
              <Link to="/pos">Open POS</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Sales today"
          value={currency(todayTotal)}
          hint={`${todaySales.length} transactions · +12% vs yesterday`}
          icon={<Euro className="h-4 w-4" />}
          tone="positive"
        />
        <StatCard
          title="Revenue (June)"
          value={currency(29850)}
          hint="68% of monthly target"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          title="Low-stock items"
          value={String(lowStock.length)}
          hint="At or below reorder level"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={lowStock.length > 0 ? "warning" : "default"}
        />
        <StatCard
          title="Open purchase orders"
          value={String(openPOs)}
          hint={`${pendingReturns} return(s) awaiting approval`}
          icon={<Boxes className="h-4 w-4" />}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Weekly sales</CardTitle>
            <span className="text-xs text-muted-foreground">Last 7 days · gross</span>
          </CardHeader>
          <CardContent>
            <LineChart data={salesTrend} formatValue={(v) => `€${v}`} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Sales by category</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutChart data={categoryShare} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top products this month</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart data={topProducts} formatValue={(v) => `€${v}`} color="hsl(160 84% 39%)" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Monthly revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart data={monthlyRevenue} formatValue={(v) => `€${Math.round(v / 1000)}k`} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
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
                  <TableHead>Invoice</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.slice(0, 5).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.number}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{s.customer}</TableCell>
                    <TableCell className="text-right">{currency(s.total)}</TableCell>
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
          <CardHeader className="flex-row items-center justify-between">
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
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">Reorder at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStock.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-[220px] truncate">
                      <Link to={`/products/${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{p.sku}</TableCell>
                    <TableCell className="text-right">
                      <span className={p.stock === 0 ? "font-bold text-red-600" : "font-bold text-amber-600"}>
                        {p.stock}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">{p.reorderLevel}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}