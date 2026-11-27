import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Select, cn, formatDateCourte, formatEuros } from "@crm/ui";
import { pb, messageErreur } from "../../lib/pb";
import { Bouton, CHAMP, EnTete, Zone } from "../../admin/ui";
import { construireCsv, telechargerCsv } from "./registres-csv";
import { useTitre } from "../../lib/marque";

type Rec = Record<string, any>;
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const TH = "px-2.5 py-2 font-medium";
const TD = "px-2.5 whitespace-nowrap";
const anneeCourante = new Date().getFullYear();

const client = (f: Rec) => f?.expand?.id_client?.nom_entreprise || [f?.expand?.id_contact?.prenom, f?.expand?.id_contact?.nom].filter(Boolean).join(" ");
const nature = (f: Rec) => f?.expand?.id_prestation?.nom || f?.type || "";
const somme = (l: Rec[], champ: string) => l.reduce((t, x) => t + (Number(x[champ]) || 0), 0);

export function Registres() {
  useTitre("Registres · Admin");
  const [annee, setAnnee] = useState(anneeCourante);
  const [onglet, setOnglet] = useState<"recettes" | "achats">("recettes");

  const q = useQuery({
    queryKey: ["registres", annee],
    queryFn: async () => {
      const periode = (champ: string) => `${champ} >= "${annee}-01-01" && ${champ} < "${annee + 1}-01-01"`;
      const [paiements, achats] = await Promise.all([
        pb.collection("paiements").getFullList<Rec>({ filter: periode("date"), sort: "date", expand: "id_facture,id_facture.id_client,id_facture.id_contact,id_facture.id_prestation" }),
        pb.collection("achats").getFullList<Rec>({ filter: periode("date_achat"), sort: "date_achat", expand: "id_fournisseur,id_categorie" }),
      ]);
      return { paiements, achats };
    },
  });
  const paiements = q.data?.paiements ?? [];
  const achats = q.data?.achats ?? [];
  const parMois = useMemo(() => MOIS.map((_, i) => somme(paiements.filter((p) => Number(String(p.date).slice(5, 7)) === i + 1), "montant")), [paiements]);

  function exporter() {
    if (onglet === "recettes") {
      telechargerCsv(`livre-recettes-${annee}.csv`, construireCsv(["Date d’encaissement", "Facture", "Client", "Nature", "Mode", "Montant"],
        paiements.map((p) => [p.date, p.expand?.id_facture?.reference ?? "", client(p.expand?.id_facture), nature(p.expand?.id_facture), p.mode, Number(p.montant) || 0])));
    } else {
      telechargerCsv(`registre-achats-${annee}.csv`, construireCsv(["Date", "Référence", "Fournisseur", "Nature", "Catégorie", "HT", "TVA", "TTC", "Statut", "Justificatif"],
        achats.map((a) => [a.date_achat, a.reference ?? "", a.expand?.id_fournisseur?.nom ?? "", a.description, a.expand?.id_categorie?.nom ?? "", Number(a.montant_ht) || 0, Number(a.montant_tva) || 0, Number(a.montant_ttc) || 0, a.statut ?? "", a.justificatif ? "Oui" : "Non"])));
    }
  }

  const annees = Array.from({ length: 6 }, (_, i) => anneeCourante - i);
  if (!annees.includes(annee)) annees.push(annee);
  const vide = onglet === "recettes" ? paiements.length === 0 : achats.length === 0;

  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre="Registres" precision={`Année ${annee}`}>
        <Bouton onClick={exporter} disabled={!q.data || vide}><Download aria-hidden="true" /> Exporter en CSV</Bouton>
      </EnTete>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-3 border-b border-filet px-6 py-3 max-sm:px-4">
        <label className="flex flex-col gap-1 text-xs text-texte-3">Année
          <Select id="reg-annee" value={annee} onChange={(e) => setAnnee(Number(e.target.value))} className={CHAMP}>{annees.sort((a, b) => b - a).map((a) => <option key={a} value={a}>{a}</option>)}</Select>
        </label>
        <div role="tablist" aria-label="Registre affiché" className="flex gap-1.5">
          {([["recettes", "Livre des recettes"], ["achats", "Registre des achats"]] as const).map(([cle, libelle]) => (
            <button key={cle} type="button" role="tab" aria-selected={onglet === cle} onClick={() => setOnglet(cle)}
              className={cn("h-9 cursor-pointer rounded-md px-3.5 text-sm transition-colors duration-[120ms]", onglet === cle ? "bg-citron font-medium text-sur-citron" : "border border-contour text-texte-2 hover:bg-panneau hover:text-texte")}>{libelle}</button>
          ))}
        </div>
      </div>

      {q.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          Les registres n’ont pas pu être chargés : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}
      {q.isPending && <p role="status" className="px-6 py-4 text-texte-3">Chargement…</p>}

      {q.data && onglet === "recettes" && <>
        <Zone id="reg-recettes" titre={`Livre des recettes ${annee}`} className="border-b border-filet">
          {paiements.length === 0 ? <p className="mt-3 text-texte-2">Aucun encaissement en {annee}</p> : (
            <div className="mt-2 overflow-x-auto"><table className="w-full border-collapse text-sm">
              <thead><tr className="text-left text-xs text-texte-3"><th scope="col" className={TH}>Date d’encaissement</th><th scope="col" className={TH}>Facture</th><th scope="col" className={TH}>Client</th><th scope="col" className={TH}>Nature</th><th scope="col" className={TH}>Mode</th><th scope="col" className={cn(TH, "text-right")}>Montant</th></tr></thead>
              <tbody>{paiements.map((p) => { const f = p.expand?.id_facture; return (
                <tr key={p.id} className="group border-t border-filet-faible hover:bg-panneau">
                  <td className={cn(TD, "h-11 text-texte-2")}>{formatDateCourte(p.date)}</td>
                  <td className={TD}>{f ? <Link to={`/admin/factures/${f.id}`} className="text-texte no-underline underline-offset-4 group-hover:underline">{f.reference || "Sans référence"}</Link> : "—"}</td>
                  <td className={TD}>{client(f)}</td><td className={cn(TD, "text-texte-2")}>{nature(f)}</td><td className={cn(TD, "text-texte-2")}>{p.mode}</td>
                  <td className={cn(TD, "chiffres text-right")}>{formatEuros(p.montant)}</td>
                </tr>); })}</tbody>
              <tfoot><tr className="border-t border-filet font-medium"><th scope="row" colSpan={5} className="h-11 px-2.5 text-left">Total {annee}</th><td className={cn(TD, "chiffres text-right")}>{formatEuros(somme(paiements, "montant"))}</td></tr></tfoot>
            </table></div>)}
        </Zone>
        <Zone id="reg-mois" titre={`Total par mois en ${annee}`} className="flex-1">
          <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-filet bg-filet sm:grid-cols-6 xl:grid-cols-12">
            {MOIS.map((m, i) => (
              <div key={m} className="flex flex-col gap-1 bg-fond px-3 py-2.5">
                <dt className="text-xs text-texte-3">{m}</dt>
                <dd className={cn("chiffres text-sm", parMois[i] ? "text-texte" : "text-texte-3")}>{formatEuros(parMois[i])}</dd>
              </div>
            ))}
          </dl>
        </Zone>
      </>}

      {q.data && onglet === "achats" && (
        <Zone id="reg-achats" titre={`Registre des achats ${annee}`} className="flex-1">
          {achats.length === 0 ? <p className="mt-3 text-texte-2">Aucun achat en {annee}</p> : (
            <div className="mt-2 overflow-x-auto"><table className="w-full border-collapse text-sm">
              <thead><tr className="text-left text-xs text-texte-3"><th scope="col" className={TH}>Date</th><th scope="col" className={TH}>Référence</th><th scope="col" className={TH}>Fournisseur</th><th scope="col" className={TH}>Nature</th><th scope="col" className={TH}>Catégorie</th><th scope="col" className={cn(TH, "text-right")}>HT</th><th scope="col" className={cn(TH, "text-right")}>TVA</th><th scope="col" className={cn(TH, "text-right")}>TTC</th><th scope="col" className={TH}>Statut</th><th scope="col" className={TH}>Justificatif</th></tr></thead>
              <tbody>{achats.map((a) => (
                <tr key={a.id} className="border-t border-filet-faible hover:bg-panneau">
                  <td className={cn(TD, "h-11 text-texte-2")}>{formatDateCourte(a.date_achat)}</td><td className={TD}>{a.reference ?? ""}</td><td className={TD}>{a.expand?.id_fournisseur?.nom ?? ""}</td>
                  <td className="min-w-[200px] px-2.5 py-2">{a.description}</td><td className={cn(TD, "text-texte-2")}>{a.expand?.id_categorie?.nom ?? ""}</td>
                  <td className={cn(TD, "chiffres text-right")}>{formatEuros(a.montant_ht)}</td><td className={cn(TD, "chiffres text-right")}>{formatEuros(a.montant_tva)}</td><td className={cn(TD, "chiffres text-right")}>{formatEuros(a.montant_ttc)}</td>
                  <td className={TD}>{a.statut ?? ""}</td><td className={cn(TD, "text-texte-2")}>{a.justificatif ? "Oui" : "Non"}</td>
                </tr>))}</tbody>
              <tfoot><tr className="border-t border-filet font-medium"><th scope="row" colSpan={5} className="h-11 px-2.5 text-left">Total {annee}</th>
                {["montant_ht", "montant_tva", "montant_ttc"].map((c) => <td key={c} className={cn(TD, "chiffres text-right")}>{formatEuros(somme(achats, c))}</td>)}<td /><td /></tr></tfoot>
            </table></div>)}
        </Zone>
      )}
    </div>
  );
}
