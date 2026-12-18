import * as React from "react";
import { PackageCheck, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoBadge, EmptyRow, Field, FilterSelect, FormModal, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { goodsReceipts, type GoodsReceipt } from "@/lib/mockData";

export default function GoodsReceiving() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [scanOpen, setScanOpen] = React.useState(false);
  const [scanValue, setScanValue] = React.useState("");
  const [detail, setDetail] = React.useState<GoodsReceipt | null>(null);

  const filtered = goodsReceipts.filter(
    (g) =>
      (!search.trim() ||
        g.number.toLowerCase().includes(search.toLowerCase()) ||
        g.poNumber.toLowerCase().includes(search.toLowerCase()) ||
        g.supplier.toLowerCase().includes(search.toLowerCase())) &&
      (status === "all" || g.status === status),
  );

  return (
    <div>
      <PageHeader
        kicker="Purchasing · warehouse"
        title="Goods Receiving"
        description={`${goodsReceipts.length} receipts against purchase orders`}
        actions={
          <>
            <DemoBadge label="Demo data" />
            <Button onClick={() => setScanOpen(true)}>
              <ScanLine /> Scan delivery
            </Button>
          </>
        }
      />

      <Toolbar
        searchPlaceholder="Search receipt, PO or supplier…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect
            id="filter-gr-status"
            value={status}
            onValueChange={setStatus}
            options={["draft", "verified", "completed"]}
            allLabel="Any status"
          />
        }
      >
        <span className="text-sm text-muted-foreground">{filtered.length} result(s)</span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Receipt</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Purchase order</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Received by</TableHead>
              <TableHead className="text-right">Items</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={8} message="No goods receipts match the current filters." />}
            {filtered.map((g) => (
              <TableRow key={g.id}>
                <TableCell>
                  <span className="flex items-center gap-2 tnum font-medium">
                    <PackageCheck className="h-4 w-4 text-muted-foreground" /> {g.number}
                  </span>
                </TableCell>
                <TableCell className="tnum text-muted-foreground">{g.date}</TableCell>
                <TableCell className="tnum text-xs">{g.poNumber}</TableCell>
                <TableCell className="max-w-[220px] truncate">{g.supplier}</TableCell>
                <TableCell>{g.receivedBy}</TableCell>
                <TableCell className="text-right tnum">{g.itemCount}</TableCell>
                <TableCell>
                  <StatusBadge status={g.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <Button variant="ghost" size="sm" onClick={() => setDetail(g)}>
                      Inspect
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <FormModal
        open={scanOpen}
        onOpenChange={setScanOpen}
        kicker="Warehouse · intake"
        title="Scan delivery"
        description="Scan barcodes to receive goods against an open purchase order."
        footer={
          <>
            <Button variant="outline" onClick={() => setScanOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                toast.info(
                  scanValue
                    ? "Receiving scans post real stock movements once the warehouse backend module is wired."
                    : "Enter a barcode first.",
                );
                setScanValue("");
              }}
            >
              Register scan
            </Button>
          </>
        }
      >
        <Field id="gr-scan" label="Barcode / SKU">
          <Input
            id="gr-scan"
            name="scan"
            value={scanValue}
            onChange={(e) => setScanValue(e.target.value)}
            placeholder="Scan or type barcode…"
            autoFocus
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          Scanned quantities will post stock movements once the warehouse backend module ships.
        </p>
      </FormModal>

      <FormModal
        open={detail !== null}
        onOpenChange={(v) => !v && setDetail(null)}
        kicker="Warehouse · intake"
        title={detail ? `Goods receipt ${detail.number}` : ""}
        description={detail ? `${detail.supplier} · against ${detail.poNumber} · received ${detail.date}` : ""}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Items on receipt</span>
              <span className="signage tnum text-2xl font-bold">{detail.itemCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Received by</span>
              <span>{detail.receivedBy}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <StatusBadge status={detail.status} />
            </div>
            <p className="rounded-md border border-dashed border-warning/50 bg-warning/5 p-3 text-xs text-muted-foreground">
              Demo record. Per-line quantities, PO variance and stock posting appear with the warehouse
              backend module.
            </p>
          </div>
        )}
      </FormModal>
    </div>
  );
}
