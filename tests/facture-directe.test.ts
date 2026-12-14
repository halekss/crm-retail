// Facture directe (sans devis) et mentions obligatoires contrôlées à l'envoi : client pro (B2B) ou particulier.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const post = (chemin: string, body: object = {}) => pb.send(chemin, { method: "POST", body });
const message = (p: Promise<unknown>) => p.then(() => "", (e) => String(e.response?.message ?? e));

async function clientEtContact(champs: object) {
  const cl = await banc.admin.collection("clients").create({ nom_entreprise: `Société ${Math.random()}`, ...champs });
  const ct = await banc.admin.collection("contacts").create({ prenom: "Lea", email: `lea${Math.random()}@example.com`, id_client: cl.id });
  return { cl, ct };
}

async function produit(type: "Produit" | "Service") {
  return banc.admin.collection("prestations").create({ nom: `${type} ${Math.random()}`, type, prix_base: 100 });
}

describe("facture directe", () => {
  it("créée depuis l'interface : brouillon de type Facture, sans numéro, quoi qu'on envoie", async () => {
    const { cl, ct } = await clientEtContact({ adresse_livraison: "Entrepôt, 2 quai Nord" });
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id, type: "Solde", statut: "Payée", numero_facture: 99, reference: "F-1999-999" });
    expect(f).toMatchObject({ type: "Facture", statut: "Brouillon", numero_facture: 0, reference: "", adresse_livraison: "Entrepôt, 2 quai Nord" });
    expect(f.date_facture).not.toBe("");
    expect(f.date_echeance).not.toBe("");
  });

  it("client pro : refuse l'envoi tant que SIREN, adresse et catégorie manquent ; catégorie déduite des articles", async () => {
    const { cl, ct } = await clientEtContact({});
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
    const p = await produit("Produit");
    await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Carton", quantite: 2, prix_unitaire_ht: 50, taux_tva: 20, id_prestation: p.id });

    const refus = await message(post(`/api/admin/factures/${f.id}/envoyer`));
    expect(refus).toContain("SIREN du client");
    expect(refus).toContain("adresse de facturation du client");
    expect(refus).not.toContain("catégorie"); // déduite : un seul produit
    expect(await pb.collection("factures").getOne(f.id)).toMatchObject({ statut: "Brouillon", reference: "" });

    await banc.admin.collection("clients").update(cl.id, { siren: "987654321", adresse_facturation: "3 rue du Client, 69000 Lyon" });
    const { reference } = await post(`/api/admin/factures/${f.id}/envoyer`);
    expect(reference).toMatch(/^F-\d{4}-\d{3}$/);
    expect(await pb.collection("factures").getOne(f.id)).toMatchObject({ statut: "Envoyée", categorie_operation: "Livraison de biens", montant_ttc: 120 });
  });

  it("produit + service : Mixte ; ligne libre sans article : catégorie à choisir", async () => {
    const { cl, ct } = await clientEtContact({ siren: "111222333", adresse_facturation: "Lyon" });
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
    for (const t of ["Produit", "Service"] as const) await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: t, quantite: 1, prix_unitaire_ht: 10, taux_tva: 20, id_prestation: (await produit(t)).id });
    await post(`/api/admin/factures/${f.id}/envoyer`);
    expect((await pb.collection("factures").getOne(f.id)).categorie_operation).toBe("Mixte");

    const g = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
    await pb.collection("lignes").create({ id_facture: g.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    expect(await message(post(`/api/admin/factures/${g.id}/envoyer`))).toContain("catégorie d'opération");
  });

  it("client particulier : pas de mentions B2B, ni pénalités sur le PDF", async () => {
    const { cl, ct } = await clientEtContact({ particulier: true });
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
    await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    await expect(post(`/api/admin/factures/${f.id}/envoyer`)).resolves.toMatchObject({ ok: true });
  });

  it("émetteur incomplet : aucune facture ne part", async () => {
    const [em] = await banc.admin.collection("emetteur").getFullList();
    await banc.admin.collection("emetteur").update(em.id, { siren: "", numero_tva: "" });
    const { cl, ct } = await clientEtContact({ particulier: true });
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
    await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    const refus = await message(post(`/api/admin/factures/${f.id}/envoyer`));
    expect(refus).toContain("SIREN de l'émetteur");
    expect(refus).toContain("n° de TVA de l'émetteur");
    await expect(banc.admin.collection("emetteur").update(em.id, { siren: "12345" })).rejects.toBeTruthy(); // 9 chiffres
    await banc.admin.collection("emetteur").update(em.id, { siren: "123456789", numero_tva: "FR12123456789" });
  });

  it("numérotation : une seule suite pour factures directes et factures de devis", async () => {
    const { cl, ct } = await clientEtContact({ particulier: true });
    const refs: string[] = [];
    for (let i = 0; i < 2; i++) {
      const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
      await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
      refs.push((await post(`/api/admin/factures/${f.id}/envoyer`)).reference);
    }
    const toutes = await pb.collection("factures").getFullList({ filter: "numero_facture > 0", sort: "numero_facture" });
    expect(toutes.map((x) => x.numero_facture)).toEqual(toutes.map((_, i) => i + 1));
    expect(refs[1]).not.toBe(refs[0]);
  });

  it("sans fiche client : refusée ; la fiche du contact est reprise s'il en a une", async () => {
    const seul = await banc.admin.collection("contacts").create({ prenom: "Sans", email: `sans${Math.random()}@example.com` });
    const f = await pb.collection("factures").create({ id_contact: seul.id });
    await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    expect(await message(post(`/api/admin/factures/${f.id}/envoyer`))).toContain("fiche client");

    const { cl, ct } = await clientEtContact({ particulier: true });
    const g = await pb.collection("factures").create({ id_contact: ct.id });
    await pb.collection("lignes").create({ id_facture: g.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    await post(`/api/admin/factures/${g.id}/envoyer`);
    expect((await pb.collection("factures").getOne(g.id)).id_client).toBe(cl.id);
  });

  it("client pro : pénalités de retard et escompte exigés sur la fiche émetteur", async () => {
    const [em] = await banc.admin.collection("emetteur").getFullList();
    const avant = { penalites_retard: em.penalites_retard, escompte: em.escompte };
    await banc.admin.collection("emetteur").update(em.id, { penalites_retard: "", escompte: "" });
    const { cl, ct } = await clientEtContact({ siren: "111222333", adresse_facturation: "Lyon" });
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id, categorie_operation: "Prestation de services" });
    await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    const refus = await message(post(`/api/admin/factures/${f.id}/envoyer`));
    expect(refus).toContain("pénalités de retard");
    expect(refus).toContain("escompte");
    await banc.admin.collection("emetteur").update(em.id, avant);
    await expect(post(`/api/admin/factures/${f.id}/envoyer`)).resolves.toMatchObject({ ok: true });
  });

  it("franchise en base : TVA refusée, pas de n° de TVA exigé à 0 %", async () => {
    const [em] = await banc.admin.collection("emetteur").getFullList();
    await banc.admin.collection("emetteur").update(em.id, { franchise_tva: true, numero_tva: "" });
    const { cl, ct } = await clientEtContact({ particulier: true });
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
    const l = await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    const refus = await message(post(`/api/admin/factures/${f.id}/envoyer`));
    expect(refus).toContain("franchise en base");
    expect(refus).not.toContain("n° de TVA");
    await pb.collection("lignes").update(l.id, { taux_tva: 0 });
    await expect(post(`/api/admin/factures/${f.id}/envoyer`)).resolves.toMatchObject({ ok: true });
    await banc.admin.collection("emetteur").update(em.id, { franchise_tva: false, numero_tva: "FR12123456789" });
  });

  it("facture à lignes : ses montants ne s'écrivent pas à la main", async () => {
    const { cl, ct } = await clientEtContact({ particulier: true });
    const f = await pb.collection("factures").create({ id_client: cl.id, id_contact: ct.id });
    await pb.collection("lignes").create({ id_facture: f.id, ordre: 1, designation: "Libre", quantite: 1, prix_unitaire_ht: 10, taux_tva: 20 });
    await expect(pb.collection("factures").update(f.id, { montant_ht: 1, montant_ttc: 1 })).rejects.toMatchObject({ status: 400 });
    await pb.collection("factures").update(f.id, { notes: "ok" }); // le reste du brouillon se modifie
    expect(await pb.collection("factures").getOne(f.id)).toMatchObject({ montant_ht: 10, montant_ttc: 12 });
  });
});
