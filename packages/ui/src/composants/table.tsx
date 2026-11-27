import * as React from "react";
import { cn } from "../utils";

export const Table = ({ className, ...p }: React.ComponentProps<"table">) => <table className={cn("w-full caption-bottom text-sm", className)} {...p} />;
export const TableHeader = (p: React.ComponentProps<"thead">) => <thead {...p} />;
export const TableBody = ({ className, ...p }: React.ComponentProps<"tbody">) => <tbody className={cn("[&_tr:last-child]:border-0", className)} {...p} />;
export const TableRow = ({ className, ...p }: React.ComponentProps<"tr">) => <tr className={cn("border-b border-ardoise transition-colors hover:bg-ardoise/30", className)} {...p} />;
export const TableHead = ({ className, ...p }: React.ComponentProps<"th">) => <th scope="col" className={cn("h-11 px-3 text-left align-middle font-mono text-xs font-medium text-secondaire", className)} {...p} />;
export const TableCell = ({ className, ...p }: React.ComponentProps<"td">) => <td className={cn("px-3 py-3 align-middle", className)} {...p} />;
