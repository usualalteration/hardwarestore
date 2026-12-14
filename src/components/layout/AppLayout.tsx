import * as React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  ClipboardList,
  FileText,
  Hammer,
  LayoutDashboard,
  PackageSearch,
  Package,
  Receipt,
  RotateCcw,
  ScanBarcode,
  Settings,
  ShoppingCart,
  Store,
  Tags,
  Truck,
  Users,
  Wallet,
  ArrowLeftRight,
  Menu,
  X,
  Search,
  Bell,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { products, customers } from "@/lib/mockData";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: "Operations",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      { to: "/pos", label: "Point of Sale", icon: ShoppingCart, badge: "F2" },
    ],
  },
  {
    title: "Catalog",
    items: [
      { to: "/products", label: "Products", icon: Package },
      { to: "/categories", label: "Categories", icon: Tags },
      { to: "/brands", label: "Brands", icon: Hammer },
    ],
  },
  {
    title: "Partners",
    items: [
      { to: "/customers", label: "Customers", icon: Users },
      { to: "/suppliers", label: "Suppliers", icon: Truck },
    ],
  },
  {
    title: "Sales",
    items: [
      { to: "/sales", label: "Sales", icon: Receipt },
      { to: "/sales-returns", label: "Sales Returns", icon: RotateCcw },
      { to: "/quotes", label: "Quotes", icon: FileText },
    ],
  },
  {
    title: "Purchasing",
    items: [
      { to: "/purchase-orders", label: "Purchase Orders", icon: ClipboardList },
      { to: "/goods-receiving", label: "Goods Receiving", icon: PackageSearch },
    ],
  },
  {
    title: "Inventory",
    items: [
      { to: "/inventory", label: "Inventory", icon: Boxes },
      { to: "/stock-movements", label: "Stock Movements", icon: ArrowLeftRight },
      { to: "/barcodes", label: "Barcode Management", icon: ScanBarcode },
    ],
  },
  {
    title: "Finance",
    items: [
      { to: "/expenses", label: "Expenses", icon: Wallet },
      { to: "/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    title: "System",
    items: [{ to: "/settings", label: "Users & Settings", icon: Settings }],
  },
];

function GlobalSearch() {
  const navigate = useNavigate();
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);

  const results = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return { products: [], customers: [] };
    return {
      products: products
        .filter(
          (p) =>
            p.name.toLowerCase().includes(term) ||
            p.sku.toLowerCase().includes(term) ||
            p.barcode.includes(term),
        )
        .slice(0, 5),
      customers: customers
        .filter((c) => c.name.toLowerCase().includes(term) || c.email.toLowerCase().includes(term))
        .slice(0, 3),
    };
  }, [q]);

  const hasResults = results.products.length > 0 || results.customers.length > 0;

  return (
    <div className="relative w-full max-w-md">
      <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id="global-search"
        name="global-search"
        className="pl-8"
        placeholder="Search products, SKU, barcode, customers…  (press /)"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && q.trim() && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover p-2 shadow-md">
          {!hasResults && <p className="px-2 py-3 text-sm text-muted-foreground">No matches found.</p>}
          {results.products.length > 0 && (
            <>
              <p className="px-2 py-1 text-xs font-semibold uppercase text-muted-foreground">Products</p>
              {results.products.map((p) => (
                <button
                  key={p.id}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onMouseDown={() => {
                    setQ("");
                    navigate(`/products/${p.id}`);
                  }}
                >
                  <span className="truncate">{p.name}</span>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">{p.sku}</span>
                </button>
              ))}
            </>
          )}
          {results.customers.length > 0 && (
            <>
              <p className="px-2 py-1 pt-2 text-xs font-semibold uppercase text-muted-foreground">Customers</p>
              {results.customers.map((c) => (
                <button
                  key={c.id}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onMouseDown={() => {
                    setQ("");
                    navigate("/customers");
                  }}
                >
                  <span className="truncate">{c.name}</span>
                  <span className="ml-2 shrink-0 text-xs capitalize text-muted-foreground">{c.type}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onClose} aria-hidden="true" />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-card transition-transform lg:static lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Store className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold">HardwareStore</p>
            <p className="text-[11px] text-muted-foreground">ERP · via Ferri 12, Milano</p>
          </div>
          <Button variant="ghost" size="icon" className="ml-auto lg:hidden" onClick={onClose} aria-label="Close menu">
            <X />
          </Button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div key={group.title} className="mb-4">
              <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === "/"}
                      onClick={onClose}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-accent hover:text-foreground",
                        )
                      }
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.badge && (
                        <Badge variant="secondary" className="ml-auto text-[10px]">
                          {item.badge}
                        </Badge>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t p-3 text-[11px] text-muted-foreground">
          <p className="font-medium text-foreground">Anna Verdi (Admin)</p>
          <p>Shift: 08:00 – 19:00 · Register 1</p>
        </div>
      </aside>
    </>
  );
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [userMenu, setUserMenu] = React.useState(false);

  return (
    <div className="flex min-h-screen bg-muted/40">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background px-4">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </Button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
              <Bell />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
            </Button>
            <div className="relative">
              <Button
                variant="ghost"
                className="gap-2 pl-2"
                onClick={() => setUserMenu((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={userMenu}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  AV
                </span>
                <span className="hidden text-sm sm:inline">Anna Verdi</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
              {userMenu && (
                <div
                  className="absolute right-0 z-50 mt-1 w-48 rounded-md border bg-popover p-1 shadow-md"
                  role="menu"
                >
                  <button
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent"
                    role="menuitem"
                    onClick={() => setUserMenu(false)}
                  >
                    <Settings className="h-4 w-4" /> Profile & settings
                  </button>
                  <button
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm text-red-600 hover:bg-accent"
                    role="menuitem"
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}