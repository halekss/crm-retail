// Relances des factures impayées : seulement en retard, mail au client avec le PDF, trois au plus.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const relancer = (id: string) => pb.send(`/api/admin/factures/${id}/relancer`, { method: "POST" });

describe("relances", () => {
  it("relance une facture en retard, refuse les autres", async () => {
    const a = banc.admin;
    const c = await a.collection("contacts").create({ prenom: "Marc", email: `marc${Math.random()}@example.com` });
    const f = await a.collection("factures").create({ type: "Solde", statut: "Envoyée", id_contact: c.id, montant_ttc: 500, date_echeance: "2026-01-01 00:00:00.000Z" });
    const futur = await a.collection("factures").create({ type: "Solde", statut: "Envoyée", id_contact: c.id, date_echeance: "2099-01-01 00:00:00.000Z" });
    const payee = await a.collection("factures").create({ type: "Solde", statut: "Payée", id_contact: c.id, date_echeance: "2026-01-01 00:00:00.000Z" });

    await expect(relancer(futur.id)).rejects.toMatchObject({ status: 400 });
    await expect(relancer(payee.id)).rejects.toMatchObject({ status: 400 });

    expect(await relancer(f.id)).toMatchObject({ niveau: 1 });
    expect((await a.collection("factures").getOne(f.id)).niveau_relance).toBe(1);
    const mail = banc.mails.at(-1)!;
    expect(mail.contenu).toContain("Rappel : facture");
    expect(mail.contenu).toContain(".pdf");
    expect(await relancer(f.id)).toMatchObject({ niveau: 2 });

    // L'interface ne peut pas toucher aux champs de relance d'une facture envoyée.
    await expect(pb.collection("factures").update(f.id, { niveau_relance: 0 })).rejects.toMatchObject({ status: 400 });

    await relancer(f.id);
    await expect(relancer(f.id)).rejects.toMatchObject({ status: 400 }); // trois au plus
  });
});
