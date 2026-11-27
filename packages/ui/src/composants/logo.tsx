import { cn } from "../utils";

/**
 * Logo texte : le nom commercial, dernier caractère en citron, en IBM Plex Mono gras.
 * Un nom long passe plus petit et ne se coupe jamais sur deux lignes (tronqué avec « … » si la place manque).
 */
export function Logo({ className, nom = "" }: { className?: string; nom?: string }) {
  return (
    <span title={nom} className={cn("block min-w-0 truncate whitespace-nowrap font-mono font-bold leading-none text-principal", nom.length > 12 ? "text-base" : nom.length > 6 ? "text-lg" : "text-2xl", className)}>
      {nom.slice(0, -1)}<span className="text-citron">{nom.slice(-1)}</span>
    </span>
  );
}
