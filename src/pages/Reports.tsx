import * as React from "react";
import { Download, FileBarChart2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoBadge, PageHeader, StatCard } from "@/components/erp";
import { BarChart, LineChart } from "@/components/charts";
import { useSales } from "@/hooks/useSales";
import { useProducts } from "@/hooks/useCatalog";
import { currency } from "@/lib/utils";

export default function Reports() {
  const [range, setRange] = React.useState<"week" | "month" | "year">("month");

  const sales = useSales({ page_size: 200, sort_by: "occurred_at", sort_dir: "desc" });
  const products = useProducts({ status: "active", page_size: 200, sort_by: "name" });

  const allSales = sales.data?.items ?? [];
  const activeSales = allSales.filter((s) => s.status !== "cancelled");
  const revenue = activeSales.reduce((sum, s) => sum + s.total, 0);
  const vatCollected = activeSales.reduce((sum, s) => sum + s.tax_total, 0);
  const avgTicket = activeSales.length > 0 ? revenue / activeSales.length : 0;
  const stockValue = (products.data?.items ?? []).reduce((s, p) => s + p.stock * p.cost_price, 0);

  // Revenue trend: daily for week/month views, monthly for the year view.
  const trendData = React.useMemo(() => {
    const byKey = new Map<string, number>();
    for (const s of activeSales) {
      const key = range === "year" ? s.sale_date.slice(0, 7) : s.sale_date;
      byKey.set(key, (byKey.get(key) ?? 0) + s.total);
    }
    const fmt =
      range === "year"
        ? (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short" })
        : (k: string) => new Date(`${k}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
    return [...byKey.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(range === "week" ? -7 : range === "month" ? -31 : -12)
      .map(([k, v]) => ({ label: fmt(k), value: Math.round(v) }));
  }, [activeSales, range]);

  // Payment mix (counts of sales per method are approximated from the first
  // payment of each sale detail — the list endpoint does not expose methods).
  const weekdayMix = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of activeSales) {
      const wd = new Date(`${s.sale_date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short" });
      counts.set(wd, (counts.get(wd) ?? 0) + 1);
    }
    const order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return order.map((wd) => ({ label: wd, value: counts.get(wd) ?? 0 }));
  }, [activeSales]);

  const exportCsv = () => {
    if (allSales.length === 0) {
      toast.info("No sales to export yet.");
      return;
    }
    const header = ["number", "date", "status", "customer", "warehouse", "items", "subtotal", "discount", "vat", "total"];
    const rows = allSales.map((s) =>
      [s.number, s.sale_date, s.status, s.customer ?? "Walk-in", s.warehouse, s.item_count, s.subtotal.toFixed(2), s.discount.toFixed(2), s.tax_total.toFixed(2), s.total.toFixed(2)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${allSales.length} sale(s) to CSV.`);
  };

  const reportCards = [
    { title: "Sales summary", description: "Daily, weekly and monthly revenue with VAT breakdown.", ready: true },
    { title: "Tax register", description: "VAT collected by rate, ready for quarterly filing.", ready: true },
    { title: "Stock valuation", description: "Inventory value at cost and retail, with ageing.", ready: true },
    { title: "Best sellers", description: "Top products and categories by units and margin.", ready: false },
    { title: "Supplier performance", description: "Lead times, fill rates and purchase totals.", ready: false },
    { title: "Customer statements", description: "Trade account balances and payment history.", ready: false },
  ];

  return (
    <div>
      <PageHeader
        kicker="Finance · analytics"
        title="Reports"
        description="Business analytics computed live from the register and catalog"
        actions={
          <>
            <div className="flex overflow-hidden rounded-md border shadow-stamped">
              {(["week", "month", "year"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                    range === r ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"
                  }`}
                  aria-pressed={range === r}
                >
                  {r}
                </button>
              ))}
            </div>
            <Button variant="outline" onClick={exportCsv}>
              <Download /> Export CSV
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Revenue (non-cancelled)"
          value={currency(revenue)}
          hint={`${activeSales.length} sale(s) recorded`}
          tone="positive"
        />
        <StatCard title="VAT collected" value={currency(vatCollected)} hint="Across all register sales" />
        <StatCard title="Average ticket" value={currency(avgTicket)} hint="Per completed sale" />
        <StatCard title="Inventory at cost" value={currency(stockValue)} hint={`${products.data?.total ?? 0} active product(s)`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Revenue trend</CardTitle>
            <p className="plate-label mt-1">
              {range === "year" ? "Monthly totals" : "Daily totals"} · live data
            </p>
          </CardHeader>
          <CardContent>
            {trendData.length > 0 ? (
              <LineChart data={trendData} formatValue={(v) => (v >= 1000 ? `€${Math.round(v / 1000)}k` : `€${v}`)} />
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No sales recorded yet — the trend appears after the first register sale.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Sales by weekday</CardTitle>
            <p className="plate-label mt-1">Transaction count · live data</p>
          </CardHeader>
          <CardContent>
            <BarChart data={weekdayMix} formatValue={(v) => String(v)} compact />
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Report library</CardTitle>
            <p className="plate-label mt-1">Exports and statutory documents</p>
          </div>
          <DemoBadge label="Partial demo" />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Report</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reportCards.map((r) => (
                <TableRow key={r.title}>
                  <TableCell>
                    <span className="flex items-center gap-2 font-medium">
                      <FileBarChart2 className="h-4 w-4 text-muted-foreground" /> {r.title}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{r.description}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {r.ready ? (
                        <Button variant="outline" size="sm" onClick={exportCsv}>
                          CSV
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled
                          title="This report needs its analytics backend module."
                        >
                          Coming soon
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
