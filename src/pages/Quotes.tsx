import * as React from "react";
import { Eye, FileText, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoBadge, EmptyRow, FilterSelect, FormModal, NewButton, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { quotes, currency, type Quote } from "@/lib/mockData";

export default function Quotes() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [detail, setDetail] = React.useState<Quote | null>(null);

  const filtered = quotes.filter(
    (q) =>
      (!search.trim() ||
        q.number.toLowerCase().includes(search.toLowerCase()) ||
        q.customer.toLowerCase().includes(search.toLowerCase())) &&
      (status === "all" || q.status === status),
  );

  return (
    <div>
      <PageHeader
        kicker="Sales · quotations"
        title="Quotes"
        description={`${quotes.length} quotes · ${quotes.filter((q) => q.status === "sent").length} awaiting customer response`}
        actions={
          <>
            <DemoBadge label="Demo data" />
            <NewButton
              label="New quote"
              onClick={() => toast.info("The quote builder arrives with the quotes backend module.")}
            />
          </>
        }
      />

      <Toolbar
        searchPlaceholder="Search quote or customer…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect
            id="filter-quote-status"
            value={status}
            onValueChange={setStatus}
            options={["draft", "sent", "accepted", "rejected", "expired"]}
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
              <TableHead>Quote</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Valid until</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={7} message="No quotes match the current filters." />}
            {filtered.map((q) => (
              <TableRow key={q.id}>
                <TableCell>
                  <span className="flex items-center gap-2 tnum font-medium">
                    <FileText className="h-4 w-4 text-muted-foreground" /> {q.number}
                  </span>
                </TableCell>
                <TableCell className="tnum text-muted-foreground">{q.date}</TableCell>
                <TableCell className="max-w-[220px] truncate">{q.customer}</TableCell>
                <TableCell className="tnum">{q.validUntil}</TableCell>
                <TableCell className="text-right tnum font-medium">{currency(q.total)}</TableCell>
                <TableCell>
                  <StatusBadge status={q.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {q.status === "draft" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toast.info("Sending arrives with the quotes backend module.")}
                      >
                        <Send className="h-3.5 w-3.5" /> Send
                      </Button>
                    )}
                    <Button variant="ghost" size="icon-sm" onClick={() => setDetail(q)} aria-label={`View ${q.number}`}>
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
        kicker="Sales · quotation"
        title={detail ? detail.number : ""}
        description={detail ? `${detail.customer} · issued ${detail.date} · valid until ${detail.validUntil}` : ""}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Quote total (incl. VAT)</span>
              <span className="signage tnum text-2xl font-bold">{currency(detail.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Current status</span>
              <StatusBadge status={detail.status} />
            </div>
            <p className="rounded-md border border-dashed border-warning/50 bg-warning/5 p-3 text-xs text-muted-foreground">
              Demo record. Quote line items and PDF previews arrive with the quotes backend module.
            </p>
          </div>
        )}
      </FormModal>
    </div>
  );
}
