// Accueil de l'admin, maquette « 1 · Pilotage » (docs/design/maquettes-tableau-de-bord.html, DESIGN.md) :
// chiffres clés, encaissé sur 12 mois, pipeline, puis la liste de ce qui attend une action aujourd'hui.
import { useMemo } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { pb, messageErreur } from "../../lib/pb";
import { caEncaisse, serieMensuelle, type Paiement } from "../../lib/chiffres";
import { ColonneSegments, EnTete, Etiquette, LienBouton, Segments, Tuile, Zone, eurosRonds, type TonEtiquette } from "../../admin/ui";
import { useTitre } from "../../lib/marque";

type Rec = Record<string, any>;
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const HAUTEUR_COLONNE = 16;
const LARGEUR_BARRE = 17;

/** Une ligne « À traiter » : ce qu'il faut faire, pour qui, et où cliquer. */
type Action = { cle: string; entreprise: string; besoin?: string; etape: string; ton: TonEtiquette; source?: string; montant?: number; action: string; lien: string };

const ORDRE_TON: Record<TonEtiquette, number> = { alerte: 0, vif: 1, neutre: 2 };

function nomEntreprise(r: Rec | undefined): string {
  const contact = r?.expand?.id_contact;
  return r?.expand?.id_client?.nom_entreprise || contact?.expand?.id_client?.nom_entreprise || contact?.entreprise_saisie
    || [contact?.prenom, contact?.nom].filter(Boolean).join(" ") || "Contact sans nom";
}

async function charger() {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const [factures, paiements, devis, missions, clients, relances, leads, rattachements] = await Promise.all([
    pb.collection("factures").getFullList<Rec>({ filter: 'statut = "Payée" || statut = "Envoyée"', expand: "id_client", fields: "id,type,statut,reference,montant_ht,montant_ttc,date_paiement,date_echeance,id_client,expand.id_client.nom_entreprise" }),
    pb.collection("paiements").getFullList<Rec>({ filter: 'id_facture != ""', expand: "id_facture", fields: "date,montant,expand.id_facture.type,expand.id_facture.statut,expand.id_facture.montant_ht,expand.id_facture.montant_ttc" }),
    pb.collection("devis").getFullList<Rec>({ expand: "id_client,id_contact,id_prestation", fields: "id,code,reference,montant_ttc,statut_envoi,statut_validation,expand.id_client.nom_entreprise,expand.id_contact.entreprise_saisie,expand.id_prestation.nom" }),
    pb.collection("missions").getFullList<Rec>({ fields: "id,statut" }),
    pb.collection("clients").getFullList<Rec>({ fields: "id,statut" }),
    pb.collection("echanges").getList<Rec>(1, 20, { filter: "relance_faite = false && date_prochaine_action != '' && date_prochaine_action <= @todayEnd", sort: "date_prochaine_action", expand: "id_contact,id_contact.id_client" }),
    pb.collection("contacts").getList<Rec>(1, 20, { filter: "date_creation >= @yesterday && id_client.statut != 'Client actif' && id_client.statut != 'Client inactif'", sort: "-date_creation", expand: "id_client" }),
    pb.collection("contacts").getList(1, 1, { filter: "rattachement = 'Créé'", fields: "id" }),
  ]);
  return { aujourdhui, factures, paiements, devis, missions, clients, relances: relances.items, leads: leads.items, rattachements: rattachements.totalItems };
}

export function TableauDeBord() {
  useTitre("Tableau de bord · Admin");
  const q = useQuery({ queryKey: ["tableau-de-bord"], queryFn: charger, refetchInterval: 60_000 });
  const conservation = useQuery({ queryKey: ["conservation"], queryFn: () => pb.send("/api/admin/conservation", {}) });

  const maintenant = new Date();
  const mois = maintenant.toISOString().slice(0, 7);
  const moisPrecedent = new Date(maintenant.getFullYear(), maintenant.getMonth() - 1, 15).toISOString().slice(0, 7);
  const annee = maintenant.getFullYear();
  const date = maintenant.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });

  const c = useMemo(() => {
    const d = q.data;
    if (!d) return null;
    const f = d.factures;
    const p = d.paiements as unknown as Paiement[];
    const encaisse = caEncaisse(p, mois);
    const avant = caEncaisse(p, moisPrecedent);
    const payeesMois = f.filter((x) => x.statut === "Payée" && x.type !== "Avoir" && x.date_paiement?.startsWith(mois)).length;
    const envoyees = f.filter((x) => x.statut === "Envoyée" && x.type !== "Avoir");
    const enRetard = envoyees.filter((x) => x.date_echeance && x.date_echeance.slice(0, 10) < d.aujourdhui);
    const aVerifier = d.devis.filter((x) => x.statut_validation === "À vérifier");
    const enAttente = d.devis.filter((x) => x.statut_envoi === "Envoyé" && x.statut_validation !== "Validé");
    const statuts = { prospects: 0, actifs: 0, inactifs: 0 };
    for (const cl of d.clients) {
      if (cl.statut === "Client actif") statuts.actifs++; else if (cl.statut === "Client inactif") statuts.inactifs++; else statuts.prospects++;
    }

    const actions: Action[] = [
      ...aVerifier.map((x): Action => ({ cle: `dv-${x.id}`, entreprise: nomEntreprise(x), besoin: x.expand?.id_prestation?.nom, etape: "Devis signé à vérifier", ton: "alerte", montant: x.montant_ttc, action: `Vérifier le devis ${x.reference || x.code}`, lien: `/admin/devis/${x.id}` })),
      ...enRetard.map((x): Action => ({ cle: `fr-${x.id}`, entreprise: nomEntreprise(x), etape: "Facture en retard", ton: "alerte", montant: x.montant_ttc, action: `Relancer la facture ${x.reference}`, lien: `/admin/factures/${x.id}` })),
      ...d.leads.map((x): Action => ({ cle: `ld-${x.id}`, entreprise: nomEntreprise(x), etape: "Nouveau", ton: "vif", source: x.source, action: x.urgence === "Haute" ? "Rappeler en priorité" : "Qualifier la demande", lien: `/admin/leads/${x.id}` })),
      ...d.relances.map((x): Action => ({ cle: `rl-${x.id}`, entreprise: nomEntreprise(x), etape: "Relance échue", ton: "neutre", source: x.type, action: x.prochaine_action || "Relancer", lien: `/admin/relances/${x.id}` })),
      ...d.devis.filter((x) => x.statut_envoi === "À relire").map((x): Action => ({ cle: `dr-${x.id}`, entreprise: nomEntreprise(x), besoin: x.expand?.id_prestation?.nom, etape: "Devis à relire", ton: "neutre", montant: x.montant_ttc, action: `Relire et envoyer ${x.reference || x.code}`, lien: `/admin/devis/${x.id}` })),
    ];
    return {
      encaisse, avant, payeesMois, envoyees, enRetard, aVerifier, enAttente, statuts,
      missionsEnCours: d.missions.filter((x) => x.statut === "En cours").length,
      missionsEnPause: d.missions.filter((x) => x.statut === "En pause").length,
      caAnnee: caEncaisse(p, String(annee)),
      serie: serieMensuelle(p, [], annee),
      actions: actions.sort((a, b) => ORDRE_TON[a.ton] - ORDRE_TON[b.ton]),
      rattachements: d.rattachements,
    };
  }, [q.data, mois, moisPrecedent, annee]);

  const aEffacer = conservation.data ? conservation.data.prospects.length + conservation.data.clients.length + conservation.data.devis.length : 0;
  const ecart = c && c.avant > 0 ? Math.round(((c.encaisse - c.avant) / c.avant) * 100) : null;
  const maxMois = Math.max(1, ...(c?.serie.map((m) => m.ca) ?? [0]));
  const totalClients = c ? c.statuts.prospects + c.statuts.actifs + c.statuts.inactifs : 0;
  const echelle = (n: number) => (totalClients ? (n / totalClients) * LARGEUR_BARRE : 0);

  // Signaux sans ligne détaillée : une ligne chacun, pour ne rien perdre de l'ancien tableau de bord.
  const signaux: Action[] = [
    ...(c?.rattachements ? [{ cle: "rattachements", entreprise: `${c.rattachements} contact${c.rattachements > 1 ? "s" : ""}`, etape: "Rattachement à vérifier", ton: "neutre" as const, action: "Vérifier l’entreprise rattachée", lien: "/admin/rattachements" }] : []),
    ...(aEffacer ? [{ cle: "conservation", entreprise: `${aEffacer} fiche${aEffacer > 1 ? "s" : ""}`, etape: "Conservation dépassée", ton: "alerte" as const, action: "Effacer ou archiver (RGPD)", lien: "/admin/contacts" }] : []),
  ];
  const lignes = [...(c?.actions ?? []), ...signaux].sort((a, b) => ORDRE_TON[a.ton] - ORDRE_TON[b.ton]).slice(0, 8);
  const moisAffiche = maintenant.getMonth();

  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre="Tableau de bord" precision={date}>
        <LienBouton to="/admin/factures">Factures</LienBouton>
        <LienBouton ton="plein" to="/admin/devis">Devis</LienBouton>
      </EnTete>

      {q.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          Les chiffres n’ont pas pu être chargés : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}

      <div className="grid border-b border-filet sm:grid-cols-2 xl:grid-cols-4 [&>*]:border-filet max-xl:[&>*:nth-child(n+3)]:border-t sm:[&>*:nth-child(even)]:border-l xl:[&>*+*]:border-l">
        <Tuile libelle="Encaissé ce mois" lien="/admin/chiffres" valeur={c ? eurosRonds(c.encaisse) : "—"}
          ecart={ecart !== null ? { texte: `${ecart > 0 ? "+" : ""}${ecart} %`, ton: ecart >= 0 ? "vif" : "neutre" } : undefined}
          detail={c ? `HT, ${c.payeesMois} facture${c.payeesMois > 1 ? "s" : ""} payée${c.payeesMois > 1 ? "s" : ""}` : "Chargement…"} />
        <Tuile libelle="À encaisser" lien="/admin/factures?statut=Envoyée" valeur={c ? eurosRonds(c.envoyees.reduce((s, x) => s + (x.montant_ttc || 0), 0)) : "—"}
          ecart={c?.enRetard.length ? { texte: `${c.enRetard.length} en retard`, ton: "alerte" } : undefined}
          detail={c ? `TTC, ${c.envoyees.length} facture${c.envoyees.length > 1 ? "s" : ""} envoyée${c.envoyees.length > 1 ? "s" : ""}` : " "} />
        <Tuile libelle="Devis à vérifier" lien="/admin/devis?statut_validation=À+vérifier" valeur={c ? c.aVerifier.length : "—"}
          detail={c ? (c.aVerifier.length ? `${eurosRonds(c.aVerifier.reduce((s, x) => s + (x.montant_ttc || 0), 0))} TTC en jeu` : "aucun devis signé en attente") : " "} />
        <Tuile libelle="Missions en cours" lien="/admin/missions?statut=En+cours" valeur={c ? c.missionsEnCours : "—"}
          detail={c ? (c.missionsEnPause ? `${c.missionsEnPause} en pause` : "aucune en pause") : " "} />
      </div>

      <div className="grid border-b border-filet lg:grid-cols-[1.7fr_1fr]">
        <Zone id="zone-encaisse" titre="Encaissé HT, 12 mois" lien={{ vers: "/admin/chiffres", texte: "Chiffres" }}>
          <p className="chiffres mt-2.5 font-titres text-[30px] leading-[1.1] font-bold tracking-[-.5px]">{c ? eurosRonds(c.caAnnee) : "—"}</p>
          <p className="text-[13px] text-texte-3">de janvier à {maintenant.toLocaleDateString("fr-FR", { month: "long", timeZone: "Europe/Paris" })} {annee}</p>
          <div className="mt-3.5 flex items-end gap-2" role="img" aria-label={`Encaissé hors taxes par mois en ${annee}, ${eurosRonds(c?.caAnnee ?? 0)} au total ; valeurs dans le tableau qui suit.`}>
            {MOIS.map((m, i) => (
              <div key={m} className="flex flex-1 flex-col items-center gap-1.5" title={c ? `${m} : ${eurosRonds(c.serie[i].ca)}` : undefined}>
                <ColonneSegments total={HAUTEUR_COLONNE} allumes={c ? (c.serie[i].ca / maxMois) * HAUTEUR_COLONNE : 0} courant={i === moisAffiche} />
                <span className={i === moisAffiche ? "text-[11.5px] text-texte" : "text-[11.5px] text-texte-3"}>{m}</span>
              </div>
            ))}
          </div>
          <div className="sr-only"><table><caption>Encaissé HT par mois en {annee}</caption><tbody>{(c?.serie ?? []).map((s, i) => <tr key={s.mois}><th scope="row">{MOIS[i]}</th><td>{eurosRonds(s.ca)}</td></tr>)}</tbody></table></div>
          {c && c.caAnnee === 0 && <p className="mt-3 text-[13px] text-texte-2">Aucune facture payée cette année : les mois s’allumeront au fil des encaissements.</p>}
        </Zone>

        <Zone id="zone-pipeline" titre="Pipeline" lien={{ vers: "/admin/pipeline", texte: "Ouvrir" }} className="border-filet max-lg:border-t lg:border-l">
          <p className="chiffres mt-2.5 font-titres text-[30px] leading-[1.1] font-bold tracking-[-.5px]">{c ? eurosRonds(c.enAttente.reduce((s, x) => s + (x.montant_ttc || 0), 0)) : "—"}</p>
          <p className="text-[13px] text-texte-3">{c ? `${c.enAttente.length} devis envoyé${c.enAttente.length > 1 ? "s" : ""} en attente de décision` : " "}</p>
          <dl className="mt-3.5 flex flex-col gap-[11px] text-[13.5px]">
            {([["Prospects", c?.statuts.prospects ?? 0, "vif"], ["Clients actifs", c?.statuts.actifs ?? 0, "vif"], ["Clients inactifs", c?.statuts.inactifs ?? 0, "sourd"]] as const).map(([nom, n, ton]) => (
              <div key={nom} className="grid grid-cols-[112px_1fr_44px] items-center gap-2.5">
                <dt>{nom}</dt>
                <Segments total={LARGEUR_BARRE} allumes={echelle(n)} ton={ton} />
                <dd className="chiffres m-0 text-right">{c ? n : "—"}</dd>
              </div>
            ))}
          </dl>
        </Zone>
      </div>

      <Zone id="zone-a-traiter" titre="À traiter aujourd’hui" lien={{ vers: "/admin/relances", texte: "Toutes les relances" }} className="flex-1">
        {!c && !q.isError && <p role="status" className="mt-4 text-texte-3">Chargement…</p>}
        {c && lignes.length === 0 && <p className="mt-4 text-texte-2">Rien n’attend d’action aujourd’hui. Les nouvelles demandes, relances et devis signés apparaîtront ici.</p>}
        {lignes.length > 0 && (
          <>
          <ul className="mt-2 flex flex-col sm:hidden">
            {lignes.map((l) => (
              <li key={l.cle} className="border-t border-filet-faible py-3">
                <div className="flex items-center justify-between gap-3"><span className="truncate text-texte">{l.entreprise}</span><Etiquette ton={l.ton}>{l.etape}</Etiquette></div>
                <Link to={l.lien} className="mt-1.5 flex items-start gap-2 text-texte-2 no-underline hover:text-texte">
                  <span aria-hidden="true" className={`mt-[7px] size-[7px] shrink-0 rounded-full ${l.ton === "alerte" ? "bg-corail" : l.ton === "vif" ? "bg-citron" : "bg-texte-3"}`} />{l.action}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-2 overflow-x-auto max-sm:hidden">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead><tr className="text-left text-xs text-texte-3">
                <th scope="col" className="px-2.5 py-2 font-medium">Entreprise</th><th scope="col" className="px-2.5 py-2 font-medium">Besoin</th>
                <th scope="col" className="px-2.5 py-2 font-medium">Étape</th><th scope="col" className="px-2.5 py-2 font-medium max-md:hidden">Source</th>
                <th scope="col" className="px-2.5 py-2 text-right font-medium">Montant</th><th scope="col" className="px-2.5 py-2 font-medium">Prochaine action</th>
              </tr></thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.cle} className="group border-t border-filet-faible hover:bg-panneau">
                    <td className="h-11 px-2.5 whitespace-nowrap text-texte">{l.entreprise}</td>
                    <td className="px-2.5">{l.besoin ? <Etiquette>{l.besoin}</Etiquette> : <span className="text-texte-3">—</span>}</td>
                    <td className="px-2.5"><Etiquette ton={l.ton}>{l.etape}</Etiquette></td>
                    <td className="px-2.5 whitespace-nowrap text-texte-2 max-md:hidden">{l.source || "—"}</td>
                    <td className="chiffres px-2.5 text-right whitespace-nowrap">{l.montant ? eurosRonds(l.montant) : "—"}</td>
                    <td className="px-2.5 whitespace-nowrap">
                      <Link to={l.lien} className="inline-flex items-center gap-2 text-texte no-underline group-hover:underline underline-offset-4">
                        <span aria-hidden="true" className={`size-[7px] rounded-full ${l.ton === "alerte" ? "bg-corail" : l.ton === "vif" ? "bg-citron" : "bg-texte-3"}`} />{l.action}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Zone>
    </div>
  );
}
