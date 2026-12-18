import * as React from "react";
import { Suspense } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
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
  Loader2,
  Moon,
  Sun,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import { useDebounced } from "@/components/Pagination";
import { listCustomers, type PartyCustomer } from "@/lib/partiesApi";
import { listProducts, type CatalogProduct } from "@/lib/catalogApi";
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
      { to: "/barcodes", label: "Barcode Mgmt", icon: ScanBarcode },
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

/** Live search across products (catalog action) and customers (parties action). */
function GlobalSearch() {
  const navigate = useNavigate();
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const debounced = useDebounced(q.trim(), 250);

  const { data: productData, isLoading: loadingProducts } = useQuery({
    queryKey: ["search", "products", debounced],
    queryFn: () =>
      listProducts({
        q: debounced,
        status: "active",
        page_size: 5,
        sort_by: "name",
      }),
    enabled: debounced.length > 0,
  });
  const { data: customerData, isLoading: loadingCustomers } = useQuery({
    queryKey: ["search", "customers", debounced],
    queryFn: () =>
      listCustomers({
        q: debounced,
        status: "active",
        page_size: 3,
        sort_by: "name",
      }),
    enabled: debounced.length > 0,
  });

  // "/" anywhere focuses the search; Escape closes the dropdown.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Close on outside click.
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const products: CatalogProduct[] = debounced ? productData?.items ?? [] : [];
  const customers: PartyCustomer[] = debounced ? customerData?.items ?? [] : [];
  const hasResults = products.length > 0 || customers.length > 0;
  const loading = !!debounced && (loadingProducts || loadingCustomers);
  const showPanel = open && focused && debounced;

  const go = (path: string) => {
    setQ("");
    setOpen(false);
    inputRef.current?.blur();
    navigate(path);
  };

  return (
    <div ref={boxRef} className="relative w-full max-w-md">
      <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id="global-search"
        name="global-search"
        ref={inputRef}
        className="pl-8 pr-12"
        placeholder="Search products, SKU, customers…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        role="combobox"
        aria-expanded={showPanel}
        aria-controls="global-search-results"
        aria-label="Global search"
      />
      <kbd className="kbd-hint pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">/</kbd>
      {showPanel && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute z-50 mt-1.5 w-full overflow-hidden rounded-md border bg-popover p-1.5 shadow-raised"
        >
          {loading && (
            <p className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </p>
          )}
          {!loading && !hasResults && (
            <p className="px-2 py-3 text-sm text-muted-foreground">No matches for “{debounced}”.</p>
          )}
          {products.length > 0 && (
            <>
              <p className="plate-label px-2 pb-1 pt-1.5">Products</p>
              {products.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(`/products/${p.id}`)}
                >
                  <span className="min-w-0 truncate">{p.name}</span>
                  <span className="ml-2 shrink-0 tnum text-xs text-muted-foreground">{p.sku}</span>
                </button>
              ))}
            </>
          )}
          {customers.length > 0 && (
            <>
              <p className="plate-label px-2 pb-1 pt-2">Customers</p>
              {customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  className="flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(`/customers/${c.id}`)}
                >
                  <span className="min-w-0 truncate">{c.name}</span>
                  <span className="ml-2 shrink-0 text-xs capitalize text-muted-foreground">{c.kind}</span>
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
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={onClose} aria-hidden="true" />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:static lg:translate-x-0",
          open ? "translate-x-0 shadow-raised" : "-translate-x-full",
        )}
      >
        {/* Brand plate */}
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border px-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-sidebar-primary text-sidebar-primary-foreground shadow-stamped">
            <Store className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 leading-none">
            <p className="signage text-lg font-bold text-sidebar-accent-foreground">Hardware Store</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/70">
              ERP · Milano
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground lg:hidden"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div key={group.title} className="mb-4 last:mb-0">
              <p className="mb-1.5 px-2 font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-sidebar-foreground/50">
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
                          "group relative flex items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-sidebar-accent text-sidebar-accent-foreground"
                            : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute inset-y-1 left-0 w-[3px] rounded-full transition-opacity",
                              isActive ? "hazard-bar opacity-100" : "opacity-0",
                            )}
                          />
                          <item.icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <Badge variant="default" className="ml-auto border-transparent bg-sidebar-primary text-sidebar-primary-foreground">
                              {item.badge}
                            </Badge>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Shift plate */}
        <div className="shrink-0 border-t border-sidebar-border p-3">
          <div className="rounded-sm border border-sidebar-border bg-sidebar-accent/60 p-2.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/60">
              Register 1 · Shift
            </p>
            <p className="mt-1 text-sm font-medium text-sidebar-accent-foreground">08:00 – 19:00</p>
            <p className="mt-0.5 text-xs text-sidebar-foreground/60">Anna Verdi · admin</p>
          </div>
        </div>
      </aside>
    </>
  );
}

/** Section loader shown while a lazy route chunk arrives. Keeps the app
 *  shell (sidebar, header) mounted so only the main canvas swaps. */
function RouteLoader() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <span
        aria-hidden="true"
        className="h-10 w-10 animate-spin rounded-sm border-2 border-primary/25 border-t-primary"
      />
      <p className="plate-label">Loading section…</p>
    </div>
  );
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [userMenu, setUserMenu] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Light/dark workshop mode, persisted locally. The ink sidebar stays dark
  // in both themes, like a painted shop signboard. First visit defaults to
  // dark (the workshop at night), unless the OS explicitly prefers light.
  // The v2 key lets the dark default win over the pre-dark-era stored value;
  // an explicit toggle stores the user's real choice here.
  const THEME_KEY = "hw-theme-v2";
  const [dark, setDark] = React.useState(() => {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === "dark") return true;
      if (stored === "light") return false;
      return !window.matchMedia("(prefers-color-scheme: light)").matches;
    } catch {
      return true;
    }
  });
  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {
      /* private mode */
    }
  }, [dark]);

  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setUserMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUserMenu(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu />
          </Button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1.5">
            <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => navigate("/pos")}>
              <ShoppingCart className="h-3.5 w-3.5" /> New sale
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Notifications" className="relative">
              <Bell />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={() => setDark((v) => !v)}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <div ref={menuRef} className="relative">
              <Button
                variant="ghost"
                className="gap-2 pl-1.5"
                onClick={() => setUserMenu((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={userMenu}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-foreground font-mono text-[11px] font-bold text-background">
                  AV
                </span>
                <span className="hidden text-sm sm:inline">Anna Verdi</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
              {userMenu && (
                <div
                  className="absolute right-0 z-50 mt-1.5 w-48 overflow-hidden rounded-md border bg-popover p-1 shadow-raised"
                  role="menu"
                >
                  <button
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                    role="menuitem"
                    onClick={() => {
                      setUserMenu(false);
                      navigate("/settings");
                    }}
                  >
                    <Settings className="h-4 w-4" /> Users & settings
                  </button>
                  <button
                    className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-destructive hover:bg-accent"
                    role="menuitem"
                    onClick={() => {
                      setUserMenu(false);
                      navigate("/settings");
                    }}
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="bg-blueprint flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <div key={location.pathname} className="animate-fade-rise mx-auto w-full max-w-[1440px]">
            <Suspense fallback={<RouteLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
