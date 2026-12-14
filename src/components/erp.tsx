import * as React from "react";
import { ArrowLeft, Plus, Search } from "lucide-react";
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

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "success" | "warning" | "info" | "muted" | "outline"> = {
  // generic
  active: "success",
  inactive: "muted",
  archived: "muted",
  disabled: "muted",
  enabled: "success",
  // sales / returns
  completed: "success",
  refunded: "warning",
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
  cancelled: "destructive",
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

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const variant = statusVariant[status] ?? "secondary";
  return (
    <Badge variant={variant} className={cn("capitalize", className)}>
      {status}
    </Badge>
  );
}

// ---------- Page header ----------

export function PageHeader({
  title,
  description,
  backTo,
  actions,
}: {
  title: string;
  description?: string;
  backTo?: string;
  actions?: React.ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        {backTo && (
          <Button variant="outline" size="icon" onClick={() => navigate(backTo)} aria-label="Back">
            <ArrowLeft />
          </Button>
        )}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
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
  tone?: "default" | "positive" | "negative" | "warning";
}) {
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
        {icon && <div className="text-muted-foreground">{icon}</div>}
      </div>
      <p
        className={cn(
          "mt-2 text-2xl font-bold tracking-tight",
          tone === "positive" && "text-emerald-600",
          tone === "negative" && "text-red-600",
          tone === "warning" && "text-amber-600",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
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
  options: string[];
  allLabel: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger id={id} name={id} className={cn("w-full sm:w-44", className)} aria-label={allLabel}>
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---------- Modal ----------

export function FormModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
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
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium leading-none">
        {label}
      </label>
      {children}
    </div>
  );
}

// ---------- Empty state ----------

export function EmptyRow({ colSpan, message = "No records found." }: { colSpan: number; message?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-10 text-center text-sm text-muted-foreground">
        {message}
      </td>
    </tr>
  );
}