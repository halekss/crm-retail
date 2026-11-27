import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../utils";

// Boutons : citron (principal), contour (secondaire), graphite sur fond citron (invers).
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-bouton)] border border-transparent font-medium leading-none transition-[background-color,color,border-color,transform,box-shadow] duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-citron text-graphite hover:bg-principal hover:-translate-y-0.5 hover:shadow-[0_6px_0_#c8f135] active:translate-y-0 active:shadow-none",
        outline: "border-ardoise bg-transparent text-principal hover:border-citron hover:text-citron",
        invers: "bg-graphite text-principal hover:bg-ardoise hover:-translate-y-0.5 hover:shadow-[0_6px_0_#0f1115] focus-visible:outline-graphite",
        ghost: "bg-transparent text-principal hover:bg-ardoise",
        destructive: "bg-corail text-graphite hover:bg-principal",
        link: "bg-transparent p-0 text-citron underline-offset-4 hover:underline",
      },
      size: {
        default: "px-6 py-4 text-base",
        sm: "px-3 py-2 text-sm",
        icon: "size-10 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
