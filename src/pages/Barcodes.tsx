import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Pencil, ScanBarcode, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { BarcodeScan } from "@/components/BarcodeScan";
import { useBarcodeMutations, useBarcodes, useProducts } from "@/hooks/useCatalog";
import type { CatalogBarcode } from "@/lib/catalogApi";

const SYMBOLIES = ["EAN13", "CODE128", "QR", "OTHER"];

const emptyForm = {
  product_id: "",
  code: "",
  symbology: "EAN13",
  is_primary: false,
};

export default function Barcodes() {
  const navigate = useNavigate();
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [symbology, setSymbology] = React.useState("all");

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CatalogBarcode | null>(null);
  const [form, setForm] = React.useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = React.useState<CatalogBarcode | null>(null);

  const { data, isLoading, isError, error } = useBarcodes({
    q: debouncedSearch || undefined,
    is_active: "true",
    limit: 200,
  });
  const products = useProducts({ status: "active", page_size: 200, sort_by: "name" });
  const { create, update, remove } = useBarcodeMutations();

  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const items = (data?.items ?? []).filter(
    (b) => symbology === "all" || b.symbology === symbology,
  );

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (b: CatalogBarcode) => {
    setEditing(b);
    setForm({
      product_id: String(b.product_id),
      code: b.code,
      symbology: b.symbology,
      is_primary: b.is_primary,
    });
    setModalOpen(true);
  };

  const save = async () => {
    if (!form.product_id || !form.code.trim()) {
      toast.error("Product and barcode code are required.");
      return;
    }
    const payload = {
      product_id: Number(form.product_id),
      code: form.code.trim(),
      symbology: form.symbology,
      is_primary: form.is_primary,
    };
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, payload });
        toast.success(`Barcode ${payload.code} updated`);
      } else {
        await create.mutateAsync(payload);
        toast.success(`Barcode ${payload.code} assigned`);
      }
      setModalOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast.success(`Barcode ${deleteTarget.code} removed`);
      setDeleteTarget(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const saving = create.isPending || update.isPending;

  return (
    <div>
      <PageHeader
        kicker="Inventory · labeling"
        title="Barcode Management"
        description={
          isLoading
            ? "Loading barcodes…"
            : `${data?.total ?? 0} barcode label(s) registered · EAN-13, Code-128, QR`
        }
        actions={<NewButton label="Assign barcode" onClick={openNew} />}
      />

      {/* Scan / enter a barcode to open the matching product. Works with
          keyboard-wedge scanners (types the code, appends Enter). */}
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border bg-card p-3 shadow-plate">
        <ScanBarcode className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-[260px] flex-1">
          <BarcodeScan
            id="barcode-page-scan"
            placeholder="Scan or type a barcode / alternative product code, then press Enter…"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Scanners that type like a keyboard are supported: the code opens the product as soon as it is complete.
        </p>
      </div>

      <Toolbar
        searchPlaceholder="Search product, SKU or barcode number…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <FilterSelect
            id="filter-bar-type"
            value={symbology}
            onValueChange={setSymbology}
            options={SYMBOLIES}
            allLabel="Any symbology"
          />
        }
      >
        <span className="text-sm text-muted-foreground">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : `${items.length} labels`}
        </span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Label</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Barcode value</TableHead>
              <TableHead>Symbology</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={7} message="Loading barcodes…" />}
            {isError && (
              <EmptyRow colSpan={7} message={`Could not load barcodes: ${(error as Error)?.message}`} />
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={7} message="No barcodes match the current filters." />
            )}
            {items.map((b) => (
              <TableRow key={b.id}>
                <TableCell>
                  <span className="flex items-center gap-2 tnum font-medium">
                    <ScanBarcode className="h-4 w-4 text-muted-foreground" /> {b.id}
                  </span>
                </TableCell>
                <TableCell className="max-w-[260px] truncate">
                  <button
                    type="button"
                    className="text-left hover:text-primary hover:underline"
                    onClick={() => navigate(`/products/${b.product_id}`)}
                  >
                    {b.product_name}
                  </button>
                </TableCell>
                <TableCell className="tnum text-muted-foreground">{b.product_sku}</TableCell>
                <TableCell className="tnum text-xs">{b.code}</TableCell>
                <TableCell>
                  <span className="flex items-center gap-1">
                    <Badge variant="secondary">{b.symbology}</Badge>
                    {b.is_primary && <Badge>Primary</Badge>}
                  </span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={b.is_active ? "active" : "inactive"} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit barcode ${b.code}`}
                      onClick={() => openEdit(b)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove barcode ${b.code}`}
                      onClick={() => setDeleteTarget(b)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Assign / edit modal */}
      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        kicker="Inventory · labeling"
        title={editing ? `Edit barcode ${editing.code}` : "Assign barcode"}
        description="Attach an EAN-13, Code-128 or QR code to a product. Scanning it anywhere in the app opens the product."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Assign barcode"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Field id="barcode-product" label="Product">
            <Select value={form.product_id || undefined} onValueChange={(v) => setForm((f) => ({ ...f, product_id: v }))}>
              <SelectTrigger id="barcode-product" name="product_id" className="w-full">
                <SelectValue placeholder={products.isLoading ? "Loading products…" : "Select product"} />
              </SelectTrigger>
              <SelectContent>
                {(products.data?.items ?? []).map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.sku} — {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="barcode-code" label="Barcode code">
            <Input
              id="barcode-code"
              name="code"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              placeholder="e.g. 5901234123457"
            />
          </Field>
          <Field id="barcode-symbology" label="Symbology">
            <Select value={form.symbology} onValueChange={(v) => setForm((f) => ({ ...f, symbology: v }))}>
              <SelectTrigger id="barcode-symbology" name="symbology" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SYMBOLIES.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <label htmlFor="barcode-primary" className="flex items-center gap-2 text-sm">
            <input
              id="barcode-primary"
              name="is_primary"
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={form.is_primary}
              onChange={(e) => setForm((f) => ({ ...f, is_primary: e.target.checked }))}
            />
            Primary barcode for this product
          </label>
        </div>
      </FormModal>

      {/* Remove confirmation */}
      <FormModal
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        kicker="Inventory · labeling"
        title="Remove barcode"
        description={
          deleteTarget
            ? `Barcode ${deleteTarget.code} (${deleteTarget.product_name}) will be removed. Scanning it will no longer open the product.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={remove.isPending}>
              {remove.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Remove barcode
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          You can always assign a new barcode afterwards.
        </p>
      </FormModal>
    </div>
  );
}