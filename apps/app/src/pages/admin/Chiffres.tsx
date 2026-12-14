import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Input, Select, cn, formatDateCourte, formatEuros, toast } from "@crm/ui";
import { pb, messageErreur } from "../../lib/pb";
import { exporterCsv } from "../../admin/Liste";
import { Bouton, CHAMP, ColonneSegments, EnTete, Segments, Tuile, Zone, eurosRonds } from "../../admin/ui";
import { cotisation, depenses, depensesParCategorie, caEncaisse, htEncaisse, recettes, resultat, serieMensuelle, seuilMicro, seuilTva, type Achat, type Paiement } from "../../lib/chiffres";
import { useTitre } from "../../lib/marque";

type Rec = Record<string, any>;
const ACTIVITE_DEFAUT = "Prestations de services";
const CLE_ACTIVITE = "crm-chiffres-activite";
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const SOURCE_TVA = "https://www.service-public.gouv.fr/particuliers/vosdroits/F21746";
const SOURCE_MICRO = "https://www.service-public.gouv.fr/particuliers/vosdroits/F32353";

const TEXTE_ALERTE: Record<string, string> = {
  aucune: "Aucune alerte : vous êtes sous 80 % du seuil.",
  approche: "Attention : vous approchez du seuil (au moins 80 %).",
  depasse: "Seuil dépassé.",
  tolerance_depassee: "Seuil et marge de tolérance dépassés.",
};

function Jauge({ titre, ca, seuil, pourcent, niveau, source, complement, id, className }: { titre: string; ca: number; seuil: number; pourcent: number; niveau: string; source: string; complement?: string; id: string; className?: string }) {
  const alerte = niveau !== "aucune";
  return (
    <Zone id={id} titre={titre} className={className}>
      <p className="chiffres mt-2.5 font-titres text-[30px] leading-[1.1] font-bold tracking-[-.5px]">{Math.round(pourcent)} %</p>
      <p className="mb-3.5 text-[13px] text-texte-3">{formatEuros(ca)} encaissés sur {formatEuros(seuil)}{complement ? ` · ${complement}` : ""}</p>
      <Segments total={40} allumes={(Math.min(100, pourcent) / 100) * 40} ton={alerte ? "alerte" : "vif"} libelle={`${titre} : ${Math.round(pourcent)} % du seuil`} />
      <p className={cn("mt-3 text-sm font-medium", alerte ? "text-corail-texte" : "text-texte")}>{TEXTE_ALERTE[niveau]}</p>
      <a href={source} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[13px] text-texte-2 no-underline hover:text-texte">Source : service-public.gouv.fr →</a>
    </Zone>
  );
}

const TH = "px-2.5 py-2 font-medium";
const HAUTEUR_COLONNE = 16;

/** CA encaissé en colonnes segmentées ; les dépenses sont dans le tableau juste en dessous (lisible sans survol). */
function Graphique12Mois({ serie, annee, moisCourant }: { serie: { mois: string; ca: number; depensesTtc: number }[]; annee: number; moisCourant: number }) {
  const max = Math.max(1, ...serie.map((m) => m.ca));
  return (
    <div>
      <div className="mt-3.5 flex items-end gap-1.5 sm:gap-2" role="img" aria-label={`Chiffre d’affaires encaissé HT par mois en ${annee} ; valeurs détaillées dans le tableau`}>
        {serie.map((m, i) => (
          <div key={m.mois} className="flex min-w-0 flex-1 flex-col items-center gap-1.5" title={`${MOIS[i]} : ${eurosRonds(m.ca)}`}>
            <ColonneSegments total={HAUTEUR_COLONNE} allumes={(m.ca / max) * HAUTEUR_COLONNE} courant={i === moisCourant} />
            <span className={cn("text-[11px] sm:text-[11.5px]", i === moisCourant ? "text-texte" : "text-texte-3")}>{MOIS[i]}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Valeurs mensuelles {annee}</caption>
          <thead><tr className="text-left text-xs text-texte-3"><th scope="col" className={TH}>Mois</th><th scope="col" className={cn(TH, "text-right")}>CA encaissé HT</th><th scope="col" className={cn(TH, "text-right")}>Dépenses TTC</th></tr></thead>
          <tbody>{serie.map((m, i) => (
            <tr key={m.mois} className="border-t border-filet-faible hover:bg-panneau">
              <th scope="row" className="h-11 px-2.5 text-left font-normal text-texte-2">{MOIS[i]}</th>
              <td className="chiffres px-2.5 text-right">{formatEuros(m.ca)}</td><td className="chiffres px-2.5 text-right">{formatEuros(m.depensesTtc)}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}

/** Part HT encaissée d'un paiement chargé avec sa facture. */
const ht = (r: Rec) => htEncaisse(r as unknown as Paiement);

export function Chiffres() {
  useTitre("Chiffres · Admin");
  const [mois, setMois] = useState(() => new Date().toISOString().slice(0, 7));
  const [activite, setActivite] = useState(() => localStorage.getItem(CLE_ACTIVITE) || ACTIVITE_DEFAUT);
  const [impot, setImpot] = useState("0");
  const annee = Number(mois.slice(0, 4)) || new Date().getFullYear();

  const q = useQuery({
    queryKey: ["chiffres"],
    queryFn: async () => {
      const [paiements, achats, categories, taux] = await Promise.all([
        pb.collection("paiements").getFullList<Rec>({ filter: 'id_facture != ""', expand: "id_facture,id_facture.id_client", sort: "date" }),
        pb.collection("achats").getFullList<Rec>({ expand: "id_fournisseur", sort: "-date_achat" }),
        pb.collection("categories").getFullList<Rec>(),
        pb.collection("taux_urssaf").getFullList<Rec>({ sort: "activite" }),
      ]);
      return { paiements, achats, categories, taux };
    },
  });
  const d = q.data;
  const activites: string[] = d?.taux.length ? d.taux.map((t) => t.activite) : [ACTIVITE_DEFAUT];
  const tauxUrssaf = Number(d?.taux.find((t) => t.activite === activite)?.taux ?? 0);
  const tauxImpot = Math.max(0, Number(impot.replace(",", ".")) || 0);

  const c = useMemo(() => {
    if (!d) return null;
    const f = d.paiements as unknown as (Paiement & Rec)[];
    const a = d.achats as unknown as (Achat & Rec)[];
    const noms = Object.fromEntries(d.categories.map((x) => [x.id, x.nom]));
    const caAnnee = caEncaisse(f, String(annee));
    return {
      mois: resultat(f, a, mois), recettes: recettes(f, mois), achatsMois: a.filter((x) => x.date_achat?.startsWith(mois)),
      tva: seuilTva(caAnnee, activite), micro: seuilMicro(caAnnee, activite),
      serie: serieMensuelle(f, a, annee), categories: depensesParCategorie(a, annee, noms),
    };
  }, [d, mois, annee, activite]);

  function choisirActivite(v: string) { setActivite(v); localStorage.setItem(CLE_ACTIVITE, v); }

  function exporter() {
    if (!c) return;
    const lignes: Rec[] = [
      ...c.recettes.map((r: Rec) => ({ type: "Recette", date: r.date, ref: r.expand?.id_facture?.reference, tiers: r.expand?.id_facture?.expand?.id_client?.nom_entreprise ?? "", ht: ht(r), tva: r.montant - ht(r), ttc: r.montant })),
      ...c.achatsMois.map((x: Rec) => ({ type: "Achat", date: x.date_achat, ref: x.description, tiers: x.expand?.id_fournisseur?.nom ?? "", ht: x.montant_ht, tva: x.montant_tva, ttc: x.montant_ttc })),
    ];
    try {
      exporterCsv(`chiffres-${mois}`, [
        { cle: "type", label: "Type" }, { cle: "date", label: "Date", type: "date" }, { cle: "ref", label: "Référence ou description" }, { cle: "tiers", label: "Client ou fournisseur" },
        { cle: "ht", label: "HT", type: "euros" }, { cle: "tva", label: "TVA", type: "euros" }, { cle: "ttc", label: "TTC", type: "euros" },
      ], lignes);
    } catch (e) { toast.error(messageErreur(e)); }
  }

  const urssaf = c ? cotisation(c.mois.ca, tauxUrssaf) : 0;
  const impotMois = c ? cotisation(c.mois.ca, tauxImpot) : 0;
  const maxCat = Math.max(1, ...(c?.categories.map((x) => x.ttc) ?? [0]));

  const libelleMois = new Date(`${mois}-15T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  const LABEL = "flex flex-col gap-1 text-xs text-texte-3";

  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre="Chiffres" precision={libelleMois}>
        <Bouton onClick={exporter} disabled={!c}><Download aria-hidden="true" /> Exporter le mois (CSV)</Bouton>
      </EnTete>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-3 border-b border-filet px-6 py-3 max-sm:px-4">
        <label className={LABEL}>Mois<Input id="ch-mois" type="month" value={mois} onChange={(e) => e.target.value && setMois(e.target.value)} className={CHAMP} /></label>
        <label className={LABEL}>Activité URSSAF<Select id="ch-activite" value={activite} onChange={(e) => choisirActivite(e.target.value)} className={CHAMP}>{activites.map((a) => <option key={a} value={a}>{a}</option>)}</Select></label>
        <label className={LABEL}>Impôt libératoire (%), facultatif<Input id="ch-impot" type="number" min="0" max="100" step="0.1" inputMode="decimal" value={impot} onChange={(e) => setImpot(e.target.value)} className={cn(CHAMP, "w-32")} /></label>
      </div>

      {q.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          Les chiffres n’ont pas pu être chargés : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}
      {!c && !q.isError && <p role="status" className="px-6 py-4 text-texte-3">Chargement…</p>}
      {c && <>
        <div className="grid border-b border-filet sm:grid-cols-2 xl:grid-cols-4 [&>*]:border-filet max-xl:[&>*:nth-child(n+3)]:border-t sm:[&>*:nth-child(even)]:border-l xl:[&>*+*]:border-l">
          <Tuile libelle="CA encaissé HT" valeur={eurosRonds(c.mois.ca)} detail={`${c.recettes.length} recette${c.recettes.length > 1 ? "s" : ""}`} />
          <Tuile libelle="Dépenses TTC" valeur={eurosRonds(c.mois.depensesTtc)} detail={`${eurosRonds(c.mois.depensesHt)} HT`} />
          <Tuile libelle="Résultat" valeur={eurosRonds(c.mois.resultat)} detail="CA − dépenses HT" />
          <Tuile libelle="À provisionner" valeur={eurosRonds(urssaf + impotMois)} detail={`URSSAF ${eurosRonds(urssaf)} (${tauxUrssaf} %)${tauxImpot ? ` + impôt ${eurosRonds(impotMois)}` : ""}`} />
        </div>

        <div className="grid border-b border-filet lg:grid-cols-2">
          <Jauge id="ch-tva" titre={`Franchise de TVA ${annee}`} {...c.tva} source={SOURCE_TVA} complement={`tolérance ${formatEuros(c.tva.tolerance)}`} />
          <Jauge id="ch-micro" titre={`Plafond micro-entreprise ${annee}`} {...c.micro} source={SOURCE_MICRO} className="border-filet max-lg:border-t lg:border-l" />
        </div>

        <Zone id="ch-12" titre={`12 mois de ${annee}`} className="border-b border-filet">
          <Graphique12Mois serie={c.serie} annee={annee} moisCourant={Number(mois.slice(5, 7)) - 1} />
        </Zone>

        <Zone id="ch-cat" titre={`Dépenses TTC par catégorie en ${annee}`} className="border-b border-filet">
          {c.categories.length === 0 ? <p className="mt-3 text-texte-2">Aucun achat cette année.</p> : (
            <ul className="mt-3 flex flex-col gap-[11px]">{c.categories.map((x) => (
              <li key={x.categorie} className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-2.5 text-[13.5px] sm:grid-cols-[minmax(0,10rem)_1fr_auto]">
                <span className="truncate">{x.categorie}</span>
                <Segments total={30} allumes={(x.ttc / maxCat) * 30} ton="sourd" />
                <span className="chiffres text-right">{formatEuros(x.ttc)}</span>
              </li>))}</ul>)}
        </Zone>

        <Zone id="ch-rec" titre="Recettes du mois" className="flex-1">
          {c.recettes.length === 0 ? <p className="mt-3 text-texte-2">Aucune recette encaissée ce mois-ci.</p> : (
            <div className="mt-2 overflow-x-auto"><table className="w-full border-collapse text-sm">
              <thead><tr className="text-left text-xs text-texte-3"><th scope="col" className={TH}>Facture</th><th scope="col" className={cn(TH, "max-sm:hidden")}>Client</th><th scope="col" className={TH}>Encaissé le</th><th scope="col" className={cn(TH, "text-right")}>HT</th></tr></thead>
              <tbody>{c.recettes.map((r: Rec) => <tr key={r.id} className="group border-t border-filet-faible hover:bg-panneau">
                <td className="h-11 px-2.5 whitespace-nowrap"><Link to={`/admin/factures/${r.id_facture}`} className="text-texte no-underline underline-offset-4 group-hover:underline">{r.expand?.id_facture?.reference || "Sans référence"}</Link></td>
                <td className="px-2.5 text-texte-2 max-sm:hidden">{r.expand?.id_facture?.expand?.id_client?.nom_entreprise ?? ""}</td><td className="px-2.5 whitespace-nowrap text-texte-2">{formatDateCourte(r.date)}</td><td className="chiffres px-2.5 text-right whitespace-nowrap">{formatEuros(ht(r))}</td></tr>)}</tbody>
            </table></div>)}
        </Zone>
      </>}
    </div>
  );
}
