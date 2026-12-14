import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Loader2, Pencil, Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  EmptyRow, Field, FilterSelect, FormModal, NewButton, PageHeader,
  StatusBadge, Toolbar,
} from "@/components/erp";
import { Pagination, useDebounced } from "@/components/Pagination";
import { useSupplierMutations, useSuppliers } from "@/hooks/useParties";
import { currency } from "@/lib/utils";

const PAGE_SIZE = 25;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

interface SupplierForm {
  name: string;
  vat_number: string;
  email: string;
  phone: string;
  lead_time_days: string;
  payment_terms_days: string;
  notes: string;
  is_active: boolean;
}

const emptyForm: SupplierForm = {
  name: "", vat_number: "", email: "", phone: "",
  lead_time_days: "5", payment_terms_days: "30", notes: "", is_active: true,
};

type SupplierRow = {
  id: number; name: string; vat_number: string | null; email: string | null;
  phone: string | null; lead_time_days: number; payment_terms_days: number;
  notes: string | null; is_active: boolean;
};

export default function Suppliers() {
  const navigate = useNavigate();
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("active");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebounced(search.trim());

  React.useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const { data, isLoading, isError, error, refetch } = useSuppliers({
    q: debouncedSearch || undefined,
    status,
    page,
    page_size: PAGE_SIZE,
    sort_by: "name",
  });

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<{ id: number; name: string } | null>(null);
  const [form, setForm] = React.useState<SupplierForm>(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const mutations = useSupplierMutations();

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (s: SupplierRow) => {
    setEditing({ id: s.id, name: s.name });
    setForm({
      name: s.name,
      vat_number: s.vat_number ?? "",
      email: s.email ?? "",
      phone: s.phone ?? "",
      lead_time_days: String(s.lead_time_days ?? 0),
      payment_terms_days: String(s.payment_terms_days ?? 30),
      notes: s.notes ?? "",
      is_active: s.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const save = () => {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError("Supplier name is required.");
      return;
    }
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) {
      setFormError("Email is not a valid email address.");
      return;
    }
    const lead = Number(form.lead_time_days);
    const terms = Number(form.payment_terms_days);
    if (!Number.isInteger(lead) || lead < 0 || lead > 365) {
      setFormError("Lead time must be a whole number between 0 and 365.");
      return;
    }
    if (!Number.isInteger(terms) || terms < 0 || terms > 365) {
      setFormError("Payment terms must be a whole number between 0 and 365.");
      return;
    }
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      vat_number: form.vat_number.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      lead_time_days: lead,
      payment_terms_days: terms,
      notes: form.notes.trim() || null,
      is_active: form.is_active,
    };

    const run = editing
      ? mutations.update.mutateAsync({ id: editing.id, payload })
      : mutations.create.mutateAsync(payload);
    run
      .then((saved) => {
        toast.success(
          editing ? `Supplier “${saved.name}” updated` : `Supplier “${saved.name}” created`,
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
        title="Suppliers"
        description={
          isLoading ? "Loading suppliers…" : `${total} wholesale suppliers and distributors`
        }
        actions={<NewButton label="New supplier" onClick={openCreate} />}
      />

      <Toolbar
        searchPlaceholder="Search name, email, phone or VAT…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect id="filter-sup-status" value={status} onValueChange={setStatus} options={["active", "archived"]} allLabel="Any status" />
        }
      >
        <span className="text-sm text-muted-foreground">{total} results</span>
      </Toolbar>

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead className="text-right">Lead time</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Total purchased</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-sm text-muted-foreground">
                  <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> Loading suppliers…
                </td>
              </tr>
            )}
            {isError && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-sm text-red-600">
                  Could not load suppliers: {(error as Error)?.message}{" "}
                  <Button variant="link" size="sm" onClick={() => refetch()}>Retry</Button>
                </td>
              </tr>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={7} message="No suppliers match the current filters." />
            )}
            {!isLoading && !isError && items.map((s) => (
              <TableRow
                key={s.id}
                className="cursor-pointer"
                onClick={() => navigate(`/suppliers/${s.id}`)}
              >
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <span className="flex items-center gap-2 font-medium">
                    <Truck className="h-4 w-4 text-muted-foreground" />
                    <button
                      type="button"
                      className="text-left hover:underline"
                      onClick={() => navigate(`/suppliers/${s.id}`)}
                    >
                      {s.name}
                    </button>
                  </span>
                  <p className="mt-0.5 pl-6 text-xs text-muted-foreground">#{s.id}{s.vat_number ? ` · VAT ${s.vat_number}` : ""}</p>
                </TableCell>
                <TableCell>
                  <p className="text-sm">{s.email || "—"}</p>
                  <p className="text-xs text-muted-foreground">{s.phone || "no phone"}</p>
                </TableCell>
                <TableCell className="text-right">{s.lead_time_days} days</TableCell>
                <TableCell className="text-right">{s.order_count}</TableCell>
                <TableCell className="text-right font-medium">{currency(s.total_purchased)}</TableCell>
                <TableCell>
                  <StatusBadge status={s.is_active ? "active" : "inactive"} />
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`View ${s.name}`}
                      onClick={() => navigate(`/suppliers/${s.id}`)}
                    >
                      <Eye />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${s.name}`}
                      onClick={() => openEdit(s)}
                    >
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
        title={editing ? `Edit supplier #${editing.id}` : "New supplier"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={mutations.create.isPending || mutations.update.isPending}>
              {(mutations.create.isPending || mutations.update.isPending) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {editing ? "Save changes" : "Create supplier"}
            </Button>
          </>
        }
      >
        {formError && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {formError}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field id="sup-name" label="Supplier name">
              <Input id="sup-name" name="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </Field>
          </div>
          <Field id="sup-vat" label="VAT number">
            <Input id="sup-vat" name="vat_number" value={form.vat_number} onChange={(e) => setForm((f) => ({ ...f, vat_number: e.target.value }))} placeholder="e.g. IT09876543210" />
          </Field>
          <Field id="sup-email" label="Email">
            <Input id="sup-email" name="email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field id="sup-phone" label="Phone">
            <Input id="sup-phone" name="phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </Field>
          <Field id="sup-lead" label="Lead time (days)">
            <Input id="sup-lead" name="lead_time_days" type="number" min={0} max={365} value={form.lead_time_days} onChange={(e) => setForm((f) => ({ ...f, lead_time_days: e.target.value }))} />
          </Field>
          <Field id="sup-terms" label="Payment terms (days)">
            <Input id="sup-terms" name="payment_terms_days" type="number" min={0} max={365} value={form.payment_terms_days} onChange={(e) => setForm((f) => ({ ...f, payment_terms_days: e.target.value }))} />
          </Field>
          <div className="sm:col-span-2">
            <Field id="sup-notes" label="Supplier notes">
              <textarea id="sup-notes" name="notes" rows={3} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="sup-active" className="flex items-center gap-2 text-sm">
              <input id="sup-active" name="is_active" type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} />
              Active supplier
            </label>
          </div>
        </div>
      </FormModal>
    </div>
  );
}