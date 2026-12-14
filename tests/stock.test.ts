// Stock : entrées à la réception, sorties à l'envoi d'une facture, retour sur avoir, inventaire, correction, réapprovisionnement.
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

const post = (chemin: string, body: object = {}) => pb.send(chemin, { method: "POST", body });
const stock = async (id: string) => (await pb.collection("prestations").getOne(id)).stock_actuel;
const mouvements = (id: string) => pb.collection("mouvements_stock").getFullList({ filter: `id_prestation = "${id}"`, sort: "created" });

describe("stock", () => {
  it("inventaire, correction, verrous ; un service n'a pas de stock", async () => {
    const service = await pb.collection("prestations").create({ nom: "Pose", type: "Service" });
    await expect(post(`/api/admin/prestations/${service.id}/stock`, { mode: "inventaire", quantite: 3 })).rejects.toMatchObject({ status: 400 });

    const p = await pb.collection("prestations").create({ nom: "Carton 60x40", type: "Produit", reference: "CART-60", prix_base: 2.5, prix_achat: 1.2, seuil_alerte: 5 });
    expect(await post(`/api/admin/prestations/${p.id}/stock`, { mode: "inventaire", quantite: 20 })).toMatchObject({ stock: 20 });
    await expect(post(`/api/admin/prestations/${p.id}/stock`, { mode: "correction", quantite: -2 })).rejects.toMatchObject({ status: 400 }); // motif obligatoire
    expect(await post(`/api/admin/prestations/${p.id}/stock`, { mode: "correction", quantite: -2, motif: "Casse" })).toMatchObject({ stock: 18 });
    expect((await mouvements(p.id)).map((m) => [m.type, m.quantite])).toEqual([["Inventaire", 20], ["Correction", -2]]);

    // L'interface n'écrit ni le stock ni les mouvements.
    await expect(pb.collection("prestations").update(p.id, { stock_actuel: 99 })).rejects.toMatchObject({ status: 400 });
    await expect(pb.collection("mouvements_stock").create({ id_prestation: p.id, quantite: 1, type: "Correction", date: "2026-11-01" })).rejects.toBeTruthy();
  });

  it("réception d'une commande (+), facture envoyée (−), avoir (+), réapprovisionnement", async () => {
    if (!disponible) return;
    const p = await pb.collection("prestations").create({ nom: "Rouleau adhésif", type: "Produit", prix_base: 4, seuil_alerte: 5 });
    const f = await pb.collection("fournisseurs").create({ nom: "Emballages SA" });
    const c = await pb.collection("commandes_fournisseurs").create({ id_fournisseur: f.id });
    const lc = await pb.collection("lignes").create({ id_commande: c.id, designation: "Rouleau adhésif", quantite: 10, prix_unitaire_ht: 1.5, taux_tva: 20, id_prestation: p.id });
    await pb.collection("lignes").create({ id_commande: c.id, designation: "Port", quantite: 1, prix_unitaire_ht: 8, taux_tva: 20 });
    await post(`/api/admin/commandes_fournisseurs/${c.id}/commander`);
    await post(`/api/admin/commandes_fournisseurs/${c.id}/recevoir`, { quantites: { [lc.id]: 6 } });
    expect(await stock(p.id)).toBe(6);
    await post(`/api/admin/commandes_fournisseurs/${c.id}/recevoir`, { tout: true });
    expect(await stock(p.id)).toBe(10);

    const cl = await pb.collection("clients").create({ nom_entreprise: "Léa Petit", particulier: true });
    const contact = await pb.collection("contacts").create({ prenom: "Léa", email: `lea${Math.random()}@example.com`, id_client: cl.id });
    const fa = await banc.admin.collection("factures").create({ type: "Solde", statut: "Brouillon", id_contact: contact.id, date_echeance: "2026-12-31 00:00:00.000Z" });
    await pb.collection("lignes").create({ id_facture: fa.id, designation: "Rouleau adhésif", quantite: 7, prix_unitaire_ht: 4, taux_tva: 20, id_prestation: p.id });
    await post(`/api/admin/factures/${fa.id}/envoyer`);
    expect(await stock(p.id)).toBe(3);

    // Sous le seuil (5) : tâche « Réapprovisionner ».
    await post("/api/admin/evenements/synchroniser");
    const t = await pb.collection("evenements").getFirstListItem(`id_prestation = "${p.id}"`);
    expect(t.titre).toBe("Réapprovisionner « Rouleau adhésif » (stock : 3)");

    // Avoir envoyé : la marchandise revient en stock ; la tâche se ferme.
    const { id: avoirId } = await post(`/api/admin/factures/${fa.id}/avoir`);
    await post(`/api/admin/factures/${avoirId}/envoyer`);
    expect(await stock(p.id)).toBe(10);
    await post("/api/admin/evenements/synchroniser");
    expect((await pb.collection("evenements").getOne(t.id)).etat).toBe("Faite");
    expect((await mouvements(p.id)).map((m) => m.type)).toEqual(["Réception", "Réception", "Vente", "Retour"]);
  });
});
