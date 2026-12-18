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
import { useSupplier } from "@/hooks/useParties";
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

export default function SupplierDetail() {
  const { id } = useParams();
  const numericId = Number(id);
  const { data: supplier, isLoading, isError, error } = useSupplier(
    Number.isInteger(numericId) ? numericId : id,
  );

  if (isLoading) {
    return (
      <div>
        <PageHeader title="Supplier" backTo="/suppliers" />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading supplier…
        </p>
      </div>
    );
  }

  if (isError || !supplier) {
    return (
      <div>
        <PageHeader title="Supplier not found" backTo="/suppliers" />
        <p className="text-sm text-muted-foreground">
          {isError ? ((error as Error)?.message ?? "Could not load the supplier.") : "The requested supplier does not exist."}{" "}
          <Link to="/suppliers" className="text-primary underline">Back to suppliers</Link>.
        </p>
      </div>
    );
  }

  const addresses = supplier.addresses ?? [];
  const contacts = supplier.contacts ?? [];
  const products = supplier.products ?? [];
  const orders = supplier.purchase_orders ?? [];
  const receipts = supplier.goods_receipts ?? [];
  const stats = supplier.stats;

  return (
    <div>
      <PageHeader
        kicker={`Partners · supplier #${supplier.id}`}
        title={supplier.name}
        description={`Wholesale supplier${supplier.vat_number ? ` · VAT ${supplier.vat_number}` : ""}`}
        backTo="/suppliers"
        actions={<StatusBadge status={supplier.is_active ? "active" : "inactive"} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Contact information</CardTitle>
            <p className="plate-label mt-1">Channels, people and addresses</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Email</span>
              <span>{supplier.email || "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Phone</span>
              <span>{supplier.phone || "—"}</span>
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
            <Separator />
            <p className="text-xs font-semibold uppercase text-muted-foreground">Addresses</p>
            {addresses.length === 0 && <p className="text-muted-foreground">No addresses on file.</p>}
            {addresses.map((a) => <AddressBlock key={a.id} addr={a} />)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Purchasing</CardTitle>
            <p className="plate-label mt-1">Terms and volume</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Lead time</span>
              <span className="tnum">{supplier.lead_time_days} days</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Payment terms</span>
              <span className="tnum">{supplier.payment_terms_days} days</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total purchased</span>
              <span className="signage tnum text-2xl font-bold">{currency(supplier.total_purchased)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Orders</span>
              <span>{stats?.orders ?? supplier.order_count}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Last order</span>
              <span>{stats?.last_order_date ?? "—"}</span>
            </div>
            <Separator />
            <div>
              <p className="mb-1 text-muted-foreground">Supplier notes</p>
              <p className="whitespace-pre-wrap">{supplier.notes || "—"}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Product associations</CardTitle>
            <p className="plate-label mt-1">Articles ordered from this supplier</p>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.length === 0 && (
                  <EmptyRow colSpan={3} message="No products ordered from this supplier yet." />
                )}
                {products.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link to={`/products/${p.id}`} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{p.sku} · {currency(p.sale_price)}</p>
                    </TableCell>
                    <TableCell className="text-right">{p.order_count}</TableCell>
                    <TableCell className="text-right">{p.total_qty}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Purchase orders</CardTitle>
            <p className="plate-label mt-1">Open and historical POs</p>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>PO</TableHead>
                  <TableHead>Order date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.length === 0 && (
                  <EmptyRow colSpan={4} message="No purchase orders for this supplier yet." />
                )}
                {orders.map((po) => (
                  <TableRow key={po.id}>
                    <TableCell className="tnum text-xs">{po.number}</TableCell>
                    <TableCell className="tnum">{po.order_date}</TableCell>
                    <TableCell><StatusBadge status={po.status} /></TableCell>
                    <TableCell className="text-right tnum font-medium">{currency(po.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Goods receipts</CardTitle>
            <p className="plate-label mt-1">Warehouse intake records</p>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt</TableHead>
                  <TableHead>Received</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.length === 0 && (
                  <EmptyRow colSpan={4} message="No goods receipts for this supplier yet." />
                )}
                {receipts.map((gr) => (
                  <TableRow key={gr.id}>
                    <TableCell className="tnum text-xs">{gr.number}</TableCell>
                    <TableCell className="tnum">{gr.received_at?.slice(0, 10) ?? "—"}</TableCell>
                    <TableCell><StatusBadge status={gr.status} /></TableCell>
                    <TableCell className="text-right tnum font-medium">{currency(gr.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}