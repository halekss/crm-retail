import { useState } from "react";
import { Link, NavLink, Navigate, useNavigate, Outlet, Route, Routes } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, BarChart3, BookOpen, BellRing, Building2, CalendarClock, CalendarDays, ChartColumnBig, CircleCheck, ClipboardList, FileCheck2, FileText, Gauge, IdCard, Inbox, KanbanSquare, Landmark, Layers, Link2, ListChecks, LogOut, Menu, MessagesSquare, Package, PackageCheck, Percent, Radar, Receipt, ScrollText, Send, ShoppingCart, Trash2, Truck, Undo2, UserRound, UsersRound, X, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label, Logo, cn, formatDateCourte, formatEuros, toast } from "@crm/ui";
import { Garde } from "../composants/Garde";
import { ConnexionAdmin } from "../pages/admin/Connexion";
import { TableauDeBord } from "../pages/admin/TableauDeBord";
import { MissionControl } from "../pages/admin/MissionControl";
import { Pipeline } from "../pages/admin/Pipeline";
import { Comptes } from "../pages/admin/Comptes";
import { Chiffres } from "../pages/admin/Chiffres";
import { Registres } from "../pages/admin/Registres";
import { Taches } from "../pages/admin/Taches";
import { Agenda } from "../pages/admin/Agenda";
import { pb, messageErreur } from "../lib/pb";
import { deconnecter, useSession } from "../lib/session";
import { DEFINITIONS, enRetard, signe, stockBas } from "./definitions";
import { Liste } from "./Liste";
import { Bouton, CHAMP, Etiquette } from "./ui";
import { Fiche } from "./Fiche";
import { EditeurLignes } from "./Lignes";
import { useMarque } from "../lib/marque";

// Menu groupé (DESIGN.md) : aucune pastille ni compteur ; l'entrée active est en aplat citron.
const MENU: { groupe: string; entrees: [string, string, LucideIcon][] }[] = [
  { groupe: "Pilotage", entrees: [["", "Tableau de bord", Gauge], ["mission-control", "Mission control", Radar], ["agenda", "Agenda", CalendarDays], ["taches", "Tâches", ListChecks], ["relances", "Relances", CalendarClock], ["leads", "Leads à traiter", Inbox], ["rattachements", "Rattachements", Link2]] },
  { groupe: "Clients", entrees: [["pipeline", "Pipeline clients", KanbanSquare], ["clients", "Clients", Building2], ["contacts", "Contacts", UserRound], ["echanges", "Échanges", MessagesSquare]] },
  { groupe: "Ventes", entrees: [["devis", "Devis", FileText], ["factures", "Factures", Receipt], ["missions", "Missions", Layers], ["prestations", "Catalogue", Package]] },
  { groupe: "Achats", entrees: [["commandes_fournisseurs", "Commandes", ClipboardList], ["achats", "Factures fournisseurs", ShoppingCart], ["fournisseurs", "Fournisseurs", Truck], ["mouvements_stock", "Stock", ArrowLeftRight], ["categories", "Catégories", BarChart3]] },
  { groupe: "Argent", entrees: [["chiffres", "Chiffres", ChartColumnBig], ["registres", "Registres", BookOpen], ["taux_urssaf", "Taux URSSAF", Percent]] },
  { groupe: "Réglages", entrees: [["comptes", "Comptes clients", UsersRound], ["emetteur", "Émetteur", IdCard], ["journal", "Journal", ScrollText]] },
];

function MenuAdmin({ fermer }: { fermer: () => void }) {
  const { email } = useSession();
  return (
    <>
      <nav aria-label="Admin" className="flex flex-col gap-4">
        {MENU.map(({ groupe, entrees }) => (
          <div key={groupe} className="flex flex-col">
            <h2 className="mb-1 px-2.5 text-[11px] font-medium tracking-[.9px] text-texte-3 uppercase">{groupe}</h2>
            {entrees.map(([s, l, Icone]) => (
              <NavLink key={s} to={`/admin${s ? `/${s}` : ""}`} end={!s} onClick={fermer}
                className={({ isActive }) => cn("flex h-[34px] items-center gap-2.5 rounded-md px-2.5 text-[14.5px] no-underline transition-colors duration-[120ms]",
                  isActive ? "bg-citron font-medium text-sur-citron" : "text-texte-2 hover:bg-panneau hover:text-texte")}>
                <Icone className="size-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />{l}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-2 border-t border-filet px-2.5 pt-3 text-[13px]">
        <span className="truncate text-texte-3">{email}</span>
        <button type="button" onClick={deconnecter} className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-texte-2 hover:text-texte"><LogOut className="size-4" aria-hidden="true" /> Se déconnecter</button>
      </div>
    </>
  );
}

function CoqueAdmin() {
  const marque = useMarque();
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="admin flex min-h-screen max-lg:flex-col">
      <a href="#contenu" className="sr-only-focusable fixed left-4 top-4 z-50 rounded-md bg-citron px-4 py-2 font-medium text-sur-citron">Aller au contenu</a>
      <div className="flex items-center justify-between border-b border-filet px-4 py-3 lg:hidden">
        <span className="flex min-w-0 items-baseline gap-2"><Logo nom={marque} /><span className="shrink-0 text-xs text-texte-3">admin</span></span>
        <button type="button" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert} aria-controls="menu-admin" className="inline-flex h-9 items-center gap-2 rounded-md border border-contour px-3 text-sm">
          {ouvert ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}Menu
        </button>
      </div>
      <aside id="menu-admin" className={cn("flex w-[232px] shrink-0 flex-col gap-4 border-r border-filet px-3.5 py-[18px] lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto",
        "max-lg:w-full max-lg:border-r-0 max-lg:border-b", ouvert ? "max-lg:flex" : "max-lg:hidden")}>
        <div className="flex min-w-0 items-baseline gap-2 px-2.5 max-lg:hidden"><Logo nom={marque} /><span className="shrink-0 text-xs text-texte-3">admin</span></div>
        <MenuAdmin fermer={() => setOuvert(false)} />
      </aside>
      <main id="contenu" tabIndex={-1} className="min-w-0 flex-1"><Outlet /></main>
    </div>
  );
}

function BascullerCase({ r, champ, valeur, libelle }: { r: Record<string, any>; champ: string; valeur: unknown; libelle: string }) {
  const qc = useQueryClient();
  return <Bouton onClick={async () => {
    try { await pb.collection(r.collectionName).update(r.id, { [champ]: valeur }); toast.success("Enregistré."); await qc.invalidateQueries({ queryKey: [r.collectionName] }); }
    catch (e) { toast.error(messageErreur(e)); }
  }}>{libelle}</Bouton>;
}

function EnvoyerDevis({ r, recharger }: { r: Record<string, any>; recharger: () => void }) {
  if (r.statut_envoi === "Envoyé") return <p className="text-sm text-texte-3">Envoyé le {formatDateCourte(r.date_envoi)}.</p>;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-citron/40 bg-citron/[.06] px-4 py-3">
      <p className="mr-auto">Relu et prêt ? Le PDF part au client par e-mail, puis il est enregistré sur cette fiche.</p>
      <Bouton ton="plein" onClick={async () => {
        if (!confirm(`Envoyer le devis ${r.reference || r.code} au client ?`)) return;
        try { await pb.send(`/api/admin/devis/${r.id}/envoyer`, { method: "POST" }); toast.success("Devis envoyé au client."); recharger(); }
        catch (e) { toast.error(messageErreur(e)); }
      }}><Send aria-hidden="true" /> Valider et envoyer</Bouton>
    </div>
  );
}

function FacturerDevis({ r }: { r: Record<string, any> }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["factures", "devis", r.id], queryFn: () => pb.collection("factures").getFullList({ filter: `id_devis = "${r.id}"`, sort: "created" }) });
  if (r.statut_validation !== "Validé") return null;
  const factures = q.data ?? [];
  const actives = factures.filter((f) => f.statut !== "Annulée" && f.type !== "Avoir");
  const aSolde = actives.some((f) => f.type === "Solde");
  const creer = async (type: "Acompte" | "Solde") => {
    try {
      await pb.send(`/api/admin/devis/${r.id}/facturer`, { method: "POST", body: { type } });
      toast.success(type === "Acompte" ? "Facture d’acompte créée en brouillon." : "Facture de solde créée en brouillon.");
      await qc.invalidateQueries({ queryKey: ["factures"] });
    } catch (e) { toast.error(messageErreur(e)); }
  };
  return (
    <section aria-labelledby="titre-factures" className="rounded-md border border-filet px-4 py-3.5">
      <h2 id="titre-factures" className="text-xs font-medium tracking-[1px] text-texte-2 uppercase">Factures</h2>
      {factures.length === 0 ? <p className="mt-2 text-sm text-texte-3">Aucune facture pour ce devis.</p> : (
        <ul className="mt-3 flex flex-col gap-2">{factures.map((f) => <li key={f.id}><Link to={`/admin/factures/${f.id}`} className="text-citron">{f.type} {f.reference || "(brouillon)"}</Link> · {f.statut} · {Number(f.montant_ttc).toFixed(2).replace(".", ",")} € TTC</li>)}</ul>
      )}
      {!aSolde && (
        <div className="mt-4 flex flex-wrap gap-3">
          {r.acompte_pourcentage > 0 && !actives.some((f) => f.type === "Acompte") && <Bouton onClick={() => creer("Acompte")}><Receipt aria-hidden="true" /> Facturer l’acompte ({r.acompte_pourcentage} %)</Bouton>}
          <Bouton onClick={() => creer("Solde")}><Receipt aria-hidden="true" /> Facturer le solde</Bouton>
        </div>
      )}
    </section>
  );
}

function ActionsFacture({ r, recharger }: { r: Record<string, any>; recharger: () => void }) {
  const naviguer = useNavigate();
  const preparerAvoir = async () => {
    try {
      const { id } = await pb.send(`/api/admin/factures/${r.id}/avoir`, { method: "POST", body: {} });
      toast.success("Avoir créé en brouillon : la facture sera annulée quand vous l’enverrez.");
      naviguer(`/admin/factures/${id}`);
    }
    catch (e) { toast.error(messageErreur(e)); }
  };
  const action = async (chemin: string, message?: string, body?: object) => {
    try {
      const rep = await pb.send(`/api/admin/factures/${r.id}/${chemin}`, { method: "POST", body: body ?? {} });
      toast.success(chemin === "relancer" ? `Relance n° ${rep.niveau} envoyée.` : message!); recharger();
    }
    catch (e) { toast.error(messageErreur(e)); }
  };
  const nom = `${r.type === "Avoir" ? "l’avoir" : "la facture"} ${r.reference || "en brouillon"}`;
  if (r.statut === "Brouillon") {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-md border border-citron/40 bg-citron/[.06] px-4 py-3">
        <p className="mr-auto">Relue et prête ? Elle reçoit son numéro, le PDF part au client par e-mail, puis il est enregistré sur cette fiche.</p>
        <Bouton ton="plein" onClick={() => confirm(r.type === "Avoir" ? `Envoyer ${nom} au client ? La facture d’origine sera annulée.` : `Envoyer ${nom} au client ?`) && action("envoyer", r.type === "Avoir" ? "Avoir envoyé : la facture d’origine est annulée." : "Facture envoyée au client.")}><Send aria-hidden="true" /> Valider et envoyer</Bouton>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {enRetard(r) && <Relancer r={r} action={action} />}
      {r.type !== "Avoir" && <Paiements key={`${r.statut}-${r.montant_regle}`} collection="factures" r={r} action={action} recharger={recharger} />}
      {r.statut === "Annulée" && <p className="text-sm text-texte-3">Annulée par un avoir.</p>}
      {["Envoyée", "Payée"].includes(r.statut) && r.type !== "Avoir" && (
        <div><Bouton onClick={() => confirm(`Annuler ${nom} par un avoir ? L’avoir est créé en brouillon ; la facture est annulée quand vous l’envoyez.`) && preparerAvoir()}><Undo2 aria-hidden="true" /> Annuler par un avoir</Bouton></div>
      )}
    </div>
  );
}

/** Paiements d'une facture : réglé, reste à payer, liste (suppression en cas d'erreur de saisie) et saisie d'un paiement. */
function Paiements({ collection, r, action, recharger }: { collection: "factures" | "achats"; r: Record<string, any>; action: (chemin: string, message?: string, body?: object) => Promise<void>; recharger: () => void }) {
  const ttc = Number(r.montant_ttc) || 0;
  const regle = Number(r.montant_regle) || 0;
  const reste = Math.round((ttc - regle) * 100) / 100;
  const [montant, setMontant] = useState(reste.toFixed(2).replace(".", ","));
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState("Virement");
  const liste = useQuery({ queryKey: ["paiements", r.id, r.montant_regle], queryFn: () => pb.collection("paiements").getFullList({ filter: `${collection === "achats" ? "id_achat" : "id_facture"} = "${r.id}"`, sort: "date,created" }) });
  const paiements = liste.data ?? [];
  const achat = collection === "achats";
  const ouverte = r.statut === (achat ? "À payer" : "Envoyée");
  if (!ouverte && paiements.length === 0) return null;
  const supprimer = async (id: string) => {
    try { await pb.collection("paiements").delete(id); toast.success("Paiement supprimé."); recharger(); }
    catch (e) { toast.error(messageErreur(e)); }
  };
  return (
    <section aria-labelledby="titre-paiements" className="rounded-md border border-filet px-4 py-3.5">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="titre-paiements" className="mr-auto text-xs font-medium tracking-[1px] text-texte-2 uppercase">{achat ? "Paiements au fournisseur" : "Paiements"}</h2>
        <p className="text-sm text-texte-2">Réglé <span className="font-mono text-texte">{formatEuros(regle)}</span> sur <span className="font-mono">{formatEuros(ttc)}</span></p>
        {r.statut === "Payée" ? <p className="text-sm font-medium">Payée{r.date_paiement ? ` le ${formatDateCourte(r.date_paiement)}` : ""}</p>
          : <p className="text-sm">Reste à payer <span className="font-mono font-medium">{formatEuros(reste)}</span></p>}
      </div>
      {paiements.length > 0 && (
        <ul className="mt-3 flex flex-col divide-y divide-filet border-t border-filet">
          {paiements.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-1.5 text-sm">
              <span className="w-24 shrink-0">{formatDateCourte(p.date)}</span>
              <span className="mr-auto text-texte-2">{p.mode}</span>
              <span className="font-mono">{formatEuros(p.montant)}</span>
              {r.statut !== "Annulée" && (
                <button type="button" aria-label={`Supprimer le paiement du ${formatDateCourte(p.date)}`} title="Supprimer (erreur de saisie)" className="rounded p-1 text-texte-3 hover:bg-releve hover:text-corail-texte"
                  onClick={() => confirm(`Supprimer le paiement de ${formatEuros(p.montant)} du ${formatDateCourte(p.date)} ?`) && supprimer(p.id)}><Trash2 className="size-4" aria-hidden="true" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {ouverte && (
        <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); action("payee", "Paiement enregistré.", { montant: Number(montant.replace(/\s/g, "").replace(",", ".")), mode_paiement: mode, date_paiement: date }); }}>
          <div className="flex flex-col gap-1"><Label htmlFor="montant-paiement">{achat ? "Montant payé (€)" : "Montant reçu (€)"}</Label><Input id="montant-paiement" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} className={`${CHAMP} w-32 text-right font-mono`} required /></div>
          <div className="flex flex-col gap-1"><Label htmlFor="date-paiement">Date</Label><Input id="date-paiement" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={CHAMP} required /></div>
          <div className="flex flex-col gap-1"><Label htmlFor="mode-paiement">Mode</Label>
            <select id="mode-paiement" value={mode} onChange={(e) => setMode(e.target.value)} className="h-9 rounded-md border border-filet bg-panneau px-3 text-sm">
              {["Virement", "Chèque", "Carte", "Espèces", "Autre"].map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <Bouton ton="plein" type="submit"><CircleCheck aria-hidden="true" /> Enregistrer le paiement</Bouton>
        </form>
      )}
    </section>
  );
}

/** Paiements d'une facture fournisseur. */
function PaiementsAchat({ r, recharger }: { r: Record<string, any>; recharger: () => void }) {
  const action = async (chemin: string, message?: string, body?: object) => {
    try { await pb.send(`/api/admin/achats/${r.id}/${chemin}`, { method: "POST", body: body ?? {} }); toast.success(message!); recharger(); }
    catch (e) { toast.error(messageErreur(e)); }
  };
  return <Paiements key={`${r.statut}-${r.montant_regle}`} collection="achats" r={r} action={action} recharger={recharger} />;
}

/** Facture en retard : jours de retard, relances faites, bouton « Relancer » (mail au client, PDF joint). */
function Relancer({ r, action }: { r: Record<string, any>; action: (chemin: string, message?: string) => Promise<void> }) {
  const retard = Math.round((Date.now() - Date.parse(String(r.date_echeance).slice(0, 10))) / 86400000);
  const niveau = Number(r.niveau_relance) || 0;
  const suivante = ["un premier rappel", "une deuxième relance", "la dernière relance amiable"][niveau];
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-corail/50 bg-corail/[.06] px-4 py-3">
      <p className="mr-auto">
        <span className="font-medium text-corail-texte">En retard de {retard} jour{retard > 1 ? "s" : ""}</span>
        <span className="text-texte-2"> · {niveau ? `${niveau} relance${niveau > 1 ? "s" : ""} faite${niveau > 1 ? "s" : ""}, la dernière le ${formatDateCourte(r.date_derniere_relance)}` : "jamais relancée"}</span>
      </p>
      {niveau >= 3 ? <p className="text-sm text-texte-2">Trois relances faites : passez par un appel ou un courrier.</p>
        : <Bouton onClick={() => confirm(`Envoyer ${suivante} au client, avec la facture en pièce jointe ?`) && action("relancer")}><BellRing aria-hidden="true" /> Relancer</Bouton>}
    </div>
  );
}

/** Commande fournisseur : commander (avec ou sans envoi), réceptionner, facturer, annuler. */
function ActionsCommande({ r, recharger }: { r: Record<string, any>; recharger: () => void }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const lignes = useQuery({ queryKey: ["lignes", "commandes_fournisseurs", r.id], queryFn: () => pb.collection("lignes").getFullList({ filter: `id_commande = "${r.id}"`, sort: "ordre,created" }) });
  const [recu, setRecu] = useState<Record<string, string>>({});
  const agir = async (chemin: string, body: object, succes: (rep: any) => string) => {
    try {
      const rep = await pb.send(`/api/admin/commandes_fournisseurs/${r.id}/${chemin}`, { method: "POST", body });
      toast.success(succes(rep));
      await qc.invalidateQueries({ queryKey: ["lignes"] });
      if (chemin === "facturer") nav(`/admin/achats/${rep.id_achat}`); else recharger();
    } catch (e) { toast.error(messageErreur(e)); }
  };
  const apercu = async () => {
    try {
      const rep = await fetch(`/api/interne/commandes_fournisseurs/${r.id}/pdf`, { method: "POST", headers: { Authorization: pb.authStore.token } });
      if (!rep.ok) throw new Error();
      window.open(URL.createObjectURL(await rep.blob()), "_blank", "noopener");
    } catch { toast.error("L’aperçu du bon de commande n’a pas pu être généré."); }
  };
  const commander = (envoyer: boolean) => agir("commander", { envoyer }, (rep) => `Commande ${rep.reference} passée${envoyer ? " et envoyée au fournisseur" : ""}.`);
  const facturer = <Bouton onClick={() => confirm("Créer la facture fournisseur avec les articles de cette commande ?") && agir("facturer", {}, () => "Facture fournisseur créée.")}><ShoppingCart aria-hidden="true" /> Créer la facture fournisseur</Bouton>;
  const annuler = <Bouton ton="danger" onClick={() => confirm("Annuler cette commande ?") && agir("annuler", {}, () => "Commande annulée.")}><Undo2 aria-hidden="true" /> Annuler la commande</Bouton>;

  if (r.statut === "Brouillon") return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-citron/40 bg-citron/[.06] px-4 py-3">
      <p className="mr-auto">Ajoutez les articles, puis passez la commande : elle reçoit sa référence et son bon de commande en PDF.</p>
      <Bouton onClick={apercu}><FileText aria-hidden="true" /> Aperçu PDF</Bouton>
      <Bouton onClick={() => confirm("Passer la commande et envoyer le bon de commande au fournisseur ?") && commander(true)} ton="plein"><Send aria-hidden="true" /> Commander et envoyer au fournisseur</Bouton>
      <Bouton onClick={() => commander(false)}>Commander sans envoyer</Bouton>
    </div>
  );
  if (r.statut === "Facturée") return r.id_achat ? <Link to={`/admin/achats/${r.id_achat}`} className="text-citron">Voir la facture fournisseur</Link> : null;
  if (r.statut === "Annulée") return <p className="text-sm text-texte-3">Commande annulée.</p>;
  const enCours = r.statut !== "Reçue";
  const items = lignes.data ?? [];
  const quantites = () => Object.fromEntries(items.map((l) => [l.id, Number(recu[l.id] ?? l.quantite) || 0]));
  return (
    <div className="flex flex-col gap-4">
      {enCours && (
        <section aria-labelledby="titre-reception" className="rounded-md border border-filet px-4 py-3.5">
          <h2 id="titre-reception" className="text-xs font-medium tracking-[1px] text-texte-2 uppercase">Réception</h2>
          {items.length === 0 ? <p className="mt-2 text-sm text-texte-3">Aucun article.</p> : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead><tr className="text-left text-[13px] font-medium text-texte-2">
                  <th scope="col" className="p-1.5">Désignation</th><th scope="col" className="p-1.5 text-right max-sm:hidden">Commandé</th><th scope="col" className="p-1.5 text-right max-sm:hidden">Déjà reçu</th><th scope="col" className="p-1.5 text-right">Reçu au total</th>
                </tr></thead>
                <tbody>{items.map((l) => (
                  <tr key={l.id} className="border-t border-filet align-middle">
                    <td className="whitespace-pre-line p-1.5">{l.designation}<span className="mt-0.5 block text-xs text-texte-3 sm:hidden">Commandé {l.quantite} · déjà reçu {Number(l.quantite_recue) || 0}</span></td>
                    <td className="chiffres p-1.5 text-right max-sm:hidden">{l.quantite}</td>
                    <td className="chiffres p-1.5 text-right max-sm:hidden">{Number(l.quantite_recue) || 0}</td>
                    <td className="p-1.5 text-right"><Input type="number" min={0} step="any" aria-label={`Reçu au total : ${l.designation}`} value={recu[l.id] ?? String(l.quantite)} onChange={(e) => setRecu({ ...recu, [l.id]: e.target.value })} className={cn(CHAMP, "chiffres ml-auto w-24 text-right")} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <Bouton disabled={items.length === 0} onClick={() => agir("recevoir", { quantites: quantites() }, () => "Réception enregistrée.")}><PackageCheck aria-hidden="true" /> Enregistrer la réception</Bouton>
            <Bouton disabled={items.length === 0} onClick={() => agir("recevoir", { tout: true }, () => "Réception enregistrée.")}>Tout reçu</Bouton>
          </div>
        </section>
      )}
      <div className="flex flex-wrap gap-3">{facturer}{annuler}</div>
    </div>
  );
}

function EffacerContact({ r }: { r: Record<string, any> }) {
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const echanges = useQuery({ queryKey: ["echanges", "contact", r.id], queryFn: () => pb.collection("echanges").getFullList({ filter: `id_contact = "${r.id}"`, sort: "-date_echange" }) });
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="titre-echanges" className="rounded-md border border-filet px-4 py-3.5">
        <h2 id="titre-echanges" className="text-xs font-medium tracking-[1px] text-texte-2 uppercase">Échanges</h2>
        {(echanges.data ?? []).length === 0 ? <p className="mt-2 text-sm text-texte-3">Aucun échange.</p> : (
          <ul className="mt-3 flex flex-col gap-2">{echanges.data!.map((x) => <li key={x.id}><Link to={`/admin/echanges/${x.id}`} className="text-citron">{x.code}</Link> · {formatDateCourte(x.date_echange)} · {x.type} · <span className="text-secondaire">{String(x.resume).slice(0, 120)}</span></li>)}</ul>
        )}
      </section>
      <div><Bouton ton="danger" onClick={() => setOuvert(true)}><Trash2 aria-hidden="true" /> Effacer ce contact (RGPD)</Bouton></div>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Effacer {r.code}</DialogTitle>
            <DialogDescription>Le contact, ses échanges et son compte client sont supprimés. Ses devis sont gardés 10 ans (obligation comptable), sans lien vers la personne. Action définitive.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2"><Label htmlFor="confirmation">Recopiez {r.code} pour confirmer</Label><Input id="confirmation" value={saisie} onChange={(e) => setSaisie(e.target.value)} autoComplete="off" /></div>
          <DialogFooter>
            <Bouton onClick={() => setOuvert(false)}>Annuler</Bouton>
            <Bouton ton="danger" disabled={saisie !== r.code} onClick={async () => {
              try { const b = await pb.send(`/api/admin/effacer/${r.id}`, { method: "POST", body: { confirmation: saisie } }); toast.success(`Effacé : ${b.echanges} échange(s), ${b.devis_gardes} devis gardé(s).`); location.assign("/admin/contacts"); }
              catch (e) { toast.error(messageErreur(e)); }
            }}>Effacer définitivement</Bouton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Stock d'un produit : niveau, inventaire, correction (écart signé + motif) et 20 derniers mouvements. Rien pour un service. */
function StockProduit({ r, recharger }: { r: Record<string, any>; recharger: () => void }) {
  const qc = useQueryClient();
  const [compte, setCompte] = useState("");
  const [ecart, setEcart] = useState("");
  const [motif, setMotif] = useState("");
  const liste = useQuery({ queryKey: ["mouvements_stock", r.id, r.stock_actuel], enabled: r.type === "Produit", queryFn: () => pb.collection("mouvements_stock").getList(1, 20, { filter: `id_prestation = "${r.id}"`, sort: "-created" }) });
  if (r.type !== "Produit") return null;
  const nombre = (t: string) => Number(t.replace(/\s/g, "").replace(",", "."));
  const envoyer = async (body: object, message: string, vider: () => void) => {
    try {
      await pb.send(`/api/admin/prestations/${r.id}/stock`, { method: "POST", body });
      toast.success(message); vider();
      await qc.invalidateQueries({ queryKey: ["mouvements_stock"] }); recharger();
    } catch (e) { toast.error(messageErreur(e)); }
  };
  const champ = (id: string, label: string, v: string, set: (t: string) => void, classe: string, extra?: object) =>
    <div className="flex flex-col gap-1"><Label htmlFor={id}>{label}</Label><Input id={id} value={v} onChange={(e) => set(e.target.value)} className={`${CHAMP} ${classe}`} required {...extra} /></div>;
  return (
    <section aria-labelledby="titre-stock" className="rounded-md border border-filet px-4 py-3.5">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="titre-stock" className="mr-auto text-xs font-medium tracking-[1px] text-texte-2 uppercase">Stock</h2>
        <p className="chiffres font-titres text-[32px] leading-[1.05] font-bold tracking-[-.6px]">{Number(r.stock_actuel) || 0}</p>
        {stockBas(r) && <Etiquette ton="alerte">sous le seuil de réapprovisionnement</Etiquette>}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-8 gap-y-4">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); envoyer({ mode: "inventaire", quantite: nombre(compte) }, "Inventaire enregistré.", () => setCompte("")); }}>
          {champ("stock-compte", "Inventaire : stock compté", compte, setCompte, "w-32 text-right font-mono", { inputMode: "decimal" })}
          <Bouton type="submit">Enregistrer l’inventaire</Bouton>
        </form>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); envoyer({ mode: "correction", quantite: nombre(ecart), motif }, "Correction enregistrée.", () => { setEcart(""); setMotif(""); }); }}>
          {champ("stock-ecart", "Correction : écart (+ ou −)", ecart, setEcart, "w-32 text-right font-mono", { inputMode: "decimal" })}
          {champ("stock-motif", "Motif", motif, setMotif, "w-56")}
          <Bouton type="submit">Enregistrer la correction</Bouton>
        </form>
      </div>
      {(liste.data?.items ?? []).length > 0 && (
        <ul className="mt-4 flex flex-col divide-y divide-filet border-t border-filet">
          {liste.data!.items.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 py-1.5 text-sm">
              <span className="w-24 shrink-0 text-texte-2">{formatDateCourte(m.date)}</span>
              <span className="w-24 shrink-0"><Etiquette>{m.type}</Etiquette></span>
              <span className="chiffres w-16 shrink-0 text-right font-mono">{signe(m.quantite)}</span>
              <span className="mr-auto min-w-0 text-texte-2">{m.motif}</span>
              {m.id_commande && <Link to={`/admin/commandes_fournisseurs/${m.id_commande}`} className="text-citron">Commande</Link>}
              {m.id_facture && <Link to={`/admin/factures/${m.id_facture}`} className="text-citron">Facture</Link>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const EXTRAS: Record<string, (r: Record<string, any>, recharger: () => void) => React.ReactNode> = {
  devis: (r, recharger) => <><EditeurLignes parent="devis" r={r} recharger={recharger} /><EnvoyerDevis r={r} recharger={recharger} /><FacturerDevis r={r} /></>,
  factures: (r, recharger) => <><EditeurLignes parent="factures" r={r} recharger={recharger} /><ActionsFacture r={r} recharger={recharger} /></>,
  achats: (r, recharger) => <><EditeurLignes parent="achats" r={r} recharger={recharger} /><PaiementsAchat r={r} recharger={recharger} /></>,
  commandes_fournisseurs: (r, recharger) => <><EditeurLignes parent="commandes_fournisseurs" r={r} recharger={recharger} /><ActionsCommande r={r} recharger={recharger} /></>,
  prestations: (r, recharger) => <StockProduit r={r} recharger={recharger} />,
  contacts: (r) => <EffacerContact r={r} />,
  leads: (r) => <EffacerContact r={r} />,
};
const ACTIONS: Record<string, (r: Record<string, any>) => React.ReactNode> = {
  relances: (r) => <BascullerCase r={r} champ="relance_faite" valeur={true} libelle="Marquer faite" />,
  rattachements: (r) => <BascullerCase r={r} champ="rattachement" valeur="Vérifié" libelle="Marquer vérifié" />,
};

export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="connexion" element={<ConnexionAdmin />} />
      <Route element={<Garde role="admin"><CoqueAdmin /></Garde>}>
        <Route index element={<TableauDeBord />} />
        <Route path="mission-control" element={<MissionControl />} />
        <Route path="pipeline" element={<Pipeline />} />
        <Route path="comptes" element={<Comptes />} />
        <Route path="chiffres" element={<Chiffres />} />
        <Route path="registres" element={<Registres />} />
        <Route path="taches" element={<Taches />} />
        <Route path="agenda" element={<Agenda />} />
        {Object.entries(DEFINITIONS).map(([slug, def]) => [
          <Route key={slug} path={slug} element={<Liste key={slug} def={def} slug={slug} actions={ACTIONS[slug]} />} />,
          <Route key={`${slug}-fiche`} path={`${slug}/:id`} element={<Fiche def={def} slug={slug} extra={EXTRAS[slug]} />} />,
        ])}
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}
