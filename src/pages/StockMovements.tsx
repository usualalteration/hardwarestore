import * as React from "react";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyRow, FilterSelect, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { stockMovements } from "@/lib/mockData";
import { cn } from "@/lib/utils";

export default function StockMovements() {
  const [search, setSearch] = React.useState("");
  const [type, setType] = React.useState("all");

  const filtered = stockMovements.filter(
    (m) =>
      (!search.trim() ||
        m.product.toLowerCase().includes(search.toLowerCase()) ||
        m.sku.toLowerCase().includes(search.toLowerCase()) ||
        m.reference.toLowerCase().includes(search.toLowerCase())) &&
      (type === "all" || m.type === type),
  );

  return (
    <div>
      <PageHeader
        title="Stock Movements"
        description="Full audit trail of every stock change"
        actions={
          <Button variant="outline" onClick={() => setType("adjustment")}>
            <ArrowLeftRight /> New adjustment
          </Button>
        }
      />

      <Toolbar
        searchPlaceholder="Search product, SKU or reference…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect id="filter-mv-type" value={type} onValueChange={setType} options={["receipt", "sale", "return", "adjustment", "transfer"]} allLabel="Any movement type" />
        }
      >
        <span className="text-sm text-muted-foreground">{filtered.length} movements</span>
      </Toolbar>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date & time</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead className="text-right">Qty</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>User</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={7} message="No stock movements match the current filters." />}
            {filtered.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="text-muted-foreground">{m.date}</TableCell>
                <TableCell>
                  <StatusBadge status={m.type} />
                </TableCell>
                <TableCell className="max-w-[260px] truncate font-medium">{m.product}</TableCell>
                <TableCell className="text-muted-foreground">{m.sku}</TableCell>
                <TableCell className={cn("text-right font-semibold", m.qty > 0 ? "text-emerald-600" : "text-red-600")}>
                  {m.qty > 0 ? `+${m.qty}` : m.qty}
                </TableCell>
                <TableCell className="font-mono text-xs">{m.reference}</TableCell>
                <TableCell>{m.user}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}