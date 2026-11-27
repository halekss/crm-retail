import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { Badge, type Mission } from "@crm/ui";
import { pb } from "../../lib/pb";
import { useTitre } from "../../lib/marque";

// Pas de budget ni d'échanges : informations internes.
const TEXTES = {
  titre: "Mes missions",
  intro: "Retrouvez ici l'avancement de vos missions.",
  vide: "Aucune mission n'est encore associée à votre compte. Contactez-nous si vous pensez que c'est une erreur.",
};
const ORDRE: Record<string, number> = { "En cours": 0, "En pause": 1, "Terminée": 2 };

const date = (v?: string) => (v ? format(new Date(v.replace(" ", "T")), "d MMMM yyyy", { locale: fr }) : "Non renseignée");

export function MesMissions() {
  useTitre("Mes missions ·");
  const missions = useQuery({ queryKey: ["mes-missions"], queryFn: () => pb.collection("missions").getFullList<Mission>({ expand: "id_client" }) });

  const liste = (missions.data ?? []).slice().sort((a, b) => (ORDRE[a.statut] ?? 9) - (ORDRE[b.statut] ?? 9));
  const entreprise = liste[0]?.expand?.id_client?.nom_entreprise ?? "";

  return (
    <section aria-labelledby="mes-missions-titre" className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 id="mes-missions-titre" className="text-[39px] max-sm:text-3xl">{TEXTES.titre}</h1>
        {entreprise && <p className="text-lg text-secondaire">{entreprise}</p>}
        <p className="text-secondaire">{TEXTES.intro}</p>
      </header>

      {missions.isPending ? <p role="status">Chargement de vos missions…</p>
        : missions.isError ? <p role="alert" className="text-corail">Impossible de charger vos missions pour le moment.</p>
        : liste.length === 0 ? <div className="rounded-[var(--radius-carte)] border border-ardoise bg-carte p-8"><p>{TEXTES.vide}</p></div>
        : (
          <ul className="flex flex-col gap-4">
            {liste.map((m) => {
              return (
                <li key={m.id} className="rounded-[var(--radius-carte)] border border-ardoise bg-carte p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    {m.code && <Badge variant="outline">{m.code}</Badge>}
                    {m.statut && <Badge variant="secondary">Statut : {m.statut}</Badge>}
                  </div>
                  <h2 className="mt-3 text-[25px]">{m.nom_mission || "Mission"}</h2>
                  {m.description && <p className="mt-3 whitespace-pre-line text-secondaire">{m.description}</p>}
                  <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="inline-flex items-center gap-1"><CalendarDays className="size-4" aria-hidden="true" /> Début : {date(m.date_debut)}</span>
                    <span>Fin prévue : {date(m.date_fin_prevue)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
