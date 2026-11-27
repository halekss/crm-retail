// Mission control : la journée sur un écran (maquette « 2 · Journée », DESIGN.md).
// Rendez-vous du jour, tâches urgentes. Les événements viennent de la collection `evenements`.
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Etiquette, EnTete, Tuile, Zone } from "../../admin/ui";
import { pb, messageErreur } from "../../lib/pb";
import { useTitre } from "../../lib/marque";

type Rec = Record<string, any>;
const TZ = "Europe/Paris";
const jourParis = (v: string | Date) => new Date(v).toLocaleDateString("fr-CA", { timeZone: TZ });
const heureParis = (v: string) => new Date(v).toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dateLongue = new Date().toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });

const entreprise = (e: Rec) => {
  const c = e.expand?.id_contact;
  return e.expand?.id_client?.nom_entreprise || c?.entreprise_saisie || [c?.prenom, c?.nom].filter(Boolean).join(" ") || "";
};
/** Fiche liée la plus précise : devis, facture, mission, entreprise, contact. */
const lienFiche = (e: Rec) =>
  e.id_devis ? `/admin/devis/${e.id_devis}` : e.id_facture ? `/admin/factures/${e.id_facture}` : e.id_commande ? `/admin/commandes_fournisseurs/${e.id_commande}` : e.id_achat ? `/admin/achats/${e.id_achat}` : e.id_mission ? `/admin/missions/${e.id_mission}` : e.id_prestation ? `/admin/prestations/${e.id_prestation}`
  : e.id_client ? `/admin/clients/${e.id_client}` : e.id_contact ? `/admin/contacts/${e.id_contact}` : "";

async function charger() {
  // Synchronise d'abord (crée les tâches automatiques), puis lit. Un échec de synchro n'empêche pas l'affichage.
  await pb.send("/api/admin/evenements/synchroniser", { method: "POST" }).catch(() => undefined);
  const hier = new Date(Date.now() - 36 * 3600_000).toISOString().slice(0, 10);
  const demain = new Date(Date.now() + 48 * 3600_000).toISOString().slice(0, 10);
  const expand = "id_client,id_contact";
  const [jour, taches] = await Promise.all([
    pb.collection("evenements").getFullList<Rec>({ filter: `debut >= "${hier}" && debut < "${demain}" && etat != "Annulée"`, sort: "debut", expand }),
    pb.collection("evenements").getFullList<Rec>({ filter: 'type = "Tâche" && etat = "À faire"', sort: "debut", expand }),
  ]);
  return { jour, taches };
}

export function MissionControl() {
  useTitre("Mission control · Admin");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["mission-control"], queryFn: charger, refetchInterval: 60_000 });
  const cocher = useMutation({
    mutationFn: (id: string) => pb.collection("evenements").update(id, { etat: "Faite" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mission-control"] }),
  });

  const aujourdhui = jourParis(new Date());
  const d = q.data;
  const duJour = (d?.jour ?? []).filter((e) => e.debut && jourParis(e.debut) === aujourdhui);
  const taches = [...(d?.taches ?? [])].sort((a, b) => (a.debut ? 0 : 1) - (b.debut ? 0 : 1) || String(a.debut).localeCompare(String(b.debut)));
  const enRetard = taches.filter((t) => t.debut && jourParis(t.debut) < aujourdhui);
  const tachesJour = taches.filter((t) => t.debut && jourParis(t.debut) === aujourdhui);
  const rdv = duJour.filter((e) => e.type === "Rendez-vous");
  const maintenant = Date.now();
  const courant = duJour.findIndex((e) => e.type !== "Tâche" && e.etat !== "Faite" && new Date(e.fin || e.debut).getTime() >= maintenant);

  const attente = <p role="status" className="mt-4 text-texte-3">Chargement…</p>;
  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre="Mission control" precision={dateLongue} />

      {q.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          La journée n’a pas pu être chargée : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}

      <div className="grid border-b border-filet sm:grid-cols-3 [&>*]:border-filet max-sm:[&>*+*]:border-t sm:[&>*+*]:border-l">
        <Tuile libelle="Rendez-vous aujourd’hui" valeur={d ? rdv.length : "—"} detail={d ? (rdv.length ? `à partir de ${heureParis(rdv[0].debut)}` : "aucun rendez-vous") : " "} />
        <Tuile libelle="Tâches du jour" lien="/admin/taches" valeur={d ? tachesJour.length : "—"} detail={d ? `${taches.length} à faire au total` : " "} />
        <Tuile libelle="Tâches en retard" lien="/admin/taches" valeur={d ? enRetard.length : "—"}
          ecart={enRetard.length ? { texte: "en retard", ton: "alerte" } : undefined} detail={d ? (enRetard.length ? "à traiter en premier" : "rien en retard") : " "} />
      </div>

      <div className="grid flex-1 lg:grid-cols-[1.6fr_1fr]">
        <div className="flex min-w-0 flex-col">
          <Zone id="zone-aujourdhui" titre="Aujourd’hui" lien={{ vers: "/admin/agenda", texte: "Agenda" }}>
            {q.isPending && attente}
            {d && duJour.length === 0 && <p className="mt-4 text-texte-2">Rien de daté aujourd’hui. Les rendez-vous, appels et tâches du jour s’afficheront ici, classés par heure.</p>}
            {duJour.length > 0 && (
              <ul className="mt-2 flex flex-col">
                {duJour.map((e, i) => {
                  const actuel = i === courant;
                  const heure = heureParis(e.debut);
                  const lien = lienFiche(e);
                  return (
                    <li key={e.id} className="grid grid-cols-[58px_1fr] gap-x-3 border-t border-filet-faible py-3 first:border-t-0">
                      <span className="chiffres pt-0.5 text-sm text-texte-2">{e.type === "Tâche" ? "Journée" : heure}</span>
                      <div className={`flex min-w-0 flex-col gap-1 border-l-2 pl-3 ${actuel ? "border-citron" : "border-filet"}`}>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={`break-words ${e.etat === "Faite" ? "text-texte-3 line-through" : "text-texte"}`}>{e.titre}</span>
                          <Etiquette ton={actuel ? "vif" : "neutre"}>{e.type}</Etiquette>
                          {actuel && <Etiquette ton="vif">{new Date(e.debut).getTime() <= maintenant ? "En cours" : "Prochain"}</Etiquette>}
                        </span>
                        <span className="text-[13px] break-words text-texte-3">
                          {[e.lieu, entreprise(e)].filter(Boolean).join(" · ")}
                          {lien && <>{e.lieu || entreprise(e) ? " · " : ""}<Link to={lien} className="text-texte-2 hover:text-texte">Ouvrir la fiche</Link></>}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Zone>
        </div>

        <div className="flex min-w-0 flex-col border-filet max-lg:border-t lg:border-l">
          <Zone id="zone-taches" titre="Tâches à faire" lien={{ vers: "/admin/taches", texte: "Toutes les tâches" }} className="border-b border-filet">
            {q.isPending && attente}
            {d && taches.length === 0 && <p className="mt-4 text-texte-2">Aucune tâche à faire. Les tâches créées à la main ou automatiquement apparaîtront ici.</p>}
            {cocher.isError && <p role="alert" className="mt-3 text-corail-texte">La tâche n’a pas pu être cochée : {messageErreur(cocher.error)}</p>}
            <ul className="mt-2 flex flex-col">
              {taches.slice(0, 8).map((t) => {
                const retard = t.debut && jourParis(t.debut) < aujourdhui;
                const lien = lienFiche(t);
                return (
                  <li key={t.id} className="flex items-start gap-3 border-t border-filet-faible py-2.5 first:border-t-0">
                    <input type="checkbox" aria-label={`Marquer faite : ${t.titre}`} disabled={cocher.isPending} onChange={() => cocher.mutate(t.id)}
                      className="mt-0.5 size-4 shrink-0 cursor-pointer accent-citron" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="break-words text-texte">{t.titre}</span>
                        {t.origine === "Automatique" && <Etiquette>Auto</Etiquette>}
                        {retard && <Etiquette ton="alerte">En retard</Etiquette>}
                      </span>
                      <span className="chiffres text-[13px] text-texte-3">
                        {t.debut ? new Date(t.debut).toLocaleDateString("fr-FR", { timeZone: TZ, day: "numeric", month: "short" }) : "Sans date"}
                        {entreprise(t) && ` · ${entreprise(t)}`}
                        {lien && <> · <Link to={lien} className="text-texte-2 hover:text-texte">Ouvrir la fiche</Link></>}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Zone>
        </div>
      </div>
    </div>
  );
}
