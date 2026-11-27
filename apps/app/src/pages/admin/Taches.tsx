import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Input, Label, Select, cn, toast } from "@crm/ui";
import { pb, messageErreur } from "../../lib/pb";
import { aujourdhuiParis, versParis } from "../../admin/dates";
import { Bouton, CHAMP, EnTete, Etiquette } from "../../admin/ui";
import { useTitre } from "../../lib/marque";

type Ev = Record<string, any>;
const FILTRES = { "À faire": 'etat = "À faire"', Faites: 'etat = "Faite"', Toutes: "" } as const;
const GROUPES = ["En retard", "Aujourd’hui", "À venir", "Sans date"] as const;

function lien(e: Ev): string {
  for (const [champ, base] of [["id_devis", "devis"], ["id_facture", "factures"], ["id_commande", "commandes_fournisseurs"], ["id_achat", "achats"], ["id_contact", "contacts"], ["id_mission", "missions"], ["id_prestation", "prestations"]] as const) if (e[champ]) return `/admin/${base}/${e[champ]}`;
  return `/admin/evenements/${e.id}`;
}
function lie(e: Ev): string {
  const c = e.expand?.id_contact;
  return e.expand?.id_client?.nom_entreprise || [c?.prenom, c?.nom].filter(Boolean).join(" ") || "";
}

export function Taches() {
  const qc = useQueryClient();
  const [filtre, setFiltre] = useState<keyof typeof FILTRES>("À faire");
  const [faites, setFaites] = useState<Set<string>>(new Set());
  const [titre, setTitre] = useState("");
  const [date, setDate] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const sync = useRef<Promise<unknown>>(undefined);
  useTitre("Tâches · Admin");

  const q = useQuery({
    queryKey: ["evenements", "taches", filtre],
    queryFn: async () => {
      // Une seule synchronisation des tâches automatiques par visite ; un échec ne bloque pas la liste.
      sync.current ??= pb.send("/api/admin/evenements/synchroniser", { method: "POST" }).catch(() => undefined);
      await sync.current;
      return pb.collection("evenements").getFullList({ filter: FILTRES[filtre], sort: "debut,created", expand: "id_client,id_contact", batch: 500 });
    },
  });

  const aujourdhui = aujourdhuiParis();
  const items = q.data ?? [];
  const jourDe = (e: Ev) => versParis(e.debut)?.jour;
  const groupe = (e: Ev) => { const j = jourDe(e); return !j ? "Sans date" : j < aujourdhui ? "En retard" : j === aujourdhui ? "Aujourd’hui" : "À venir"; };
  const enRetard = items.filter((e) => e.etat === "À faire" && groupe(e) === "En retard").length;
  const precision = q.isSuccess ? `${items.length} ${filtre === "À faire" ? "à faire" : filtre === "Faites" ? (items.length > 1 ? "faites" : "faite") : (items.length > 1 ? "tâches" : "tâche")}${enRetard ? ` · ${enRetard} en retard` : ""}` : undefined;

  async function cocher(e: Ev) {
    setFaites((s) => new Set(s).add(e.id));
    try { await pb.collection("evenements").update(e.id, { etat: "Faite", date_faite: new Date().toISOString().replace("T", " ") }); await qc.invalidateQueries({ queryKey: ["evenements"] }); }
    catch (err) { setFaites((s) => { const n = new Set(s); n.delete(e.id); return n; }); toast.error(messageErreur(err)); }
  }

  async function ajouter(ev: FormEvent) {
    ev.preventDefault();
    if (!titre.trim()) return;
    setEnvoi(true);
    try {
      await pb.collection("evenements").create({ titre: titre.trim(), type: "Tâche", etat: "À faire", origine: "Manuelle", ...(date ? { debut: `${date} 00:00:00.000Z` } : {}) });
      setTitre(""); setDate("");
      await qc.invalidateQueries({ queryKey: ["evenements"] });
    } catch (err) { toast.error(messageErreur(err)); }
    finally { setEnvoi(false); }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre="Tâches" precision={precision}>
        <label className="flex h-9 items-center overflow-hidden rounded-md border border-filet text-sm">
          <span className="px-3 text-texte-3">Afficher</span>
          <Select value={filtre} onChange={(e) => setFiltre(e.target.value as keyof typeof FILTRES)} className="h-9 w-auto rounded-none border-0 border-l border-filet bg-panneau py-0 pr-8 pl-3 text-sm text-texte">
            {Object.keys(FILTRES).map((f) => <option key={f}>{f}</option>)}
          </Select>
        </label>
      </EnTete>

      <form onSubmit={ajouter} className="flex flex-wrap items-end gap-2.5 border-b border-filet px-6 py-3">
        <div className="flex min-w-[220px] flex-1 flex-col gap-1"><Label htmlFor="t-titre" className="text-xs text-texte-3">Nouvelle tâche</Label><Input id="t-titre" value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ex. Rappeler le cabinet Martin" maxLength={200} className={CHAMP} /></div>
        <div className="flex flex-col gap-1"><Label htmlFor="t-date" className="text-xs text-texte-3">Pour le (facultatif)</Label><Input id="t-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={cn(CHAMP, "chiffres")} /></div>
        <Bouton type="submit" ton="plein" disabled={envoi || !titre.trim()}><Plus aria-hidden="true" /> Ajouter</Bouton>
      </form>

      {q.isPending && <p role="status" className="px-6 py-4 text-texte-3">Chargement…</p>}
      {q.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          Les tâches n’ont pas pu être chargées : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}
      {q.isSuccess && items.length === 0 && <p className="px-6 py-8 text-texte-2">{filtre === "À faire" ? "Rien à faire pour l’instant. Ajoutez une tâche avec le formulaire ci-dessus." : "Aucune tâche dans cette vue."}</p>}

      {GROUPES.map((g) => {
        const lignes = items.filter((e) => groupe(e) === g);
        if (!lignes.length) return null;
        const id = `g-${g.replace(/\W/g, "")}`;
        return (
          <section key={g} aria-labelledby={id}>
            <h2 id={id} className="flex items-center gap-2.5 border-b border-filet bg-panneau/50 px-6 py-2 text-xs font-medium tracking-[1px] text-texte-2 uppercase">
              {g}<span className={cn("chiffres", g === "En retard" ? "text-corail-texte" : "text-texte-3")}>{lignes.length}</span>
            </h2>
            <ul>
              {lignes.map((e) => {
                const faite = faites.has(e.id) || e.etat === "Faite";
                const j = jourDe(e);
                return (
                  <li key={e.id} className="flex items-start gap-3 border-b border-filet-faible px-6 py-2.5 transition-colors duration-[120ms] hover:bg-panneau sm:h-11 sm:items-center sm:py-0">
                    <input type="checkbox" checked={faite} disabled={faite} onChange={() => cocher(e)} aria-label={`Marquer faite : ${e.titre}`} className="mt-0.5 size-[18px] shrink-0 accent-[#c8f135] sm:mt-0" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                      <span className={cn("min-w-0 sm:truncate", faite && "text-texte-3 line-through")}>{e.titre}</span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:shrink-0">
                        {e.origine === "Automatique" && <Etiquette>Auto</Etiquette>}
                        {lie(e) && <span className="text-[13px] text-texte-2">{lie(e)}</span>}
                        {j && <span className={cn("chiffres text-[13px]", g === "En retard" ? "text-corail-texte" : "text-texte-3")}>{j.split("-").reverse().join("/")}</span>}
                      </span>
                    </div>
                    <Link to={lien(e)} className="shrink-0 text-[13px] text-texte-2 no-underline underline-offset-4 hover:text-texte hover:underline">Ouvrir<span className="sr-only"> : {e.titre}</span> →</Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
