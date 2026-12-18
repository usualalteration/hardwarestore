import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { EmptyRow, PageHeader, StatusBadge } from "@/components/erp";
import { useCustomer } from "@/hooks/useParties";
import type { PartyAddress } from "@/lib/partiesApi";
import { currency } from "@/lib/utils";

function AddressBlock({ addr }: { addr: PartyAddress }) {
  return (
    <div className="rounded-sm border p-2.5 text-sm">
      <p className="flex items-center gap-2 font-medium">
        {addr.label}
        {addr.is_default && <Badge>Default</Badge>}
      </p>
      <p className="text-muted-foreground">
        {addr.line1}
        {addr.line2 ? `, ${addr.line2}` : ""}
        {addr.city ? `, ${addr.city}` : ""}
        {addr.postal_code ? ` (${addr.postal_code})` : ""}
        {addr.country ? ` · ${addr.country}` : ""}
      </p>
    </div>
  );
}

export default function CustomerDetail() {
  const { id } = useParams();
  const numericId = Number(id);
  const { data: customer, isLoading, isError, error } = useCustomer(
    Number.isInteger(numericId) ? numericId : id,
  );

  if (isLoading) {
    return (
      <div>
        <PageHeader title="Customer" backTo="/customers" />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading customer…
        </p>
      </div>
    );
  }

  if (isError || !customer) {
    return (
      <div>
        <PageHeader title="Customer not found" backTo="/customers" />
        <p className="text-sm text-muted-foreground">
          {isError ? ((error as Error)?.message ?? "Could not load the customer.") : "The requested customer does not exist."}{" "}
          <Link to="/customers" className="text-primary underline">Back to customers</Link>.
        </p>
      </div>
    );
  }

  const addresses = customer.addresses ?? [];
  const contacts = customer.contacts ?? [];
  const history = customer.purchase_history ?? [];
  const stats = customer.stats;

  return (
    <div>
      <PageHeader
        kicker={`Partners · customer #${customer.id}`}
        title={customer.name}
        description={`${customer.kind} customer${customer.vat_number ? ` · VAT ${customer.vat_number}` : ""}`}
        backTo="/customers"
        actions={<StatusBadge status={customer.is_active ? "active" : "inactive"} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Contact information</CardTitle>
            <p className="plate-label mt-1">Channels and people</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Email</span>
              <span>{customer.email || "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Phone</span>
              <span>{customer.phone || "—"}</span>
            </div>
            <Separator />
            <p className="text-xs font-semibold uppercase text-muted-foreground">Contacts</p>
            {contacts.length === 0 && <p className="text-muted-foreground">No contacts on file.</p>}
            {contacts.map((ct) => (
              <div key={ct.id} className="rounded-md border p-2">
                <p className="flex items-center gap-2 font-medium">
                  {ct.name}
                  {ct.is_primary && <Badge>Primary</Badge>}
                  {ct.role && <span className="text-xs font-normal text-muted-foreground">{ct.role}</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[ct.email, ct.phone].filter(Boolean).join(" · ") || "no contact details"}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Billing information</CardTitle>
            <p className="plate-label mt-1">Terms and addresses</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Payment terms</span>
              <span className="tnum">{customer.payment_terms_days} days</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Price list</span>
              <Badge variant="secondary">{customer.price_list || "standard"}</Badge>
            </div>
            <Separator />
            <p className="text-xs font-semibold uppercase text-muted-foreground">Billing address</p>
            {customer.billing ? (
              <AddressBlock addr={customer.billing} />
            ) : (
              <p className="text-muted-foreground">No billing address on file.</p>
            )}
            {addresses.length > 1 && (
              <>
                <Separator />
                <p className="text-xs font-semibold uppercase text-muted-foreground">Other addresses</p>
                {addresses.filter((a) => a.id !== customer.billing?.id).map((a) => (
                  <AddressBlock key={a.id} addr={a} />
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Spending</CardTitle>
            <p className="plate-label mt-1">Lifetime metrics</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total spent</span>
              <span className="signage tnum text-2xl font-bold text-[hsl(152_58%_30%)]">{currency(customer.total_spent)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Completed orders</span>
              <span>{stats?.completed_orders ?? customer.order_count}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Last purchase</span>
              <span>{stats?.last_purchase_date ?? "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Returns</span>
              <span>{stats?.return_count ?? 0}</span>
            </div>
            <Separator />
            <div>
              <p className="mb-1 text-muted-foreground">Notes</p>
              <p className="whitespace-pre-wrap">{customer.notes || "—"}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader className="space-y-0">
          <CardTitle>Purchase history</CardTitle>
          <p className="plate-label mt-1">Register sales linked to this account</p>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sale</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
                <TableHead className="text-right">Discount</TableHead>
                <TableHead className="text-right">Tax</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.length === 0 && (
                <EmptyRow colSpan={7} message="No sales recorded for this customer yet." />
              )}
              {history.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="tnum text-xs">{s.number}</TableCell>
                  <TableCell className="tnum">{s.sale_date}</TableCell>
                  <TableCell><StatusBadge status={s.status} /></TableCell>
                  <TableCell className="text-right tnum text-muted-foreground">{currency(s.subtotal)}</TableCell>
                  <TableCell className="text-right tnum text-muted-foreground">{currency(s.discount)}</TableCell>
                  <TableCell className="text-right tnum text-muted-foreground">{currency(s.tax_total)}</TableCell>
                  <TableCell className="text-right tnum font-medium">{currency(s.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}