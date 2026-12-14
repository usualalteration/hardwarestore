import * as React from "react";
import { Download, FileBarChart2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatCard } from "@/components/erp";
import { BarChart, DonutChart, LineChart } from "@/components/charts";
import {
  currency,
  sales,
  expenses,
  monthlyRevenue,
  salesTrend,
  categoryShare,
  topProducts,
  expensesByCategory,
  products,
} from "@/lib/mockData";

const reportCards = [
  { title: "Sales summary", description: "Daily, weekly and monthly revenue with VAT breakdown." },
  { title: "Tax register", description: "VAT collected by rate, ready for quarterly filing." },
  { title: "Stock valuation", description: "Inventory value at cost and retail, with ageing." },
  { title: "Best sellers", description: "Top products and categories by units and margin." },
  { title: "Supplier performance", description: "Lead times, fill rates and purchase totals." },
  { title: "Customer statements", description: "Trade account balances and payment history." },
];

export default function Reports() {
  const [range, setRange] = React.useState<"week" | "month" | "year">("month");

  const revenue = sales.filter((s) => s.status === "completed").reduce((sum, s) => sum + s.total, 0);
  const cost = expenses.reduce((sum, e) => sum + e.amount, 0);
  const grossMargin = revenue > 0 ? ((revenue - cost) / revenue) * 100 : 0;
  const stockValue = products.reduce((s, p) => s + p.stock * p.costPrice, 0);

  const trendData = range === "week" ? salesTrend : monthlyRevenue;

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Business analytics and statutory exports"
        actions={
          <>
            <div className="flex rounded-md border">
              {(["week", "month", "year"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`px-3 py-1.5 text-sm font-medium capitalize first:rounded-l-md last:rounded-r-md ${
                    range === r ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <Button variant="outline" onClick={() => toast.info("CSV export queued (mock).")}>
              <Download /> Export CSV
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Revenue (completed sales)" value={currency(revenue)} tone="positive" />
        <StatCard title="Operating expenses" value={currency(cost)} tone="negative" />
        <StatCard title="Gross margin" value={`${grossMargin.toFixed(1)}%`} hint="Revenue minus opex" />
        <StatCard title="Inventory at cost" value={currency(stockValue)} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Revenue trend</CardTitle>
          </CardHeader>
          <CardContent>
            <LineChart data={trendData} formatValue={(v) => (v >= 1000 ? `€${Math.round(v / 1000)}k` : `€${v}`)} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Sales mix by category</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutChart data={categoryShare} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Top products</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart data={topProducts} formatValue={(v) => `€${v}`} color="hsl(160 84% 39%)" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Expenses by category</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart data={expensesByCategory} formatValue={(v) => `€${v}`} color="hsl(25 95% 53%)" />
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Report library</CardTitle>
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
                      <Button variant="outline" size="sm" onClick={() => toast.info(`${r.title}: PDF export queued (mock).`)}>
                        PDF
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => toast.info(`${r.title}: CSV export queued (mock).`)}>
                        CSV
                      </Button>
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