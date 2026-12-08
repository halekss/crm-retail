import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileText } from "lucide-react";
import { Input, Label, Select, Textarea, cn, formatDateCourte, formatEuros, toast } from "@crm/ui";
import { pb, messageErreur } from "../lib/pb";
import type { Champ, Definition } from "./definitions";
import { depuisParis, versParis } from "./dates";
import { Bouton, CHAMP, EnTete, ZONE_TEXTE } from "./ui";
import { useTitre } from "../lib/marque";

type Enr = Record<string, any>;

function SelectLien({ champ, id, valeur }: { champ: Champ; id: string; valeur: string }) {
  const l = champ.lien!;
  const q = useQuery({ queryKey: ["options", l.collection], queryFn: () => pb.collection(l.collection).getFullList({ fields: `id,code,${l.libelle}`, sort: l.libelle, batch: 500 }), staleTime: 60_000 });
  if (q.isPending) return <Select id={id} disabled className={CHAMP}><option>Chargement…</option></Select>;
  // Rendu une fois les options connues : la valeur enregistrée est alors bien sélectionnée.
  // La clé force un nouvel élément : sans elle, React réutilise le <select> « Chargement… » et ignore defaultValue,
  // la liste reste sur « — » et un « Enregistrer » effacerait le lien.
  return (
    <Select key="pret" id={id} name={champ.nom} defaultValue={valeur} className={CHAMP}>
      <option value="">—</option>
      {(q.data ?? []).map((o) => <option key={o.id} value={o.id}>{[o[l.libelle], o.code].filter(Boolean).join(" · ") || o.id}</option>)}
    </Select>
  );
}

function LienFichier({ r, nom }: { r: Enr; nom: string }) {
  const jeton = useQuery({ queryKey: ["jeton-fichiers"], queryFn: () => pb.files.getToken(), refetchInterval: 60_000 });
  if (!r[nom]) return <p className="text-sm text-texte-3">Aucun fichier.</p>;
  if (!jeton.data) return null;
  return <a href={pb.files.getURL(r as any, r[nom], { token: jeton.data })} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-citron underline-offset-4 hover:underline"><FileText className="size-4" aria-hidden="true" /> Ouvrir {r[nom]}</a>;
}

/** Champ d'une fiche, selon son type. Le nom du champ PocketBase sert d'identifiant. */
function ChampFiche({ c, r }: { c: Champ; r: Enr }) {
  const id = `champ-${c.nom}`;
  const v = r[c.nom];
  const aide = c.aide ? <p id={`${id}-aide`} className="text-xs leading-snug text-texte-3">{c.aide}</p> : null;
  const desc = c.aide ? `${id}-aide` : undefined;
  const etiquette = "text-[13px] font-medium text-texte-2";
  if (c.type === "lecture") return <div className="flex flex-col gap-1.5"><span className={etiquette}>{c.label}</span><span className="chiffres flex min-h-9 items-center text-sm text-texte">{c.format === "euros" ? formatEuros(Number(v) || 0) : /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? formatDateCourte(v) : String(v || "—")}</span></div>;
  if (c.type === "fichier" && !c.depot) return <div className="flex flex-col gap-1.5"><span className={etiquette}>{c.label}</span><div className="flex min-h-9 items-center"><LienFichier r={r} nom={c.nom} /></div></div>;
  if (c.type === "fichier") return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className={etiquette}>{c.label}</Label>
      <LienFichier r={r} nom={c.nom} />
      <input id={id} name={c.nom} type="file" accept="application/pdf,image/jpeg,image/png" aria-describedby={desc}
        className="text-sm text-texte-3 file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-contour file:bg-panneau file:px-3 file:py-1.5 file:text-texte hover:file:border-texte-3" />
      {aide}
    </div>
  );
  if (c.type === "case") return <div className="flex flex-col justify-end gap-1.5"><div className="flex min-h-9 items-center gap-3"><input id={id} name={c.nom} type="checkbox" defaultChecked={!!v} className="size-[18px] accent-[#c8f135]" aria-describedby={desc} /><Label htmlFor={id} className="text-sm text-texte">{c.label}</Label></div>{aide}</div>;
  let input: ReactNode;
  if (c.type === "long") input = <Textarea id={id} name={c.nom} defaultValue={v ?? ""} rows={5} aria-describedby={desc} className={ZONE_TEXTE} />;
  else if (c.type === "choix") input = <Select id={id} name={c.nom} defaultValue={v ?? ""} className={CHAMP}><option value="">—</option>{c.options!.map((o) => <option key={o}>{o}</option>)}</Select>;
  else if (c.type === "choix-multiple") input = (
    <fieldset className="flex flex-wrap gap-x-4 gap-y-2" aria-describedby={desc}>
      <legend className="sr-only">{c.label}</legend>
      {c.options!.map((o) => <label key={o} className="flex items-center gap-2 text-sm text-texte"><input type="checkbox" name={c.nom} value={o} defaultChecked={(v ?? []).includes(o)} className="size-4 accent-[#c8f135]" />{o}</label>)}
    </fieldset>
  );
  else if (c.type === "date-heure") { const d = versParis(v); input = <Input id={id} name={c.nom} type="datetime-local" defaultValue={d ? `${d.jour}T${d.heure}` : ""} className={cn(CHAMP, "chiffres")} />; }
  else if (c.type === "lien") input = <SelectLien champ={c} id={id} valeur={v ?? ""} />;
  else if (c.type === "date") input = <Input id={id} name={c.nom} type="date" defaultValue={v ? String(v).slice(0, 10) : ""} className={cn(CHAMP, "chiffres")} />;
  else input = <Input id={id} name={c.nom} type={c.type === "email" ? "email" : c.type === "nombre" || c.type === "euros" ? "number" : "text"} step={c.type === "euros" ? "0.01" : undefined} defaultValue={v ?? ""} aria-describedby={desc} className={cn(CHAMP, (c.type === "nombre" || c.type === "euros") && "chiffres")} />;
  return <div className={`flex flex-col gap-1.5 ${c.type === "long" || c.type === "choix-multiple" ? "sm:col-span-2" : ""}`}><Label htmlFor={id} className={etiquette}>{c.label}</Label>{input}{aide}</div>;
}

function lireFormulaire(champs: Champ[], f: FormData): Enr {
  const out: Enr = {};
  for (const c of champs) {
    if (c.type === "lecture") continue;
    if (c.type === "fichier") {
      // Seulement si un fichier est choisi : sinon on garde celui déjà enregistré.
      const fichier = f.get(c.nom);
      if (c.depot && fichier instanceof File && fichier.size > 0) out[c.nom] = fichier;
      continue;
    }
    if (c.type === "case") out[c.nom] = f.get(c.nom) === "on";
    else if (c.type === "choix-multiple") out[c.nom] = f.getAll(c.nom).map(String);
    else if (c.type === "nombre" || c.type === "euros") out[c.nom] = f.get(c.nom) === "" ? null : Number(f.get(c.nom));
    else if (c.type === "date-heure") { const [j, h] = String(f.get(c.nom) ?? "").split("T"); out[c.nom] = j ? depuisParis(j, h) : ""; }
    else if (c.type === "date") out[c.nom] = f.get(c.nom) ? `${f.get(c.nom)} 00:00:00.000Z` : "";
    else out[c.nom] = String(f.get(c.nom) ?? "").trim();
  }
  return out;
}

export function Fiche({ def, slug, extra }: { def: Definition; slug: string; extra?: (r: Enr, recharger: () => void) => ReactNode }) {
  const { id } = useParams();
  const nouveau = id === "nouveau";
  const nav = useNavigate();
  const qc = useQueryClient();
  const [envoi, setEnvoi] = useState(false);
  const r = useQuery({ queryKey: [def.collection, "fiche", id], enabled: !nouveau, queryFn: () => pb.collection(def.collection).getOne(id!, { expand: def.expand }) });
  useTitre(`${nouveau ? "Nouveau" : r.data?.code || def.titre} · Admin`);

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnvoi(true);
    try {
      const corps = lireFormulaire(def.champs, new FormData(e.currentTarget));
      if (nouveau) {
        const cree = await pb.collection(def.collection).create(corps);
        toast.success("Fiche créée.");
        nav(`/admin/${slug}/${cree.id}`, { replace: true });
      } else {
        await pb.collection(def.collection).update(id!, corps);
        toast.success("Modifications enregistrées.");
        await r.refetch();
      }
      await qc.invalidateQueries({ queryKey: [def.collection] });
    } catch (err) { toast.error(messageErreur(err)); }
    finally { setEnvoi(false); }
  }

  const retour = <Link to={`/admin/${slug}`} className="inline-flex items-center gap-1 text-texte-2 no-underline hover:text-texte"><ArrowLeft className="size-4" aria-hidden="true" /> {def.titre}</Link>;
  if (!nouveau && r.isPending) return <div className="flex min-h-screen flex-col"><EnTete titre="Chargement…" precision={retour} /></div>;
  if (!nouveau && r.isError) return (
    <div className="flex min-h-screen flex-col"><EnTete titre={def.titre} precision={retour} />
      <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">La fiche n’a pas pu être chargée : {messageErreur(r.error)}<button type="button" onClick={() => r.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button></div>
    </div>
  );
  const enr: Enr = nouveau ? {} : r.data!;
  const titre = nouveau ? `Nouveau : ${def.titre.toLowerCase()}` : def.titreFiche?.(enr) || enr.code || enr.reference || enr.question || enr.nom || def.titre;
  return (
    <div className="flex min-h-screen flex-col">
      <EnTete titre={titre} precision={retour}>
        {def.champs.length > 0 && <Bouton ton="plein" type="submit" form="fiche" disabled={envoi}>{envoi ? "Enregistrement…" : nouveau ? "Créer" : "Enregistrer"}</Bouton>}
      </EnTete>
      {!nouveau && extra && <div className="flex flex-col gap-4 border-b border-filet px-6 py-4 empty:hidden">{extra(enr, () => r.refetch())}</div>}
      {def.champs.length > 0 && (
        <form id="fiche" onSubmit={enregistrer} className="grid max-w-[1100px] gap-x-6 gap-y-5 px-6 py-5 sm:grid-cols-2" key={enr.updated ?? "nouveau"}>
          {/* À la création, rien à montrer des champs que seul le serveur remplit (référence, statut, PDF…). */}
          {def.champs.filter((c) => !nouveau || (c.type !== "lecture" && (c.type !== "fichier" || c.depot))).map((c) => <ChampFiche key={c.nom} c={c} r={enr} />)}
          <div className="sm:col-span-2"><Bouton ton="plein" type="submit" disabled={envoi}>{envoi ? "Enregistrement…" : nouveau ? "Créer" : "Enregistrer"}</Bouton></div>
        </form>
      )}
    </div>
  );
}
