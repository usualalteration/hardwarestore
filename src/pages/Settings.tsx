import * as React from "react";
import { Pencil, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DemoBadge, Field, FormModal, NewButton, PageHeader, StatusBadge, Toolbar } from "@/components/erp";
import { users as seedUsers, type UserAccount } from "@/lib/mockData";

const roleVariant: Record<string, "default" | "info" | "secondary" | "warning"> = {
  admin: "default",
  manager: "info",
  cashier: "secondary",
  warehouse: "warning",
};

export default function Settings() {
  const [search, setSearch] = React.useState("");
  const [userModal, setUserModal] = React.useState(false);
  const [userForm, setUserForm] = React.useState({ name: "", email: "", role: "cashier" });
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

  const filtered = seedUsers.filter(
    (u) =>
      !search.trim() ||
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()),
  );

  const saveUser = () => {
    if (!userForm.name.trim() || !userForm.email.trim()) {
      toast.error("Name and email are required.");
      return;
    }
    toast.info("Staff invitations arrive with the accounts backend module.", {
      description: `${userForm.name} would be invited as ${userForm.role}.`,
    });
    setUserModal(false);
    setUserForm({ name: "", email: "", role: "cashier" });
  };

  return (
    <div>
      <PageHeader
        kicker="System · administration"
        title="Users & Settings"
        description="Staff accounts, store profile and POS behaviour"
        actions={<DemoBadge label="Demo data" />}
      />

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="store">Store profile</TabsTrigger>
          <TabsTrigger value="pos">POS & inventory</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Toolbar searchPlaceholder="Search users…" search={search} onSearchChange={setSearch}>
            <NewButton label="Invite user" onClick={() => setUserModal(true)} />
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
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-10 text-center">
                      <p className="plate-label">No users match the search.</p>
                    </td>
                  </tr>
                )}
                {filtered.map((u: UserAccount) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <span className="flex items-center gap-2 font-medium">
                        <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-foreground font-mono text-[11px] font-bold text-background">
                          {u.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                        </span>
                        <span>
                          {u.name}
                          <p className="text-xs font-normal text-muted-foreground">{u.email}</p>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={roleVariant[u.role]} className="capitalize">
                        <ShieldCheck className="mr-1 h-3 w-3" /> {u.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="tnum text-muted-foreground">{u.lastLogin}</TableCell>
                    <TableCell>
                      <StatusBadge status={u.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${u.name}`}
                          onClick={() => toast.info("User editing arrives with the accounts backend module.")}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toast.info("Enable / disable arrives with the accounts backend module.")}
                        >
                          {u.status === "active" ? "Disable" : "Enable"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            Roles: admin (full access), manager (sales, purchasing, reports), cashier (POS and customers),
            warehouse (inventory, receiving, movements).
          </p>
        </TabsContent>

        <TabsContent value="store">
          <Card>
            <CardHeader>
              <CardTitle>Store profile</CardTitle>
              <CardDescription>Shown on invoices, quotes and receipts.</CardDescription>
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
            <CardHeader>
              <CardTitle>POS & inventory behaviour</CardTitle>
              <CardDescription>Defaults for counter sales and stock control.</CardDescription>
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
        open={userModal}
        onOpenChange={setUserModal}
        kicker="System · staff"
        title="Invite user"
        description="Send an invitation to a new staff member."
        footer={
          <>
            <Button variant="outline" onClick={() => setUserModal(false)}>
              Cancel
            </Button>
            <Button onClick={saveUser}>
              <UserPlus /> Send invite
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Field id="user-name" label="Full name">
            <Input id="user-name" name="name" value={userForm.name} onChange={(e) => setUserForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <Field id="user-email" label="Email">
            <Input id="user-email" name="email" type="email" value={userForm.email} onChange={(e) => setUserForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field id="user-role" label="Role">
            <select
              id="user-role"
              name="role"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={userForm.role}
              onChange={(e) => setUserForm((f) => ({ ...f, role: e.target.value }))}
            >
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="cashier">Cashier</option>
              <option value="warehouse">Warehouse</option>
            </select>
          </Field>
        </div>
      </FormModal>
    </div>
  );
}
