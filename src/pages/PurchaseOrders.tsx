import * as React from "react";
import { ClipboardList, Eye, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyRow, FilterSelect, FormModal, NewButton, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { purchaseOrders, suppliers, currency, type PurchaseOrder } from "@/lib/mockData";

export default function PurchaseOrders() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [supplier, setSupplier] = React.useState("all");
  const [detail, setDetail] = React.useState<PurchaseOrder | null>(null);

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
        title="Purchase Orders"
        description={`${purchaseOrders.length} orders · ${currency(purchaseOrders.filter((p) => p.status !== "cancelled").reduce((s, p) => s + p.total, 0))} committed`}
        actions={
          <NewButton
            label="New purchase order"
            onClick={() => toast.info("PO builder opens once the backend is wired (mock).")}
          />
        }
      />

      <Toolbar
        searchPlaceholder="Search PO or supplier…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <>
            <FilterSelect id="filter-po-status" value={status} onValueChange={setStatus} options={["draft", "ordered", "partial", "received", "cancelled"]} allLabel="Any status" />
            <FilterSelect id="filter-po-supplier" value={supplier} onValueChange={setSupplier} options={suppliers.map((s) => s.name)} allLabel="Any supplier" />
          </>
        }
      >
        <span className="text-sm text-muted-foreground">{filtered.length} results</span>
      </Toolbar>

      <div className="rounded-lg border bg-card shadow-sm">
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
                  <span className="flex items-center gap-2 font-medium">
                    <ClipboardList className="h-4 w-4 text-muted-foreground" /> {p.number}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{p.date}</TableCell>
                <TableCell className="max-w-[220px] truncate">{p.supplier}</TableCell>
                <TableCell>{p.expectedDate}</TableCell>
                <TableCell className="text-right font-medium">{currency(p.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={p.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {p.status === "draft" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toast.success(`PO ${p.number} sent to ${p.supplier} (mock).`)}
                      >
                        <Plus className="h-3.5 w-3.5" /> Submit
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => setDetail(p)} aria-label={`View ${p.number}`}>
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
        title={detail ? `Purchase order ${detail.number}` : ""}
        description={detail ? `${detail.supplier} · ordered ${detail.date} · expected ${detail.expectedDate}` : ""}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order total</span>
              <span className="text-lg font-bold">{currency(detail.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <StatusBadge status={detail.status} />
            </div>
            <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
              Line items, goods-receipt matching and supplier confirmations will be available once the
              purchasing backend is implemented. This is a frontend mock view.
            </p>
          </div>
        )}
      </FormModal>
    </div>
  );
}