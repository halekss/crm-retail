// Lignes de devis et de facture : totaux recalculés, TVA par taux, recopie acompte/solde/avoir, lignes figées.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const post = (chemin: string, body: object = {}) => pb.send(chemin, { method: "POST", body });
const montants = async (col: string, id: string) => {
  const r = await banc.admin.collection(col).getOne(id);
  return { ht: r.montant_ht, tva: r.montant_tva, ttc: r.montant_ttc };
};
const lignesDe = (champ: string, id: string) => banc.admin.collection("lignes").getFullList({ filter: `${champ} = "${id}"`, sort: "ordre" });

describe("lignes", () => {
  it("les totaux du devis suivent ses lignes, TVA calculée par taux", async () => {
    const c = await banc.admin.collection("contacts").create({ prenom: "Léa", email: `lea${Math.random()}@example.com` });
    const d = await banc.admin.collection("devis").create({ reference: "D-TEST-L1", id_contact: c.id, acompte_pourcentage: 30 });

    const l1 = await pb.collection("lignes").create({ id_devis: d.id, ordre: 0, designation: "Automatisation", quantite: 2, prix_unitaire_ht: 500, taux_tva: 20 });
    await pb.collection("lignes").create({ id_devis: d.id, ordre: 1, designation: "Formation", quantite: 1, prix_unitaire_ht: 300, taux_tva: 0 });
    expect(await montants("devis", d.id)).toEqual({ ht: 1300, tva: 200, ttc: 1500 });
    expect((await pb.collection("lignes").getOne(l1.id)).montant_ht).toBe(1000);

    await pb.collection("lignes").update(l1.id, { quantite: 3 });
    expect(await montants("devis", d.id)).toEqual({ ht: 1800, tva: 300, ttc: 2100 });
    const tmp = await pb.collection("lignes").create({ id_devis: d.id, ordre: 2, designation: "En trop", quantite: 1, prix_unitaire_ht: 99, taux_tva: 20 });
    await pb.collection("lignes").delete(tmp.id);
    expect(await montants("devis", d.id)).toEqual({ ht: 1800, tva: 300, ttc: 2100 });

    // Une ligne appartient à un seul parent et n'en change pas.
    await expect(pb.collection("lignes").create({ designation: "Orpheline", quantite: 1, prix_unitaire_ht: 1 })).rejects.toMatchObject({ status: 400 });

    // Devis validé : lignes figées.
    await banc.admin.collection("devis").update(d.id, { statut_validation: "Validé" });
    await expect(pb.collection("lignes").update(l1.id, { quantite: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(pb.collection("lignes").create({ id_devis: d.id, designation: "Ajout", quantite: 1, prix_unitaire_ht: 1 })).rejects.toMatchObject({ status: 400 });

    // Acompte 30 % : une ligne par taux (0 % : 90, 20 % : 450).
    const { id: acompteId } = await post(`/api/admin/devis/${d.id}/facturer`, { type: "Acompte" });
    expect((await lignesDe("id_facture", acompteId)).map((l) => [l.prix_unitaire_ht, l.taux_tva])).toEqual([[90, 0], [450, 20]]);
    expect(await montants("factures", acompteId)).toEqual({ ht: 540, tva: 90, ttc: 630 });

    // Solde : lignes du devis moins l'acompte, par taux.
    const { id: soldeId } = await post(`/api/admin/devis/${d.id}/facturer`, { type: "Solde" });
    expect((await lignesDe("id_facture", soldeId)).length).toBe(4);
    expect(await montants("factures", soldeId)).toEqual({ ht: 1260, tva: 210, ttc: 1470 });

    // Facture envoyée : lignes figées. Avoir : lignes inversées.
    await banc.admin.collection("factures").update(soldeId, { statut: "Envoyée", envoi_demande: false });
    const ls = await lignesDe("id_facture", soldeId);
    await expect(pb.collection("lignes").update(ls[0].id, { quantite: 9 })).rejects.toMatchObject({ status: 400 });
    const { id: avoirId } = await post(`/api/admin/factures/${soldeId}/avoir`);
    expect(await montants("factures", avoirId)).toEqual({ ht: -1260, tva: -210, ttc: -1470 });
  });
});
