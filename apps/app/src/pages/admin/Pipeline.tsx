import { useMemo } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Select, cn, toast } from "@crm/ui";
import { pb, messageErreur } from "../../lib/pb";
import { CHAMP, EnTete, Etiquette, Segments, eurosRonds } from "../../admin/ui";
import { useTitre } from "../../lib/marque";

const STATUTS = ["Prospect", "Client actif", "Client inactif"];
const SEGMENTS = 12;

async function charger() {
  // Une seule requête pour tous les devis envoyés non validés (montant par entreprise).
  const [clients, devis] = await Promise.all([
    pb.collection("clients").getFullList({ sort: "nom_entreprise" }),
    pb.collection("devis").getFullList({ filter: 'statut_envoi = "Envoyé" && statut_validation != "Validé"', fields: "id_client,montant_ttc" }),
  ]);
  const enAttente: Record<string, number> = {};
  for (const d of devis) enAttente[d.id_client] = (enAttente[d.id_client] || 0) + (d.montant_ttc || 0);
  return { clients, enAttente };
}

/** Pipeline clients : les entreprises par statut ; le statut se change depuis la carte. */
export function Pipeline() {
  useTitre("Pipeline clients · Admin");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["clients", "pipeline"], queryFn: charger });
  async function changer(id: string, statut: string) {
    try { await pb.collection("clients").update(id, { statut }); await qc.invalidateQueries({ queryKey: ["clients"] }); toast.success("Statut changé."); }
    catch (e) { toast.error(messageErreur(e)); }
  }
  const clients = useMemo(() => q.data?.clients ?? [], [q.data]);
  const enAttente = q.data?.enAttente ?? {};
  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre="Pipeline clients" precision={q.data ? `${clients.length} entreprise${clients.length > 1 ? "s" : ""}` : undefined} />
      {q.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          Le pipeline n’a pas pu être chargé : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}
      {q.isPending && <p role="status" className="px-6 py-4 text-texte-3">Chargement…</p>}
      {q.data && clients.length === 0 && <p className="px-6 py-4 text-texte-2">Aucune entreprise pour l’instant. Elles apparaîtront ici dès qu’un contact sera rattaché.</p>}
      {q.data && clients.length > 0 && (
        <div className="grid flex-1 lg:grid-cols-3 [&>*+*]:border-t [&>*+*]:border-filet lg:[&>*+*]:border-t-0 lg:[&>*+*]:border-l">
          {STATUTS.map((s) => {
            const liste = clients.filter((c) => (c.statut || "Prospect") === s);
            const somme = liste.reduce((t, c) => t + (enAttente[c.id] || 0), 0);
            return (
              <section key={s} aria-labelledby={`col-${s}`} className="min-w-0">
                <div className="flex flex-col gap-2 border-b border-filet px-[22px] py-4">
                  <h2 id={`col-${s}`} className="flex items-baseline justify-between gap-3 text-xs font-medium tracking-[1px] text-texte-2 uppercase">{s}<span className="chiffres font-titres text-[17px] text-texte">{liste.length}</span></h2>
                  <Segments total={SEGMENTS} allumes={(liste.length / clients.length) * SEGMENTS} ton={s === "Client inactif" ? "sourd" : "vif"} />
                  <p className="chiffres text-[13px] text-texte-3">{somme ? `${eurosRonds(somme)} TTC de devis en attente` : "aucun devis en attente"}</p>
                </div>
                <ul>
                  {liste.map((c) => (
                    <li key={c.id} className="flex flex-col gap-2 border-b border-filet-faible px-[22px] py-3 transition-colors duration-[120ms] hover:bg-panneau">
                      <div className="flex items-start justify-between gap-3">
                        <Link to={`/admin/clients/${c.id}`} className="min-w-0 break-words text-texte no-underline hover:underline underline-offset-4">{c.nom_entreprise || c.code}</Link>
                        {enAttente[c.id] > 0 && <span className="chiffres shrink-0 text-sm whitespace-nowrap">{eurosRonds(enAttente[c.id])}</span>}
                      </div>
                      {c.secteur_activite && <div><Etiquette>{c.secteur_activite}</Etiquette></div>}
                      <label htmlFor={`st-${c.id}`} className="sr-only">Statut de {c.nom_entreprise}</label>
                      <Select id={`st-${c.id}`} value={c.statut || "Prospect"} onChange={(e) => changer(c.id, e.target.value)} className={cn(CHAMP, "h-8")}>{STATUTS.map((x) => <option key={x}>{x}</option>)}</Select>
                    </li>
                  ))}
                  {liste.length === 0 && <li className="px-[22px] py-4 text-[13px] text-texte-3">Aucune entreprise.</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
