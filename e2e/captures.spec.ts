import { test } from "@playwright/test";
import { DEMO, dernierCode } from "./aide";

// Captures des écrans de l'application (docs/captures/apres). Lancer : npx playwright test e2e/captures.spec.ts
test.use({ viewport: { width: 1440, height: 900 } });
test("captures", async ({ page }) => {
  const dossier = "docs/captures/apres";
  await page.goto("/connexion");
  await page.screenshot({ path: `${dossier}/app-connexion.png` });
  await page.getByLabel("Adresse e-mail").fill(DEMO.client.email);
  await page.getByLabel("Mot de passe").fill(DEMO.client.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.getByRole("heading", { name: "Mes devis" }).waitFor();
  await page.screenshot({ path: `${dossier}/app-mes-devis.png`, fullPage: true });
  await page.getByRole("link", { name: "Mes missions" }).click();
  await page.getByRole("heading", { name: "Mes missions" }).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dossier}/app-mes-missions.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${dossier}/app-mes-missions-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.goto("/admin/connexion");
  await page.getByLabel("Adresse e-mail").fill(DEMO.admin.email);
  await page.getByLabel("Mot de passe").fill(DEMO.admin.password);
  const depuis = Date.now();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByLabel("Code reçu").fill(await dernierCode(DEMO.admin.email, depuis));
  await page.getByRole("button", { name: "Valider" }).click();
  await page.getByRole("heading", { name: "Tableau de bord" }).waitFor();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dossier}/admin-tableau-de-bord.png`, fullPage: true });
  for (const s of ["leads", "devis?statut_validation=", "relances", "pipeline"]) {
    await page.goto(`/admin/${s}`);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${dossier}/admin-${s.split("?")[0]}.png`, fullPage: true });
  }
  await page.goto("/admin/devis?statut_validation=");
  await page.getByRole("link", { name: "D-DEMO-001" }).click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${dossier}/admin-devis-fiche.png`, fullPage: true });
});
