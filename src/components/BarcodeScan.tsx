// BarcodeScan — scan/enter a barcode (or alternative product code) and open
// the matching product.
//
// Prepared for barcode scanners that behave like keyboard input devices
// ("keyboard wedge"): the scanner types the code and appends Enter, which the
// input resolves immediately. As a convenience, a complete 8/12/13-digit
// numeric code also resolves automatically without waiting for Enter.

import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, ScanBarcode } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { useBarcodeLookup } from "@/hooks/useCatalog";
import type { BarcodeLookup } from "@/lib/catalogApi";
import { cn } from "@/lib/utils";

const COMPLETE_CODES = [/^\d{8}$/, /^\d{12}$/, /^\d{13}$/, /^[A-Z0-9-]{6,24}$/i];

export function BarcodeScan({
  id = "barcode-scan",
  autoFocus = false,
  className,
  placeholder = "Scan or enter a barcode / product code…",
  onResolved,
}: {
  id?: string;
  autoFocus?: boolean;
  className?: string;
  placeholder?: string;
  /** When provided, the resolved product is handed to this callback instead
   *  of navigating to the product detail page. */
  onResolved?: (result: BarcodeLookup) => void;
}) {
  const navigate = useNavigate();
  const [code, setCode] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const lookup = useBarcodeLookup();
  const resolvingRef = React.useRef(false);

  React.useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const resolve = React.useCallback(
    async (term: string) => {
      const value = term.trim();
      if (!value || lookup.isPending || resolvingRef.current) return;
      resolvingRef.current = true;
      try {
        const result = await lookup.mutateAsync(value);
        if (result?.product) {
          if (onResolved) {
            onResolved(result);
          } else {
            navigate(`/products/${result.product.id}`);
          }
          setCode("");
          return;
        }
        toast.error(`No product matches “${value}”.`);
      } catch (e) {
        toast.error((e as Error).message || `No product matches “${value}”.`);
      } finally {
        resolvingRef.current = false;
      }
    },
    [lookup, navigate, onResolved],
  );

  // Keyboard-wedge convenience: a complete numeric code resolves on its own.
  React.useEffect(() => {
    const value = code.trim();
    if (value.length >= 8 && COMPLETE_CODES.some((re) => re.test(value))) {
      void resolve(value);
    }
  }, [code, resolve]);

  return (
    <div className={cn("relative", className)}>
      <ScanBarcode className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id={id}
        name={id}
        ref={inputRef}
        className="pl-8 pr-8"
        placeholder={placeholder}
        value={code}
        autoComplete="off"
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void resolve(code);
          }
        }}
        aria-label="Scan or enter a barcode to open the product"
      />
      {lookup.isPending && (
        <Loader2 className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      )}
    </div>
  );
}