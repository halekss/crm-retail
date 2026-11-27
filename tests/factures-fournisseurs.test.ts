// Factures fournisseurs : échéance selon le délai du fournisseur, lignes, paiements partiels, statut, tâche à l'échéance.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const payer = (id: string, body: object) => pb.send(`/api/admin/achats/${id}/payee`, { method: "POST", body });
const achat = (id: string) => pb.collection("achats").getOne(id);

describe("factures fournisseurs", () => {
  it("échéance, lignes, paiements partiels, statut et verrous", async () => {
    const f = await pb.collection("fournisseurs").create({ nom: "Grossiste Martin", delai_paiement: 30, email: "compta@grossiste.example" });
    const a = await pb.collection("achats").create({ description: "Réassort", reference: "FA-7781", date_achat: "2026-11-02 00:00:00.000Z", id_fournisseur: f.id });
    expect(a).toMatchObject({ statut: "À payer", date_echeance: "2026-12-02 00:00:00.000Z" });

    const l = await pb.collection("lignes").create({ id_achat: a.id, ordre: 0, designation: "Cartons", quantite: 10, prix_unitaire_ht: 12, taux_tva: 20 });
    await pb.collection("lignes").create({ id_achat: a.id, ordre: 1, designation: "Rubans", quantite: 4, prix_unitaire_ht: 5, taux_tva: 20 });
    expect(await achat(a.id)).toMatchObject({ montant_ht: 140, montant_tva: 28, montant_ttc: 168 });

    // L'interface n'écrit ni le statut ni le montant réglé.
    await expect(pb.collection("achats").update(a.id, { statut: "Payée" })).rejects.toMatchObject({ status: 400 });

    await expect(payer(a.id, { mode_paiement: "Virement", montant: 200 })).rejects.toMatchObject({ status: 400 });
    const { id: p1 } = await payer(a.id, { mode_paiement: "Virement", montant: 100, date_paiement: "2026-11-10" });
    expect(await achat(a.id)).toMatchObject({ statut: "À payer", montant_regle: 100 });

    // Déjà payé en partie : lignes figées, suppression refusée.
    await expect(pb.collection("lignes").update(l.id, { quantite: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(pb.collection("achats").delete(a.id)).rejects.toMatchObject({ status: 400 });

    await payer(a.id, { mode_paiement: "Carte" }); // le reste : 68 €
    expect(await achat(a.id)).toMatchObject({ statut: "Payée", montant_regle: 168 });
    await expect(payer(a.id, { mode_paiement: "Carte", montant: 1 })).rejects.toMatchObject({ status: 400 });

    await pb.collection("paiements").delete(p1);
    expect(await achat(a.id)).toMatchObject({ statut: "À payer", montant_regle: 68 });
  });

  it("achat sans lignes : montant saisi à la main ; tâche « Payer » à l'échéance", async () => {
    const a = await pb.collection("achats").create({ description: "Électricité", montant_ht: 50, montant_tva: 10, montant_ttc: 60, date_echeance: "2026-01-15 00:00:00.000Z" });
    expect(a.statut).toBe("À payer");
    await pb.send("/api/admin/evenements/synchroniser", { method: "POST" });
    const t = await pb.collection("evenements").getFirstListItem(`id_achat = "${a.id}"`);
    expect(t).toMatchObject({ titre: "Payer l'achat « Électricité »", etat: "À faire", origine: "Automatique" });

    await payer(a.id, { mode_paiement: "Virement" });
    expect((await achat(a.id)).statut).toBe("Payée");
    await pb.send("/api/admin/evenements/synchroniser", { method: "POST" });
    expect((await pb.collection("evenements").getOne(t.id)).etat).toBe("Faite");
  });

  it("un paiement appartient à un seul document", async () => {
    await expect(banc.admin.collection("paiements").create({ date: "2026-11-01", montant: 5, mode: "Autre" })).rejects.toMatchObject({ status: 400 });
  });
});
