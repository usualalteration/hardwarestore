import * as React from "react";
import { ClipboardList, Eye, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoBadge, EmptyRow, FilterSelect, FormModal, NewButton, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { purchaseOrders, currency, type PurchaseOrder } from "@/lib/mockData";

export default function PurchaseOrders() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [supplier, setSupplier] = React.useState("all");
  const [detail, setDetail] = React.useState<PurchaseOrder | null>(null);

  const suppliers = [...new Set(purchaseOrders.map((p) => p.supplier))];

  const filtered = purchaseOrders.filter(
    (p) =>
      (!search.trim() ||
        p.number.toLowerCase().includes(search.toLowerCase()) ||
        p.supplier.toLowerCase().includes(search.toLowerCase())) &&
      (status === "all" || p.status === status) &&
      (supplier === "all" || p.supplier === supplier),
  );

  return (
    <div>
      <PageHeader
        kicker="Purchasing · supply"
        title="Purchase Orders"
        description={`${purchaseOrders.length} orders · ${currency(
          purchaseOrders.filter((p) => p.status !== "cancelled").reduce((s, p) => s + p.total, 0),
        )} committed`}
        actions={
          <>
            <DemoBadge label="Demo data" />
            <NewButton
              label="New purchase order"
              onClick={() => toast.info("The PO builder arrives with the purchasing backend module.")}
            />
          </>
        }
      />

      <Toolbar
        searchPlaceholder="Search PO or supplier…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <>
            <FilterSelect
              id="filter-po-status"
              value={status}
              onValueChange={setStatus}
              options={["draft", "ordered", "partial", "received", "cancelled"]}
              allLabel="Any status"
            />
            <FilterSelect
              id="filter-po-supplier"
              value={supplier}
              onValueChange={setSupplier}
              options={suppliers}
              allLabel="Any supplier"
            />
          </>
        }
      >
        <span className="text-sm text-muted-foreground">{filtered.length} result(s)</span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>PO number</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Expected</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={7} message="No purchase orders match the current filters." />}
            {filtered.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <span className="flex items-center gap-2 tnum font-medium">
                    <ClipboardList className="h-4 w-4 text-muted-foreground" /> {p.number}
                  </span>
                </TableCell>
                <TableCell className="tnum text-muted-foreground">{p.date}</TableCell>
                <TableCell className="max-w-[220px] truncate">{p.supplier}</TableCell>
                <TableCell className="tnum">{p.expectedDate}</TableCell>
                <TableCell className="text-right tnum font-medium">{currency(p.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={p.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {p.status === "draft" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toast.info("Submitting arrives with the purchasing backend module.")}
                      >
                        <Plus className="h-3.5 w-3.5" /> Submit
                      </Button>
                    )}
                    <Button variant="ghost" size="icon-sm" onClick={() => setDetail(p)} aria-label={`View ${p.number}`}>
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
        kicker="Purchasing · supply"
        title={detail ? `Purchase order ${detail.number}` : ""}
        description={detail ? `${detail.supplier} · ordered ${detail.date} · expected ${detail.expectedDate}` : ""}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order total</span>
              <span className="signage tnum text-2xl font-bold">{currency(detail.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <StatusBadge status={detail.status} />
            </div>
            <p className="rounded-md border border-dashed border-warning/50 bg-warning/5 p-3 text-xs text-muted-foreground">
              Demo record. Line items, goods-receipt matching and supplier confirmations arrive with the
              purchasing backend module.
            </p>
          </div>
        )}
      </FormModal>
    </div>
  );
}
