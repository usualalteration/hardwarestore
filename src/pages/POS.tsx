import * as React from "react";
import {
  Minus,
  Plus,
  Trash2,
  CreditCard,
  Banknote,
  ArrowRightLeft,
  UserRound,
  Loader2,
  CheckCircle2,
  ReceiptText,
  ShoppingBasket,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormModal, Field } from "@/components/erp";
import { ProductSelector } from "@/components/ProductSelector";
import { CustomerSelect } from "@/components/CustomerSelect";
import { useCheckout } from "@/hooks/useSales";
import type { PartyCustomer } from "@/lib/partiesApi";
import type { CatalogProduct } from "@/lib/catalogApi";
import type { Sale } from "@/lib/salesApi";
import { cn, currency } from "@/lib/utils";

interface CartLine {
  product: CatalogProduct;
  qty: number;
}

type PaymentMethod = "cash" | "card" | "transfer";

/** Round to euro cents, matching the backend's money_round. */
const cents = (n: number) => Math.round(n * 100) / 100;

/** Mirror the backend tax rule: sale discount allocated pro-rata across
 *  lines, then VAT per line at the product rate. */
function totalsFor(cart: CartLine[], discountValue: number) {
  const subtotal = cents(cart.reduce((s, l) => s + l.product.sale_price * l.qty, 0));
  const cappedDiscount = Math.min(discountValue, subtotal);
  const lineNets = cart.map((l) => cents(l.product.sale_price * l.qty));
  const sumLineNets = lineNets.reduce((s, v) => s + v, 0);
  let tax = 0;
  cart.forEach((l, i) => {
    const share = sumLineNets > 0 ? (cappedDiscount * lineNets[i]) / sumLineNets : 0;
    const taxable = lineNets[i] - share;
    tax += cents((taxable * l.product.tax_rate) / 100);
  });
  tax = cents(tax);
  const total = cents(subtotal - cappedDiscount + tax);
  return { subtotal, discount: cappedDiscount, tax, total };
}

export default function POS() {
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [customer, setCustomer] = React.useState<PartyCustomer | null>(null);
  const [discount, setDiscount] = React.useState("0");
  const [payOpen, setPayOpen] = React.useState(false);
  const [payment, setPayment] = React.useState<PaymentMethod>("cash");
  const [cashReceived, setCashReceived] = React.useState("");
  const [receipt, setReceipt] = React.useState<Sale | null>(null);
  const checkout = useCheckout();

  // Stable key per cart lifetime so double-clicks / retries cannot create
  // duplicate sales (the backend deduplicates on it too).
  const idemKey = React.useRef(`pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  React.useEffect(() => {
    if (cart.length === 0) idemKey.current = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }, [cart.length]);

  const addToCart = (p: CatalogProduct) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === p.id);
      if (existing) {
        return prev.map((l) => (l.product.id === p.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const setQty = (id: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((l) => l.product.id !== id));
      return;
    }
    setCart((prev) => prev.map((l) => (l.product.id === id ? { ...l, qty } : l)));
  };

  const discountValue = Math.max(0, parseFloat(discount) || 0);
  const { subtotal, discount: effDiscount, tax, total } = totalsFor(cart, discountValue);
  const itemCount = cart.reduce((s, l) => s + l.qty, 0);
  const cashValue = parseFloat(cashReceived) || 0;
  const change = payment === "cash" && cashValue > 0 ? cents(cashValue - total) : null;

  const resetSale = () => {
    setCart([]);
    setDiscount("0");
    setCustomer(null);
    setCashReceived("");
    setPayOpen(false);
  };

  const confirmCheckout = async () => {
    if (cart.length === 0) return;
    if (payment === "cash" && cashValue > 0 && cashValue < total) {
      toast.error("Cash received is less than the amount due.");
      return;
    }
    try {
      const sale = await checkout.mutateAsync({
        items: cart.map((l) => ({ product_id: l.product.id, qty: l.qty })),
        customer_id: customer?.id ?? null,
        sale_discount: effDiscount > 0 ? effDiscount : undefined,
        idempotency_key: idemKey.current,
        payments: [{ method: payment, amount: total }],
      });
      setReceipt(sale);
      resetSale();
      toast.success(`Sale ${sale.number} completed · ${currency(sale.total)}`, {
        description: "Stock updated and receipt issued.",
      });
    } catch (e) {
      toast.error("Checkout rejected", {
        description: (e as Error).message || "The register could not complete the sale.",
      });
    }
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

      {/* Cart / register */}
      <div className="flex w-full flex-col overflow-hidden rounded-md border bg-card shadow-plate xl:w-[24rem]">
        <div className="border-b p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="plate-label">Register 1</p>
              <h2 className="signage mt-0.5 text-xl font-bold">Current sale</h2>
            </div>
            <Badge variant="secondary">{itemCount} items</Badge>
          </div>
          <div className="mt-3">
            <label
              htmlFor="pos-customer-search"
              className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground"
            >
              <UserRound className="h-3.5 w-3.5" /> Customer
            </label>
            <CustomerSelect value={customer} onSelect={setCustomer} onClear={() => setCustomer(null)} />
            {customer && (
              <p className="mt-1 text-xs text-muted-foreground">
                {customer.kind === "trade" ? "Trade account" : "Retail"}
                {customer.payment_terms_days > 0 ? ` · ${customer.payment_terms_days}-day terms` : ""}
              </p>
            )}
          </div>
        </div>

        <div className="min-h-[10rem] flex-1 overflow-y-auto">
          {cart.length === 0 ? (
            <div className="flex h-full min-h-[12rem] flex-col items-center justify-center p-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-sm border border-dashed bg-muted/50">
                <ShoppingBasket className="h-6 w-6 text-muted-foreground/70" />
              </span>
              <p className="plate-label mt-3">Basket empty</p>
              <p className="mt-1 text-xs text-muted-foreground">Scan a barcode or tap a product tile.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {cart.map((l) => (
                <li key={l.product.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.product.name}</p>
                    <p className="tnum mt-0.5 text-xs text-muted-foreground">
                      {currency(l.product.sale_price)} / {l.product.unit}
                      {l.product.stock > 0 && ` · ${l.product.stock} on hand`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => setQty(l.product.id, l.qty - 1)}
                      aria-label={`Decrease ${l.product.name}`}
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <Input
                      id={`qty-${l.product.id}`}
                      name={`qty-${l.product.id}`}
                      type="number"
                      min={1}
                      className="h-8 w-12 px-1 text-center text-sm tnum"
                      value={l.qty}
                      onChange={(e) => setQty(l.product.id, parseInt(e.target.value) || 1)}
                    />
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => setQty(l.product.id, l.qty + 1)}
                      aria-label={`Increase ${l.product.name}`}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="w-20 shrink-0 text-right">
                    <p className="tnum text-sm font-semibold">
                      {currency(l.product.sale_price * l.qty)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setQty(l.product.id, 0)}
                    aria-label={`Remove ${l.product.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2 border-t bg-muted/40 p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="tnum">{currency(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <label htmlFor="pos-discount" className="text-muted-foreground">
              Discount (€)
            </label>
            <Input
              id="pos-discount"
              name="pos-discount"
              type="number"
              min={0}
              step="0.01"
              className="h-8 w-24 text-right tnum"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">VAT</span>
            <span className="tnum">{currency(tax)}</span>
          </div>
          <Separator />
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">Total due</span>
            <span className="signage tnum text-3xl font-bold text-primary">{currency(total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              disabled={cart.length === 0}
              onClick={() => {
                setCart([]);
                setDiscount("0");
              }}
            >
              Clear
            </Button>
            <Button size="sm" disabled={cart.length === 0} onClick={() => setPayOpen(true)}>
              Charge <ArrowRightLeft className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Payment modal */}
      <FormModal
        open={payOpen}
        onOpenChange={setPayOpen}
        kicker="Register 1 · checkout"
        title="Take payment"
        description={`Amount due: ${currency(total)} · ${itemCount} item(s)${
          customer ? ` · ${customer.name}` : " · walk-in customer"
        }`}
        footer={
          <>
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirmCheckout} disabled={checkout.isPending}>
              {checkout.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Complete sale
            </Button>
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
              type="button"
              onClick={() => setPayment(opt.id)}
              aria-pressed={payment === opt.id}
              className={cn(
                "flex items-center gap-3 rounded-md border p-3 text-left text-sm font-medium transition-all",
                payment === opt.id
                  ? "border-primary bg-primary/5 shadow-stamped"
                  : "shadow-stamped hover:bg-accent active:shadow-none",
              )}
            >
              <opt.icon className="h-5 w-5 text-primary" />
              {opt.label}
              {payment === opt.id && <Badge className="ml-auto">Selected</Badge>}
            </button>
          ))}
          {payment === "cash" && (
            <>
              <Field id="pos-change" label="Cash received (for change calculation)">
                <Input
                  id="pos-change"
                  name="cash-received"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder={total.toFixed(2)}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                />
              </Field>
              {change !== null && (
                <p
                  className={cn(
                    "tnum rounded-md border px-3 py-2 text-sm font-semibold",
                    change < 0
                      ? "border-destructive/40 bg-destructive/10 text-destructive"
                      : "border-success/40 bg-success/10 text-[hsl(152_58%_30%)]",
                  )}
                  role="status"
                >
                  {change < 0 ? `Short by ${currency(-change)}` : `Change due: ${currency(change)}`}
                </p>
              )}
            </>
          )}
        </div>
      </FormModal>

      {/* Receipt modal after a successful sale */}
      <FormModal
        open={receipt !== null}
        onOpenChange={(v) => !v && setReceipt(null)}
        kicker="Receipt issued"
        title={receipt ? `Sale ${receipt.number}` : ""}
        description={
          receipt
            ? `${new Date(receipt.occurred_at).toLocaleString()} · ${receipt.warehouse}${
                receipt.user ? ` · ${receipt.user}` : ""
              }`
            : ""
        }
        footer={
          <Button onClick={() => setReceipt(null)}>
            <CheckCircle2 /> Done
          </Button>
        }
      >
        {receipt && (
          <div className="space-y-4 text-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Line</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(receipt.items ?? []).map((it) => (
                  <TableRow key={it.id}>
                    <TableCell>
                      <p className="font-medium">{it.product_name}</p>
                      <p className="tnum text-xs text-muted-foreground">{it.sku}</p>
                    </TableCell>
                    <TableCell className="text-right tnum">
                      {it.qty} {it.unit}
                    </TableCell>
                    <TableCell className="text-right tnum">{currency(it.unit_price)}</TableCell>
                    <TableCell className="text-right tnum font-medium">{currency(it.line_total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tnum">{currency(receipt.subtotal)}</span>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between text-destructive">
                  <span>Discount</span>
                  <span className="tnum">-{currency(receipt.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">VAT</span>
                <span className="tnum">{currency(receipt.tax_total)}</span>
              </div>
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <span>Total</span>
                <span className="tnum">{currency(receipt.total)}</span>
              </div>
              {(receipt.payments ?? []).map((p) => (
                <div key={p.id} className="flex justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 capitalize">
                    <ReceiptText className="h-3.5 w-3.5" /> Paid by {p.method}
                  </span>
                  <span className="tnum">{currency(p.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
}
