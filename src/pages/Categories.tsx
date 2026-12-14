import * as React from "react";
import { Pencil, Tags } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyRow, Field, FormModal, NewButton, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { categories as seed, type Category } from "@/lib/mockData";

export default function Categories() {
  const [search, setSearch] = React.useState("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Category | null>(null);
  const [form, setForm] = React.useState({ name: "", description: "" });

  const filtered = seed.filter(
    (c) =>
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase()),
  );

  const save = () => {
    if (!form.name.trim()) {
      toast.error("Category name is required.");
      return;
    }
    toast.success(editing ? `Category “${form.name}” updated` : `Category “${form.name}” created`);
    setModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Product Categories"
        description={`${seed.length} categories organize the product catalog`}
        actions={
          <NewButton
            label="New category"
            onClick={() => {
              setEditing(null);
              setForm({ name: "", description: "" });
              setModalOpen(true);
            }}
          />
        }
      />

      <Toolbar searchPlaceholder="Search categories…" search={search} onSearchChange={setSearch} />

      <div className="rounded-lg border bg-card shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && <EmptyRow colSpan={6} message="No categories match the search." />}
            {filtered.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-mono text-muted-foreground">{c.id}</TableCell>
                <TableCell>
                  <span className="flex items-center gap-2 font-medium">
                    <Tags className="h-4 w-4 text-muted-foreground" /> {c.name}
                  </span>
                </TableCell>
                <TableCell className="max-w-[320px] truncate text-muted-foreground">{c.description}</TableCell>
                <TableCell className="text-right">{c.productCount}</TableCell>
                <TableCell>
                  <StatusBadge status={c.status} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${c.name}`}
                      onClick={() => {
                        setEditing(c);
                        setForm({ name: c.name, description: c.description });
                        setModalOpen(true);
                      }}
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

      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `Edit category ${editing.id}` : "New category"}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editing ? "Save changes" : "Create category"}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Field id="cat-name" label="Category name">
            <Input id="cat-name" name="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Fasteners" />
          </Field>
          <Field id="cat-desc" label="Description">
            <Input id="cat-desc" name="description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="What this category covers" />
          </Field>
        </div>
      </FormModal>
    </div>
  );
}