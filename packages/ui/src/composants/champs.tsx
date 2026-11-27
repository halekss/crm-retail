import * as React from "react";
import { Label as LabelPrimitive } from "radix-ui";
import { cn } from "../utils";

const base =
  "w-full rounded-lg border border-ardoise bg-carte px-3 py-2.5 text-base text-principal placeholder:text-secondaire focus-visible:outline-2 focus-visible:outline-citron focus-visible:outline-offset-1 disabled:opacity-50 aria-[invalid=true]:border-corail";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(base, "file:mr-3 file:rounded file:border-0 file:bg-ardoise file:px-3 file:py-1 file:text-principal", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(base, "min-h-28", className)} {...props} />;
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(base, "pr-8", className)} {...props} />;
}

export function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root className={cn("text-sm font-medium text-principal", className)} {...props} />;
}
