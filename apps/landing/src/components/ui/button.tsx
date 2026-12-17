import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// shadcn/ui Button, set to the dealt "tonal" look: one filled primary, a tinted secondary with no outline.
// Hover steps the fill 14% and lifts 1px; press sinks 1px and scales .985 (motion.md, Button).
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none no-underline " +
    "rounded-[var(--r-btn)] transition-[transform,background-color,color] duration-[150ms] ease-[cubic-bezier(.2,.8,.2,1)] " +
    "hover:-translate-y-px active:translate-y-px active:scale-[.985] active:duration-[90ms] " +
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[color-mix(in_oklab,var(--action)_86%,#000)]",
        secondary: "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--ink)_14%,var(--bg))]",
        ghost: "bg-transparent text-foreground hover:bg-[color-mix(in_oklab,var(--ink)_8%,var(--bg))]",
      },
      size: {
        default: "h-11 px-6 text-base",
        lg: "h-14 px-8 text-lg",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
