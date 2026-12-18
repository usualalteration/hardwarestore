import * as React from "react";
import { Loader2, Pencil, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DemoBadge,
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
import { useUserMutations, useUsers } from "@/hooks/useUsers";
import type { StaffInput, StaffRole, StaffUser } from "@/lib/usersApi";

const PAGE_SIZE = 25;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,62}[a-z0-9]$/;

const roleVariant: Record<string, "default" | "info" | "secondary" | "warning"> = {
  admin: "default",
  manager: "info",
  cashier: "secondary",
  warehouse: "warning",
};

const ROLE_OPTIONS: { value: StaffRole; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "cashier", label: "Cashier" },
  { value: "warehouse", label: "Warehouse" },
];

interface UserForm {
  username: string;
  full_name: string;
  email: string;
  role: StaffRole;
  is_active: boolean;
}

const emptyForm: UserForm = {
  username: "",
  full_name: "",
  email: "",
  role: "cashier",
  is_active: true,
};

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function formatLastLogin(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IE", { dateStyle: "medium", timeStyle: "short" }).format(d);
}

export default function Settings() {
  // --- Users tab: live staff accounts from the admin/users action -----------
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [role, setRole] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebounced(search.trim());

  React.useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, role]);

  const { data, isLoading, isError, error, refetch } = useUsers({
    q: debouncedSearch || undefined,
    status,
    role: role === "all" ? undefined : role,
    page,
    page_size: PAGE_SIZE,
    sort_by: "name",
  });

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<{ id: number; full_name: string } | null>(null);
  const [form, setForm] = React.useState<UserForm>(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [togglingId, setTogglingId] = React.useState<number | null>(null);
  const mutations = useUserMutations();

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (u: StaffUser) => {
    setEditing({ id: u.id, full_name: u.full_name });
    setForm({
      username: u.username,
      full_name: u.full_name,
      email: u.email ?? "",
      role: (ROLE_OPTIONS.some((r) => r.value === u.role) ? u.role : "cashier") as StaffRole,
      is_active: u.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const saveUser = () => {
    setFormError(null);
    const username = form.username.trim().toLowerCase();
    const full_name = form.full_name.trim();
    if (!full_name) {
      setFormError("Full name is required.");
      return;
    }
    if (!USERNAME_RE.test(username)) {
      setFormError(
        "Username must be 3–64 characters using lowercase letters, numbers, dots, hyphens or underscores.",
      );
      return;
    }
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) {
      setFormError("Email is not a valid email address.");
      return;
    }
    const payload: StaffInput = {
      username,
      full_name,
      email: form.email.trim() || null,
      role: form.role,
      is_active: form.is_active,
    };

    const run = editing
      ? mutations.update.mutateAsync({ id: editing.id, payload })
      : mutations.create.mutateAsync(payload);
    run
      .then((saved) => {
        toast.success(
          editing
            ? `Staff account “${saved.full_name}” updated`
            : `Staff account “${saved.full_name}” created`,
        );
        setModalOpen(false);
      })
      .catch((e: Error) => {
        setFormError(e.message || "Save failed. Please try again.");
      });
  };

  const toggleActive = (u: StaffUser) => {
    setTogglingId(u.id);
    mutations.setActive
      .mutateAsync({ id: u.id, isActive: !u.is_active })
      .then((saved) => {
        toast.success(
          saved.is_active
            ? `“${saved.full_name}” is active again`
            : `“${saved.full_name}” was disabled`,
        );
      })
      .catch((e: Error) => {
        toast.error(e.message || "Could not change the account status.");
      })
      .finally(() => setTogglingId(null));
  };

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  // --- Store profile / POS tabs: still local demo state ----------------------
  const [storeForm, setStoreForm] = React.useState({
    name: "HardwareStore Milano",
    address: "Via dei Ferri 12, 20122 Milano MI",
    vat: "IT09876543210",
    phone: "+39 02 3322 1144",
    receiptFooter: "Grazie per l'acquisto! Resi entro 30 giorni con scontrino.",
    currency: "EUR (€)",
    lowStockAlerts: true,
    blockOversell: true,
  });

  return (
    <div>
      <PageHeader
        kicker="System · administration"
        title="Users & Settings"
        description={
          isLoading
            ? "Loading staff accounts…"
            : `${total} staff account(s) · roles, store profile and POS behaviour`
        }
      />

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="store">Store profile</TabsTrigger>
          <TabsTrigger value="pos">POS & inventory</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Toolbar
            searchPlaceholder="Search name, username or email…"
            search={search}
            onSearchChange={setSearch}
            filters={
              <>
                <FilterSelect
                  id="filter-user-status"
                  value={status}
                  onValueChange={setStatus}
                  options={[
                    { value: "active", label: "Active" },
                    { value: "disabled", label: "Disabled" },
                  ]}
                  allLabel="Any status"
                />
                <FilterSelect
                  id="filter-user-role"
                  value={role}
                  onValueChange={setRole}
                  options={ROLE_OPTIONS.map((r) => ({ value: r.value, label: r.label }))}
                  allLabel="Any role"
                />
              </>
            }
          >
            <span className="text-sm text-muted-foreground">{total} result(s)</span>
            <NewButton label="Invite user" onClick={openCreate} />
          </Toolbar>

          <div className="overflow-hidden rounded-md border bg-card shadow-plate">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Last login</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && <EmptyRow colSpan={5} message="Loading staff accounts…" />}
                {isError && (
                  <tr>
                    <td colSpan={5} className="px-3 py-10 text-center text-sm text-destructive">
                      Could not load staff accounts: {(error as Error)?.message}{" "}
                      <Button variant="link" size="sm" onClick={() => refetch()}>
                        Retry
                      </Button>
                    </td>
                  </tr>
                )}
                {!isLoading && !isError && items.length === 0 && (
                  <EmptyRow colSpan={5} message="No staff accounts match the current filters." />
                )}
                {!isLoading && !isError &&
                  items.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <span className="flex items-center gap-2 font-medium">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-foreground font-mono text-[11px] font-bold text-background">
                            {initials(u.full_name)}
                          </span>
                          <span className="min-w-0">
                            {u.full_name}
                            <p className="text-xs font-normal text-muted-foreground">
                              {u.email || u.username}
                            </p>
                          </span>
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={roleVariant[u.role] ?? "secondary"} className="capitalize">
                          <ShieldCheck className="mr-1 h-3 w-3" /> {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="tnum text-muted-foreground">
                        {formatLastLogin(u.last_login_at)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={u.is_active ? "active" : "disabled"} />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${u.full_name}`}
                            onClick={() => openEdit(u)}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={togglingId === u.id}
                            aria-label={u.is_active ? `Disable ${u.full_name}` : `Enable ${u.full_name}`}
                            onClick={() => toggleActive(u)}
                          >
                            {togglingId === u.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {u.is_active ? "Disable" : "Enable"}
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

          <p className="mt-3 text-xs text-muted-foreground">
            Roles: admin (full access), manager (sales, purchasing, reports), cashier (POS and customers),
            warehouse (inventory, receiving, movements).
          </p>
        </TabsContent>

        <TabsContent value="store">
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Store profile</CardTitle>
                <CardDescription>Shown on invoices, quotes and receipts.</CardDescription>
              </div>
              <DemoBadge />
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field id="store-name" label="Store name">
                <Input id="store-name" name="store-name" value={storeForm.name} onChange={(e) => setStoreForm((f) => ({ ...f, name: e.target.value }))} />
              </Field>
              <Field id="store-vat" label="VAT number">
                <Input id="store-vat" name="vat" value={storeForm.vat} onChange={(e) => setStoreForm((f) => ({ ...f, vat: e.target.value }))} />
              </Field>
              <div className="sm:col-span-2">
                <Field id="store-address" label="Address">
                  <Input id="store-address" name="address" value={storeForm.address} onChange={(e) => setStoreForm((f) => ({ ...f, address: e.target.value }))} />
                </Field>
              </div>
              <Field id="store-phone" label="Phone">
                <Input id="store-phone" name="phone" value={storeForm.phone} onChange={(e) => setStoreForm((f) => ({ ...f, phone: e.target.value }))} />
              </Field>
              <Field id="store-currency" label="Currency">
                <Input id="store-currency" name="currency" value={storeForm.currency} onChange={(e) => setStoreForm((f) => ({ ...f, currency: e.target.value }))} />
              </Field>
              <div className="sm:col-span-2">
                <Field id="store-footer" label="Receipt footer">
                  <Input id="store-footer" name="receipt-footer" value={storeForm.receiptFooter} onChange={(e) => setStoreForm((f) => ({ ...f, receiptFooter: e.target.value }))} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Button onClick={() => toast.info("The store profile is saved once the settings backend module ships.")}>
                  Save profile
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pos">
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>POS & inventory behaviour</CardTitle>
                <CardDescription>Defaults for counter sales and stock control.</CardDescription>
              </div>
              <DemoBadge />
            </CardHeader>
            <CardContent className="space-y-4">
              <label htmlFor="pos-setting-alerts" className="flex items-center gap-3 text-sm">
                <input
                  id="pos-setting-alerts"
                  name="low-stock-alerts"
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={storeForm.lowStockAlerts}
                  onChange={(e) => setStoreForm((f) => ({ ...f, lowStockAlerts: e.target.checked }))}
                />
                Show low-stock alerts on the dashboard
              </label>
              <Separator />
              <label htmlFor="pos-setting-oversell" className="flex items-center gap-3 text-sm">
                <input
                  id="pos-setting-oversell"
                  name="block-oversell"
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={storeForm.blockOversell}
                  onChange={(e) => setStoreForm((f) => ({ ...f, blockOversell: e.target.checked }))}
                />
                Block sales of out-of-stock items at the POS
              </label>
              <Separator />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="pos-taxrate" label="Default VAT rate (%)">
                  <Input id="pos-taxrate" name="taxrate" type="number" defaultValue={22} />
                </Field>
                <Field id="pos-receipt" label="Receipt paper width">
                  <select
                    id="pos-receipt"
                    name="receipt-width"
                    className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    defaultValue="80mm"
                  >
                    <option value="80mm">80 mm</option>
                    <option value="58mm">58 mm</option>
                  </select>
                </Field>
              </div>
              <Button onClick={() => toast.info("POS settings persist once the settings backend module ships.")}>
                Save settings
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <FormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        kicker="System · staff"
        title={editing ? `Edit ${editing.full_name}` : "Invite user"}
        description={
          editing
            ? "Update the staff account details and role."
            : "Create a staff account for a new team member."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveUser} disabled={mutations.create.isPending || mutations.update.isPending}>
              {(mutations.create.isPending || mutations.update.isPending) && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              <UserPlus />
              {editing ? "Save changes" : "Send invite"}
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
            <Field id="user-fullname" label="Full name">
              <Input
                id="user-fullname"
                name="full_name"
                placeholder="e.g. Giulia Ferrari"
                value={form.full_name}
                onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
              />
            </Field>
          </div>
          <Field id="user-username" label="Username" hint="Lowercase login handle, e.g. gferrari.">
            <Input
              id="user-username"
              name="username"
              placeholder="gferrari"
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
            />
          </Field>
          <Field id="user-email" label="Email">
            <Input
              id="user-email"
              name="email"
              type="email"
              placeholder="giulia.ferrari@hardwarestore.example"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </Field>
          <Field id="user-role" label="Role">
            <select
              id="user-role"
              name="role"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as StaffRole }))}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end pb-1">
            <label htmlFor="user-active" className="flex items-center gap-2 text-sm">
              <input
                id="user-active"
                name="is_active"
                type="checkbox"
                className="h-4 w-4 rounded border-input"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              Active account
            </label>
          </div>
        </div>
      </FormModal>
    </div>
  );
}
