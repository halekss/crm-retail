// Paiements multiples : acompte de paiement, reste à payer, facture payée quand tout est réglé, retour en arrière.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const payer = (id: string, body: object) => pb.send(`/api/admin/factures/${id}/payee`, { method: "POST", body });
const facture = (id: string) => banc.admin.collection("factures").getOne(id);

describe("paiements", () => {
  it("plusieurs paiements soldent la facture ; supprimer un paiement la rouvre", async () => {
    const a = banc.admin;
    const f = await a.collection("factures").create({ type: "Solde", statut: "Envoyée", reference: "F-TEST-P1", montant_ht: 1000, montant_tva: 200, montant_ttc: 1200 });

    await expect(payer(f.id, { mode_paiement: "Virement", montant: 0 })).rejects.toMatchObject({ status: 400 });
    await expect(payer(f.id, { mode_paiement: "Virement", montant: 1200.01 })).rejects.toMatchObject({ status: 400 });
    // Un paiement ne se crée pas directement, seulement par la route.
    await expect(pb.collection("paiements").create({ id_facture: f.id, date: "2026-11-01", montant: 1, mode: "Virement" })).rejects.toBeTruthy();

    await payer(f.id, { mode_paiement: "Chèque", montant: 500, date_paiement: "2026-11-10" });
    expect(await facture(f.id)).toMatchObject({ statut: "Envoyée", montant_regle: 500, date_paiement: "" });

    // Sans montant : le reste à payer (700).
    const { id: dernier } = await payer(f.id, { mode_paiement: "Virement", date_paiement: "2026-11-20" });
    expect(await facture(f.id)).toMatchObject({ statut: "Payée", montant_regle: 1200, mode_paiement: "Virement", date_paiement: "2026-11-20 00:00:00.000Z" });
    await expect(payer(f.id, { mode_paiement: "Virement", montant: 1 })).rejects.toMatchObject({ status: 400 });

    await pb.collection("paiements").delete(dernier);
    expect(await facture(f.id)).toMatchObject({ statut: "Envoyée", montant_regle: 500, date_paiement: "", mode_paiement: "" });

    // Facture annulée : ses paiements restent.
    await a.collection("factures").update(f.id, { statut: "Annulée" });
    const [reste] = await pb.collection("paiements").getFullList({ filter: `id_facture = "${f.id}"` });
    await expect(pb.collection("paiements").delete(reste.id)).rejects.toMatchObject({ status: 400 });
  });
});
