import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// shadcn/ui Badge, used for the status chips in the product's windows.
const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 h-6 text-[13px] font-medium leading-none",
  {
    variants: {
      variant: {
        done: "bg-primary text-primary-foreground",
        wait: "bg-[color-mix(in_oklab,var(--ink)_10%,#fff)] text-foreground",
        locked: "border border-border text-muted-foreground bg-transparent",
      },
    },
    defaultVariants: { variant: "wait" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
