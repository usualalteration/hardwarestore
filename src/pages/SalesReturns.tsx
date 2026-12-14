import * as React from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyRow, FilterSelect, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { saleReturns, currency } from "@/lib/mockData";

export default function SalesReturns() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");

  const filtered = saleReturns.filter(
    (r) =>
      (!search.trim() ||
        r.number.toLowerCase().includes(search.toLowerCase()) ||
        r.saleNumber.toLowerCase().includes(search.toLowerCase()) ||
        r.customer.toLowerCase().includes(search.toLowerCase())) &&
      (status === "all" || r.status === status),
  );

  const act = (number: string, action: "approve" | "reject") => {
    toast.success(`Return ${number} ${action === "approve" ? "approved" : "rejected"} (mock).`);
  };

  return (
    <div>
      <PageHeader
        title="Sales Returns"
        description={`${saleReturns.length} return requests · ${currency(saleReturns.reduce((s, r) => s + r.amount, 0))} involved`}
      />

      <Toolbar
        searchPlaceholder="Search return, invoice or customer…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect id="filter-ret-status" value={status} onValueChange={setStatus} options={["pending", "approved", "completed", "rejected"]} allLabel="Any status" />
        }
      >
        <span className="text-sm text-muted-foreground">{filtered.length} results</span>
      </Toolbar>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Return</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Original invoice</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={8} message="No returns match the current filters." />}
            {filtered.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <span className="flex items-center gap-2 font-medium">
                    <RotateCcw className="h-4 w-4 text-muted-foreground" /> {r.number}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">{r.date}</TableCell>
                <TableCell className="font-mono text-xs">{r.saleNumber}</TableCell>
                <TableCell className="max-w-[180px] truncate">{r.customer}</TableCell>
                <TableCell className="max-w-[220px] truncate text-muted-foreground">{r.reason}</TableCell>
                <TableCell className="text-right font-medium">{currency(r.amount)}</TableCell>
                <TableCell>
                  <StatusBadge status={r.status} />
                </TableCell>
                <TableCell>
                  {r.status === "pending" ? (
                    <div className="flex justify-end gap-1">
                      <Button variant="outline" size="sm" onClick={() => act(r.number, "approve")} aria-label={`Approve ${r.number}`}>
                        <Check className="h-3.5 w-3.5 text-emerald-600" /> Approve
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => act(r.number, "reject")} aria-label={`Reject ${r.number}`}>
                        <X className="h-3.5 w-3.5 text-red-600" /> Reject
                      </Button>
                    </div>
                  ) : (
                    <p className="text-right text-xs text-muted-foreground">—</p>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}