import * as React from "react";
import { Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyRow, Field, FilterSelect, FormModal, NewButton, PageHeader, StatCard, StatusBadge, Toolbar } from "@/components/erp";
import { BarChart } from "@/components/charts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { expenses, expensesByCategory, currency } from "@/lib/mockData";

const expenseCategories = ["Rent", "Utilities", "Transport", "Marketing", "Maintenance", "Supplies", "Salaries", "Other"];

const emptyForm = { date: "", category: expenseCategories[0], description: "", amount: "", payment: "transfer" };

export default function Expenses() {
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [form, setForm] = React.useState(emptyForm);

  const filtered = expenses.filter(
    (e) =>
      (!search.trim() ||
        e.description.toLowerCase().includes(search.toLowerCase()) ||
        e.category.toLowerCase().includes(search.toLowerCase())) &&
      (category === "all" || e.category === category),
  );

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const paid = expenses.filter((e) => e.status === "paid").reduce((s, e) => s + e.amount, 0);
  const outstanding = total - paid;

  const save = () => {
    if (!form.description.trim() || !form.amount) {
      toast.error("Description and amount are required.");
      return;
    }
    toast.success(`Expense “${form.description}” recorded (${currency(parseFloat(form.amount))}).`);
    setModalOpen(false);
    setForm(emptyForm);
  };

  return (
    <div>
      <PageHeader
        title="Expenses"
        description="Operating costs tracked against store revenue"
        actions={
          <NewButton label="Record expense" onClick={() => setModalOpen(true)} />
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Total (June)" value={currency(total)} icon={<Wallet className="h-4 w-4" />} />
        <StatCard title="Paid" value={currency(paid)} tone="positive" />
        <StatCard title="Outstanding" value={currency(outstanding)} tone="warning" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Expenses by category</CardTitle>
          </CardHeader>
          <CardContent>
            <BarChart data={expensesByCategory} formatValue={(v) => `€${v}`} color="hsl(25 95% 53%)" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Quick summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {expensesByCategory.slice(0, 5).map((e) => (
              <div key={e.label} className="flex justify-between">
                <span className="text-muted-foreground">{e.label}</span>
                <span className="font-medium">{currency(e.value)}</span>
              </div>
            ))}
            <p className="pt-2 text-xs text-muted-foreground">
              Rent and salaries make up {( ((2400 + 1800) / total) * 100).toFixed(0)}% of June expenses.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4">
        <Toolbar
          searchPlaceholder="Search description or category…"
          search={search}
          onSearchChange={setSearch}
          filters={
            <FilterSelect id="filter-exp-cat" value={category} onValueChange={setCategory} options={expenseCategories} allLabel="All categories" />
          }
        >
          <span className="text-sm text-muted-foreground">{filtered.length} entries</span>
        </Toolbar>
      </div>

      <div className="rounded-lg border bg-card shadow-sm">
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
                <TableCell className="text-muted-foreground">{e.date}</TableCell>
                <TableCell className="font-medium">{e.category}</TableCell>
                <TableCell className="max-w-[300px] truncate">{e.description}</TableCell>
                <TableCell className="capitalize">{e.payment}</TableCell>
                <TableCell className="text-right font-medium">{currency(e.amount)}</TableCell>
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
        title="Record expense"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={save}>Record expense</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="exp-date" label="Date">
            <Input id="exp-date" name="date" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          </Field>
          <Field id="exp-category" label="Category">
            <select id="exp-category" name="category" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
              {expenseCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field id="exp-desc" label="Description">
              <Input id="exp-desc" name="description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. Electricity bill - June" />
            </Field>
          </div>
          <Field id="exp-amount" label="Amount (€)">
            <Input id="exp-amount" name="amount" type="number" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
          </Field>
          <Field id="exp-payment" label="Payment method">
            <select id="exp-payment" name="payment" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.payment} onChange={(e) => setForm((f) => ({ ...f, payment: e.target.value }))}>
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