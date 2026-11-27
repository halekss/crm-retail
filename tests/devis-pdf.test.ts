// PDF des devis : référence, une page, contenu. Exige Gotenberg (deploy/compose.local.yml) ; sinon le test est ignoré.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { demarrerBanc, type Banc } from "./aide/serveur";

const GOTENBERG = process.env.GOTENBERG_URL ?? "http://127.0.0.1:3008";
const disponible = await fetch(`${GOTENBERG}/health`).then((r) => r.ok).catch(() => false);
let banc: Banc;
beforeAll(async () => { if (disponible) banc = await demarrerBanc({ GOTENBERG_URL: GOTENBERG }); });
afterAll(async () => banc?.arreter());

describe.skipIf(!disponible)("PDF du devis", () => {
  it("donne la référence D-AAAA-NNN, enregistre le fichier, tient sur une page", async () => {
    const a = banc.admin;
    const p = await a.collection("prestations").create({ nom: "Relances commerciales", livrables: "Brouillons quotidiens. Récapitulatif par mail.", delai_indicatif: "1 à 2 semaines" });
    const c = await a.collection("contacts").create({ prenom: "Claire", nom: "Test", email: "claire@example.com", entreprise_saisie: "Atelier <Test>" });
    const d = await a.collection("devis").create({ id_contact: c.id, id_prestation: p.id, montant_ht: 1500, montant_tva: 300, montant_ttc: 1800, date_devis: "2026-11-04" });
    const r = await fetch(`${banc.url}/api/interne/devis/${d.id}/pdf`, { method: "POST", headers: { Authorization: banc.admin.authStore.token } });
    expect(r.status).toBe(200);
    expect(r.headers.get("x-devis-reference")).toMatch(/^D-20\d{2}-\d{3}$/);
    const pdf = Buffer.from(await r.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length).toBe(1);
    const vu = await a.collection("devis").getOne(d.id);
    expect(vu.fichier).toMatch(/\.pdf$/);
    expect(vu.reference).toBe(r.headers.get("x-devis-reference"));
  });

  it("refusé sans compte admin", async () => {
    const d = await banc.admin.collection("devis").getFirstListItem("");
    expect((await fetch(`${banc.url}/api/interne/devis/${d.id}/pdf`, { method: "POST" })).status).toBe(401);
  });
});
