import * as React from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoBadge, EmptyRow, FilterSelect, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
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
        kicker="Inventory · audit trail"
        title="Stock Movements"
        description="Full audit trail of every stock change, posted by the register"
        actions={<DemoBadge label="Demo data" />}
      >
        <p className="max-w-2xl text-xs text-muted-foreground">
          Movements posted by register sales are written to the backend ledger; the movements reader
          module ships next and will list them live.
        </p>
      </PageHeader>

      <Toolbar
        searchPlaceholder="Search product, SKU or reference…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect
            id="filter-mv-type"
            value={type}
            onValueChange={setType}
            options={["receipt", "sale", "return", "adjustment", "transfer"]}
            allLabel="Any movement type"
          />
        }
      >
        <span className="text-sm text-muted-foreground">{filtered.length} movement(s)</span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date &amp; time</TableHead>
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
                <TableCell className="whitespace-nowrap tnum text-muted-foreground">{m.date}</TableCell>
                <TableCell>
                  <StatusBadge status={m.type} />
                </TableCell>
                <TableCell className="max-w-[260px] truncate font-medium">{m.product}</TableCell>
                <TableCell className="tnum text-muted-foreground">{m.sku}</TableCell>
                <TableCell
                  className={cn(
                    "text-right tnum font-semibold",
                    m.qty > 0 ? "text-[hsl(152_58%_34%)]" : "text-destructive",
                  )}
                >
                  {m.qty > 0 ? `+${m.qty}` : m.qty}
                </TableCell>
                <TableCell className="tnum text-xs">{m.reference}</TableCell>
                <TableCell>{m.user}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
