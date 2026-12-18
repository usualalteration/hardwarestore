import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatusBadge } from "@/components/erp";
import { ProductImageBox } from "@/components/ProductCard";
import { useProduct } from "@/hooks/useCatalog";
import { catalogNotes } from "@/lib/toolCatalog";
import { currency } from "@/lib/utils";

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const numericId = Number(id);
  const { data: product, isLoading, isError } = useProduct(Number.isInteger(numericId) ? numericId : id);

  if (isLoading) {
    return (
      <div>
        <PageHeader title="Product" backTo="/products" />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading product…
        </p>
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div>
        <PageHeader title="Product not found" backTo="/products" />
        <p className="text-sm text-muted-foreground">
          {isError ? errorText(isError) : "The requested product does not exist."}{" "}
          <Link to="/products" className="text-primary underline">
            Back to products
          </Link>
          .
        </p>
      </div>
    );
  }

  const images =
    product.images ??
    (product.image
      ? [{ id: -1, url: product.image, alt_text: product.name, sort_order: 0, is_primary: true }]
      : []);
  const barcodes = product.barcodes ?? [];
  const variants = product.variants ?? [];
  const margin = product.sale_price - product.cost_price;
  const marginPct = product.sale_price > 0 ? (margin / product.sale_price) * 100 : 0;
  const notes = catalogNotes[product.sku];

  return (
    <div>
      <PageHeader
        kicker={`Catalog · article #${product.id}`}
        title={product.name}
        description={`${product.sku} · ${product.category ?? "No category"} · ${
          product.brand ?? "Unknown brand"
        }`}
        backTo="/products"
        actions={
          <Button variant="outline" asChild>
            <Link to="/products">
              <Pencil className="h-3.5 w-3.5" /> Edit in catalog
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Stock & pricing</CardTitle>
            <p className="plate-label mt-1">Live register data</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <InfoRow label="Status">
              <StatusBadge status={product.is_active ? "active" : "inactive"} />
            </InfoRow>
            <Separator />
            <InfoRow label="On hand">
              <span
                className={`signage tnum text-2xl font-bold ${
                  product.stock <= product.reorder_level ? "text-warning" : "text-[hsl(152_58%_30%)]"
                }`}
              >
                {product.stock} <span className="text-sm font-medium text-muted-foreground">{product.unit}</span>
              </span>
            </InfoRow>
            <InfoRow label="Reorder level">
              <span className="tnum">{product.reorder_level}</span>
            </InfoRow>
            <InfoRow label="Shelf location">
              <Badge variant="secondary">{product.shelf_location || "—"}</Badge>
            </InfoRow>
            <Separator />
            <InfoRow label="Cost price">
              <span className="tnum">{currency(product.cost_price)}</span>
            </InfoRow>
            <InfoRow label="Sale price">
              <span className="tnum font-semibold">{currency(product.sale_price)}</span>
            </InfoRow>
            <InfoRow label="Margin">
              <span className="tnum font-medium text-[hsl(152_58%_30%)]">
                {currency(margin)} ({marginPct.toFixed(1)}%)
              </span>
            </InfoRow>
            <InfoRow label="VAT rate">
              <span className="tnum">{product.tax_rate}%</span>
            </InfoRow>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Product photo</CardTitle>
            <p className="plate-label mt-1">Catalog imagery</p>
          </CardHeader>
          <CardContent>
            {images.length > 0 ? (
              <>
                <img
                  src={images[0].url}
                  alt={images[0].alt_text ?? product.name}
                  className="mx-auto h-44 w-full rounded-md border bg-muted/50 object-contain p-2"
                />
                {images.length > 1 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {images.slice(1).map((img) => (
                      <img
                        key={img.id}
                        src={img.url}
                        alt={img.alt_text ?? product.name}
                        className="h-14 w-14 rounded-sm border bg-muted/50 object-contain"
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center py-8 text-center">
                <ProductImageBox product={product} className="h-24 w-24 rounded-sm border border-dashed" />
                <p className="plate-label mt-3">No photo on file</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0">
            <CardTitle>Identification</CardTitle>
            <p className="plate-label mt-1">Codes and taxonomy</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <InfoRow label="SKU">
              <span className="tnum">{product.sku}</span>
            </InfoRow>
            <InfoRow label="Internal ID">
              <span className="tnum text-xs">{product.id}</span>
            </InfoRow>
            <Separator />
            <div>
              <p className="plate-label mb-1.5">Barcodes</p>
              {barcodes.length === 0 && <p className="text-sm text-muted-foreground">— not assigned</p>}
              {barcodes.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="tnum text-sm">{b.code}</span>
                  <span className="flex items-center gap-1">
                    <Badge variant="outline">{b.symbology}</Badge>
                    {b.is_primary && <Badge>Primary</Badge>}
                  </span>
                </div>
              ))}
            </div>
            <Separator />
            <InfoRow label="Unit of measure">
              <span className="capitalize">{product.unit}</span>
            </InfoRow>
            <InfoRow label="Category">
              {product.category ? (
                <Link to="/categories" className="text-primary hover:underline">
                  {product.category}
                </Link>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </InfoRow>
            <InfoRow label="Brand">
              {product.brand ? (
                <Link to="/brands" className="text-primary hover:underline">
                  {product.brand}
                </Link>
              ) : (
                <span className="text-muted-foreground">Unknown</span>
              )}
            </InfoRow>
            {notes?.ambiguous && notes.ambiguous.length > 0 && (
              <div className="mt-2 rounded-md border border-dashed border-warning/50 bg-warning/5 p-3">
                <p className="plate-label mb-1 text-warning">Identification notes</p>
                <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                  {notes.ambiguous.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {variants.length > 0 && (
        <Card className="mt-4">
          <CardHeader className="space-y-0">
            <CardTitle>Variants</CardTitle>
            <p className="plate-label mt-1">Sellable options with own pricing</p>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Variant SKU</TableHead>
                  <TableHead>Attributes</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variants.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="tnum text-xs">{v.sku || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {Object.entries(v.attributes ?? {})
                        .map(([k, val]) => `${k}: ${String(val)}`)
                        .join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-right tnum text-muted-foreground">
                      {v.cost_price != null ? currency(v.cost_price) : "—"}
                    </TableCell>
                    <TableCell className="text-right tnum font-medium">
                      {v.sale_price != null ? currency(v.sale_price) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function errorText(err: unknown): string {
  const message = err instanceof Error ? err.message : "The requested product does not exist.";
  return /not found/i.test(message) ? "The requested product does not exist." : message;
}
