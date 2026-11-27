// Briques de l'admin « Pupitre » (DESIGN.md) : boutons, étiquettes, barres segmentées, tuiles, zones, en-tête.
import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "@crm/ui";

const euros0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
/** « 3 240 € » : montant arrondi à l'euro, pour les chiffres clés et les graphiques. */
export const eurosRonds = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? "—" : euros0.format(v));

type TonBouton = "plein" | "contour" | "danger";
const BOUTON = "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-colors duration-[120ms] ease-out disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4";
const TONS_BOUTON: Record<TonBouton, string> = {
  plein: "bg-citron text-sur-citron hover:bg-[#d6f75e]",
  contour: "border border-contour text-texte hover:border-texte-3 hover:bg-panneau",
  danger: "border border-corail/70 text-corail-texte hover:bg-corail/10",
};
export function Bouton({ ton = "contour", className, ...props }: ComponentProps<"button"> & { ton?: TonBouton }) {
  return <button type="button" className={cn(BOUTON, TONS_BOUTON[ton], className)} {...props} />;
}
export function LienBouton({ ton = "contour", className, ...props }: ComponentProps<typeof Link> & { ton?: TonBouton }) {
  return <Link className={cn(BOUTON, TONS_BOUTON[ton], "no-underline", className)} {...props} />;
}

export type TonEtiquette = "neutre" | "vif" | "alerte";
const TONS_ETIQUETTE: Record<TonEtiquette, string> = {
  neutre: "bg-eteint text-[#c9cdd3]",
  vif: "bg-citron/13 text-[#d9f57a]",
  alerte: "bg-corail/14 text-[#ff9a82]",
};
export function Etiquette({ ton = "neutre", children }: { ton?: TonEtiquette; children: ReactNode }) {
  return <span className={cn("inline-block whitespace-nowrap rounded px-2 py-[5px] text-xs leading-none font-medium", TONS_ETIQUETTE[ton])}>{children}</span>;
}

export type TonSegment = "vif" | "sourd" | "alerte";
const COULEUR_SEGMENT: Record<TonSegment, string> = { vif: "bg-citron", sourd: "bg-citron-sourd", alerte: "bg-corail" };

/**
 * Barre segmentée horizontale (motif signature) : `allumes` segments sur `total`.
 * Décorative : la valeur doit être écrite à côté (sinon passer `libelle` pour l'exposer en meter).
 */
export function Segments({ total, allumes, ton = "vif", libelle, className }: { total: number; allumes: number; ton?: TonSegment; libelle?: string; className?: string }) {
  const n = Math.max(0, Math.min(total, Math.round(allumes)));
  const meter = libelle ? { role: "meter", "aria-label": libelle, "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": n } : { "aria-hidden": true };
  return (
    <div className={cn("flex h-2.5 gap-0.5", className)} {...meter}>
      {Array.from({ length: total }, (_, k) => (
        <i key={k} className={cn("flex-1 rounded-[1px]", k < n ? cn(COULEUR_SEGMENT[ton], "segment-allume") : "bg-eteint")} style={k < n ? { animationDelay: `${k * 20}ms` } : undefined} />
      ))}
    </div>
  );
}

/** Colonne verticale de segments (graphique façon VU-mètre). */
export function ColonneSegments({ total, allumes, courant }: { total: number; allumes: number; courant?: boolean }) {
  const n = Math.max(0, Math.min(total, Math.round(allumes)));
  return (
    <div className="flex w-full flex-col-reverse gap-[3px]" aria-hidden="true">
      {Array.from({ length: total }, (_, k) => (
        <i key={k} className={cn("h-1.5 rounded-[1px]", k < n ? cn(courant ? "bg-citron" : "bg-citron-sourd", "segment-allume") : "bg-eteint")} style={k < n ? { animationDelay: `${k * 20}ms` } : undefined} />
      ))}
    </div>
  );
}

/** En-tête de page : titre, précision, actions. Une ligne, filet en dessous. */
export function EnTete({ titre, precision, children }: { titre: string; precision?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-filet px-6 py-4">
      <h1 className="font-titres text-[22px] leading-tight font-bold tracking-[-.3px]">{titre}</h1>
      {precision && <span className="text-sm text-texte-3">{precision}</span>}
      {children && <div className="ml-auto flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  );
}

/** Tuile de chiffre clé. Les tuiles partagent leurs filets (pas de cartes). */
export function Tuile({ libelle, valeur, detail, ecart, lien }: { libelle: string; valeur: ReactNode; detail?: ReactNode; ecart?: { texte: string; ton: TonEtiquette }; lien?: string }) {
  const corps = (
    <>
      <span className="flex min-h-[22px] items-center justify-between gap-2 text-[13.5px] text-texte-2">{libelle}{ecart && <Etiquette ton={ecart.ton}>{ecart.texte}</Etiquette>}</span>
      <span className="chiffres font-titres text-[32px] leading-[1.05] font-bold tracking-[-.6px]">{valeur}</span>
      {detail && <span className="text-[13px] text-texte-3">{detail}</span>}
    </>
  );
  const classe = "flex min-w-0 flex-col gap-1.5 px-[22px] py-4";
  return lien
    ? <Link to={lien} className={cn(classe, "no-underline transition-colors duration-[120ms] hover:bg-panneau")}>{corps}</Link>
    : <div className={classe}>{corps}</div>;
}

/** Zone de la grille : étiquette en petites capitales, lien éventuel à droite. */
export function Zone({ titre, lien, className, children, id }: { titre: string; lien?: { vers: string; texte: string }; className?: string; children: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className={cn("min-w-0 px-[22px] py-4", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-xs font-medium tracking-[1px] text-texte-2 uppercase">{titre}</h2>
        {lien && <Link to={lien.vers} className="text-[13px] text-texte-2 no-underline hover:text-texte">{lien.texte} →</Link>}
      </div>
      {children}
    </section>
  );
}

/** Classes des champs de l'admin (à passer aux Input, Select, Textarea de @crm/ui). */
export const CHAMP = "h-9 rounded-md border-filet bg-panneau px-3 py-0 text-sm text-texte placeholder:text-texte-3";
export const ZONE_TEXTE = "rounded-md border-filet bg-panneau px-3 py-2 text-sm text-texte placeholder:text-texte-3";

const ALERTE = /retard|vérifier|erreur|annul|perdu|refus|haute|à relire|en pause|inactif|dépass|réapprovisionner/i;
const VIF = /^(nouveau|payée|validé|envoyée?|client actif|livré|facturée|commandée|reçue$|en cours|faite|vérifié|publiée|actif|gagné|signé)/i;
/** Ton d'une étiquette selon la valeur affichée (statut, étape, urgence…). */
export function tonStatut(v: string): TonEtiquette {
  return ALERTE.test(v) ? "alerte" : VIF.test(v) ? "vif" : "neutre";
}
