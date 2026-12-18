import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Spec-plate chip: mono micro-capsule with a colored status dot.
 * Used everywhere for statuses, kinds and counters.
 */
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "border-primary/30 bg-primary/10 text-primary",
        secondary: "border-border bg-secondary text-secondary-foreground",
        destructive: "border-destructive/30 bg-destructive/10 text-destructive",
        outline: "border-border text-foreground",
        success: "border-[hsl(152_58%_34%_/_0.3)] bg-[hsl(152_58%_34%_/_0.1)] text-[hsl(152_58%_30%)]",
        warning: "border-[hsl(36_92%_38%_/_0.35)] bg-[hsl(36_92%_38%_/_0.12)] text-[hsl(36_92%_32%)]",
        info: "border-[hsl(207_72%_38%_/_0.3)] bg-[hsl(207_72%_38%_/_0.1)] text-[hsl(207_72%_34%)]",
        muted: "border-border bg-muted text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const dotClass: Record<string, string> = {
  default: "bg-primary",
  destructive: "bg-destructive",
  success: "bg-[hsl(152_58%_34%)]",
  warning: "bg-[hsl(36_92%_38%)]",
  info: "bg-[hsl(207_72%_38%)]",
  muted: "bg-muted-foreground",
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  /** Show a leading status dot (default on for status-like variants). */
  withDot?: boolean;
}

function Badge({ className, variant, withDot, ...props }: BadgeProps) {
  const showDot = withDot ?? ["success", "warning", "destructive", "info"].includes(variant ?? "");
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      {showDot && (
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", dotClass[variant ?? "default"] ?? "bg-primary")} />
      )}
      {props.children}
    </div>
  );
}

export { Badge, badgeVariants };
