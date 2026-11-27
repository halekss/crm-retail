// Commandes fournisseurs : brouillon, commande numérotée et envoyée, réception partielle puis totale, facture fournisseur.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

const GOTENBERG = process.env.GOTENBERG_URL ?? "http://127.0.0.1:3008";
const disponible = await fetch(`${GOTENBERG}/health`).then((r) => r.ok, () => false);

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc({ GOTENBERG_URL: GOTENBERG }); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const route = (id: string, action: string, body: object = {}) => pb.send(`/api/admin/commandes_fournisseurs/${id}/${action}`, { method: "POST", body });
const commande = (id: string) => pb.collection("commandes_fournisseurs").getOne(id);

describe("commandes fournisseurs", () => {
  it("brouillon → commandée et envoyée → reçue → facturée", async () => {
    const f = await pb.collection("fournisseurs").create({ nom: "Grossiste Martin", email: "commandes@grossiste.example", delai_paiement: 30 });
    const c = await pb.collection("commandes_fournisseurs").create({ id_fournisseur: f.id, date_livraison_prevue: "2026-12-10 00:00:00.000Z" });
    expect(c.statut).toBe("Brouillon");
    await expect(route(c.id, "commander")).rejects.toMatchObject({ status: 400 }); // aucun article

    const l1 = await pb.collection("lignes").create({ id_commande: c.id, ordre: 0, designation: "Cartons", quantite: 10, prix_unitaire_ht: 12, taux_tva: 20 });
    const l2 = await pb.collection("lignes").create({ id_commande: c.id, ordre: 1, designation: "Rubans", quantite: 4, prix_unitaire_ht: 5, taux_tva: 20 });
    expect(await commande(c.id)).toMatchObject({ montant_ht: 140, montant_ttc: 168 });

    // L'interface n'écrit pas le statut.
    await expect(pb.collection("commandes_fournisseurs").update(c.id, { statut: "Reçue" })).rejects.toMatchObject({ status: 400 });
    if (!disponible) return;

    const { reference } = await route(c.id, "commander", { envoyer: true });
    expect(reference).toMatch(/^CF-\d{4}-001$/);
    const passee = await commande(c.id);
    expect(passee).toMatchObject({ statut: "Commandée" });
    expect(passee.fichier).not.toBe("");
    expect(passee.date_envoi).not.toBe("");
    const mail = banc.mails.at(-1)!;
    expect(mail.a.join()).toContain("commandes@grossiste.example");
    expect(mail.contenu).toContain(`Commande-${reference}.pdf`);

    // Articles figés, commande non supprimable ; notes et date de livraison restent modifiables.
    await expect(pb.collection("lignes").update(l1.id, { quantite: 99 })).rejects.toMatchObject({ status: 400 });
    await expect(pb.collection("commandes_fournisseurs").delete(c.id)).rejects.toMatchObject({ status: 400 });
    await pb.collection("commandes_fournisseurs").update(c.id, { notes: "Livrer à l'atelier" });

    await expect(route(c.id, "recevoir", { quantites: { [l1.id]: 11 } })).rejects.toMatchObject({ status: 400 });
    expect(await route(c.id, "recevoir", { quantites: { [l1.id]: 6 } })).toMatchObject({ statut: "Reçue partiellement" });
    expect(await route(c.id, "recevoir", { tout: true })).toMatchObject({ statut: "Reçue" });
    expect((await pb.collection("lignes").getOne(l2.id)).quantite_recue).toBe(4);

    const { id_achat } = await route(c.id, "facturer");
    expect(await commande(c.id)).toMatchObject({ statut: "Facturée", id_achat });
    const achat = await pb.collection("achats").getOne(id_achat);
    expect(achat).toMatchObject({ statut: "À payer", id_fournisseur: f.id, montant_ttc: 168, description: `Commande ${reference}` });
    expect(achat.date_echeance).not.toBe("");
    await expect(route(c.id, "facturer")).rejects.toMatchObject({ status: 400 });
    await expect(route(c.id, "annuler")).rejects.toMatchObject({ status: 400 });
  });

  it("commande en retard de livraison : tâche « Relancer le fournisseur » ; annulation", async () => {
    const f = await pb.collection("fournisseurs").create({ nom: "Papeterie" });
    const c = await pb.collection("commandes_fournisseurs").create({ id_fournisseur: f.id, date_livraison_prevue: "2026-01-05 00:00:00.000Z" });
    await pb.collection("lignes").create({ id_commande: c.id, designation: "Ramettes", quantite: 5, prix_unitaire_ht: 4, taux_tva: 20 });
    if (!disponible) return;
    await expect(route(c.id, "commander", { envoyer: true })).rejects.toMatchObject({ status: 400 }); // pas d'e-mail
    await route(c.id, "commander");
    await pb.send("/api/admin/evenements/synchroniser", { method: "POST" });
    const t = await pb.collection("evenements").getFirstListItem(`id_commande = "${c.id}"`);
    expect(t.titre).toContain("Relancer le fournisseur");
    await route(c.id, "annuler");
    expect((await commande(c.id)).statut).toBe("Annulée");
    await pb.send("/api/admin/evenements/synchroniser", { method: "POST" });
    expect((await pb.collection("evenements").getOne(t.id)).etat).toBe("Faite");
  });
});
