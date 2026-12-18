import * as React from "react";
import { Link } from "react-router-dom";
import { Ban, Eye, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  EmptyRow,
  Field,
  FilterSelect,
  FormModal,
  PageHeader,
  StatusBadge,
  Toolbar,
} from "@/components/erp";
import { Pagination, useDebounced } from "@/components/Pagination";
import { useCancelSale, useSale, useSales } from "@/hooks/useSales";
import { currency } from "@/lib/utils";

const PAGE_SIZE = 25;

export default function Sales() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [payment, setPayment] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebounced(search.trim());

  const [detailId, setDetailId] = React.useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<{ id: number; number: string; total: number } | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");

  React.useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, payment]);

  const { data, isLoading, isError, error, refetch } = useSales({
    q: debouncedSearch || undefined,
    status,
    payment_method: payment === "all" ? undefined : payment,
    page,
    page_size: PAGE_SIZE,
    sort_by: "occurred_at",
    sort_dir: "desc",
  });
  const detail = useSale(detailId ?? undefined);
  const cancelSale = useCancelSale();

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalValue = items.reduce((sum, s) => sum + (s.status === "cancelled" ? 0 : s.total), 0);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      const updated = await cancelSale.mutateAsync({ id: cancelTarget.id, reason: cancelReason.trim() || undefined });
      toast.success(`Sale ${updated.number} cancelled`, {
        description: "Stock has been restored and an audit entry recorded.",
      });
      setCancelTarget(null);
      setCancelReason("");
      if (detailId === cancelTarget.id) setDetailId(null);
    } catch (e) {
      toast.error((e as Error).message || "Could not cancel the sale.");
    }
  };

  const fmtDate = (iso: string) =>
    iso.includes("T") ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : iso;

  return (
    <div>
      <PageHeader
        kicker="Operations · register history"
        title="Sales"
        description={
          isLoading ? "Loading register history…" : `${total} sale(s) · ${currency(totalValue)} gross on this page`
        }
      />

      <Toolbar
        searchPlaceholder="Search sale number or customer…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <>
            <FilterSelect
              id="filter-sale-status"
              value={status}
              onValueChange={setStatus}
              options={["completed", "held", "refunded", "cancelled"]}
              allLabel="Any status"
            />
            <FilterSelect
              id="filter-sale-payment"
              value={payment}
              onValueChange={setPayment}
              options={[
                { value: "cash", label: "Cash" },
                { value: "card", label: "Card" },
                { value: "transfer", label: "Transfer" },
                { value: "other", label: "Other" },
              ]}
              allLabel="Any payment"
            />
          </>
        }
      >
        <span className="text-sm text-muted-foreground">{total} sale(s)</span>
      </Toolbar>

      <div className="rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sale</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Register</TableHead>
              <TableHead className="text-right">Items</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={8} message="Loading sales…" />}
            {isError && (
              <tr>
                <td colSpan={8} className="px-3 py-10 text-center text-sm text-destructive">
                  Could not load sales: {(error as Error)?.message}{" "}
                  <Button variant="link" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </td>
              </tr>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={8} message="No sales match the current filters. Complete one at the register." />
            )}
            {items.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <span className="flex items-center gap-2 tnum font-medium">
                    <Receipt className="h-4 w-4 text-muted-foreground" /> {s.number}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{fmtDate(s.occurred_at)}</TableCell>
                <TableCell className="max-w-[200px] truncate">{s.customer ?? "Walk-in"}</TableCell>
                <TableCell className="text-muted-foreground">{s.warehouse}</TableCell>
                <TableCell className="text-right tnum">{s.item_count}</TableCell>
                <TableCell className="text-right tnum font-medium">{currency(s.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={s.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDetailId(s.id)}
                      aria-label={`View ${s.number}`}
                    >
                      <Eye />
                    </Button>
                    {(s.status === "completed" || s.status === "held") && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setCancelTarget({ id: s.id, number: s.number, total: s.total })}
                        aria-label={`Cancel ${s.number}`}
                      >
                        <Ban />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {!isLoading && !isError && total > 0 && (
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      )}

      {/* Detail modal */}
      <FormModal
        open={detailId !== null}
        onOpenChange={(v) => !v && setDetailId(null)}
        kicker={detail.data ? `Sale ${detail.data.status}` : "Sale"}
        title={detail.data ? detail.data.number : "Loading…"}
        description={
          detail.data
            ? `${fmtDate(detail.data.occurred_at)} · ${detail.data.customer ?? "Walk-in customer"} · ${
                detail.data.warehouse
              }`
            : undefined
        }
      >
        {detail.isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Loading sale…</p>}
        {detail.isError && (
          <p className="py-8 text-center text-sm text-destructive">
            Could not load the sale: {(detail.error as Error)?.message}
          </p>
        )}
        {detail.data && (
          <div className="space-y-4 text-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Line</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(detail.data.items ?? []).map((it) => (
                  <TableRow key={it.id}>
                    <TableCell>
                      <p className="font-medium">{it.product_name}</p>
                      <p className="tnum text-xs text-muted-foreground">{it.sku}</p>
                    </TableCell>
                    <TableCell className="text-right tnum">
                      {it.qty} {it.unit}
                    </TableCell>
                    <TableCell className="text-right tnum">{currency(it.unit_price)}</TableCell>
                    <TableCell className="text-right tnum font-medium">{currency(it.line_total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Separator />
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tnum">{currency(detail.data.subtotal)}</span>
              </div>
              {detail.data.discount > 0 && (
                <div className="flex justify-between text-destructive">
                  <span>Discount</span>
                  <span className="tnum">-{currency(detail.data.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">VAT</span>
                <span className="tnum">{currency(detail.data.tax_total)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <span>Total</span>
                <span className="tnum">{currency(detail.data.total)}</span>
              </div>
              {(detail.data.payments ?? []).map((p) => (
                <div key={p.id} className="flex justify-between text-xs text-muted-foreground">
                  <span className="capitalize">Paid by {p.method}</span>
                  <span className="tnum">{currency(p.amount)}</span>
                </div>
              ))}
            </div>
            {(detail.data.returns ?? []).length > 0 && (
              <div className="space-y-1.5 rounded-md border border-dashed p-3">
                <p className="plate-label">Returns on this sale</p>
                {(detail.data.returns ?? []).map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="tnum">{r.number}</span>
                    <span className="tnum text-xs text-muted-foreground">{currency(r.refund_total)}</span>
                    <StatusBadge status={r.status} />
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">
                  Manage approvals on the{" "}
                  <Link to="/sales-returns" className="text-primary underline">
                    Sales Returns
                  </Link>{" "}
                  page.
                </p>
              </div>
            )}
            <div className="flex items-center justify-between">
              <div className="flex gap-1.5">
                {(detail.data.payments ?? []).map((p) => (
                  <Badge key={p.id} variant="secondary">
                    {p.method}
                  </Badge>
                ))}
              </div>
              <StatusBadge status={detail.data.status} />
            </div>
          </div>
        )}
      </FormModal>

      {/* Cancel confirmation */}
      <FormModal
        open={cancelTarget !== null}
        onOpenChange={(v) => !v && setCancelTarget(null)}
        kicker="Void a sale"
        title="Cancel sale"
        description={
          cancelTarget
            ? `Sale ${cancelTarget.number} (${currency(cancelTarget.total)}) will be voided. Stock is restored automatically.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Keep sale
            </Button>
            <Button variant="destructive" onClick={confirmCancel} disabled={cancelSale.isPending}>
              {cancelSale.isPending ? "Cancelling…" : "Cancel sale"}
            </Button>
          </>
        }
      >
        <Field id="sale-cancel-reason" label="Reason (optional, kept in the audit log)">
          <input
            id="sale-cancel-reason"
            name="reason"
            className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. customer changed their mind at pickup"
          />
        </Field>
      </FormModal>
    </div>
  );
}
