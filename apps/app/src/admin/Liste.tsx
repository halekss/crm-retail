import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Plus, Search } from "lucide-react";
import { Input, Select, cn, formatDateCourte, formatEuros, toast } from "@crm/ui";
import { pb, messageErreur } from "../lib/pb";
import type { Colonne, Definition } from "./definitions";
import { Bouton, CHAMP, EnTete, Etiquette, LienBouton, tonStatut } from "./ui";
import { useTitre } from "../lib/marque";

/** Valeur d'une colonne : « a.b » suit les champs, « x+y » les colle, « x|y » prend le premier rempli. */
/** Valeur affichée d'une colonne : calculée si la définition le prévoit. */
const valCol = (r: Record<string, any>, c: Colonne) => (c.calcul ? c.calcul(r) : valeur(r, c.cle));

export function valeur(r: Record<string, unknown>, cle: string): unknown {
  if (cle.includes("|")) { for (const c of cle.split("|")) { const v = valeur(r, c); if (v !== "" && v != null) return v; } return ""; }
  if (cle.includes("+")) return cle.split("+").map((c) => valeur(r, c)).filter(Boolean).join(" ");
  return cle.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), r) ?? "";
}

export function texteCellule(v: unknown, type?: Colonne["type"]): string {
  if (type === "date") return formatDateCourte(String(v || ""));
  if (type === "euros") return v === "" || v == null ? "" : formatEuros(Number(v));
  if (type === "case") return v ? "Oui" : "Non";
  if (Array.isArray(v)) return v.join(", ");
  return String(v ?? "");
}

const echapperFiltre = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

export function exporterCsv(nom: string, colonnes: Colonne[], lignes: Record<string, unknown>[]) {
  const cel = (s: string) => {
    const t = /^[=+\-@\t\r]/.test(s.trimStart()) ? `'${s}` : s; // pas de formule exécutée par le tableur (même après des espaces)
    return `"${t.replace(/"/g, '""')}"`;
  };
  const csv = [colonnes.map((c) => cel(c.label)).join(";"), ...lignes.map((l) => colonnes.map((c) => cel(texteCellule(valeur(l, c.cle), c.type))).join(";"))].join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${nom}-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export function Liste({ def, slug, actions }: { def: Definition; slug: string; actions?: (r: Record<string, unknown>) => React.ReactNode }) {
  const [params, setParams] = useSearchParams();
  const [saisie, setSaisie] = useState(params.get("q") ?? "");
  const page = Number(params.get("page") ?? "1");
  const filtres = Object.fromEntries((def.filtres ?? []).map((f) => [f.champ, params.get(f.champ) ?? f.defaut ?? ""]));
  const q = params.get("q") ?? "";
  useTitre(`${def.titre} · Admin`);

  const filtre = useMemo(() => {
    const parts = def.filtreBase ? [`(${def.filtreBase})`] : [];
    for (const [champ, v] of Object.entries(filtres)) if (v) parts.push(`${champ} = "${echapperFiltre(v)}"`);
    if (q) parts.push(`(${def.recherche.map((c) => `${c} ~ "${echapperFiltre(q)}"`).join(" || ")})`);
    return parts.join(" && ");
  }, [def, JSON.stringify(filtres), q]);

  const res = useQuery({
    queryKey: [def.collection, slug, filtre, page],
    queryFn: () => pb.collection(def.collection).getList(page, 50, { filter: filtre, sort: def.tri, expand: def.expand }),
  });

  const changer = (cle: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(cle, v); else p.delete(cle); p.delete("page"); setParams(p, { replace: true }); };
  const filtreActif = Boolean(q) || Object.entries(filtres).some(([c, v]) => v && v !== (def.filtres ?? []).find((f) => f.champ === c)?.defaut);

  async function exporter() {
    try { exporterCsv(slug, def.colonnes, await pb.collection(def.collection).getFullList({ filter: filtre, sort: def.tri, expand: def.expand })); }
    catch (e) { toast.error(messageErreur(e)); }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre={def.titre} precision={res.isSuccess ? `${res.data.totalItems} résultat${res.data.totalItems > 1 ? "s" : ""}` : undefined}>
        <Bouton onClick={exporter}><Download aria-hidden="true" /> Exporter</Bouton>
        {def.creation && <LienBouton ton="plein" to={`/admin/${slug}/nouveau`}><Plus aria-hidden="true" /> Nouveau</LienBouton>}
      </EnTete>
      {def.intro && <p className="border-b border-filet px-6 py-3 text-[13.5px] text-texte-2">{def.intro}</p>}

      <form role="search" className="flex flex-wrap items-center gap-2.5 border-b border-filet px-6 py-3" onSubmit={(e) => { e.preventDefault(); changer("q", saisie.trim()); }}>
        <div className="relative min-w-[220px] flex-1">
          <label htmlFor="recherche" className="sr-only">Rechercher</label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texte-3" aria-hidden="true" />
          <Input id="recherche" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="Rechercher…" className={cn(CHAMP, "pl-9")} />
        </div>
        {(def.filtres ?? []).map((f) => (
          <label key={f.champ} htmlFor={`f-${f.champ}`} className="flex h-9 items-center overflow-hidden rounded-md border border-filet text-sm">
            <span className="px-3 text-texte-3">{f.label}</span>
            <Select id={`f-${f.champ}`} value={filtres[f.champ]} onChange={(e) => changer(f.champ, e.target.value)} className="h-9 w-auto rounded-none border-0 border-l border-filet bg-panneau py-0 pr-8 pl-3 text-sm text-texte">
              <option value="">Tous</option>
              {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </label>
        ))}
        <Bouton type="submit">Rechercher</Bouton>
        {filtreActif && <button type="button" onClick={() => { setSaisie(""); setParams(new URLSearchParams(), { replace: true }); }} className="text-[13px] text-texte-2 underline-offset-4 hover:text-texte hover:underline">Effacer les filtres</button>}
      </form>

      {res.isPending && <p role="status" className="px-6 py-4 text-texte-3">Chargement…</p>}
      {res.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          La liste n’a pas pu être chargée : {messageErreur(res.error)}
          <button type="button" onClick={() => res.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}
      {res.isSuccess && res.data.items.length === 0 && (
        <div className="flex flex-col items-start gap-3 px-6 py-8">
          <p className="text-texte-2">{filtreActif ? "Aucun résultat avec ces filtres." : `Aucune fiche dans « ${def.titre} » pour l’instant.`}</p>
          {!filtreActif && def.creation && <LienBouton ton="plein" to={`/admin/${slug}/nouveau`}><Plus aria-hidden="true" /> Créer la première</LienBouton>}
        </div>
      )}
      {res.isSuccess && res.data.items.length > 0 && (
        <ul className="flex flex-col px-4 sm:hidden">
          {res.data.items.map((r) => {
            const [c0, c1, ...autres] = def.colonnes;
            const titre = texteCellule(valCol(r, c0), c0.type) || def.titreFiche?.(r) || "Sans titre";
            const sous = c1 ? texteCellule(valCol(r, c1), c1.type) : "";
            const badges = autres.filter((c) => c.type === "badge").map((c) => texteCellule(valCol(r, c), c.type)).filter(Boolean);
            const details = autres.filter((c) => c.type !== "badge" && c.type !== "extrait").map((c) => texteCellule(valCol(r, c), c.type)).filter(Boolean);
            return (
              <li key={r.id} className="border-b border-filet-faible py-3">
                <Link to={`/admin/${slug}/${r.id}`} className="flex flex-col gap-1 no-underline">
                  <span className="flex items-baseline justify-between gap-3"><span className="font-medium text-texte">{titre}</span>{sous && <span className="truncate text-[13px] text-texte-2">{sous}</span>}</span>
                  {badges.length > 0 && <span className="flex flex-wrap gap-1.5">{badges.map((b, i) => <Etiquette key={i} ton={tonStatut(b)}>{b}</Etiquette>)}</span>}
                  {details.length > 0 && <span className="chiffres text-[13px] text-texte-3">{details.join(" · ")}</span>}
                </Link>
                {actions && <div className="mt-2">{actions(r)}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {res.isSuccess && res.data.items.length > 0 && (
        <div className="flex-1 overflow-x-auto px-6 pt-1 max-sm:hidden">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{def.titre}</caption>
            <thead><tr className="text-left text-xs text-texte-3">
              {def.colonnes.map((c) => <th key={c.cle} scope="col" className={cn("px-2.5 py-2.5 font-medium whitespace-nowrap", c.type === "euros" && "text-right")}>{c.label}</th>)}
              <th scope="col" className="px-2.5"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              {res.data.items.map((r) => (
                <tr key={r.id} className="border-t border-filet-faible transition-colors duration-[120ms] hover:bg-panneau">
                  {def.colonnes.map((c, i) => {
                    const t = texteCellule(valCol(r, c), c.type);
                    const contenu = c.type === "badge" ? (t ? <Etiquette ton={tonStatut(t)}>{t}</Etiquette> : <span className="text-texte-3">—</span>)
                      : c.type === "extrait" ? <span className="line-clamp-2 max-w-[40ch] text-texte-2">{t}</span> : t;
                    return (
                      <td key={c.cle} className={cn("h-11 px-2.5", c.type === "euros" && "chiffres text-right whitespace-nowrap", c.type === "date" && "chiffres whitespace-nowrap text-texte-2", i > 1 && c.type !== "badge" && c.type !== "euros" && c.type !== "date" && "text-texte-2")}>
                        {i === 0 || i === 1
                          ? <Link to={`/admin/${slug}/${r.id}`} className="text-texte no-underline underline-offset-4 hover:underline">{contenu || (i === 0 ? def.titreFiche?.(r) || "Sans titre" : <span className="text-texte-3">—</span>)}</Link>
                          : contenu}
                      </td>
                    );
                  })}
                  <td className="px-2.5 text-right whitespace-nowrap">{actions?.(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {res.isSuccess && res.data.totalPages > 1 && (
        <nav aria-label="Pages" className="mt-auto flex items-center justify-between gap-3 border-t border-filet px-6 py-3 text-[13px] text-texte-2">
          <span className="chiffres">Page {page} sur {res.data.totalPages} · {res.data.totalItems} fiches</span>
          <span className="flex gap-2">
            <Bouton disabled={page <= 1} onClick={() => changer("page", String(page - 1))}><ChevronLeft aria-hidden="true" /> Précédente</Bouton>
            <Bouton disabled={page >= res.data.totalPages} onClick={() => changer("page", String(page + 1))}>Suivante <ChevronRight aria-hidden="true" /></Bouton>
          </span>
        </nav>
      )}
    </div>
  );
}
