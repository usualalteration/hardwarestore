// Reusable quick customer picker for point-of-sale flows: debounced API
// search over active customers (PostgreSQL via the parties action), with
// loading / error / empty states and an optional "walk-in" clear.

import * as React from "react";
import { Loader2, UserRound, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useCustomers } from "@/hooks/useParties";
import type { PartyCustomer } from "@/lib/partiesApi";
import { cn } from "@/lib/utils";

export function CustomerSelect({
  value,
  onSelect,
  onClear,
  className,
}: {
  /** Currently selected customer, or null for a walk-in sale. */
  value: PartyCustomer | null;
  onSelect: (customer: PartyCustomer) => void;
  onClear?: () => void;
  className?: string;
}) {
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const debounced = React.useDeferredValue(search.trim());
  const containerRef = React.useRef<HTMLDivElement>(null);

  const { data, isLoading, isError } = useCustomers({
    q: debounced || undefined,
    status: "active",
    page_size: 8,
    sort_by: "name",
  });

  // Close the dropdown on outside click.
  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const items = data?.items ?? [];

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <div className="relative">
        <UserRound className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="pos-customer-search"
          name="pos-customer-search"
          className="pl-8 pr-8"
          placeholder={value ? value.name : "Search customer…"}
          value={search}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          aria-label="Search customer"
        />
        {(value || search) && (
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label="Clear customer"
            onClick={() => {
              setSearch("");
              setOpen(false);
              onClear?.();
            }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-50 mt-1.5 w-full overflow-hidden rounded-md border bg-popover shadow-raised">
          {isLoading && (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching customers…
            </p>
          )}
          {isError && (
            <p className="px-3 py-3 text-sm text-red-600">Could not load customers.</p>
          )}
          {!isLoading && !isError && items.length === 0 && (
            <p className="px-3 py-3 text-sm text-muted-foreground">
              {search ? `No customer matches “${search}”.` : "No active customers."}
            </p>
          )}
          {!isLoading && !isError && items.map((c) => (
            <button
              key={c.id}
              type="button"
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
              onClick={() => {
                onSelect(c);
                setSearch("");
                setOpen(false);
              }}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block truncate tnum text-xs text-muted-foreground">
                  {[c.email, c.phone].filter(Boolean).join(" · ") || `#${c.id}`}
                </span>
              </span>
              {c.kind === "trade" && (
                <Badge variant="info" withDot={false} className="min-w-[3.5rem] justify-center">
                  trade
                </Badge>
              )}
            </button>
          ))}
          {value && (
            <button
              type="button"
              className="flex w-full items-center gap-2 border-t px-3 py-2 text-left text-sm text-muted-foreground hover:bg-accent"
              onClick={() => {
                setSearch("");
                setOpen(false);
                onClear?.();
              }}
            >
              <X className="h-3.5 w-3.5" /> Walk-in customer (none)
            </button>
          )}
        </div>
      )}
    </div>
  );
}