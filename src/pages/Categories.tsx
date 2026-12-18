import * as React from "react";
import { Archive, Loader2, Pencil, Tags } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  EmptyRow,
  Field,
  FilterSelect,
  FormModal,
  NewButton,
  PageHeader,
  StatusBadge,
  Toolbar,
} from "@/components/erp";
import { Pagination, useDebounced } from "@/components/Pagination";
import { useCategories, useCategoryMutations } from "@/hooks/useCatalog";
import type { CatalogCategory } from "@/lib/catalogApi";

const PAGE_SIZE = 25;

const emptyForm = { name: "", description: "", sort_order: "0" };

export default function Categories() {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebounced(search.trim());

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CatalogCategory | null>(null);
  const [form, setForm] = React.useState(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = React.useState<CatalogCategory | null>(null);

  const { data, isLoading, isError, error, refetch } = useCategories({
    q: debouncedSearch || undefined,
    is_active: status === "all" ? undefined : "true",
    limit: PAGE_SIZE,
    page,
  });
  const { create, update, archive } = useCategoryMutations();

  React.useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (c: CatalogCategory) => {
    setEditing(c);
    setForm({
      name: c.name,
      description: c.description ?? "",
      sort_order: String(c.sort_order ?? 0),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const save = async () => {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError("Category name is required.");
      return;
    }
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      sort_order: Number(form.sort_order) || 0,
    };
    try {
      if (editing) {
        const saved = await update.mutateAsync({ id: editing.id, payload });
        toast.success(`Category “${saved.name}” updated`);
      } else {
        const saved = await create.mutateAsync(payload);
        toast.success(`Category “${saved.name}” created`);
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
      toast.success(`Category “${archiveTarget.name}” archived`);
      setArchiveTarget(null);
    } catch (e) {
      toast.error((e as Error).message || "Could not archive the category.");
    }
  };

  const saving = create.isPending || update.isPending;

  return (
    <div>
      <PageHeader
        kicker="Catalog · taxonomy"
        title="Product Categories"
        description={
          isLoading ? "Loading categories…" : `${total} categories organize the product catalog`
        }
        actions={<NewButton label="New category" onClick={openNew} />}
      />

      <Toolbar
        searchPlaceholder="Search categories…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect
            id="filter-cat-status"
            value={status}
            onValueChange={setStatus}
            options={[{ value: "active", label: "Active only" }]}
            allLabel="Any status"
          />
        }
      >
        <span className="text-sm text-muted-foreground">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : `${items.length} shown`}
        </span>
      </Toolbar>

      <div className="rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead className="text-right">Sort</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={6} message="Loading categories…" />}
            {isError && (
              <tr>
                <td colSpan={6} className="px-3 py-10 text-center text-sm text-destructive">
                  Could not load categories: {(error as Error)?.message}{" "}
                  <Button variant="link" size="sm" onClick={() => refetch()}>
                    Retry
                  </Button>
                </td>
              </tr>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={6} message="No categories match the search." />
            )}
            {items.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <span className="flex items-center gap-2 font-medium">
                    <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-muted">
                      <Tags className="h-3.5 w-3.5 text-muted-foreground" />
                    </span>
                    <span>
                      {c.name}
                      <span className="tnum ml-2 text-xs text-muted-foreground">#{c.id}</span>
                    </span>
                  </span>
                </TableCell>
                <TableCell className="max-w-[320px] truncate text-muted-foreground">
                  {c.description || "—"}
                </TableCell>
                <TableCell className="text-right">
                  {c.product_count !== undefined ? (
                    <Badge variant={c.product_count > 0 ? "secondary" : "muted"}>{c.product_count}</Badge>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-right tnum text-muted-foreground">{c.sort_order}</TableCell>
                <TableCell>
                  <StatusBadge status={c.is_active ? "active" : "inactive"} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${c.name}`} onClick={() => openEdit(c)}>
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Archive ${c.name}`}
                      onClick={() => setArchiveTarget(c)}
                    >
                      <Archive />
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
        kicker="Catalog · taxonomy"
        title={editing ? `Edit category #${editing.id}` : "New category"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Create category"}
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
          <Field id="cat-name" label="Category name">
            <Input
              id="cat-name"
              name="name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Fasteners"
            />
          </Field>
          <Field id="cat-desc" label="Description" hint="Shown to staff when browsing the catalog.">
            <Input
              id="cat-desc"
              name="description"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="What this category covers"
            />
          </Field>
          <Field id="cat-sort" label="Sort order" hint="Lower numbers appear first.">
            <Input
              id="cat-sort"
              name="sort_order"
              type="number"
              min={0}
              value={form.sort_order}
              onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
            />
          </Field>
        </div>
      </FormModal>

      <FormModal
        open={archiveTarget !== null}
        onOpenChange={(v) => !v && setArchiveTarget(null)}
        title="Archive category"
        description={
          archiveTarget
            ? `Category “${archiveTarget.name}” will be archived and hidden from product pickers.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmArchive} disabled={archive.isPending}>
              {archive.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Archive category
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Archiving is blocked while products are still assigned to the category — move them first.
          History and product links are preserved.
        </p>
      </FormModal>
    </div>
  );
}
