import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-medium [&_svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "border-citron/60 bg-citron/10 text-citron",
        secondary: "border-ardoise bg-ardoise text-principal",
        outline: "border-ardoise text-secondaire",
        destructive: "border-corail/60 bg-corail/10 text-corail",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
