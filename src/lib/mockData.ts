// Sample dataset for the ERP screens whose backend modules are not wired yet
// (returns, quotes, purchase orders, goods receiving, stock movements,
// expenses, staff accounts). Pages built on these records carry a visible
// "Demo data" badge.
//
// Live screens (products, categories, brands, barcodes, customers,
// suppliers, sales, POS, inventory, dashboard, reports) read directly from
// the OpenServerless actions and PostgreSQL.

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
  { id: "GR-003", number: "GRN-2025-0046", date: "2025-06-15", poNumber: "PO-2025-0091", supplier: "Bosch Distribution Italia", receivedBy: "—", itemCount: 6, status: "draft" },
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

export const currency = (n: number) =>
  `€${n.toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
