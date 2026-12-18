import * as React from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Archive, ChevronLeft, ChevronRight, Eye, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { ProductImageBox } from "@/components/ProductCard";
import {
  useBrands,
  useCategories,
  useProduct,
  useProductMutations,
  useProducts,
  useUnits,
} from "@/hooks/useCatalog";
import { getProduct, type CatalogProduct } from "@/lib/catalogApi";
import { currency } from "@/lib/utils";

const PAGE_SIZE = 25;

const emptyForm = {
  name: "",
  sku: "",
  category: "",
  brand: "",
  unit: "pc",
  cost_price: "",
  sale_price: "",
  min_sale_price: "",
  tax_rate: "22",
  reorder_level: "0",
  shelf_location: "",
  barcode: "",
  codes: "",
  image: "",
};

type ProductForm = typeof emptyForm;

interface VariantRow {
  sku: string;
  size: string;
  color: string;
  packaging: string;
  cost_price: string;
  sale_price: string;
}

const emptyVariant = (): VariantRow => ({
  sku: "",
  size: "",
  color: "",
  packaging: "",
  cost_price: "",
  sale_price: "",
});

export default function Products() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [category, setCategory] = React.useState("all");
  const [brand, setBrand] = React.useState("all");
  const [stock, setStock] = React.useState("all");
  const [status, setStatus] = React.useState("active");
  const [page, setPage] = React.useState(1);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CatalogProduct | null>(null);
  const [form, setForm] = React.useState<ProductForm>(emptyForm);
  const [variants, setVariants] = React.useState<VariantRow[]>([]);
  const [archiveTarget, setArchiveTarget] = React.useState<CatalogProduct | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<CatalogProduct | null>(null);

  const { create, update, archive, remove } = useProductMutations();
  const categories = useCategories();
  const brands = useBrands();
  const units = useUnits();
  // Full detail (variants, codes, barcodes) for the product being edited.
  const editDetail = useProduct(editing?.id);

  // Debounce the search box so typing does not fire a request per keystroke.
  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, error } = useProducts({
    q: debouncedSearch || undefined,
    category: category === "all" ? undefined : category,
    brand: brand === "all" ? undefined : brand,
    stock: stock === "all" ? undefined : (stock as "in" | "out" | "low"),
    status: status as "active" | "archived" | "all",
    page,
    page_size: PAGE_SIZE,
    sort_by: "name",
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setVariants([]);
    setModalOpen(true);
  };

  const openEdit = (p: CatalogProduct) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      category: p.category ?? "",
      brand: p.brand ?? "",
      unit: p.unit,
      cost_price: String(p.cost_price),
      sale_price: String(p.sale_price),
      min_sale_price: String(p.min_sale_price ?? 0),
      tax_rate: String(p.tax_rate),
      reorder_level: String(p.reorder_level),
      shelf_location: p.shelf_location ?? "",
      barcode: p.primary_barcode ?? "",
      codes: "",
      image: p.image ?? "",
    });
    setVariants([]);
    setModalOpen(true);
  };

  // Once the detail loads, fill variant/code fields from the server record.
  React.useEffect(() => {
    const detail = editDetail.data;
    if (!editing || !detail || detail.id !== editing.id) return;
    setForm((f) => ({
      ...f,
      codes: (detail.codes ?? []).map((c) => c.code).join(", "),
    }));
    setVariants(
      (detail.variants ?? []).map((v) => ({
        sku: v.sku ?? "",
        size: v.size ?? "",
        color: v.color ?? "",
        packaging: v.packaging ?? "",
        cost_price: v.cost_price != null ? String(v.cost_price) : "",
        sale_price: v.sale_price != null ? String(v.sale_price) : "",
      })),
    );
  }, [editDetail.data, editing]);

  const buildPayload = (): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      unit: form.unit,
      cost_price: Number(form.cost_price) || 0,
      sale_price: Number(form.sale_price) || 0,
      min_sale_price: Number(form.min_sale_price) || 0,
      tax_rate: Number(form.tax_rate) || 0,
      reorder_level: Number(form.reorder_level) || 0,
      shelf_location: form.shelf_location.trim() || null,
    };
    if (form.category) payload.category = form.category;
    if (form.brand) payload.brand = form.brand;
    if (form.barcode.trim()) payload.barcode = form.barcode.trim();
    if (form.image.trim()) payload.images = [{ url: form.image.trim(), is_primary: true }];

    const codes = form.codes
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    if (codes.length > 0 || (editing && form.codes.trim() === "")) {
      payload.codes = codes;
    }

    const variantRows = variants
      .filter((v) => v.sku.trim() || v.size.trim() || v.color.trim() || v.packaging.trim())
      .map((v) => ({
        sku: v.sku.trim() || null,
        size: v.size.trim() || null,
        color: v.color.trim() || null,
        packaging: v.packaging.trim() || null,
        cost_price: v.cost_price.trim() === "" ? null : Number(v.cost_price),
        sale_price: v.sale_price.trim() === "" ? null : Number(v.sale_price),
      }));
    if (variantRows.length > 0 || editing) {
      payload.variants = variantRows;
    }
    return payload;
  };

  const save = async () => {
    if (!form.name.trim() || !form.sku.trim()) {
      toast.error("Name and SKU are required.");
      return;
    }
    const sale = Number(form.sale_price) || 0;
    const min = Number(form.min_sale_price) || 0;
    if (min > 0 && sale < min) {
      toast.error(`Sale price must be at least the minimum selling price (${min}).`);
      return;
    }
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, payload: buildPayload() });
        toast.success(`Product ${form.sku} updated`);
      } else {
        const created = await create.mutateAsync(buildPayload());
        toast.success(`Product ${created.sku} created`);
      }
      setModalOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await archive.mutateAsync(archiveTarget.id);
      toast.success(`Product ${archiveTarget.sku} archived`);
      setArchiveTarget(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget.id);
      toast.success(`Product ${deleteTarget.sku} permanently deleted`);
      setDeleteTarget(null);
    } catch (e) {
      toast.error((e as Error).message, {
        description: "Products with sales or movement history can only be archived.",
      });
    }
  };

  const set = (key: keyof ProductForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  // Warm the detail cache while the pointer approaches a row so the detail
  // page renders instantly on click.
  const prefetchProduct = (id: number) => {
    void queryClient.prefetchQuery({
      queryKey: ["product", id],
      queryFn: () => getProduct(id),
      staleTime: 15_000,
    });
  };

  const setVariant = (index: number, key: keyof VariantRow) => (
    e: React.ChangeEvent<HTMLInputElement>,
  ) =>
    setVariants((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [key]: e.target.value } : row)),
    );

  const saving = create.isPending || update.isPending;

  return (
    <div>
      <PageHeader
        kicker="Catalog · articles"
        title="Products"
        description={
          isLoading
            ? "Loading catalog…"
            : `${total} product(s) ${status === "archived" ? "archived" : "in the catalog"}`
        }
        actions={<NewButton label="New product" onClick={openNew} />}
      />

      <Toolbar
        searchPlaceholder="Search name, SKU, barcode or product code…"
        search={search}
        onSearchChange={setSearch}
        filters={
          <>
            <FilterSelect
              id="filter-category"
              value={category}
              onValueChange={(v) => {
                setCategory(v);
                setPage(1);
              }}
              options={(categories.data?.items ?? []).map((c) => c.name)}
              allLabel="All categories"
            />
            <FilterSelect
              id="filter-brand"
              value={brand}
              onValueChange={(v) => {
                setBrand(v);
                setPage(1);
              }}
              options={(brands.data?.items ?? []).map((b) => b.name)}
              allLabel="All brands"
            />
            <FilterSelect
              id="filter-stock"
              value={stock}
              onValueChange={(v) => {
                setStock(v);
                setPage(1);
              }}
              options={[
                { value: "in", label: "In stock" },
                { value: "low", label: "Low stock" },
                { value: "out", label: "Out of stock" },
              ]}
              allLabel="Any stock"
            />
            <FilterSelect
              id="filter-status"
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }]}
              allLabel="Any status"
            />
          </>
        }
      >
        <span className="text-sm text-muted-foreground">
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : `${total} result(s)`}
        </span>
      </Toolbar>

      <div className="overflow-hidden rounded-md border bg-card shadow-plate">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Photo</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Brand</TableHead>
              <TableHead>Barcode</TableHead>
              <TableHead className="text-right">Cost</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Stock</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <EmptyRow colSpan={11} message="Loading products…" />}
            {isError && (
              <EmptyRow colSpan={11} message={`Could not load products: ${(error as Error)?.message}`} />
            )}
            {!isLoading && !isError && items.length === 0 && (
              <EmptyRow colSpan={11} message="No products match the current filters." />
            )}
            {items.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <ProductImageBox product={p} className="h-10 w-10 rounded-sm border" />
                </TableCell>
                <TableCell>
                  <Link
                    to={`/products/${p.id}`}
                    className="font-medium hover:text-primary hover:underline"
                    onMouseEnter={() => prefetchProduct(p.id)}
                    onFocus={() => prefetchProduct(p.id)}
                  >
                    {p.name}
                  </Link>
                  <p className="tnum text-xs text-muted-foreground">{p.shelf_location || "—"}</p>
                </TableCell>
                <TableCell className="tnum text-xs">{p.sku}</TableCell>
                <TableCell>{p.category || "—"}</TableCell>
                <TableCell className="max-w-[140px] truncate">
                  {p.brand || <span className="text-muted-foreground">— unknown</span>}
                </TableCell>
                <TableCell className="tnum text-xs">
                  {p.primary_barcode || <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-right tnum text-muted-foreground">{currency(p.cost_price)}</TableCell>
                <TableCell className="text-right tnum font-medium">{currency(p.sale_price)}</TableCell>
                <TableCell className="text-right tnum">
                  <span className={p.stock <= p.reorder_level ? "font-bold text-warning" : ""}>{p.stock}</span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={p.is_active ? "active" : "inactive"} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      asChild
                      aria-label={`View ${p.name}`}
                    >
                      <Link
                        to={`/products/${p.id}`}
                        onMouseEnter={() => prefetchProduct(p.id)}
                        onFocus={() => prefetchProduct(p.id)}
                      >
                        <Eye />
                      </Link>
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`}>
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setArchiveTarget(p)}
                      aria-label={`Archive ${p.name}`}
                    >
                      <Archive />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setDeleteTarget(p)}
                      aria-label={`Delete ${p.name}`}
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

      {/* Pagination */}
      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Page <span className="tnum font-medium text-foreground">{page}</span> of{" "}
          <span className="tnum font-medium text-foreground">{totalPages}</span> · {total} product(s)
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft /> Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next <ChevronRight />
          </Button>
        </div>
      </div>

      {/* Create / edit modal */}
      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        wide
        kicker="Catalog · article record"
        title={editing ? `Edit product ${editing.sku}` : "New product"}
        description={
          editing
            ? "Update product details, pricing, variants, barcodes and alternative codes."
            : "Add a new product to the catalog. Stock is managed in Inventory."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Create product"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="product-name" label="Name">
            <Input id="product-name" name="name" value={form.name} onChange={set("name")} />
          </Field>
          <Field id="product-sku" label="SKU">
            <Input id="product-sku" name="sku" value={form.sku} onChange={set("sku")} />
          </Field>
          <Field id="product-category" label="Category">
            <Select value={form.category || undefined} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
              <SelectTrigger id="product-category" name="category" className="w-full">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {(categories.data?.items ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.name}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="product-brand" label="Brand">
            <Select value={form.brand || undefined} onValueChange={(v) => setForm((f) => ({ ...f, brand: v }))}>
              <SelectTrigger id="product-brand" name="brand" className="w-full">
                <SelectValue placeholder="Unknown brand" />
              </SelectTrigger>
              <SelectContent>
                {(brands.data?.items ?? []).map((b) => (
                  <SelectItem key={b.id} value={b.name}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="product-unit" label="Unit of measure">
            <Select value={form.unit} onValueChange={(v) => setForm((f) => ({ ...f, unit: v }))}>
              <SelectTrigger id="product-unit" name="unit" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(units.data?.items ?? []).map((u) => (
                  <SelectItem key={u.id} value={u.code}>
                    {u.code} — {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="product-shelf" label="Shelf location">
            <Input id="product-shelf" name="shelf_location" value={form.shelf_location} onChange={set("shelf_location")} />
          </Field>
          <Field id="product-cost" label="Cost price (€)">
            <Input id="product-cost" name="cost_price" type="number" min={0} step="0.01" value={form.cost_price} onChange={set("cost_price")} />
          </Field>
          <Field id="product-sale" label="Sale price (€)">
            <Input id="product-sale" name="sale_price" type="number" min={0} step="0.01" value={form.sale_price} onChange={set("sale_price")} />
          </Field>
          <Field id="product-min-sale" label="Minimum selling price (€)" hint="Floor price — sales cannot go below it.">
            <Input
              id="product-min-sale"
              name="min_sale_price"
              type="number"
              min={0}
              step="0.01"
              value={form.min_sale_price}
              onChange={set("min_sale_price")}
              placeholder="0.00"
            />
          </Field>
          <Field id="product-tax" label="VAT rate (%)">
            <Input id="product-tax" name="tax_rate" type="number" min={0} max={100} step="0.1" value={form.tax_rate} onChange={set("tax_rate")} />
          </Field>
          <Field id="product-reorder" label="Reorder level">
            <Input id="product-reorder" name="reorder_level" type="number" min={0} step="0.001" value={form.reorder_level} onChange={set("reorder_level")} />
          </Field>
          <Field id="product-barcode" label="Barcode">
            <Input id="product-barcode" name="barcode" value={form.barcode} onChange={set("barcode")} placeholder="e.g. 5901234123457" />
          </Field>
          <Field id="product-codes" label="Alternative product codes" hint="Comma-separated, e.g. ALT-001, MF-99887">
            <Input id="product-codes" name="codes" value={form.codes} onChange={set("codes")} placeholder="ALT-001, MF-99887" />
          </Field>
          <Field id="product-image" label="Image URL">
            <Input id="product-image" name="image" value={form.image} onChange={set("image")} placeholder="/products/tool-01.png" />
          </Field>
        </div>

        {/* Variants: size / color / packaging with per-variant pricing */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Variants</p>
              <p className="text-xs text-muted-foreground">
                Optional size, color and packaging options, each with its own cost and price.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setVariants((rows) => [...rows, emptyVariant()])}>
              <Plus className="h-3.5 w-3.5" /> Add variant
            </Button>
          </div>
          {variants.length === 0 && (
            <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
              No variants — this product is sold as a single item.
            </p>
          )}
          {variants.length > 0 && (
            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_1fr_1fr_1fr_5rem_5rem_2rem] gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <span>Variant SKU</span>
                <span>Size</span>
                <span>Color</span>
                <span>Packaging</span>
                <span className="text-right">Cost €</span>
                <span className="text-right">Price €</span>
                <span />
              </div>
              {variants.map((v, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_1fr_1fr_5rem_5rem_2rem] items-center gap-2">
                  <Input aria-label={`Variant ${i + 1} SKU`} name={`variant-${i}-sku`} value={v.sku} onChange={setVariant(i, "sku")} className="h-8 text-xs" />
                  <Input aria-label={`Variant ${i + 1} size`} name={`variant-${i}-size`} value={v.size} onChange={setVariant(i, "size")} className="h-8 text-xs" placeholder="150mm" />
                  <Input aria-label={`Variant ${i + 1} color`} name={`variant-${i}-color`} value={v.color} onChange={setVariant(i, "color")} className="h-8 text-xs" placeholder="red" />
                  <Input aria-label={`Variant ${i + 1} packaging`} name={`variant-${i}-packaging`} value={v.packaging} onChange={setVariant(i, "packaging")} className="h-8 text-xs" placeholder="blister" />
                  <Input aria-label={`Variant ${i + 1} cost`} name={`variant-${i}-cost`} type="number" min={0} step="0.01" value={v.cost_price} onChange={setVariant(i, "cost_price")} className="h-8 text-right text-xs" />
                  <Input aria-label={`Variant ${i + 1} price`} name={`variant-${i}-price`} type="number" min={0} step="0.01" value={v.sale_price} onChange={setVariant(i, "sale_price")} className="h-8 text-right text-xs" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Remove variant ${i + 1}`}
                    onClick={() => setVariants((rows) => rows.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {form.image.trim() && (
          <div className="mt-3 flex items-center gap-3">
            <ProductImageBox
              product={{ image: form.image.trim(), name: form.name || "preview" }}
              className="h-14 w-14 rounded-sm border"
            />
            <p className="text-xs text-muted-foreground">Image preview</p>
          </div>
        )}
      </FormModal>

      {/* Archive confirmation */}
      <FormModal
        open={archiveTarget !== null}
        onOpenChange={(v) => !v && setArchiveTarget(null)}
        kicker="Catalog · archive"
        title="Archive product"
        description={
          archiveTarget
            ? `Product ${archiveTarget.sku} (${archiveTarget.name}) will be archived and hidden from the active catalog. It can be restored later.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmArchive} disabled={archive.isPending}>
              {archive.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Archive product
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Archiving keeps the product's history (sales, stock movements) intact.
        </p>
      </FormModal>

      {/* Delete confirmation */}
      <FormModal
        open={deleteTarget !== null}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        kicker="Catalog · danger zone"
        title="Delete product permanently"
        description={
          deleteTarget
            ? `Product ${deleteTarget.sku} (${deleteTarget.name}) will be removed from the database together with its photo, variants, barcodes and stock rows. This cannot be undone.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={remove.isPending}>
              {remove.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete permanently
            </Button>
          </>
        }
      >
        <p className="rounded-md border border-dashed border-warning/50 bg-warning/5 p-3 text-xs text-muted-foreground">
          Products that have been sold or moved can only be archived — deleting
          would break the sales history. If the product has history, the server
          will refuse the delete and you can archive it instead.
        </p>
      </FormModal>
    </div>
  );
}
