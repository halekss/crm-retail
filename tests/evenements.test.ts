// Événements : réservés à l'admin, tâches automatiques créées une seule fois et closes quand la situation est réglée.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, client, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const synchroniser = () => pb.send("/api/admin/evenements/synchroniser", { method: "POST" });
const auto = (cle: string) => banc.admin.collection("evenements").getFirstListItem(`declencheur = "${cle}"`);
const hier = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

describe("événements", () => {
  it("réservés à l'admin : visiteur et client ne voient ni ne créent rien", async () => {
    await expect(client(banc.url).send("/api/admin/evenements/synchroniser", { method: "POST" })).rejects.toMatchObject({ status: 401 });
    const anon = client(banc.url);
    expect((await anon.collection("evenements").getList()).totalItems).toBe(0);
    await expect(anon.collection("evenements").create({ titre: "x", type: "Tâche" })).rejects.toBeTruthy();
  });

  it("un rendez-vous créé à la main est « À faire », origine « Manuelle » ; « Faite » pose la date de réalisation", async () => {
    const r = await pb.collection("evenements").create({ titre: "Point GreenFoods", type: "Rendez-vous", debut: "2026-11-25 09:30:00.000Z" });
    expect(r).toMatchObject({ etat: "À faire", origine: "Manuelle", date_faite: "" });
    const fait = await pb.collection("evenements").update(r.id, { etat: "Faite" });
    expect(fait.date_faite).not.toBe("");
    expect((await pb.collection("evenements").update(r.id, { etat: "À faire" })).date_faite).toBe("");
  });

  it("devis à vérifier, facture en retard et relance échue donnent une tâche chacun, une seule fois", async () => {
    const a = banc.admin;
    const c = await a.collection("contacts").create({ prenom: "Claire", email: "claire@example.com" });
    const d = await a.collection("devis").create({ reference: "D-2026-500", id_contact: c.id, statut_validation: "À vérifier", montant_ttc: 1200 });
    const f = await a.collection("factures").create({ type: "Solde", statut: "Envoyée", reference: "F-2026-500", id_contact: c.id, date_echeance: `${hier} 00:00:00.000Z`, montant_ttc: 600 });
    const e = await a.collection("echanges").create({ id_contact: c.id, prochaine_action: "Rappeler Claire", date_prochaine_action: `${hier} 00:00:00.000Z`, relance_faite: false });

    const bilan = await synchroniser();
    expect(bilan.crees).toBeGreaterThanOrEqual(3);
    expect(await auto(`devis_a_verifier:${d.id}`)).toMatchObject({ titre: "Vérifier le devis D-2026-500", type: "Tâche", etat: "À faire", origine: "Automatique", id_devis: d.id });
    expect(await auto(`facture_en_retard:${f.id}`)).toMatchObject({ titre: "Relancer la facture F-2026-500", id_facture: f.id });
    expect(await auto(`relance:${e.id}:${hier}`)).toMatchObject({ titre: "Rappeler Claire", id_contact: c.id });

    expect((await synchroniser()).crees).toBe(0); // pas de doublon

    // Situations réglées : les tâches automatiques se ferment toutes seules.
    await a.collection("devis").update(d.id, { statut_validation: "Validé" });
    await a.collection("factures").update(f.id, { statut: "Payée" });
    await a.collection("echanges").update(e.id, { relance_faite: true });
    expect((await synchroniser()).closes).toBe(3);
    for (const cle of [`devis_a_verifier:${d.id}`, `facture_en_retard:${f.id}`, `relance:${e.id}:${hier}`]) {
      const t = await auto(cle);
      expect(t.etat).toBe("Faite");
      expect(t.date_faite).not.toBe("");
    }
  });

  it("une tâche automatique cochée à la main n'est pas recréée tant que la même situation dure", async () => {
    const d = await banc.admin.collection("devis").create({ reference: "D-2026-501", statut_validation: "À vérifier" });
    await synchroniser();
    const t = await auto(`devis_a_verifier:${d.id}`);
    await pb.collection("evenements").update(t.id, { etat: "Faite" });
    expect((await synchroniser()).crees).toBe(0);
    expect((await auto(`devis_a_verifier:${d.id}`)).etat).toBe("Faite");
  });
});
