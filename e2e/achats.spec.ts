import { test, expect } from "@playwright/test";
import { DEMO, dernierCode, pbAdmin } from "./aide";

// Captures de la liste des achats et d'une fiche achat (docs/captures/apres). Données de démo supprimées à la fin.
test.use({ viewport: { width: 1440, height: 900 } });
test("achats : liste et fiche", async ({ page }) => {
  const dossier = "docs/captures/apres";
  const ids: [string, string][] = [];
  const creer = async (collection: string, corps: object) => { const r = await pbAdmin(`/api/collections/${collection}/records`, { method: "POST", body: JSON.stringify(corps) }); ids.push([collection, r.id]); return r.id as string; };
  try {
    const f = await creer("fournisseurs", { nom: "DEMO Hostinger" });
    const c = await creer("categories", { nom: "DEMO Hébergement" });
    const g = await creer("categories", { nom: "DEMO Logiciels" });
    await creer("achats", { description: "DEMO Serveur annuel", date_achat: "2026-11-05 00:00:00.000Z", montant_ht: 120, montant_tva: 24, montant_ttc: 144, id_fournisseur: f, id_categorie: c });
    const a = await creer("achats", { description: "DEMO Licence logiciel", date_achat: "2026-11-12 00:00:00.000Z", montant_ht: 49, montant_tva: 9.8, montant_ttc: 58.8, id_fournisseur: f, id_categorie: g, notes: "Renouvelée chaque année." });

    await page.goto("/admin/connexion");
    await page.getByLabel("Adresse e-mail").fill(DEMO.admin.email);
    await page.getByLabel("Mot de passe").fill(DEMO.admin.password);
    const depuis = Date.now();
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.getByLabel("Code reçu").fill(await dernierCode(DEMO.admin.email, depuis));
    await page.getByRole("button", { name: "Valider" }).click();
    await page.getByRole("heading", { name: "Tableau de bord" }).waitFor();

    const menu = page.getByRole("navigation", { name: "Admin" });
    for (const [lien, titre] of [["Fournisseurs", "Fournisseurs"], ["Catégories", "Catégories"], ["Taux URSSAF", "Taux URSSAF"], ["Factures fournisseurs", "Factures fournisseurs"]]) {
      await menu.getByRole("link", { name: lien, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: titre })).toBeVisible();
    }
    await expect(page.getByRole("cell", { name: "DEMO Serveur annuel" })).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dossier}/admin-achats.png`, fullPage: true });
    await page.goto(`/admin/achats/${a}`);
    await expect(page.getByLabel("Description")).toHaveValue("DEMO Licence logiciel");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dossier}/admin-achats-fiche.png`, fullPage: true });
  } finally {
    for (const [col, id] of ids.reverse()) await pbAdmin(`/api/collections/${col}/records/${id}`, { method: "DELETE" });
  }
});
