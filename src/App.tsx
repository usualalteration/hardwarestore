import { Suspense, lazy } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Routes, Route } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";

// Route-level code splitting: every screen loads on demand, so the first
// paint only ships the shell (router, query client, layout) plus the
// dashboard chunk. Vite emits one small chunk per page.
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const POS = lazy(() => import("@/pages/POS"));
const Products = lazy(() => import("@/pages/Products"));
const ProductDetail = lazy(() => import("@/pages/ProductDetail"));
const Categories = lazy(() => import("@/pages/Categories"));
const Brands = lazy(() => import("@/pages/Brands"));
const Customers = lazy(() => import("@/pages/Customers"));
const CustomerDetail = lazy(() => import("@/pages/CustomerDetail"));
const Suppliers = lazy(() => import("@/pages/Suppliers"));
const SupplierDetail = lazy(() => import("@/pages/SupplierDetail"));
const Sales = lazy(() => import("@/pages/Sales"));
const SalesReturns = lazy(() => import("@/pages/SalesReturns"));
const Quotes = lazy(() => import("@/pages/Quotes"));
const PurchaseOrders = lazy(() => import("@/pages/PurchaseOrders"));
const GoodsReceiving = lazy(() => import("@/pages/GoodsReceiving"));
const Inventory = lazy(() => import("@/pages/Inventory"));
const StockMovements = lazy(() => import("@/pages/StockMovements"));
const Barcodes = lazy(() => import("@/pages/Barcodes"));
const Expenses = lazy(() => import("@/pages/Expenses"));
const Reports = lazy(() => import("@/pages/Reports"));
const Settings = lazy(() => import("@/pages/Settings"));
const NotFound = lazy(() => import("@/pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
      gcTime: 5 * 60 * 1000,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <HashRouter>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-background">
              <span className="hazard-bar h-1.5 w-24 rounded-full" aria-hidden="true" />
            </div>
          }
        >
          <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/pos" element={<POS />} />
            <Route path="/products" element={<Products />} />
            <Route path="/products/:id" element={<ProductDetail />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/brands" element={<Brands />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/customers/:id" element={<CustomerDetail />} />
            <Route path="/suppliers" element={<Suppliers />} />
            <Route path="/suppliers/:id" element={<SupplierDetail />} />
            <Route path="/sales" element={<Sales />} />
            <Route path="/sales-returns" element={<SalesReturns />} />
            <Route path="/quotes" element={<Quotes />} />
            <Route path="/purchase-orders" element={<PurchaseOrders />} />
            <Route path="/goods-receiving" element={<GoodsReceiving />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/stock-movements" element={<StockMovements />} />
            <Route path="/barcodes" element={<Barcodes />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </HashRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
