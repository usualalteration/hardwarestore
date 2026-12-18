import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Loader2, Pencil, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyRow, Field, FilterSelect, FormModal, NewButton, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { Pagination, useDebounced } from "@/components/Pagination";
import { useCustomerMutations, useCustomers } from "@/hooks/useParties";
import { currency } from "@/lib/utils";

const PAGE_SIZE = 25;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

interface CustomerForm {
  name: string;
  kind: string;
  vat_number: string;
  email: string;
  phone: string;
  payment_terms_days: string;
  price_list: string;
  notes: string;
  is_active: boolean;
}

const emptyForm: CustomerForm = {
  name: "", kind: "retail", vat_number: "", email: "", phone: "",
  payment_terms_days: "0", price_list: "", notes: "", is_active: true,
};

export default function Customers() {
  const navigate = useNavigate();
  const [search, setSearch] = React.useState("");
  const [kind, setKind] = React.useState("all");
  const [status, setStatus] = React.useState("active");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebounced(search.trim());

  // Reset to page 1 whenever the query changes.
  React.useEffect(() => {
    setPage(1);
  }, [debouncedSearch, kind, status]);

  const { data, isLoading, isError, error, refetch } = useCustomers({
    q: debouncedSearch || undefined,
    kind: kind === "all" ? undefined : kind,
    status,
    page,
    page_size: PAGE_SIZE,
    sort_by: "name",
  });

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<{ id: number; name: string } | null>(null);
  const [form, setForm] = React.useState<CustomerForm>(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const mutations = useCustomerMutations();

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (c: {
    id: number; name: string; kind: string; vat_number: string | null; email: string | null;
    phone: string | null; payment_terms_days: number; price_list: string | null; notes: string | null;
    is_active: boolean;
  }) => {
    setEditing({ id: c.id, name: c.name });
    setForm({
      name: c.name,
      kind: c.kind,
      vat_number: c.vat_number ?? "",
      email: c.email ?? "",
      phone: c.phone ?? "",
      payment_terms_days: String(c.payment_terms_days ?? 0),
      price_list: c.price_list ?? "",
      notes: c.notes ?? "",
      is_active: c.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const save = () => {
    setFormError(null);
    // Client-side validation; the server re-validates everything.
    if (!form.name.trim()) {
      setFormError("Customer name is required.");
      return;
    }
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) {
      setFormError("Email is not a valid email address.");
      return;
    }
    const terms = Number(form.payment_terms_days);
    if (!Number.isInteger(terms) || terms < 0 || terms > 365) {
      setFormError("Payment terms must be a whole number between 0 and 365.");
      return;
    }
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      kind: form.kind,
      vat_number: form.vat_number.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      payment_terms_days: terms,
      price_list: form.price_list.trim() || null,
      notes: form.notes.trim() || null,
      is_active: form.is_active,
    };

    const run = editing
      ? mutations.update.mutateAsync({ id: editing.id, payload })
      : mutations.create.mutateAsync(payload);
    run
      .then((saved) => {
        toast.success(
          editing ? `Customer “${saved.name}” updated` : `Customer “${saved.name}” created`,
        );
        setModalOpen(false);
      })
      .catch((e: Error) => {
        setFormError(e.message || "Save failed. Please try again.");
      });
  };

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div>
      <PageHeader
        kicker="Partners · demand side"
        title="Customers"
        description={
          isLoading ? "Loading customers…" : `${total} registered customer(s) · retail and trade accounts`
        }
        actions={<NewButton label="New customer" onClick={openCreate} />}
      />

      <Toolbar
        searchPlaceholder="Search name, email, phone or VAT…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <>
            <FilterSelect
              id="filter-cust-type"
              value={kind}
              onValueChange={setKind}
              options={[{ value: "retail", label: "Retail" }, { value: "trade", label: "Trade" }]}
              allLabel="Any type"
            />
            <FilterSelect
              id="filter-cust-status"
              value={status}
              onValueChange={setStatus}
              options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }]}
              allLabel="Any status"
            />
          </>
        }
      >
        <span className="text-sm text-muted-foreground">{total} result(s)</span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Total spent</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={7} message="Loading customers…" />}
            {isError && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-sm text-destructive">
                  Could not load customers: {(error as Error)?.message}{" "}
                  <Button variant="link" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </td>
              </tr>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={7} message="No customers match the current filters." />
            )}
            {!isLoading && !isError && items.map((c) => (
              <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(`/customers/${c.id}`)}>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <span className="flex items-center gap-2 font-medium">
                    <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-foreground font-mono text-[11px] font-bold text-background">
                      {c.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                    </span>
                    <button
                      type="button"
                      className="text-left hover:underline"
                      onClick={() => navigate(`/customers/${c.id}`)}
                    >
                      {c.name}
                    </button>
                  </span>
                  <p className="mt-0.5 pl-9 tnum text-xs text-muted-foreground">
                    #{c.id}
                    {c.vat_number ? ` · VAT ${c.vat_number}` : ""}
                  </p>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={c.kind === "trade" ? "info" : "secondary"}
                    withDot={false}
                    className="min-w-[4.25rem] justify-center"
                  >
                    {c.kind}
                  </Badge>
                </TableCell>
                <TableCell>
                  <p className="text-sm">{c.email || "—"}</p>
                  <p className="tnum text-xs text-muted-foreground">{c.phone || "no phone"}</p>
                </TableCell>
                <TableCell className="text-right tnum">{c.order_count}</TableCell>
                <TableCell className="text-right tnum font-medium">{currency(c.total_spent)}</TableCell>
                <TableCell>
                  <StatusBadge status={c.is_active ? "active" : "inactive"} />
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`View ${c.name}`} onClick={() => navigate(`/customers/${c.id}`)}>
                      <Eye />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.name}`} onClick={() => openEdit(c)}>
                      <Pencil />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {!isLoading && !isError && total > 0 && (
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      )}

      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        kicker="Partners · account record"
        title={editing ? `Edit customer #${editing.id}` : "New customer"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={mutations.create.isPending || mutations.update.isPending}>
              {(mutations.create.isPending || mutations.update.isPending) && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {editing ? "Save changes" : "Create customer"}
            </Button>
          </>
        }
      >
        {formError && (
          <p className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {formError}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field id="cust-name" label="Full name / company">
              <Input
                id="cust-name"
                name="name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Giulia Ferrari"
              />
            </Field>
          </div>
          <Field id="cust-type" label="Customer type">
            <select
              id="cust-type"
              name="kind"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={form.kind}
              onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
            >
              <option value="retail">Retail</option>
              <option value="trade">Trade / business</option>
            </select>
          </Field>
          <Field id="cust-vat" label="VAT number">
            <Input id="cust-vat" name="vat_number" value={form.vat_number} onChange={(e) => setForm((f) => ({ ...f, vat_number: e.target.value }))} placeholder="e.g. IT12345678901" />
          </Field>
          <Field id="cust-email" label="Email">
            <Input id="cust-email" name="email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field id="cust-phone" label="Phone">
            <Input id="cust-phone" name="phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </Field>
          <Field id="cust-terms" label="Payment terms (days)">
            <Input id="cust-terms" name="payment_terms_days" type="number" min={0} max={365} value={form.payment_terms_days} onChange={(e) => setForm((f) => ({ ...f, payment_terms_days: e.target.value }))} />
          </Field>
          <Field id="cust-price-list" label="Price list">
            <Input id="cust-price-list" name="price_list" value={form.price_list} onChange={(e) => setForm((f) => ({ ...f, price_list: e.target.value }))} placeholder="e.g. trade" />
          </Field>
          <div className="sm:col-span-2">
            <Field id="cust-notes" label="Notes">
              <textarea
                id="cust-notes"
                name="notes"
                rows={3}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cust-active" className="flex items-center gap-2 text-sm">
              <input
                id="cust-active"
                name="is_active"
                type="checkbox"
                className="h-4 w-4 rounded border-input"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              Active customer
            </label>
          </div>
        </div>
      </FormModal>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Users className="h-3.5 w-3.5" /> Trade customers receive volume pricing and invoice payment terms.
      </p>
    </div>
  );
}
