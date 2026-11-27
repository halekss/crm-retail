import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Input, Label, Select, cn, toast } from "@crm/ui";
import { pb, messageErreur } from "../../lib/pb";
import { aujourdhuiParis, ajouterJours, depuisParis, formatJour, lundiDe, versParis } from "../../admin/dates";
import { Bouton, CHAMP, EnTete, Etiquette } from "../../admin/ui";
import { useTitre } from "../../lib/marque";

type Ev = Record<string, any>;
const TYPES = ["Rendez-vous", "Appel", "Mail", "Tâche"];

export function Agenda() {
  const qc = useQueryClient();
  const aujourdhui = aujourdhuiParis();
  const [lundi, setLundi] = useState(lundiDe(aujourdhui));
  const [ouvert, setOuvert] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  useTitre("Agenda · Admin");
  const jours = Array.from({ length: 7 }, (_, k) => ajouterJours(lundi, k));

  const q = useQuery({
    queryKey: ["evenements", "agenda", lundi],
    queryFn: () => pb.collection("evenements").getFullList({ filter: `debut >= "${depuisParis(lundi)}" && debut < "${depuisParis(ajouterJours(lundi, 7))}" && etat != "Annulée"`, sort: "debut", expand: "id_contact", batch: 500 }),
  });
  const contacts = useQuery({ queryKey: ["options", "contacts", "agenda"], enabled: ouvert, staleTime: 60_000, queryFn: () => pb.collection("contacts").getFullList({ fields: "id,prenom,nom,email", sort: "nom,email", batch: 500 }) });

  const parJour = (j: string) => (q.data ?? []).filter((e) => versParis(e.debut)?.jour === j);
  const [a, z] = [jours[0], jours[6]];
  const periode = `${formatJour(a, { day: "numeric", month: a.slice(5, 7) === z.slice(5, 7) ? undefined : "short" })} – ${formatJour(z, { day: "numeric", month: "short", year: "numeric" })}`;

  async function creer(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const [jour, h1, h2] = ["date", "debut", "fin"].map((n) => String(f.get(n) ?? ""));
    if (h2 && h2 <= h1) { toast.error("L’heure de fin doit être après l’heure de début."); return; }
    setEnvoi(true);
    try {
      await pb.collection("evenements").create({
        titre: String(f.get("titre")).trim(), type: f.get("type"), etat: "À faire", origine: "Manuelle", debut: depuisParis(jour, h1), fin: h2 ? depuisParis(jour, h2) : "",
        lieu: String(f.get("lieu") ?? "").trim(), id_contact: f.get("contact") || "",
      });
      toast.success("Rendez-vous ajouté.");
      setOuvert(false); setLundi(lundiDe(jour));
      await qc.invalidateQueries({ queryKey: ["evenements"] });
    } catch (err) { toast.error(messageErreur(err)); }
    finally { setEnvoi(false); }
  }

  const champ = (id: string, label: string, enfant: React.ReactNode, cls = "") => <div className={cn("flex flex-col gap-1", cls)}><Label htmlFor={id} className="text-xs text-texte-3">{label}</Label>{enfant}</div>;

  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre="Agenda" precision={periode}>
        <Bouton onClick={() => setLundi(ajouterJours(lundi, -7))} aria-label="Semaine précédente"><ChevronLeft aria-hidden="true" /></Bouton>
        <Bouton onClick={() => setLundi(lundiDe(aujourdhui))} disabled={lundi === lundiDe(aujourdhui)}>Aujourd’hui</Bouton>
        <Bouton onClick={() => setLundi(ajouterJours(lundi, 7))} aria-label="Semaine suivante"><ChevronRight aria-hidden="true" /></Bouton>
        <Bouton ton="plein" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}><Plus aria-hidden="true" /> Nouveau rendez-vous</Bouton>
      </EnTete>

      {ouvert && (
        <form onSubmit={creer} aria-label="Nouveau rendez-vous" className="grid gap-3 border-b border-filet px-6 py-4 sm:grid-cols-2 lg:grid-cols-4">
          {champ("a-titre", "Titre", <Input id="a-titre" name="titre" required maxLength={200} className={CHAMP} />, "sm:col-span-2")}
          {champ("a-type", "Type", <Select id="a-type" name="type" defaultValue="Rendez-vous" className={CHAMP}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select>)}
          {champ("a-contact", "Contact (facultatif)", <Select id="a-contact" name="contact" className={CHAMP}><option value="">—</option>{(contacts.data ?? []).map((c) => <option key={c.id} value={c.id}>{[c.prenom, c.nom].filter(Boolean).join(" ") || c.email}</option>)}</Select>)}
          {champ("a-date", "Date", <Input id="a-date" name="date" type="date" required defaultValue={aujourdhui} className={cn(CHAMP, "chiffres")} />)}
          {champ("a-debut", "Début", <Input id="a-debut" name="debut" type="time" required defaultValue="09:00" className={cn(CHAMP, "chiffres")} />)}
          {champ("a-fin", "Fin (facultatif)", <Input id="a-fin" name="fin" type="time" className={cn(CHAMP, "chiffres")} />)}
          {champ("a-lieu", "Lieu", <Input id="a-lieu" name="lieu" maxLength={200} className={CHAMP} />)}
          <div className="flex gap-2.5 sm:col-span-2 lg:col-span-4"><Bouton type="submit" ton="plein" disabled={envoi}>Ajouter à l’agenda</Bouton><Bouton onClick={() => setOuvert(false)}>Annuler</Bouton></div>
        </form>
      )}

      {q.isPending && <p role="status" className="px-6 py-4 text-texte-3">Chargement…</p>}
      {q.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          L’agenda n’a pas pu être chargé : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}
      {q.isSuccess && (q.data.length === 0) && <p className="border-b border-filet px-6 py-3 text-[13.5px] text-texte-2">Rien de prévu cette semaine. Ajoutez un rendez-vous avec « Nouveau rendez-vous ».</p>}

      {q.isSuccess && (
        <div className="grid flex-1 grid-cols-1 divide-y divide-filet md:grid-cols-7 md:divide-x md:divide-y-0">
          {jours.map((j) => {
            const courant = j === aujourdhui;
            const evs = parJour(j);
            return (
              <section key={j} aria-label={formatJour(j, { weekday: "long", day: "numeric", month: "long" })} className={cn("min-w-0 px-3.5 py-3", courant && "bg-citron/[.05] shadow-[inset_0_2px_0_var(--color-citron)]")}>
                <h2 className={cn("mb-2 flex items-baseline gap-2 md:flex-col md:gap-0", courant ? "text-citron" : "text-texte-2")}>
                  <span className="text-xs font-medium tracking-[1px] uppercase">{formatJour(j, { weekday: "short" })}</span>
                  <span className="chiffres font-titres text-[22px] leading-tight font-bold tracking-[-.3px]">{formatJour(j, { day: "numeric" })}<span className="ml-1.5 text-[13px] font-normal md:hidden">{formatJour(j, { month: "long" })}</span></span>
                </h2>
                {evs.length === 0 && <p className="text-[13px] text-texte-3 md:hidden">Rien de prévu</p>}
                <ul className="flex flex-col">
                  {evs.map((e) => {
                    const c = e.expand?.id_contact;
                    return (
                      <li key={e.id} className="border-t border-filet-faible first:border-t-0">
                        <Link to={`/admin/evenements/${e.id}`} className="flex flex-col gap-1 py-2 no-underline transition-colors duration-[120ms] hover:bg-panneau">
                          {e.type !== "Tâche" && <span className="chiffres text-[13px] text-texte-3">{versParis(e.debut)?.heure}{e.fin && ` – ${versParis(e.fin)?.heure}`}</span>}
                          <span className={cn("text-sm [overflow-wrap:anywhere]", e.etat === "Faite" ? "text-texte-3 line-through" : "text-texte")}>{e.titre}</span>
                          <span className="flex flex-wrap items-center gap-1.5"><Etiquette ton={e.type === "Rendez-vous" ? "vif" : "neutre"}>{e.type}</Etiquette>{c && <span className="text-xs text-texte-3 [overflow-wrap:anywhere]">{[c.prenom, c.nom].filter(Boolean).join(" ")}</span>}</span>
                          {e.lieu && <span className="text-xs text-texte-3 [overflow-wrap:anywhere]">{e.lieu}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
