import * as React from "react";
import { Check, Loader2, Plus, RotateCcw, Search, X, Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  EmptyRow,
  Field,
  FilterSelect,
  FormModal,
  NewButton,
  PageHeader,
  StatusBadge,
  Toolbar,
} from "@/components/erp";
import { Pagination, useDebounced } from "@/components/Pagination";
import { useReturn, useReturnMutations, useReturns } from "@/hooks/useReturns";
import { useSale, useSales } from "@/hooks/useSales";
import type { SaleReturn } from "@/lib/returnsApi";
import { currency } from "@/lib/utils";

const PAGE_SIZE = 25;

type ActTarget = { ret: SaleReturn; action: "approve" | "reject" | "complete" };

export default function SalesReturns() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebounced(search.trim());

  const [actTarget, setActTarget] = React.useState<ActTarget | null>(null);
  const [actReason, setActReason] = React.useState("");
  const [detailId, setDetailId] = React.useState<number | null>(null);
  const [recordOpen, setRecordOpen] = React.useState(false);

  React.useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const { data, isLoading, isError, error, refetch } = useReturns({
    q: debouncedSearch || undefined,
    status,
    page,
    page_size: PAGE_SIZE,
    sort_by: "occurred_at",
    sort_dir: "desc",
  });
  const { act } = useReturnMutations();

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalValue = items.reduce((s, r) => s + r.refund_total, 0);

  const confirmAct = async () => {
    if (!actTarget) return;
    const { ret, action } = actTarget;
    try {
      const updated = await act.mutateAsync({
        id: ret.id,
        action,
        reason: action === "reject" && actReason.trim() ? actReason.trim() : undefined,
      });
      const verb =
        action === "approve"
          ? updated.restock
            ? "approved — stock restored"
            : "approved"
          : action === "reject"
            ? "rejected"
            : "completed";
      toast.success(`Return ${updated.number} ${verb}`, {
        description:
          action === "approve"
            ? updated.restock
              ? "Returned quantities are back on the shelf and the movement is in the audit trail."
              : "No restock was requested for this return."
            : action === "complete"
              ? "Refund marked as paid out."
              : undefined,
      });
      setActTarget(null);
      setActReason("");
    } catch (e) {
      toast.error((e as Error).message || "The action failed.");
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Operations · after-sales"
        title="Sales Returns"
        description={
          isLoading
            ? "Loading returns…"
            : `${total} return(s) · ${currency(totalValue)} involved on this page`
        }
        actions={<NewButton label="Record return" onClick={() => setRecordOpen(true)} />}
      />

      <Toolbar
        searchPlaceholder="Search return, sale or customer…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect
            id="filter-ret-status"
            value={status}
            onValueChange={setStatus}
            options={["pending", "approved", "completed", "rejected"]}
            allLabel="Any status"
          />
        }
      >
        <span className="text-sm text-muted-foreground">{total} return(s)</span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Return</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Sale</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead>Restock</TableHead>
              <TableHead className="text-right">Refund</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={9} message="Loading returns…" />}
            {isError && (
              <tr>
                <td colSpan={9} className="px-3 py-10 text-center text-sm text-destructive">
                  Could not load returns: {(error as Error)?.message}{" "}
                  <Button variant="link" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </td>
              </tr>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow
                colSpan={9}
                message="No returns recorded yet — record one against a completed sale."
              />
            )}
            {items.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <span className="flex items-center gap-2 tnum font-medium">
                    <RotateCcw className="h-4 w-4 text-muted-foreground" /> {r.number}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap tnum text-muted-foreground">
                  {r.return_date}
                </TableCell>
                <TableCell className="tnum text-xs">{r.sale_number}</TableCell>
                <TableCell className="max-w-[180px] truncate">{r.customer ?? "Walk-in"}</TableCell>
                <TableCell className="max-w-[220px] truncate text-muted-foreground">{r.reason}</TableCell>
                <TableCell>{r.restock ? <Badge variant="info">yes</Badge> : <Badge variant="muted">no</Badge>}</TableCell>
                <TableCell className="text-right tnum font-medium">{currency(r.refund_total)}</TableCell>
                <TableCell>
                  <StatusBadge status={r.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDetailId(r.id)}
                      aria-label={`View ${r.number}`}
                    >
                      <Eye />
                    </Button>
                    {r.status === "pending" && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActTarget({ ret: r, action: "approve" })}
                          aria-label={`Approve ${r.number}`}
                        >
                          <Check className="h-3.5 w-3.5 text-[hsl(152_58%_34%)]" /> Approve
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActTarget({ ret: r, action: "reject" })}
                          aria-label={`Reject ${r.number}`}
                        >
                          <X className="h-3.5 w-3.5 text-destructive" /> Reject
                        </Button>
                      </>
                    )}
                    {r.status === "approved" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setActTarget({ ret: r, action: "complete" })}
                        aria-label={`Complete ${r.number}`}
                      >
                        <Check className="h-3.5 w-3.5" /> Mark refund paid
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
      <ReturnDetailModal id={detailId} onClose={() => setDetailId(null)} />

      {/* Approve / reject / complete confirmation */}
      <FormModal
        open={actTarget !== null}
        onOpenChange={(v) => {
          if (!v) {
            setActTarget(null);
            setActReason("");
          }
        }}
        kicker={actTarget ? `Return ${actTarget.action}` : "Return"}
        title={
          actTarget?.action === "approve"
            ? "Approve return"
            : actTarget?.action === "reject"
              ? "Reject return"
              : "Mark refund paid"
        }
        description={
          actTarget
            ? actTarget.action === "approve"
              ? `Return ${actTarget.ret.number} (${currency(actTarget.ret.refund_total)}) against ${actTarget.ret.sale_number}${
                  actTarget.ret.restock ? " — returned quantities go back on the shelf." : "."
                }`
              : actTarget.action === "reject"
                ? `Return ${actTarget.ret.number} will be closed as rejected. No stock changes.`
                : `Return ${actTarget.ret.number} moves to completed once the refund of ${currency(actTarget.ret.refund_total)} is paid out.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setActTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={actTarget?.action === "reject" ? "destructive" : "default"}
              onClick={confirmAct}
              disabled={act.isPending}
            >
              {act.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {actTarget?.action === "approve"
                ? "Approve return"
                : actTarget?.action === "reject"
                  ? "Reject return"
                  : "Mark paid"}
            </Button>
          </>
        }
      >
        {actTarget?.action === "reject" && (
          <Field id="ret-reject-reason" label="Rejection reason (kept in the audit log)">
            <input
              id="ret-reject-reason"
              name="reason"
              className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              value={actReason}
              onChange={(e) => setActReason(e.target.value)}
              placeholder="e.g. item returned without receipt"
            />
          </Field>
        )}
      </FormModal>

      {/* Record return against a sale */}
      <RecordReturnModal open={recordOpen} onOpenChange={setRecordOpen} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Detail modal

function ReturnDetailModal({ id, onClose }: { id: number | null; onClose: () => void }) {
  const detail = useReturn(id ?? undefined);
  return (
    <FormModal
      open={id !== null}
      onOpenChange={(v) => !v && onClose()}
      kicker={detail.data ? `Return ${detail.data.status}` : "Return"}
      title={detail.data ? detail.data.number : "Loading…"}
      description={
        detail.data
          ? `${detail.data.return_date} · against ${detail.data.sale_number} · ${
              detail.data.customer ?? "Walk-in customer"
            }`
          : undefined
      }
    >
      {detail.isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Loading return…</p>}
      {detail.isError && (
        <p className="py-8 text-center text-sm text-destructive">
          Could not load the return: {(detail.error as Error)?.message}
        </p>
      )}
      {detail.data && (
        <div className="space-y-4 text-sm">
          <p className="rounded-md border border-dashed bg-muted/40 px-3 py-2 text-muted-foreground">
            “{detail.data.reason}”
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="text-right">Refund</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(detail.data.items ?? []).map((it) => (
                <TableRow key={it.id}>
                  <TableCell>
                    <p className="font-medium">{it.sold_name}</p>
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
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Refund total</span>
            <span className="tnum text-base font-bold">{currency(detail.data.refund_total)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Restock on approval</span>
            {detail.data.restock ? <Badge variant="info">yes</Badge> : <Badge variant="muted">no</Badge>}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Status</span>
            <StatusBadge status={detail.data.status} />
          </div>
        </div>
      )}
    </FormModal>
  );
}

// ---------------------------------------------------------------------------
// Record return modal

interface PickedSale {
  id: number;
  number: string;
  customer: string | null;
  sale_date: string;
  total: number;
}

function RecordReturnModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [saleQuery, setSaleQuery] = React.useState("");
  const [picked, setPicked] = React.useState<PickedSale | null>(null);
  const [qtyByItem, setQtyByItem] = React.useState<Record<number, string>>({});
  const [reason, setReason] = React.useState("");
  const [restock, setRestock] = React.useState(true);
  const [formError, setFormError] = React.useState<string | null>(null);
  const debounced = useDebounced(saleQuery.trim(), 250);

  const { create } = useReturnMutations();

  const sales = useSales({
    q: debounced || undefined,
    status: "completed",
    page_size: 8,
    sort_by: "occurred_at",
    sort_dir: "desc",
  });
  const saleDetail = useSale(picked?.id);

  const reset = () => {
    setPicked(null);
    setQtyByItem({});
    setReason("");
    setRestock(true);
    setFormError(null);
    setSaleQuery("");
  };

  const close = (v: boolean) => {
    onOpenChange(v);
    if (!v) reset();
  };

  const saleItems = saleDetail.data?.items ?? [];

  const submit = async () => {
    setFormError(null);
    if (!picked) {
      setFormError("Pick a sale first.");
      return;
    }
    const items = Object.entries(qtyByItem)
      .map(([saleItemId, qty]) => ({
        sale_item_id: Number(saleItemId),
        qty: parseFloat(qty) || 0,
      }))
      .filter((it) => it.qty > 0);
    if (items.length === 0) {
      setFormError("Return at least one item with a quantity above zero.");
      return;
    }
    if (!reason.trim()) {
      setFormError("A reason is required.");
      return;
    }
    try {
      const created = await create.mutateAsync({
        sale_id: picked.id,
        items,
        reason: reason.trim(),
        restock,
      });
      toast.success(`Return ${created.number} recorded`, {
        description: `Refund ${currency(created.refund_total)} · awaiting approval.`,
      });
      close(false);
    } catch (e) {
      setFormError((e as Error).message || "Could not record the return.");
    }
  };

  return (
    <FormModal
      open={open}
      onOpenChange={close}
      wide
      kicker="Operations · after-sales"
      title="Record return"
      description="Pick a completed sale, choose the quantities being returned and why."
      footer={
        <>
          <Button variant="outline" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={create.isPending || !picked}>
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <Plus /> Record return
          </Button>
        </>
      }
    >
      {formError && (
        <p className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {formError}
        </p>
      )}

      {!picked && (
        <div>
          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="ret-sale-search"
              name="sale-search"
              className="pl-8"
              placeholder="Search sale number or customer…"
              value={saleQuery}
              onChange={(e) => setSaleQuery(e.target.value)}
            />
          </div>
          <div className="max-h-64 overflow-y-auto rounded-md border">
            {sales.isLoading && <EmptyRow colSpan={1} message="Loading sales…" />}
            {sales.isError && <EmptyRow colSpan={1} message={`Could not load sales: ${(sales.error as Error)?.message}`} />}
            {!sales.isLoading && !sales.isError && (sales.data?.items ?? []).length === 0 && (
              <EmptyRow colSpan={1} message="No completed sales match the search." />
            )}
            {(sales.data?.items ?? []).map((s) => (
              <button
                key={s.id}
                type="button"
                className="flex w-full items-center justify-between gap-3 border-b px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-accent"
                onClick={() => setPicked({ id: s.id, number: s.number, customer: s.customer, sale_date: s.sale_date, total: s.total })}
              >
                <span className="min-w-0">
                  <span className="tnum block font-medium">{s.number}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {s.customer ?? "Walk-in"} · {s.sale_date} · {s.item_count} item(s)
                  </span>
                </span>
                <span className="tnum shrink-0 font-medium">{currency(s.total)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {picked && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2.5">
            <div>
              <p className="tnum text-sm font-medium">{picked.number}</p>
              <p className="text-xs text-muted-foreground">
                {picked.customer ?? "Walk-in"} · {picked.sale_date} · {currency(picked.total)}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => { setPicked(null); setQtyByItem({}); }}>
              <Search className="h-3.5 w-3.5" /> Change sale
            </Button>
          </div>

          {saleDetail.isLoading && <p className="text-sm text-muted-foreground">Loading sale items…</p>}
          {saleDetail.isError && (
            <p className="text-sm text-destructive">Could not load the sale: {(saleDetail.error as Error)?.message}</p>
          )}

          {saleItems.length > 0 && (
            <div className="max-h-64 overflow-y-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Sold</TableHead>
                    <TableHead className="w-28 text-right">Return qty</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {saleItems.map((it) => (
                    <TableRow key={it.id}>
                      <TableCell>
                        <p className="font-medium">{it.product_name}</p>
                        <p className="tnum text-xs text-muted-foreground">
                          {it.sku} · {currency(it.unit_price)} / {it.unit}
                        </p>
                      </TableCell>
                      <TableCell className="text-right tnum">{it.qty}</TableCell>
                      <TableCell>
                        <Input
                          id={`ret-qty-${it.id}`}
                          name={`ret-qty-${it.id}`}
                          type="number"
                          min={0}
                          max={it.qty}
                          step="0.001"
                          className="ml-auto h-8 w-24 text-right tnum"
                          value={qtyByItem[it.id] ?? ""}
                          placeholder="0"
                          onChange={(e) =>
                            setQtyByItem((prev) => ({
                              ...prev,
                              [it.id]: e.target.value === "" ? "" : String(Math.min(parseFloat(e.target.value) || 0, it.qty)),
                            }))
                          }
                          aria-label={`Return quantity for ${it.product_name}`}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <Field id="ret-reason" label="Reason" hint="Kept with the return record and the audit log.">
            <input
              id="ret-reason"
              name="reason"
              className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. wrong size requested by the customer"
            />
          </Field>
          <label htmlFor="ret-restock" className="flex items-center gap-2 text-sm">
            <input
              id="ret-restock"
              name="restock"
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
            />
            Restock the returned quantities on approval
          </label>
        </div>
      )}
    </FormModal>
  );
}
