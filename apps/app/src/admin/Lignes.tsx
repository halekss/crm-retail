// Éditeur de lignes (style Dolibarr) des fiches devis et factures. Le serveur recalcule les montants ; le client les recalcule pour l'affichage.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Input, Select, Textarea, toast } from "@crm/ui";
import { pb, messageErreur } from "../lib/pb";
import { Bouton, CHAMP, ZONE_TEXTE } from "./ui";

type Enr = Record<string, any>;
const TAUX = [0, 5.5, 10, 20];
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const nb = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const arrondi = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const montant = (l: Enr) => arrondi(Number(l.quantite) * Number(l.prix_unitaire_ht));

/** Pourquoi le parent est figé (le serveur refuse alors toute modification de ligne), ou null. */
function motifFige(parent: string, r: Enr): string | null {
  if (parent === "achats") return Number(r.montant_regle) > 0 ? "Cet achat a déjà des paiements : supprimez-les avant de changer ses lignes." : null;
  if (parent === "commandes_fournisseurs") return r.statut !== "Brouillon" ? "La commande est passée : ses articles ne se modifient plus." : null;
  if (parent === "devis") return r.statut_validation === "Validé" ? "Le devis est validé : ses lignes ne peuvent plus être modifiées." : null;
  return r.statut !== "Brouillon" || r.numero_facture > 0 ? "La facture est envoyée ou numérotée : ses lignes ne peuvent plus être modifiées." : null;
}

/** Hauteur de la zone de texte ajustée à son contenu (retours à la ligne compris). */
const ajuster = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight + 2}px`;
};

function LigneEditable({ l, i, n, agir, deplacer }: { l: Enr; i: number; n: number; agir: (f: () => Promise<unknown>) => Promise<void>; deplacer: (k: number) => void }) {
  const maj = (champ: string, brut: string, ancien: unknown) => {
    const v = champ === "designation" ? brut : Number(brut.replace(",", "."));
    if (v === ancien || (typeof v === "number" && Number.isNaN(v))) return;
    return agir(() => pb.collection("lignes").update(l.id, { [champ]: v }));
  };
  const nom = `ligne ${i + 1}`;
  const num = "chiffres h-9 w-full text-right";
  return (
    <tr className="border-t border-filet align-top">
      <td className="min-w-[260px] p-1.5"><Textarea aria-label={`Désignation, ${nom}`} rows={1} ref={ajuster} onInput={(e) => ajuster(e.currentTarget)} defaultValue={l.designation} onBlur={(e) => maj("designation", e.target.value, l.designation)} className={`${ZONE_TEXTE} min-h-9 resize-y`} /></td>
      <td className="w-20 p-1.5"><Input aria-label={`Quantité, ${nom}`} inputMode="decimal" defaultValue={l.quantite} onBlur={(e) => maj("quantite", e.target.value, l.quantite)} className={`${CHAMP} ${num}`} /></td>
      <td className="w-28 p-1.5"><Input aria-label={`Prix unitaire HT en euros, ${nom}`} inputMode="decimal" defaultValue={l.prix_unitaire_ht} onBlur={(e) => maj("prix_unitaire_ht", e.target.value, l.prix_unitaire_ht)} className={`${CHAMP} ${num}`} /></td>
      <td className="w-24 p-1.5">
        <Select aria-label={`TVA, ${nom}`} defaultValue={String(l.taux_tva)} onChange={(e) => maj("taux_tva", e.target.value, l.taux_tva)} className={CHAMP}>
          {(TAUX.includes(Number(l.taux_tva)) ? TAUX : [...TAUX, Number(l.taux_tva)]).map((t) => <option key={t} value={t}>{nb.format(t)} %</option>)}
        </Select>
      </td>
      <td className="chiffres w-32 whitespace-nowrap p-1.5 pt-3 text-right text-sm">{eur.format(montant(l))}</td>
      <td className="w-[116px] p-1.5">
        <div className="flex gap-1">
          <Bouton className="w-9 px-0" aria-label={`Monter la ${nom}`} disabled={i === 0} onClick={() => deplacer(-1)}><ArrowUp aria-hidden="true" /></Bouton>
          <Bouton className="w-9 px-0" aria-label={`Descendre la ${nom}`} disabled={i === n - 1} onClick={() => deplacer(1)}><ArrowDown aria-hidden="true" /></Bouton>
          <Bouton ton="danger" className="w-9 px-0" aria-label={`Supprimer la ${nom}`} onClick={() => confirm(`Supprimer la ${nom} ?`) && agir(() => pb.collection("lignes").delete(l.id))}><Trash2 aria-hidden="true" /></Bouton>
        </div>
      </td>
    </tr>
  );
}

export function EditeurLignes({ parent, r, recharger }: { parent: "devis" | "factures" | "achats" | "commandes_fournisseurs"; r: Enr; recharger: () => void }) {
  const qc = useQueryClient();
  const champParent = { devis: "id_devis", factures: "id_facture", achats: "id_achat", commandes_fournisseurs: "id_commande" }[parent];
  const cle = ["lignes", parent, r.id];
  const q = useQuery({ queryKey: cle, queryFn: () => pb.collection("lignes").getFullList({ filter: `${champParent} = "${r.id}"`, sort: "ordre,created" }) });
  const emetteur = useQuery({ queryKey: ["emetteur"], staleTime: 60_000, queryFn: () => pb.collection("emetteur").getFullList({ perPage: 1 }) });
  const tvaDefaut = Number(emetteur.data?.[0]?.taux_tva) || 0;
  const prestations = useQuery({ queryKey: ["prestations", "catalogue"], staleTime: 60_000, queryFn: () => pb.collection("prestations").getFullList({ sort: "nom" }) });
  const [choix, setChoix] = useState("");
  const achat = parent === "achats" || parent === "commandes_fournisseurs";
  const prix = (p: Enr) => Number((achat && p.prix_achat) || p.prix_base) || 0; // achat : prix d'achat, à défaut prix de vente
  const lignes = q.data ?? [];
  const fige = motifFige(parent, r);

  const agir = async (f: () => Promise<unknown>) => {
    try { await f(); await qc.invalidateQueries({ queryKey: ["lignes"] }); await qc.invalidateQueries({ queryKey: [parent] }); recharger(); }
    catch (e) { toast.error(messageErreur(e)); await qc.invalidateQueries({ queryKey: ["lignes"] }); }
  };
  const ordreSuivant = () => Math.max(0, ...lignes.map((l) => Number(l.ordre) || 0)) + 1;
  const ajouter = (champs: Enr) => agir(() => pb.collection("lignes").create({ [champParent]: r.id, ordre: ordreSuivant(), ...champs }));
  const deplacer = (i: number, k: number) => {
    const a = lignes[i], b = lignes[i + k];
    // Ordres égaux (anciennes données) : on renumérote par position pour que l'échange ait un effet.
    const [oa, ob] = Number(a.ordre) === Number(b.ordre) ? [i + k + 1, i + 1] : [Number(b.ordre), Number(a.ordre)];
    return agir(async () => { await pb.collection("lignes").update(a.id, { ordre: oa }); await pb.collection("lignes").update(b.id, { ordre: ob }); });
  };

  // Totaux : même règle que le serveur (TVA par taux, sur la base HT du taux).
  const parTaux = new Map<number, number>();
  for (const l of lignes) parTaux.set(Number(l.taux_tva), arrondi((parTaux.get(Number(l.taux_tva)) ?? 0) + montant(l)));
  const totalHt = arrondi([...parTaux.values()].reduce((s, v) => s + v, 0));
  const tvas = [...parTaux].filter(([t]) => t > 0).sort((a, b) => a[0] - b[0]).map(([t, base]) => ({ t, base, tva: arrondi((base * t) / 100) }));
  const totalTtc = arrondi(totalHt + tvas.reduce((s, x) => s + x.tva, 0));

  const boutons = !fige && (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
        <Select aria-label="Prestation du catalogue" value={choix} onChange={(e) => setChoix(e.target.value)} className={`${CHAMP} w-full sm:w-72`}>
          <option value="">Choisir une prestation…</option>
          {(prestations.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.reference ? `${p.reference} · ` : ""}{p.nom} · {eur.format(prix(p))}</option>)}
        </Select>
        <Bouton disabled={!choix} onClick={async () => {
          const p = (prestations.data ?? []).find((x) => x.id === choix);
          if (!p) return;
          await ajouter({ designation: p.nom, quantite: 1, prix_unitaire_ht: prix(p), taux_tva: tvaDefaut, id_prestation: p.id });
          setChoix("");
        }}><Plus aria-hidden="true" /> Ajouter depuis le catalogue</Bouton>
      </div>
      <Bouton onClick={() => ajouter({ designation: "Nouvelle ligne", quantite: 1, prix_unitaire_ht: 0, taux_tva: tvaDefaut })}><Plus aria-hidden="true" /> Ligne libre</Bouton>
    </div>
  );

  if (fige && q.isSuccess && lignes.length === 0) return null; // document figé sans ligne : rien à montrer
  return (
    <section aria-labelledby="titre-lignes" className="rounded-md border border-filet px-4 py-3.5">
      <h2 id="titre-lignes" className="text-xs font-medium tracking-[1px] text-texte-2 uppercase">Lignes</h2>
      {fige && <p className="mt-2 text-sm text-texte-3">{fige}</p>}
      {q.isPending ? <p className="mt-2 text-sm text-texte-3">Chargement…</p> : lignes.length === 0 ? (
        <>
          <p className="mt-2 text-sm text-texte-3">Aucune ligne : le {parent === "devis" ? "devis" : "document"} garde son montant saisi à la main.</p>
          {boutons}
        </>
      ) : (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-[13px] font-medium text-texte-2">
                  <th scope="col" className="p-1.5">Désignation</th>
                  <th scope="col" className="p-1.5 text-right">Qté</th>
                  <th scope="col" className="p-1.5 text-right">PU HT (€)</th>
                  <th scope="col" className="p-1.5">TVA</th>
                  <th scope="col" className="p-1.5 text-right">Montant HT</th>
                  <th scope="col" className="p-1.5">{fige ? null : <span className="sr-only">Actions</span>}</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => fige ? (
                  <tr key={l.id} className="border-t border-filet align-top">
                    <td className="whitespace-pre-line p-1.5">{l.designation}</td>
                    <td className="chiffres p-1.5 text-right">{nb.format(l.quantite)}</td>
                    <td className="chiffres p-1.5 text-right">{eur.format(l.prix_unitaire_ht)}</td>
                    <td className="chiffres p-1.5">{nb.format(l.taux_tva)} %</td>
                    <td className="chiffres whitespace-nowrap p-1.5 text-right">{eur.format(montant(l))}</td>
                    <td />
                  </tr>
                ) : (
                  <LigneEditable key={`${l.id}-${l.updated}`} l={l} i={i} n={lignes.length} agir={agir} deplacer={(k) => deplacer(i, k)} />
                ))}
              </tbody>
            </table>
          </div>
          {boutons}
          <dl className="ml-auto mt-4 flex w-full max-w-xs flex-col gap-1.5 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-texte-2">Total HT</dt><dd className="chiffres">{eur.format(totalHt)}</dd></div>
            {tvas.length === 0
              ? <div className="flex justify-between gap-4"><dt className="text-xs text-texte-3">TVA non applicable, art. 293 B du CGI</dt><dd className="chiffres text-texte-3">{eur.format(0)}</dd></div>
              : tvas.map((x) => <div key={x.t} className="flex justify-between gap-4"><dt className="text-texte-2">TVA {nb.format(x.t)} % sur {eur.format(x.base)}</dt><dd className="chiffres">{eur.format(x.tva)}</dd></div>)}
            <div className="flex justify-between gap-4 rounded-md bg-citron px-3 py-2 font-medium text-sur-citron"><dt>Total TTC</dt><dd className="chiffres">{eur.format(totalTtc)}</dd></div>
          </dl>
        </>
      )}
    </section>
  );
}
