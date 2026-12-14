// Factures : acompte, solde, numéro à l'envoi, paiement, avoir, facture figée. Base de test vide, effets vérifiés en base.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, client, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const annee = String(new Date(Date.now() + 3600 * 1000).getUTCFullYear());
const post = (chemin: string, body: object = {}) => pb.send(chemin, { method: "POST", body });

async function devisValide(acompte: number | null) {
  const a = banc.admin;
  const cl = await a.collection("clients").create({ nom_entreprise: "Claire Martin", particulier: true });
  const c = await a.collection("contacts").create({ prenom: "Claire", email: `claire${Math.random()}@example.com`, id_client: cl.id });
  return a.collection("devis").create({ reference: `D-${annee}-${Math.floor(Math.random() * 900 + 100)}`, id_contact: c.id, montant_ht: 1500, montant_tva: 300, montant_ttc: 1800, statut_validation: "Validé", acompte_pourcentage: acompte });
}

describe("factures", () => {
  it("routes refusées sans compte et avec un compte client", async () => {
    for (const [m, chemin] of [["POST", "/api/admin/devis/x/facturer"], ["POST", "/api/admin/factures/x/envoyer"], ["POST", "/api/admin/factures/x/payee"], ["POST", "/api/admin/factures/x/avoir"], ["POST", "/api/interne/factures/x/pdf"]]) {
      const s = await client(banc.url).send(chemin, { method: m, body: {} }).then(() => 200, (e) => e.status);
      expect([401, 403], chemin).toContain(s);
    }
    expect((await client(banc.url).collection("factures").getList()).totalItems).toBe(0);
  });

  it("refuse de facturer un devis non validé ou sans acompte prévu", async () => {
    const d = await banc.admin.collection("devis").create({ montant_ttc: 100, statut_validation: "À traiter", acompte_pourcentage: 30 });
    await expect(post(`/api/admin/devis/${d.id}/facturer`, { type: "Acompte" })).rejects.toMatchObject({ status: 400 });
    const sans = await devisValide(null);
    await expect(post(`/api/admin/devis/${sans.id}/facturer`, { type: "Acompte" })).rejects.toMatchObject({ status: 400 });
  });

  it("acompte 30 %, envoi numéroté, paiement, puis solde = reste à payer", async () => {
    const d = await devisValide(30);
    const { id: acompteId } = await post(`/api/admin/devis/${d.id}/facturer`, { type: "Acompte" });
    const acompte = await banc.admin.collection("factures").getOne(acompteId);
    expect(acompte).toMatchObject({ type: "Acompte", statut: "Brouillon", montant_ht: 450, montant_tva: 90, montant_ttc: 540, id_devis: d.id, reference: "" });

    const envoi = await post(`/api/admin/factures/${acompteId}/envoyer`);
    expect(envoi.reference).toMatch(new RegExp(`^F-${annee}-\\d{3}$`));
    const envoyee = await banc.admin.collection("factures").getOne(acompteId);
    expect(envoyee).toMatchObject({ statut: "Envoyée" });
    expect(envoyee.fichier).not.toBe("");
    const mail = banc.mails.at(-1)!;
    expect(mail.a.join()).toContain("claire");
    expect(mail.contenu).toContain(`Facture-${envoi.reference}.pdf`);
    await expect(post(`/api/admin/factures/${acompteId}/envoyer`)).rejects.toMatchObject({ status: 400 });
    await expect(post(`/api/admin/factures/${acompteId}/payee`, { mode_paiement: "Bitcoin" })).rejects.toMatchObject({ status: 400 });
    await post(`/api/admin/factures/${acompteId}/payee`, { mode_paiement: "Virement", date_paiement: "2026-11-20" });
    expect(await banc.admin.collection("factures").getOne(acompteId)).toMatchObject({ statut: "Payée", mode_paiement: "Virement", date_paiement: "2026-11-20 00:00:00.000Z" });

    const { id: soldeId } = await post(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" });
    expect(await banc.admin.collection("factures").getOne(soldeId)).toMatchObject({ type: "Solde", montant_ht: 1050, montant_tva: 210, montant_ttc: 1260 });
    await expect(post(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" })).rejects.toMatchObject({ status: 400 });
  });

  it("les numéros se suivent et un brouillon supprimé ne laisse pas de trou", async () => {
    const d1 = await devisValide(null), d2 = await devisValide(null);
    const { id: brouillon } = await post(`/api/admin/devis/${d1.id}/facturer`, { type: "Solde" });
    await pb.collection("factures").delete(brouillon);
    const { id: a } = await post(`/api/admin/devis/${d2.id}/facturer`, { type: "Solde" });
    const avant = (await banc.admin.collection("factures").getFullList({ filter: "numero_facture > 0" })).length;
    const { reference } = await post(`/api/admin/factures/${a}/envoyer`);
    expect(Number(reference.slice(-3))).toBe(avant + 1);
  });

  it("une facture envoyée est figée (sauf les notes) et ne se supprime pas", async () => {
    const d = await devisValide(null);
    const { id } = await post(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" });
    await pb.collection("factures").update(id, { montant_ht: 1400 }); // brouillon : modifiable
    await post(`/api/admin/factures/${id}/envoyer`);
    await expect(pb.collection("factures").update(id, { montant_ht: 1 })).rejects.toMatchObject({ status: 400 });
    await pb.collection("factures").update(id, { notes: "Relancé par téléphone" });
    await expect(pb.collection("factures").delete(id)).rejects.toBeTruthy();
    expect((await banc.admin.collection("factures").getOne(id)).montant_ht).toBe(1400);
  });

  it("l'avoir reprend les montants en négatif ; la facture d'origine n'est annulée qu'à l'envoi de l'avoir", async () => {
    const d = await devisValide(null);
    const { id } = await post(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" });
    await expect(post(`/api/admin/factures/${id}/avoir`)).rejects.toMatchObject({ status: 400 }); // brouillon : on supprime
    await post(`/api/admin/factures/${id}/envoyer`);
    const statut = async () => (await banc.admin.collection("factures").getOne(id)).statut;

    // Avoir supprimé avant envoi : la facture reste due.
    const { id: abandon } = await post(`/api/admin/factures/${id}/avoir`);
    expect(await statut()).toBe("Envoyée");
    await pb.collection("factures").delete(abandon);
    expect(await statut()).toBe("Envoyée");

    const { id: avoirId } = await post(`/api/admin/factures/${id}/avoir`);
    expect(await banc.admin.collection("factures").getOne(avoirId)).toMatchObject({ type: "Avoir", statut: "Brouillon", montant_ttc: -1800, id_facture_origine: id });
    await expect(post(`/api/admin/factures/${id}/avoir`)).rejects.toMatchObject({ status: 400 }); // un seul avoir en préparation
    expect(await statut()).toBe("Envoyée");
    await post(`/api/admin/factures/${avoirId}/envoyer`);
    expect(await statut()).toBe("Annulée");
    expect((await banc.admin.collection("factures").getOne(avoirId)).reference).toMatch(/^F-/);
    // Le devis peut être refacturé une fois la facture annulée.
    await post(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" });
  });

  it("date et échéance fixées à l'envoi, délai du brouillon conservé : les numéros suivent l'ordre des dates", async () => {
    const d = await devisValide(null);
    const { id } = await post(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" });
    await pb.collection("factures").update(id, { date_facture: "2026-01-10 00:00:00.000Z", date_echeance: "2026-01-25 00:00:00.000Z" }); // 15 jours
    await post(`/api/admin/factures/${id}/envoyer`);
    const f = await banc.admin.collection("factures").getOne(id);
    const jour = (n: number) => new Date(Date.now() + 3600 * 1000 + n * 86400 * 1000).toISOString().slice(0, 10);
    expect(f.date_facture.slice(0, 10)).toBe(jour(0));
    expect(f.date_echeance.slice(0, 10)).toBe(jour(15));
  });
});

// PDF : exige Gotenberg (deploy/compose.local.yml) ; sinon ignoré. PDF_SORTIE=<dossier> garde les PDF pour les regarder.
const GOTENBERG = process.env.GOTENBERG_URL ?? "http://127.0.0.1:3008";
const gotenberg = await fetch(`${GOTENBERG}/health`).then((r) => r.ok).catch(() => false);
describe.skipIf(!gotenberg)("PDF des factures", () => {
  let banc2: Banc;
  beforeAll(async () => { banc2 = await demarrerBanc({ GOTENBERG_URL: GOTENBERG }); });
  afterAll(async () => banc2?.arreter());

  it("acompte et solde : une page, référence, acompte déduit sur le solde", async () => {
    const a = banc2.admin;
    const p = await a.collection("prestations").create({ nom: "Relances commerciales" });
    const cl = await a.collection("clients").create({ nom_entreprise: "Atelier <Test>", particulier: true });
    const c = await a.collection("contacts").create({ prenom: "Claire", nom: "Test", email: "claire@example.com", entreprise_saisie: "Atelier <Test>", id_client: cl.id });
    const d = await a.collection("devis").create({ reference: `D-${annee}-031`, id_contact: c.id, id_prestation: p.id, montant_ht: 1500, montant_tva: 300, montant_ttc: 1800, statut_validation: "Validé", acompte_pourcentage: 30 });
    const pb2 = await connecterAdmin(banc2);
    const envoyer = (ch: string, b = {}) => pb2.send(ch, { method: "POST", body: b });
    const { id: ac } = await envoyer(`/api/admin/devis/${d.id}/facturer`, { type: "Acompte" });
    await envoyer(`/api/admin/factures/${ac}/envoyer`);
    const { id: so } = await envoyer(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" });
    await envoyer(`/api/admin/factures/${so}/envoyer`);
    for (const [id, nom] of [[ac, "acompte"], [so, "solde"]]) {
      const r = await fetch(`${banc2.url}/api/interne/factures/${id}/pdf`, { method: "POST", headers: { Authorization: a.authStore.token } });
      expect(r.status).toBe(200);
      expect(r.headers.get("x-facture-reference")).toMatch(new RegExp(`^F-${annee}-\\d{3}$`));
      const pdf = Buffer.from(await r.arrayBuffer());
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length).toBe(1);
      if (process.env.PDF_SORTIE) (await import("node:fs")).writeFileSync(`${process.env.PDF_SORTIE}/facture-${nom}.pdf`, pdf);
      expect((await a.collection("factures").getOne(id)).fichier).toMatch(/\.pdf$/);
    }
  });
});
