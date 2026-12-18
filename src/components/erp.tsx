import * as React from "react";
import { ArrowLeft, Database, Plus, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// ---------- Status badge ----------

const statusVariant: Record<
  string,
  "default" | "secondary" | "destructive" | "success" | "warning" | "info" | "muted" | "outline"
> = {
  // generic
  active: "success",
  inactive: "muted",
  archived: "muted",
  disabled: "muted",
  enabled: "success",
  // sales / returns
  completed: "success",
  refunded: "warning",
  cancelled: "destructive",
  held: "info",
  pending: "warning",
  approved: "info",
  rejected: "destructive",
  // quotes
  draft: "muted",
  sent: "info",
  accepted: "success",
  expired: "warning",
  // purchase orders
  ordered: "info",
  partial: "warning",
  received: "success",
  // goods receipts
  verified: "info",
  // stock
  receipt: "success",
  sale: "info",
  return: "warning",
  adjustment: "muted",
  transfer: "info",
  // expenses
  recorded: "muted",
  paid: "success",
  // barcodes
  void: "destructive",
};

const statusLabel: Record<string, string> = {
  "out of stock": "out of stock",
  "low stock": "low stock",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const variant = statusVariant[status] ?? "secondary";
  return (
    <Badge variant={variant} className={className}>
      {statusLabel[status] ?? status}
    </Badge>
  );
}

// ---------- Demo-data badge ----------

/** Marks a page whose dataset is still frontend sample data. */
export function DemoBadge({ className, label = "Demo data" }: { className?: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border border-dashed border-warning/50 bg-warning/10 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-warning",
        className,
      )}
      title="This screen still runs on frontend sample data. The backend module is not connected yet."
    >
      <Database className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

// ---------- Page header ----------

export function PageHeader({
  title,
  kicker,
  description,
  backTo,
  actions,
  children,
}: {
  title: string;
  kicker?: string;
  description?: string;
  backTo?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {backTo && (
            <Button variant="outline" size="icon-sm" onClick={() => navigate(backTo)} aria-label="Back">
              <ArrowLeft />
            </Button>
          )}
          <div className="min-w-0">
            {kicker && <p className="plate-label mb-1.5">{kicker}</p>}
            <h1 className="signage text-3xl font-bold text-foreground">{title}</h1>
            {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function NewButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button onClick={onClick}>
      <Plus /> {label}
    </Button>
  );
}

// ---------- Stat card ----------

const toneStyles: Record<string, { bar: string; value: string; iconBg: string }> = {
  default: { bar: "bg-steel", value: "text-foreground", iconBg: "bg-secondary text-secondary-foreground" },
  positive: { bar: "bg-[hsl(152_58%_34%)]", value: "text-[hsl(152_58%_30%)]", iconBg: "bg-[hsl(152_58%_34%_/_0.12)] text-[hsl(152_58%_30%)]" },
  negative: { bar: "bg-destructive", value: "text-destructive", iconBg: "bg-destructive/10 text-destructive" },
  warning: { bar: "bg-[hsl(36_92%_38%)]", value: "text-[hsl(36_92%_32%)]", iconBg: "bg-[hsl(36_92%_38%_/_0.12)] text-[hsl(36_92%_32%)]" },
  accent: { bar: "bg-primary", value: "text-primary", iconBg: "bg-primary/10 text-primary" },
};

export function StatCard({
  title,
  value,
  hint,
  icon,
  tone = "default",
}: {
  title: string;
  value: string;
  hint?: string;
  icon?: React.ReactNode;
  tone?: "default" | "positive" | "negative" | "warning" | "accent";
}) {
  const styles = toneStyles[tone] ?? toneStyles.default;
  return (
    <div className="relative overflow-hidden rounded-md border bg-card p-4 pl-5 shadow-plate">
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1.5", styles.bar)} />
      <div className="flex items-start justify-between gap-3">
        <p className="plate-label">{title}</p>
        {icon && (
          <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-sm [&_svg]:h-4 [&_svg]:w-4", styles.iconBg)}>
            {icon}
          </span>
        )}
      </div>
      <p className={cn("mt-2 font-display text-[2rem] font-bold leading-none tracking-wide tnum", styles.value)}>
        {value}
      </p>
      {hint && <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

// ---------- Toolbar with search + filters ----------

export function Toolbar({
  searchPlaceholder = "Search…",
  search,
  onSearchChange,
  filters,
  children,
}: {
  searchPlaceholder?: string;
  search?: string;
  onSearchChange?: (v: string) => void;
  filters?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {onSearchChange && (
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="toolbar-search"
            name="search"
            className="pl-8"
            placeholder={searchPlaceholder}
            value={search ?? ""}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      )}
      {filters}
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </div>
  );
}

export type FilterOption = string | { value: string; label: string };

export function FilterSelect({
  id,
  value,
  onValueChange,
  options,
  allLabel,
  className,
}: {
  id: string;
  value: string;
  onValueChange: (v: string) => void;
  options: FilterOption[];
  allLabel: string;
  className?: string;
}) {
  const normalized = options.map((o) => (typeof o === "string" ? { value: o, label: humanize(o) } : o));
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger id={id} name={id} className={cn("w-full sm:w-44", className)} aria-label={allLabel}>
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {normalized.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function humanize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

// ---------- Modal ----------

export function FormModal({
  open,
  onOpenChange,
  title,
  kicker,
  description,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  kicker?: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-h-[90vh] overflow-y-auto", wide && "sm:max-w-2xl")}>
        <DialogHeader>
          {kicker && <p className="plate-label mb-0.5">{kicker}</p>}
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium leading-none">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// ---------- Empty state ----------

export function EmptyRow({
  colSpan,
  message = "No records found.",
}: {
  colSpan: number;
  message?: string;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-12 text-center">
        <p className="plate-label">{message}</p>
      </td>
    </tr>
  );
}
