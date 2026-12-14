// Mock data for the Hardware Store ERP. Frontend-only stage: no backend yet.

import { toolCatalogProducts } from "./toolCatalog";

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  reorderLevel: number;
  taxRate: number;
  status: "active" | "archived";
  location: string;
  /** Extracted product photo URL (visual catalog stage). */
  image?: string;
  /** True when price/cost/stock are clearly marked sample data. */
  sampleData?: boolean;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  productCount: number;
  status: "active" | "archived";
}

export interface Brand {
  id: string;
  name: string;
  country: string;
  contact: string;
  productCount: number;
  status: "active" | "archived";
}

export interface Customer {
  id: string;
  name: string;
  type: "retail" | "trade";
  email: string;
  phone: string;
  city: string;
  totalSpent: number;
  orders: number;
  status: "active" | "inactive";
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  email: string;
  phone: string;
  city: string;
  leadTimeDays: number;
  status: "active" | "inactive";
}

export interface SaleLine {
  productId: string;
  name: string;
  qty: number;
  price: number;
}

export interface Sale {
  id: string;
  number: string;
  date: string;
  customer: string;
  cashier: string;
  items: SaleLine[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  payment: "cash" | "card" | "transfer";
  status: "completed" | "refunded" | "held";
}

export interface SaleReturn {
  id: string;
  number: string;
  date: string;
  saleNumber: string;
  customer: string;
  reason: string;
  amount: number;
  status: "pending" | "approved" | "completed" | "rejected";
}

export interface Quote {
  id: string;
  number: string;
  date: string;
  customer: string;
  validUntil: string;
  total: number;
  status: "draft" | "sent" | "accepted" | "rejected" | "expired";
}

export interface PurchaseOrder {
  id: string;
  number: string;
  date: string;
  supplier: string;
  expectedDate: string;
  total: number;
  status: "draft" | "ordered" | "partial" | "received" | "cancelled";
}

export interface GoodsReceipt {
  id: string;
  number: string;
  date: string;
  poNumber: string;
  supplier: string;
  receivedBy: string;
  itemCount: number;
  status: "draft" | "verified" | "completed";
}

export interface StockMovement {
  id: string;
  date: string;
  type: "receipt" | "sale" | "return" | "adjustment" | "transfer";
  product: string;
  sku: string;
  qty: number;
  reference: string;
  user: string;
}

export interface BarcodeRecord {
  id: string;
  sku: string;
  product: string;
  barcode: string;
  type: "EAN13" | "CODE128" | "QR";
  status: "active" | "void";
}

export interface Expense {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
  payment: "cash" | "card" | "transfer";
  status: "recorded" | "approved" | "paid";
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: "admin" | "manager" | "cashier" | "warehouse";
  status: "active" | "disabled";
  lastLogin: string;
}

export const categories: Category[] = [
  { id: "CAT-001", name: "Tools", description: "Hand and power tools, tool accessories", productCount: 42, status: "active" },
  { id: "CAT-002", name: "Construction Materials", description: "Cement, bricks, aggregates, mortar", productCount: 28, status: "active" },
  { id: "CAT-003", name: "Electrical Supplies", description: "Cables, sockets, switches, lighting", productCount: 56, status: "active" },
  { id: "CAT-004", name: "Plumbing", description: "Pipes, fittings, valves, taps", productCount: 37, status: "active" },
  { id: "CAT-005", name: "Paint & Coatings", description: "Paints, primers, brushes, rollers", productCount: 31, status: "active" },
  { id: "CAT-006", name: "Fasteners", description: "Screws, bolts, nails, anchors", productCount: 64, status: "active" },
  { id: "CAT-007", name: "Gardening", description: "Garden tools, pots, soil, irrigation", productCount: 23, status: "active" },
  { id: "CAT-008", name: "General Hardware", description: "Locks, adhesives, sealants, sundries", productCount: 45, status: "active" },
];

export const brands: Brand[] = [
  { id: "BRD-001", name: "Bosch Professional", country: "Germany", contact: "orders@bosch-dist.example", productCount: 38, status: "active" },
  { id: "BRD-002", name: "Stanley Black & Decker", country: "USA", contact: "eu.sales@stanley-dist.example", productCount: 27, status: "active" },
  { id: "BRD-003", name: "Makita", country: "Japan", contact: "wholesale@makita-dist.example", productCount: 22, status: "active" },
  { id: "BRD-004", name: "Weber", country: "Germany", contact: "info@weber-dist.example", productCount: 14, status: "active" },
  { id: "BRD-005", name: "Legrand", country: "France", contact: "pro@legrand-dist.example", productCount: 33, status: "active" },
  { id: "BRD-006", name: "Grodan / Oatey", country: "Netherlands", contact: "orders@plumb-dist.example", productCount: 19, status: "active" },
  { id: "BRD-007", name: "Trotter & Sons", country: "UK", contact: "sales@trotter.example", productCount: 11, status: "active" },
];

// Only the 16 image-catalog tools are part of the catalog: products without
// an image have been removed.
export const products: Product[] = [...toolCatalogProducts];

export const customers: Customer[] = [
  { id: "CUS-001", name: "Walk-in Customer", type: "retail", email: "-", phone: "-", city: "-", totalSpent: 18420.5, orders: 412, status: "active" },
  { id: "CUS-002", name: "Edmonds Costruzioni S.r.l.", type: "trade", email: "acquisti@edmondscostruzioni.example", phone: "+39 02 3344 5566", city: "Milano", totalSpent: 42310.0, orders: 87, status: "active" },
  { id: "CUS-003", name: "Giulia Ferrari", type: "retail", email: "giulia.ferrari@example.com", phone: "+39 340 112 2334", city: "Sesto San Giovanni", totalSpent: 1245.9, orders: 23, status: "active" },
  { id: "CUS-004", name: "Ponti & Rovere Impianti", type: "trade", email: "office@pontirovere.example", phone: "+39 031 220 991", city: "Como", totalSpent: 28904.4, orders: 61, status: "active" },
  { id: "CUS-005", name: "Marco Bianchi", type: "retail", email: "marco.bianchi@example.com", phone: "+39 333 998 7766", city: "Monza", totalSpent: 689.2, orders: 14, status: "active" },
  { id: "CUS-006", name: "CasaReno Renovazioni", type: "trade", email: "info@casareno.example", phone: "+39 02 4455 6677", city: "Milano", totalSpent: 15230.75, orders: 34, status: "active" },
  { id: "CUS-007", name: "Laura Conti", type: "retail", email: "laura.conti@example.com", phone: "+39 347 556 1122", city: "Biassono", totalSpent: 312.4, orders: 7, status: "inactive" },
  { id: "CUS-008", name: "Murature Edili S.n.c.", type: "trade", email: "ordini@muratureedili.example", phone: "+39 030 350 4455", city: "Brescia", totalSpent: 51288.1, orders: 103, status: "active" },
];

export const suppliers: Supplier[] = [
  { id: "SUP-001", name: "Bosch Distribution Italia", contact: "Elena Marchetti", email: "orders@bosch-dist.example", phone: "+39 02 96xxx 100", city: "Milano", leadTimeDays: 3, status: "active" },
  { id: "SUP-002", name: "Stanley Works Europe BV", contact: "Jan de Vries", email: "eu.sales@stanley-dist.example", phone: "+31 20 555 0912", city: "Amsterdam", leadTimeDays: 5, status: "active" },
  { id: "SUP-003", name: "Makita Italia S.p.A.", contact: "Roberto Sala", email: "wholesale@makita-dist.example", phone: "+39 02 93xxx 200", city: "Rho", leadTimeDays: 4, status: "active" },
  { id: "SUP-004", name: "Weber Building Products", contact: "Anneke Bakker", email: "info@weber-dist.example", phone: "+31 10 444 8821", city: "Rotterdam", leadTimeDays: 6, status: "active" },
  { id: "SUP-005", name: "Legrand France Export", contact: "Claire Dubois", email: "pro@legrand-dist.example", phone: "+33 5 56 xxx 410", city: "Bordeaux", leadTimeDays: 7, status: "active" },
  { id: "SUP-006", name: "Trotter & Sons Wholesale", contact: "Harry Trotter", email: "sales@trotter.example", phone: "+44 161 496 0000", city: "Manchester", leadTimeDays: 8, status: "inactive" },
];

export const sales: Sale[] = [
  { id: "SAL-001", number: "INV-2025-0142", date: "2025-06-14 09:12", customer: "Walk-in Customer", cashier: "Sara Rossi", items: [{ productId: "PRD-003", name: "Stanley 25m Tape Measure", qty: 2, price: 12.5 }, { productId: "PRD-004", name: "Stanley FatMax Utility Knife", qty: 1, price: 8.9 }], subtotal: 33.9, tax: 7.46, discount: 0, total: 41.36, payment: "cash", status: "completed" },
  { id: "SAL-002", number: "INV-2025-0141", date: "2025-06-14 08:47", customer: "Edmonds Costruzioni S.r.l.", cashier: "Luca Moretti", items: [{ productId: "PRD-006", name: "Portland Cement 25kg", qty: 40, price: 6.8 }, { productId: "PRD-008", name: "Red Clay Brick (pack of 20)", qty: 15, price: 11.4 }], subtotal: 443.0, tax: 74.24, discount: 20.0, total: 497.24, payment: "transfer", status: "completed" },
  { id: "SAL-003", number: "INV-2025-0140", date: "2025-06-13 17:55", customer: "Giulia Ferrari", cashier: "Sara Rossi", items: [{ productId: "PRD-017", name: "Interior Wall Paint White 14L", qty: 1, price: 54.9 }, { productId: "PRD-019", name: "Paint Roller 25cm + Tray Set", qty: 1, price: 9.5 }], subtotal: 64.4, tax: 14.17, discount: 0, total: 78.57, payment: "card", status: "completed" },
  { id: "SAL-004", number: "INV-2025-0139", date: "2025-06-13 16:20", customer: "Ponti & Rovere Impianti", cashier: "Luca Moretti", items: [{ productId: "PRD-013", name: "PVC Pipe 32mm x 2m", qty: 20, price: 5.4 }, { productId: "PRD-014", name: "PVC Elbow 90° 32mm", qty: 50, price: 1.2 }, { productId: "PRD-015", name: "Brass Ball Valve 1/2\"", qty: 8, price: 8.5 }], subtotal: 234.8, tax: 51.66, discount: 10.0, total: 276.46, payment: "transfer", status: "completed" },
  { id: "SAL-005", number: "INV-2025-0138", date: "2025-06-13 11:03", customer: "Walk-in Customer", cashier: "Sara Rossi", items: [{ productId: "PRD-020", name: "Wood Screw 4x40 (box of 100)", qty: 3, price: 5.9 }, { productId: "PRD-021", name: "Plug + Screw Set 8x80 (pack of 50)", qty: 2, price: 4.9 }], subtotal: 27.5, tax: 6.05, discount: 0, total: 33.55, payment: "cash", status: "completed" },
  { id: "SAL-006", number: "INV-2025-0137", date: "2025-06-12 15:41", customer: "CasaReno Renovazioni", cashier: "Luca Moretti", items: [{ productId: "PRD-001", name: "Bosch GSB 550 Impact Drill 500W", qty: 2, price: 79.9 }, { productId: "PRD-020", name: "Wood Screw 4x40 (box of 100)", qty: 5, price: 5.9 }], subtotal: 189.3, tax: 41.65, discount: 0, total: 230.95, payment: "card", status: "completed" },
  { id: "SAL-007", number: "INV-2025-0136", date: "2025-06-12 10:18", customer: "Marco Bianchi", cashier: "Sara Rossi", items: [{ productId: "PRD-023", name: "Garden Spade Stainless Steel", qty: 1, price: 16.9 }, { productId: "PRD-024", name: "Universal Potting Soil 50L", qty: 4, price: 6.9 }], subtotal: 44.5, tax: 7.09, discount: 0, total: 51.59, payment: "cash", status: "refunded" },
  { id: "SAL-008", number: "INV-2025-0135", date: "2025-06-11 18:02", customer: "Murature Edili S.n.c.", cashier: "Luca Moretti", items: [{ productId: "PRD-007", name: "Ready-Mix Mortar 25kg", qty: 60, price: 7.9 }, { productId: "PRD-006", name: "Portland Cement 25kg", qty: 60, price: 6.8 }], subtotal: 882.0, tax: 194.04, discount: 40.0, total: 1036.04, payment: "transfer", status: "completed" },
];

export const saleReturns: SaleReturn[] = [
  { id: "RET-001", number: "RET-2025-0021", date: "2025-06-13", saleNumber: "INV-2025-0137", customer: "Marco Bianchi", reason: "Wrong soil size requested", amount: 51.59, status: "completed" },
  { id: "RET-002", number: "RET-2025-0022", date: "2025-06-14", saleNumber: "INV-2025-0131", customer: "CasaReno Renovazioni", reason: "Damaged paint can (leaking)", amount: 54.9, status: "approved" },
  { id: "RET-003", number: "RET-2025-0023", date: "2025-06-15", saleNumber: "INV-2025-0140", customer: "Ponti & Rovere Impianti", reason: "Extra elbows, unused", amount: 36.0, status: "pending" },
  { id: "RET-004", number: "RET-2025-0024", date: "2025-06-15", saleNumber: "INV-2025-0128", customer: "Laura Conti", reason: "Changed mind on tap finish", amount: 69.0, status: "rejected" },
];

export const quotes: Quote[] = [
  { id: "QUO-001", number: "QTE-2025-0058", date: "2025-06-15", customer: "Edmonds Costruzioni S.r.l.", validUntil: "2025-07-15", total: 4820.0, status: "sent" },
  { id: "QUO-002", number: "QTE-2025-0057", date: "2025-06-14", customer: "CasaReno Renovazioni", validUntil: "2025-07-14", total: 1265.5, status: "accepted" },
  { id: "QUO-003", number: "QTE-2025-0056", date: "2025-06-12", customer: "Ponti & Rovere Impianti", validUntil: "2025-07-12", total: 890.25, status: "draft" },
  { id: "QUO-004", number: "QTE-2025-0055", date: "2025-06-05", customer: "Murature Edili S.n.c.", validUntil: "2025-07-05", total: 7340.8, status: "accepted" },
  { id: "QUO-005", number: "QTE-2025-0054", date: "2025-05-20", customer: "Giulia Ferrari", validUntil: "2025-06-20", total: 412.0, status: "expired" },
  { id: "QUO-006", number: "QTE-2025-0053", date: "2025-06-10", customer: "Laura Conti", validUntil: "2025-07-10", total: 268.9, status: "rejected" },
];

export const purchaseOrders: PurchaseOrder[] = [
  { id: "PO-001", number: "PO-2025-0091", date: "2025-06-15", supplier: "Bosch Distribution Italia", expectedDate: "2025-06-18", total: 3240.0, status: "ordered" },
  { id: "PO-002", number: "PO-2025-0090", date: "2025-06-13", supplier: "Legrand France Export", expectedDate: "2025-06-20", total: 1875.4, status: "ordered" },
  { id: "PO-003", number: "PO-2025-0089", date: "2025-06-10", supplier: "Weber Building Products", expectedDate: "2025-06-16", total: 2610.0, status: "partial" },
  { id: "PO-004", number: "PO-2025-0088", date: "2025-06-08", supplier: "Makita Italia S.p.A.", expectedDate: "2025-06-12", total: 4180.0, status: "received" },
  { id: "PO-005", number: "PO-2025-0087", date: "2025-06-15", supplier: "Stanley Works Europe BV", expectedDate: "2025-06-20", total: 940.6, status: "draft" },
  { id: "PO-006", number: "PO-2025-0086", date: "2025-06-02", supplier: "Trotter & Sons Wholesale", expectedDate: "2025-06-10", total: 1225.0, status: "cancelled" },
];

export const goodsReceipts: GoodsReceipt[] = [
  { id: "GR-001", number: "GRN-2025-0044", date: "2025-06-12", poNumber: "PO-2025-0088", supplier: "Makita Italia S.p.A.", receivedBy: "Davide Grandi", itemCount: 12, status: "completed" },
  { id: "GR-002", number: "GRN-2025-0045", date: "2025-06-15", poNumber: "PO-2025-0089", supplier: "Weber Building Products", receivedBy: "Davide Grandi", itemCount: 8, status: "verified" },
  { id: "GR-003", number: "GRN-2025-0046", date: "2025-06-15", poNumber: "PO-2025-0091", supplier: "Bosch Distribution Italia", receivedBy: "-", itemCount: 6, status: "draft" },
];

export const stockMovements: StockMovement[] = [
  { id: "MV-001", date: "2025-06-15 10:22", type: "receipt", product: "Bosch GSB 550 Impact Drill 500W", sku: "TL-1001", qty: 10, reference: "GRN-2025-0046", user: "Davide Grandi" },
  { id: "MV-002", date: "2025-06-15 09:40", type: "sale", product: "Stanley 25m Tape Measure", sku: "TL-1003", qty: -2, reference: "INV-2025-0142", user: "Sara Rossi" },
  { id: "MV-003", date: "2025-06-14 16:05", type: "adjustment", product: "LED Bulb E27 9W Warm White (4-pack)", sku: "EL-3004", qty: -3, reference: "STOCKTAKE-06", user: "Davide Grandi" },
  { id: "MV-004", date: "2025-06-14 11:30", type: "return", product: "Universal Potting Soil 50L", sku: "GD-7002", qty: 4, reference: "RET-2025-0021", user: "Sara Rossi" },
  { id: "MV-005", date: "2025-06-13 18:12", type: "sale", product: "Ready-Mix Mortar 25kg", sku: "CM-2002", qty: -60, reference: "INV-2025-0135", user: "Luca Moretti" },
  { id: "MV-006", date: "2025-06-13 09:15", type: "transfer", product: "Portland Cement 25kg", sku: "CM-2001", qty: 20, reference: "TRF-0031 (yard → shelf)", user: "Davide Grandi" },
  { id: "MV-007", date: "2025-06-12 14:48", type: "receipt", product: "Makita 185mm Circular Saw", sku: "TL-1005", qty: 5, reference: "GRN-2025-0044", user: "Davide Grandi" },
  { id: "MV-008", date: "2025-06-12 10:02", type: "sale", product: "Interior Wall Paint White 14L", sku: "PT-5001", qty: -1, reference: "INV-2025-0140", user: "Sara Rossi" },
];

export const barcodes: BarcodeRecord[] = products
  .filter((p) => p.barcode)
  .slice(0, 16)
  .map((p, i) => ({
  id: `BAR-${String(i + 1).padStart(3, "0")}`,
  sku: p.sku,
  product: p.name,
  barcode: p.barcode,
  type: (i % 5 === 0 ? "CODE128" : i % 7 === 0 ? "QR" : "EAN13") as BarcodeRecord["type"],
  status: "active" as const,
}));

export const expenses: Expense[] = [
  { id: "EXP-001", date: "2025-06-15", category: "Rent", description: "Storefront rent - June 2025", amount: 2400.0, payment: "transfer", status: "paid" },
  { id: "EXP-002", date: "2025-06-14", category: "Utilities", description: "Electricity bill - May 2025", amount: 612.4, payment: "transfer", status: "paid" },
  { id: "EXP-003", date: "2025-06-12", category: "Transport", description: "Forklift fuel + delivery runs", amount: 148.9, payment: "card", status: "approved" },
  { id: "EXP-004", date: "2025-06-10", category: "Marketing", description: "Local newspaper weekend ad", amount: 320.0, payment: "transfer", status: "recorded" },
  { id: "EXP-005", date: "2025-06-08", category: "Maintenance", description: "Shelving repair - aisle E", amount: 205.5, payment: "cash", status: "paid" },
  { id: "EXP-006", date: "2025-06-05", category: "Supplies", description: "Receipt paper, bags, labels", amount: 86.2, payment: "cash", status: "paid" },
  { id: "EXP-007", date: "2025-06-03", category: "Salaries", description: "Staff wages advance", amount: 1800.0, payment: "transfer", status: "approved" },
];

export const users: UserAccount[] = [
  { id: "USR-001", name: "Anna Verdi", email: "anna.verdi@hardwarestore.example", role: "admin", status: "active", lastLogin: "2025-06-15 08:02" },
  { id: "USR-002", name: "Luca Moretti", email: "luca.moretti@hardwarestore.example", role: "manager", status: "active", lastLogin: "2025-06-15 07:45" },
  { id: "USR-003", name: "Sara Rossi", email: "sara.rossi@hardwarestore.example", role: "cashier", status: "active", lastLogin: "2025-06-15 08:30" },
  { id: "USR-004", name: "Davide Grandi", email: "davide.grandi@hardwarestore.example", role: "warehouse", status: "active", lastLogin: "2025-06-14 16:40" },
  { id: "USR-005", name: "Paolo Esposito", email: "paolo.esposito@hardwarestore.example", role: "cashier", status: "disabled", lastLogin: "2025-05-02 12:11" },
];

// Dashboard aggregates
export const salesTrend = [
  { label: "Mon", value: 1240 },
  { label: "Tue", value: 980 },
  { label: "Wed", value: 1420 },
  { label: "Thu", value: 1180 },
  { label: "Fri", value: 1890 },
  { label: "Sat", value: 2340 },
  { label: "Sun", value: 1610 },
];

export const monthlyRevenue = [
  { label: "Jan", value: 38200 },
  { label: "Feb", value: 35600 },
  { label: "Mar", value: 41900 },
  { label: "Apr", value: 46300 },
  { label: "May", value: 44100 },
  { label: "Jun", value: 29850 },
];

export const categoryShare = [
  { label: "Tools", value: 31, color: "#3b82f6" },
  { label: "Construction", value: 24, color: "#f59e0b" },
  { label: "Electrical", value: 17, color: "#10b981" },
  { label: "Plumbing", value: 12, color: "#8b5cf6" },
  { label: "Paint", value: 9, color: "#ef4444" },
  { label: "Other", value: 7, color: "#64748b" },
];

export const topProducts = [
  { label: "Cement 25kg", value: 862 },
  { label: "Tape Measure", value: 640 },
  { label: "Wall Paint 14L", value: 598 },
  { label: "Screws 4x40", value: 512 },
  { label: "PVC Pipe 32mm", value: 436 },
];

export const expensesByCategory = [
  { label: "Rent", value: 2400 },
  { label: "Salaries", value: 1800 },
  { label: "Utilities", value: 612 },
  { label: "Marketing", value: 320 },
  { label: "Maintenance", value: 206 },
  { label: "Transport", value: 149 },
];

export const currency = (n: number) =>
  `€${n.toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;