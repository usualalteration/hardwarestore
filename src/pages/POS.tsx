import * as React from "react";
import { Minus, Plus, Trash2, CreditCard, Banknote, ArrowRightLeft, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FormModal, Field } from "@/components/erp";
import { ProductSelector } from "@/components/ProductSelector";
import { CustomerSelect } from "@/components/CustomerSelect";
import type { PartyCustomer } from "@/lib/partiesApi";
import type { CatalogProduct } from "@/lib/catalogApi";
import { cn, currency } from "@/lib/utils";

interface CartLine {
  product: CatalogProduct;
  qty: number;
}

export default function POS() {
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [customer, setCustomer] = React.useState<PartyCustomer | null>(null);
  const [discount, setDiscount] = React.useState("0");
  const [payOpen, setPayOpen] = React.useState(false);
  const [payment, setPayment] = React.useState<"cash" | "card" | "transfer">("cash");

  const addToCart = (p: CatalogProduct) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === p.id);
      if (existing) {
        return prev.map((l) => (l.product.id === p.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { product: p, qty: 1 }];
    });
    toast.success(`${p.name} added to cart`, { description: `${currency(p.sale_price)} / ${p.unit}` });
  };

  const setQty = (id: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((l) => l.product.id !== id));
      return;
    }
    setCart((prev) => prev.map((l) => (l.product.id === id ? { ...l, qty } : l)));
  };

  const subtotal = cart.reduce((s, l) => s + l.product.sale_price * l.qty, 0);
  const discountValue = Math.min(parseFloat(discount) || 0, subtotal);
  const taxable = subtotal - discountValue;
  const tax = cart.reduce((s, l) => s + (l.product.sale_price * l.qty * l.product.tax_rate) / 100, 0);
  const total = taxable + tax;
  const itemCount = cart.reduce((s, l) => s + l.qty, 0);

  const checkout = () => {
    toast.success(`Sale completed · ${currency(total)} · ${payment}`, {
      description: `Receipt printed for ${customer?.name ?? "walk-in customer"}.`,
    });
    setCart([]);
    setDiscount("0");
    setPayOpen(false);
  };

  return (
    <div className="flex flex-col gap-4 xl:h-[calc(100vh-7rem)] xl:flex-row">
      {/* Product picker (reusable, API-driven) */}
      <ProductSelector
        onSelect={addToCart}
        autoFocus
        className="flex min-w-0 flex-1"
        placeholder="Scan barcode or search name / SKU…"
      />

      {/* Cart */}
      <div className="flex w-full flex-col rounded-lg border bg-card shadow-sm xl:w-96">
        <div className="border-b p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Current sale</h2>
            <Badge variant="secondary">{itemCount} items</Badge>
          </div>
          <div className="mt-3">
            <label htmlFor="pos-customer-search" className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <UserRound className="h-3.5 w-3.5" /> Customer
            </label>
            <CustomerSelect
              value={customer}
              onSelect={setCustomer}
              onClear={() => setCustomer(null)}
            />
            {customer && (
              <p className="mt-1 text-xs text-muted-foreground">
                {customer.kind === "trade" ? "Trade account" : "Retail"}
                {customer.payment_terms_days > 0 ? ` · ${customer.payment_terms_days}-day terms` : ""}
              </p>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {cart.length === 0 ? (
            <div className="flex h-full min-h-[10rem] flex-col items-center justify-center p-6 text-center text-sm text-muted-foreground">
              <ShoppingCartIcon />
              <p className="mt-2">Cart is empty.</p>
              <p className="text-xs">Scan a barcode or tap a product card.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="w-24">Qty</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {cart.map((l) => (
                  <TableRow key={l.product.id}>
                    <TableCell>
                      <p className="max-w-[140px] truncate text-sm font-medium">{l.product.name}</p>
                      <p className="text-xs text-muted-foreground">{currency(l.product.sale_price)} / {l.product.unit}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setQty(l.product.id, l.qty - 1)} aria-label={`Decrease ${l.product.name}`}>
                          <Minus className="h-3 w-3" />
                        </Button>
                        <Input
                          id={`qty-${l.product.id}`}
                          name={`qty-${l.product.id}`}
                          type="number"
                          min={1}
                          className="h-7 w-12 px-1 text-center text-sm"
                          value={l.qty}
                          onChange={(e) => setQty(l.product.id, parseInt(e.target.value) || 1)}
                        />
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setQty(l.product.id, l.qty + 1)} aria-label={`Increase ${l.product.name}`}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {currency(l.product.sale_price * l.qty)}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-red-600"
                        onClick={() => setQty(l.product.id, 0)}
                        aria-label={`Remove ${l.product.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="space-y-2 border-t p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span>{currency(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <label htmlFor="pos-discount" className="text-muted-foreground">Discount (€)</label>
            <Input
              id="pos-discount"
              name="pos-discount"
              type="number"
              min={0}
              className="h-8 w-24 text-right"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Tax (VAT)</span>
            <span>{currency(tax)}</span>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <span className="font-semibold">Total</span>
            <span className="text-xl font-bold text-primary">{currency(total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button
              variant="outline"
              disabled={cart.length === 0}
              onClick={() => {
                setCart([]);
                setDiscount("0");
              }}
            >
              Clear
            </Button>
            <Button disabled={cart.length === 0} onClick={() => setPayOpen(true)}>
              Charge <ArrowRightLeft className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <FormModal
        open={payOpen}
        onOpenChange={setPayOpen}
        title="Complete payment"
        description={`Amount due: ${currency(total)}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button onClick={checkout}>Confirm & print receipt</Button>
          </>
        }
      >
        <div className="grid gap-3">
          {([
            { id: "cash", label: "Cash", icon: Banknote },
            { id: "card", label: "Card", icon: CreditCard },
            { id: "transfer", label: "Bank transfer", icon: ArrowRightLeft },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              onClick={() => setPayment(opt.id)}
              className={cn(
                "flex items-center gap-3 rounded-md border p-3 text-left text-sm font-medium transition-colors",
                payment === opt.id ? "border-primary bg-primary/5" : "hover:bg-accent",
              )}
            >
              <opt.icon className="h-5 w-5 text-primary" />
              {opt.label}
              {payment === opt.id && <Badge className="ml-auto">Selected</Badge>}
            </button>
          ))}
          <Field id="pos-change" label="Cash received (for change calculation)">
            <Input id="pos-change" name="cash-received" type="number" min={0} step="0.01" placeholder={total.toFixed(2)} />
          </Field>
        </div>
      </FormModal>
    </div>
  );
}

function ShoppingCartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground/50" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <circle cx="8" cy="21" r="1" />
      <circle cx="19" cy="21" r="1" />
      <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
    </svg>
  );
}