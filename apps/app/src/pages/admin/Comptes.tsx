import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Label, Select, formatDateCourte, toast } from "@crm/ui";
import { pb, messageErreur } from "../../lib/pb";
import { Bouton, CHAMP, EnTete } from "../../admin/ui";
import { useTitre } from "../../lib/marque";

/** Comptes clients : invitation (mail pour choisir le mot de passe) et liste. Pas d'inscription publique. */
export function Comptes() {
  useTitre("Comptes clients · Admin");
  const [envoi, setEnvoi] = useState(false);
  const q = useQuery({ queryKey: ["comptes_clients"], queryFn: () => pb.collection("comptes_clients").getFullList({ sort: "-created", expand: "id_contact" }) });
  const contacts = useQuery({ queryKey: ["options", "contacts-email"], queryFn: () => pb.collection("contacts").getFullList({ filter: 'email != ""', sort: "nom,prenom", fields: "id,code,prenom,nom,email,rattachement,id_client" }) });
  async function renvoyer(idContact: string) {
    try { await pb.send("/api/admin/inviter", { method: "POST", body: { contact_id: idContact } }); toast.success("Nouveau lien envoyé."); } catch (e) { toast.error(messageErreur(e)); }
  }
  async function inviter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setEnvoi(true);
    try {
      const r = await pb.send("/api/admin/inviter", { method: "POST", body: { contact_id: f.get("contact") } });
      toast.success(r.entreprise_visible ? "Invitation envoyée." : "Invitation envoyée. Il ne verra que ses propres devis tant que le rattachement de sa fiche n'est pas vérifié.");
      form.reset(); await q.refetch();
    }
    catch (err) { toast.error(messageErreur(err)); }
    finally { setEnvoi(false); }
  }
  const comptes = q.data ?? [];
  const TH = "px-2.5 py-2.5 font-medium whitespace-nowrap";
  return (
    <div className="min-h-screen">
      <EnTete titre="Comptes clients" />
      <p className="max-w-[70ch] px-6 pt-4 text-sm text-texte-2">Choisissez la fiche du client : il reçoit un mail pour choisir son mot de passe. Il voit ses devis envoyés et, si le rattachement de sa fiche est vérifié, les devis et missions de son entreprise.</p>
      <form onSubmit={inviter} className="grid gap-4 border-b border-filet px-6 py-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="inv-contact">Fiche du client</Label>
          <Select id="inv-contact" name="contact" required defaultValue="" className={CHAMP}>
            <option value="" disabled>Choisir…</option>
            {(contacts.data ?? []).map((c) => <option key={c.id} value={c.id}>{`${c.prenom} ${c.nom}`.trim()} · {c.email}{c.id_client && ["Existant", "Créé"].includes(c.rattachement) ? " (rattachement à vérifier)" : ""}</option>)}
          </Select>
        </div>
        <Bouton type="submit" ton="plein" disabled={envoi}>{envoi ? "Envoi…" : "Inviter"}</Bouton>
      </form>

      {q.isPending && <p role="status" className="px-6 py-4 text-texte-3">Chargement…</p>}
      {q.isError && (
        <div role="alert" className="flex items-center gap-4 border-b border-corail/40 bg-corail/10 px-6 py-3 text-corail-texte">
          La liste des comptes n’a pas pu être chargée : {messageErreur(q.error)}
          <button type="button" onClick={() => q.refetch()} className="ml-auto underline underline-offset-4">Réessayer</button>
        </div>
      )}
      {q.isSuccess && comptes.length === 0 && <p className="px-6 py-8 text-texte-2">Aucun compte client pour l’instant. Invitez un client avec le formulaire ci-dessus.</p>}
      {q.isSuccess && comptes.length > 0 && (
        <>
          <ul className="flex flex-col px-4 sm:hidden">
            {comptes.map((c) => (
              <li key={c.id} className="flex flex-col gap-1.5 border-b border-filet-faible py-3">
                <span className="font-medium break-all text-texte">{c.email}</span>
                <span className="chiffres text-[13px] text-texte-3">{c.expand?.id_contact?.code ?? "non reliée"} · {formatDateCourte(c.created)}</span>
                <div><Bouton onClick={() => renvoyer(c.id_contact)}>Renvoyer le lien</Bouton></div>
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto px-6 pt-1 max-sm:hidden">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Comptes clients</caption>
              <thead><tr className="text-left text-xs text-texte-3">
                <th scope="col" className={TH}>E-mail</th><th scope="col" className={TH}>Fiche</th><th scope="col" className={TH}>Créé le</th><th scope="col" className="px-2.5"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {comptes.map((c) => (
                  <tr key={c.id} className="border-t border-filet-faible transition-colors duration-[120ms] hover:bg-panneau">
                    <td className="h-11 px-2.5 text-texte">{c.email}</td>
                    <td className="px-2.5 text-texte-2">{c.expand?.id_contact?.code ?? "non reliée"}</td>
                    <td className="chiffres px-2.5 whitespace-nowrap text-texte-2">{formatDateCourte(c.created)}</td>
                    <td className="px-2.5 text-right"><Bouton className="h-8" onClick={() => renvoyer(c.id_contact)}>Renvoyer le lien</Bouton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
