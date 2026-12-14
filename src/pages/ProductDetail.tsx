import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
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
          {isError ? (errorText(isError)) : "The requested product does not exist."}{" "}
          <Link to="/products" className="text-primary underline">Back to products</Link>.
        </p>
      </div>
    );
  }

  const images = product.images ?? (product.image ? [{ id: -1, url: product.image, alt_text: product.name, sort_order: 0, is_primary: true }] : []);
  const barcodes = product.barcodes ?? [];
  const variants = product.variants ?? [];
  const margin = product.sale_price - product.cost_price;
  const marginPct = product.sale_price > 0 ? (margin / product.sale_price) * 100 : 0;
  const notes = catalogNotes[product.sku];

  return (
    <div>
      <PageHeader
        title={product.name}
        description={`${product.sku} · ${product.category ?? "No category"} · ${product.brand ?? "Unknown brand"}`}
        backTo="/products"
        actions={
          <Button variant="outline" asChild>
            <Link to="/products">Edit in catalog</Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Stock & pricing</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Status</span>
              <StatusBadge status={product.is_active ? "active" : "inactive"} />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">On hand</span>
              <span className={`text-lg font-bold ${product.stock <= product.reorder_level ? "text-amber-600" : "text-emerald-600"}`}>
                {product.stock} {product.unit}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Reorder level</span>
              <span>{product.reorder_level}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Shelf location</span>
              <Badge variant="secondary">{product.shelf_location || "—"}</Badge>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Cost price</span>
              <span>{currency(product.cost_price)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Sale price</span>
              <span className="font-semibold">{currency(product.sale_price)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Margin</span>
              <span className="font-medium text-emerald-600">
                {currency(margin)} ({marginPct.toFixed(1)}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">VAT rate</span>
              <span>{product.tax_rate}%</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Product photo</CardTitle>
          </CardHeader>
          <CardContent>
            {images.length > 0 ? (
              <>
                <img
                  src={images[0].url}
                  alt={images[0].alt_text ?? product.name}
                  className="mx-auto h-44 w-full rounded-md border bg-muted object-contain"
                />
                {images.length > 1 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {images.slice(1).map((img) => (
                      <img
                        key={img.id}
                        src={img.url}
                        alt={img.alt_text ?? product.name}
                        className="h-14 w-14 rounded-md border bg-muted object-contain"
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">No photo on file for this product.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Identification</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">SKU</span>
              <span className="font-mono">{product.sku}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Internal ID</span>
              <span className="font-mono text-xs">{product.id}</span>
            </div>
            <div>
              <p className="mb-1 text-muted-foreground">Barcodes</p>
              {barcodes.length === 0 && (
                <p className="text-muted-foreground">— not assigned</p>
              )}
              {barcodes.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-2">
                  <span className="font-mono">{b.code}</span>
                  <span className="flex items-center gap-1">
                    <Badge variant="outline">{b.symbology}</Badge>
                    {b.is_primary && <Badge>Primary</Badge>}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Unit of measure</span>
              <span className="capitalize">{product.unit}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Category</span>
              {product.category ? (
                <Link to="/categories" className="text-primary hover:underline">{product.category}</Link>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Brand</span>
              {product.brand ? (
                <Link to="/brands" className="text-primary hover:underline">{product.brand}</Link>
              ) : (
                <span className="text-muted-foreground">Unknown</span>
              )}
            </div>
            {notes?.ambiguous && notes.ambiguous.length > 0 && (
              <div className="mt-2 rounded-md bg-muted p-3">
                <p className="mb-1 text-xs font-semibold">Identification notes</p>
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
          <CardHeader>
            <CardTitle>Variants</CardTitle>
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
                    <TableCell className="font-mono text-xs">{v.sku || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {Object.entries(v.attributes ?? {}).map(([k, val]) => `${k}: ${String(val)}`).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {v.cost_price != null ? currency(v.cost_price) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium">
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