import * as React from "react";
import { Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoBadge, EmptyRow, Field, FilterSelect, FormModal, NewButton, PageHeader, StatCard, StatusBadge, Toolbar } from "@/components/erp";
import { BarChart } from "@/components/charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { expenses as seedExpenses, currency, type Expense } from "@/lib/mockData";

const expenseCategories = ["Rent", "Utilities", "Transport", "Marketing", "Maintenance", "Supplies", "Salaries", "Other"];

const emptyForm = { date: "", category: expenseCategories[0], description: "", amount: "", payment: "transfer" };

export default function Expenses() {
  const [records, setRecords] = React.useState<Expense[]>(seedExpenses);
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [form, setForm] = React.useState(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);

  const filtered = records.filter(
    (e) =>
      (!search.trim() ||
        e.description.toLowerCase().includes(search.toLowerCase()) ||
        e.category.toLowerCase().includes(search.toLowerCase())) &&
      (category === "all" || e.category === category),
  );

  const total = records.reduce((s, e) => s + e.amount, 0);
  const paid = records.filter((e) => e.status === "paid").reduce((s, e) => s + e.amount, 0);
  const outstanding = total - paid;

  const byCategory = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const e of records) map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value: Math.round(value) }));
  }, [records]);

  const save = () => {
    setFormError(null);
    if (!form.description.trim() || !form.amount) {
      setFormError("Description and amount are required.");
      return;
    }
    const amount = parseFloat(form.amount);
    if (!(amount > 0)) {
      setFormError("Amount must be greater than zero.");
      return;
    }
    const nextId = `EXP-${String(records.length + 1).padStart(3, "0")}`;
    setRecords((prev) => [
      {
        id: nextId,
        date: form.date || new Date().toISOString().slice(0, 10),
        category: form.category,
        description: form.description.trim(),
        amount,
        payment: form.payment as Expense["payment"],
        status: "recorded",
      },
      ...prev,
    ]);
    toast.success(`Expense “${form.description.trim()}” recorded (${currency(amount)}).`, {
      description: "Demo mode: kept in this browser session until the expenses backend module ships.",
    });
    setModalOpen(false);
    setForm(emptyForm);
  };

  return (
    <div>
      <PageHeader
        kicker="Finance · operating costs"
        title="Expenses"
        description="Operating costs tracked against store revenue"
        actions={
          <>
            <DemoBadge label="Demo data" />
            <NewButton label="Record expense" onClick={() => setModalOpen(true)} />
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total logged" value={currency(total)} icon={<Wallet className="h-4 w-4" />} />
        <StatCard title="Paid" value={currency(paid)} tone="positive" />
        <StatCard title="Outstanding" value={currency(outstanding)} tone={outstanding > 0 ? "warning" : "positive"} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="space-y-0">
            <CardTitle>Expenses by category</CardTitle>
            <p className="plate-label mt-1">Session records</p>
          </CardHeader>
          <CardContent>
            <BarChart data={byCategory} formatValue={(v) => `€${v}`} color="hsl(36 92% 44%)" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Quick summary</CardTitle>
            <p className="plate-label mt-1">Top categories</p>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {byCategory.slice(0, 5).map((e) => (
              <div key={e.label} className="flex justify-between">
                <span className="text-muted-foreground">{e.label}</span>
                <span className="tnum font-medium">{currency(e.value)}</span>
              </div>
            ))}
            <p className="pt-2 text-xs text-muted-foreground">
              Entries recorded here persist for this browser session only.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6">
        <Toolbar
          searchPlaceholder="Search description or category…"
          search={search}
          onSearchChange={setSearch}
          filters={
            <FilterSelect
              id="filter-exp-cat"
              value={category}
              onValueChange={setCategory}
              options={expenseCategories}
              allLabel="All categories"
            />
          }
        >
          <span className="text-sm text-muted-foreground">{filtered.length} entries</span>
        </Toolbar>
      </div>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={6} message="No expenses match the current filters." />}
            {filtered.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="tnum text-muted-foreground">{e.date}</TableCell>
                <TableCell className="font-medium">{e.category}</TableCell>
                <TableCell className="max-w-[300px] truncate">{e.description}</TableCell>
                <TableCell className="capitalize">{e.payment}</TableCell>
                <TableCell className="text-right tnum font-medium">{currency(e.amount)}</TableCell>
                <TableCell>
                  <StatusBadge status={e.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        kicker="Finance · bookkeeping"
        title="Record expense"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>Record expense</Button>
          </>
        }
      >
        {formError && (
          <p className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {formError}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="exp-date" label="Date">
            <Input
              id="exp-date"
              name="date"
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            />
          </Field>
          <Field id="exp-category" label="Category">
            <select
              id="exp-category"
              name="category"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              {expenseCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field id="exp-desc" label="Description">
              <Input
                id="exp-desc"
                name="description"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="e.g. Electricity bill - June"
              />
            </Field>
          </div>
          <Field id="exp-amount" label="Amount (€)">
            <Input
              id="exp-amount"
              name="amount"
              type="number"
              step="0.01"
              min={0}
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </Field>
          <Field id="exp-payment" label="Payment method">
            <select
              id="exp-payment"
              name="payment"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={form.payment}
              onChange={(e) => setForm((f) => ({ ...f, payment: e.target.value }))}
            >
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="transfer">Bank transfer</option>
            </select>
          </Field>
        </div>
      </FormModal>
    </div>
  );
}
