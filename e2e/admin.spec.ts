import { test, expect } from "@playwright/test";
import { DEMO, dernierCode } from "./aide";

test("l'admin se connecte avec mot de passe puis code, et parcourt ses pages", async ({ page }) => {
  await page.goto("/admin/connexion");
  await page.getByLabel("Adresse e-mail").fill(DEMO.admin.email);
  await page.getByLabel("Mot de passe").fill(DEMO.admin.password);
  const depuis = Date.now();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { name: "Code de connexion" })).toBeVisible();
  await page.getByLabel("Code reçu").fill(await dernierCode(DEMO.admin.email, depuis));
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
  for (const [lien, titre] of [["Leads à traiter", "Leads à traiter"], ["Relances", "Relances"], ["Pipeline clients", "Pipeline clients"], ["Missions", "Missions"], ["Devis", "Devis"], ["Catalogue", "Catalogue"], ["Rattachements", "Rattachements à vérifier"], ["Comptes clients", "Comptes clients"]]) {
    await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: lien, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: titre })).toBeVisible();
  }
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Contacts", exact: true }).click();
  await page.getByLabel("Rechercher").fill("Démo");
  await page.getByRole("button", { name: "Rechercher" }).click();
  await expect(page.getByText("1 résultat")).toBeVisible();
  const telechargement = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter" }).click();
  expect((await telechargement).suggestedFilename()).toMatch(/^contacts-\d{4}-\d{2}-\d{2}\.csv$/);
});
