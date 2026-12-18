import * as React from "react";
import { Archive, Hammer, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  EmptyRow,
  Field,
  FormModal,
  NewButton,
  PageHeader,
  StatusBadge,
  Toolbar,
} from "@/components/erp";
import { useBrands, useBrandMutations } from "@/hooks/useCatalog";
import type { CatalogBrand } from "@/lib/catalogApi";

const emptyForm = { name: "", country: "", contact_email: "", contact_phone: "", notes: "" };

export default function Brands() {
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CatalogBrand | null>(null);
  const [form, setForm] = React.useState(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = React.useState<CatalogBrand | null>(null);

  const { data, isLoading, isError, error, refetch } = useBrands({
    q: debouncedSearch || undefined,
    limit: 200,
  });
  const { create, update, archive } = useBrandMutations();

  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const items = data?.items ?? [];

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (b: CatalogBrand) => {
    setEditing(b);
    setForm({
      name: b.name,
      country: b.country ?? "",
      contact_email: b.contact_email ?? "",
      contact_phone: b.contact_phone ?? "",
      notes: b.notes ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const save = async () => {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError("Brand name is required.");
      return;
    }
    const payload = {
      name: form.name.trim(),
      country: form.country.trim() || null,
      contact_email: form.contact_email.trim() || null,
      contact_phone: form.contact_phone.trim() || null,
      notes: form.notes.trim() || null,
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, payload });
        toast.success(`Brand “${payload.name}” updated`);
      } else {
        await create.mutateAsync(payload);
        toast.success(`Brand “${payload.name}” created`);
      }
      setModalOpen(false);
    } catch (e) {
      setFormError((e as Error).message || "Save failed.");
    }
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await archive.mutateAsync(archiveTarget.id);
      toast.success(`Brand “${archiveTarget.name}” archived`);
      setArchiveTarget(null);
    } catch (e) {
      toast.error((e as Error).message || "Could not archive the brand.");
    }
  };

  const saving = create.isPending || update.isPending;

  return (
    <div>
      <PageHeader
        kicker="Catalog · makers"
        title="Brands"
        description={isLoading ? "Loading brands…" : `${data?.total ?? 0} supplier brands represented in the catalog`}
        actions={<NewButton label="New brand" onClick={openNew} />}
      />

      <Toolbar searchPlaceholder="Search brands…" search={search} onSearchChange={setSearch}>
        <span className="text-sm text-muted-foreground">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : `${items.length} shown`}
        </span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Brand</TableHead>
              <TableHead>Country</TableHead>
              <TableHead>Wholesale contact</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={6} message="Loading brands…" />}
            {isError && (
              <tr>
                <td colSpan={6} className="px-3 py-10 text-center text-sm text-destructive">
                  Could not load brands: {(error as Error)?.message}{" "}
                  <Button variant="link" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </td>
              </tr>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={6} message="No brands match the search." />
            )}
            {items.map((b) => (
              <TableRow key={b.id}>
                <TableCell>
                  <span className="flex items-center gap-2 font-medium">
                    <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-muted">
                      <Hammer className="h-3.5 w-3.5 text-muted-foreground" />
                    </span>
                    {b.name}
                    <span className="tnum text-xs text-muted-foreground">#{b.id}</span>
                  </span>
                </TableCell>
                <TableCell>{b.country || "—"}</TableCell>
                <TableCell className="text-muted-foreground">
                  {b.contact_email || b.contact_phone || "—"}
                </TableCell>
                <TableCell className="text-right tnum">{b.product_count ?? 0}</TableCell>
                <TableCell>
                  <StatusBadge status={b.is_active ? "active" : "inactive"} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${b.name}`} onClick={() => openEdit(b)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Archive ${b.name}`} onClick={() => setArchiveTarget(b)}>
                      <Archive />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        kicker="Catalog · makers"
        title={editing ? `Edit brand ${editing.name}` : "New brand"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Create brand"}
            </Button>
          </>
        }
      >
        {formError && (
          <p className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {formError}
          </p>
        )}
        <div className="grid gap-4">
          <Field id="brand-name" label="Brand name">
            <Input
              id="brand-name"
              name="name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Bosch Professional"
            />
          </Field>
          <Field id="brand-country" label="Country">
            <Input
              id="brand-country"
              name="country"
              value={form.country}
              onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
              placeholder="Germany"
            />
          </Field>
          <Field id="brand-contact-email" label="Contact email">
            <Input
              id="brand-contact-email"
              name="contact_email"
              type="email"
              value={form.contact_email}
              onChange={(e) => setForm((f) => ({ ...f, contact_email: e.target.value }))}
              placeholder="orders@brand-dist.example"
            />
          </Field>
          <Field id="brand-contact-phone" label="Contact phone">
            <Input
              id="brand-contact-phone"
              name="contact_phone"
              value={form.contact_phone}
              onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))}
              placeholder="+39 02 1234567"
            />
          </Field>
          <Field id="brand-notes" label="Notes">
            <Input
              id="brand-notes"
              name="notes"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional notes"
            />
          </Field>
        </div>
      </FormModal>

      <FormModal
        open={archiveTarget !== null}
        onOpenChange={(v) => !v && setArchiveTarget(null)}
        kicker="Catalog · archive"
        title="Archive brand"
        description={
          archiveTarget
            ? `Brand “${archiveTarget.name}” will be archived and hidden from brand pickers.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmArchive} disabled={archive.isPending}>
              {archive.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Archive brand
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Archiving is blocked while products still reference the brand — reassign
          their products first.
        </p>
      </FormModal>
    </div>
  );
}
