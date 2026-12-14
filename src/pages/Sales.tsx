import * as React from "react";
import { Eye, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { EmptyRow, FilterSelect, FormModal, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { sales, currency, type Sale } from "@/lib/mockData";

export default function Sales() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [payment, setPayment] = React.useState("all");
  const [detail, setDetail] = React.useState<Sale | null>(null);

  const filtered = sales.filter(
    (s) =>
      (!search.trim() ||
        s.number.toLowerCase().includes(search.toLowerCase()) ||
        s.customer.toLowerCase().includes(search.toLowerCase()) ||
        s.cashier.toLowerCase().includes(search.toLowerCase())) &&
      (status === "all" || s.status === status) &&
      (payment === "all" || s.payment === payment),
  );

  const totalValue = filtered.reduce((sum, s) => sum + s.total, 0);

  return (
    <div>
      <PageHeader
        title="Sales"
        description={`${sales.length} invoices · ${currency(sales.reduce((s, x) => s + x.total, 0))} gross`}
      />

      <Toolbar
        searchPlaceholder="Search invoice, customer or cashier…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <>
            <FilterSelect id="filter-sale-status" value={status} onValueChange={setStatus} options={["completed", "refunded", "held"]} allLabel="Any status" />
            <FilterSelect id="filter-sale-payment" value={payment} onValueChange={setPayment} options={["cash", "card", "transfer"]} allLabel="Any payment" />
          </>
        }
      >
        <span className="text-sm text-muted-foreground">{filtered.length} invoices · {currency(totalValue)}</span>
      </Toolbar>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Cashier</TableHead>
              <TableHead className="text-right">Items</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={9} message="No sales match the current filters." />}
            {filtered.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <span className="flex items-center gap-2 font-medium">
                    <Receipt className="h-4 w-4 text-muted-foreground" /> {s.number}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{s.date}</TableCell>
                <TableCell className="max-w-[200px] truncate">{s.customer}</TableCell>
                <TableCell>{s.cashier}</TableCell>
                <TableCell className="text-right">{s.items.reduce((n, i) => n + i.qty, 0)}</TableCell>
                <TableCell className="capitalize">{s.payment}</TableCell>
                <TableCell className="text-right font-medium">{currency(s.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={s.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <Button variant="ghost" size="icon" onClick={() => setDetail(s)} aria-label={`View ${s.number}`}>
                      <Eye />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <FormModal
        open={detail !== null}
        onOpenChange={(v) => !v && setDetail(null)}
        title={detail ? `Invoice ${detail.number}` : ""}
        description={detail ? `${detail.date} · ${detail.customer} · served by ${detail.cashier}` : ""}
      >
        {detail && (
          <div className="space-y-4 text-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Line total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.items.map((i) => (
                  <TableRow key={i.productId}>
                    <TableCell>{i.name}</TableCell>
                    <TableCell className="text-right">{i.qty}</TableCell>
                    <TableCell className="text-right">{currency(i.price)}</TableCell>
                    <TableCell className="text-right font-medium">{currency(i.qty * i.price)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Separator />
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{currency(detail.subtotal)}</span>
              </div>
              {detail.discount > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Discount</span>
                  <span>-{currency(detail.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">VAT</span>
                <span>{currency(detail.tax)}</span>
              </div>
              <div className="flex justify-between text-base font-bold">
                <span>Total</span>
                <span>{currency(detail.total)}</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <Badge variant="secondary" className="capitalize">Paid by {detail.payment}</Badge>
              <StatusBadge status={detail.status} />
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
}