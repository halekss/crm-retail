// Achats, fournisseurs, catégories, taux URSSAF : réservés au compte admin. Base de test vide.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, client, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

const COLLECTIONS = ["achats", "fournisseurs", "categories", "taux_urssaf"];

describe("achats et chiffres", () => {
  it("un compte admin crée un fournisseur, une catégorie et un achat reliés", async () => {
    const f = await pb.collection("fournisseurs").create({ nom: "Hostinger" });
    const c = await pb.collection("categories").create({ nom: "Hébergement" });
    const a = await pb.collection("achats").create({ description: "Serveur", date_achat: "2026-11-05 00:00:00.000Z", montant_ht: 10, montant_tva: 2, montant_ttc: 12, id_fournisseur: f.id, id_categorie: c.id });
    const lu = await pb.collection("achats").getOne(a.id, { expand: "id_fournisseur,id_categorie" });
    expect(lu.expand).toMatchObject({ id_fournisseur: { nom: "Hostinger" }, id_categorie: { nom: "Hébergement" } });
    expect((await pb.collection("taux_urssaf").getFullList()).length).toBe(3);
  });

  it("justificatif : un PDF déposé comme le fait la fiche est enregistré, un autre format est refusé", async () => {
    const a = await pb.collection("achats").create({ description: "Licence", montant_ttc: 12 });
    const pdf = new File(["%PDF-1.4\n%%EOF\n"], "facture fournisseur.pdf", { type: "application/pdf" });
    const lu = await pb.collection("achats").update(a.id, { description: "Licence", justificatif: pdf });
    expect(lu.justificatif).toMatch(/^facture_fournisseur_\w+\.pdf$/);
    const texte = new File(["bonjour"], "note.txt", { type: "text/plain" });
    await expect(pb.collection("achats").update(a.id, { justificatif: texte })).rejects.toMatchObject({ status: 400 });
    // Un enregistrement sans nouveau fichier garde le justificatif existant.
    expect((await pb.collection("achats").update(a.id, { notes: "ok" })).justificatif).toBe(lu.justificatif);
  });

  it("un visiteur et un compte client ne voient ni ne créent rien", async () => {
    const contact = await banc.admin.collection("contacts").create({ prenom: "Sophie", email: "sophie@example.com" });
    const mdp = "Client-de-test-2026!";
    await banc.admin.collection("comptes_clients").create({ email: "sophie@example.com", password: mdp, passwordConfirm: mdp, id_contact: contact.id });
    const clientConnecte = client(banc.url);
    await clientConnecte.collection("comptes_clients").authWithPassword("sophie@example.com", mdp);
    const achat = (await banc.admin.collection("achats").getFullList())[0];
    for (const [qui, c] of [["visiteur", client(banc.url)], ["client", clientConnecte]] as const) {
      for (const nom of COLLECTIONS) {
        expect((await c.collection(nom).getList()).totalItems, `${qui} ${nom}`).toBe(0);
        expect([400, 403], `${qui} ${nom}`).toContain(await c.collection(nom).create({ nom: "x", activite: "x" }).then(() => 200, (e) => e.status));
      }
      await expect(c.collection("achats").getOne(achat.id)).rejects.toMatchObject({ status: 404 });
    }
  });
});
