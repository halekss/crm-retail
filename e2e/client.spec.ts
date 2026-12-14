import { test, expect } from "@playwright/test";
import { DEMO, pbAdmin } from "./aide";

test.afterAll(async () => {
  // Remet le devis de démonstration dans son état de départ.
  const d = (await pbAdmin(`/api/collections/devis/records?filter=${encodeURIComponent('reference = "D-DEMO-001"')}`)).items[0];
  await pbAdmin(`/api/collections/devis/records/${d.id}`, { method: "PATCH", body: JSON.stringify({ fichier_signe: null, statut_validation: "" }) });
});

test("le client se connecte, voit ses devis et dépose le devis signé sur la même ligne", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(DEMO.client.email);
  await page.getByLabel("Mot de passe").fill(DEMO.client.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Mes devis" })).toBeVisible();
  const ligne = page.getByRole("row", { name: /D-DEMO-001/ });
  const avant = await page.getByRole("row").count();
  await expect(ligne.getByText("En attente de signature")).toBeVisible();
  await expect(page.getByRole("row", { name: /D-DEMO-002/ }).getByRole("button", { name: /Déposer/ })).toHaveCount(0);
  await ligne.getByRole("button", { name: /Déposer le devis signé/ }).click();
  const dialogue = page.getByRole("dialog");
  await expect(dialogue.getByRole("button", { name: "Envoyer le devis" })).toBeDisabled();
  await dialogue.getByLabel("Devis signé (PDF, JPG ou PNG)").setInputFiles({ name: "devis-signe.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n") });
  await dialogue.getByRole("button", { name: "Envoyer le devis" }).click();
  await expect(page.getByRole("status").filter({ hasText: "en cours de vérification" })).toBeVisible();
  await expect(ligne.getByText("À traiter")).toBeVisible();
  await expect(ligne.getByRole("button", { name: /Remplacer le devis signé/ })).toBeVisible();
  expect(await page.getByRole("row").count()).toBe(avant); // le dépôt remplace la ligne, il n'en ajoute pas
});

test("le client voit sa mission, sans budget", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(DEMO.client.email);
  await page.getByLabel("Mot de passe").fill(DEMO.client.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.getByRole("link", { name: "Mes missions" }).click();
  await expect(page.getByText("Atelier Démo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mission démo : installation" })).toBeVisible();
  await expect(page.getByText(/3\s?000/)).toHaveCount(0);
});

test("une page admin renvoie le client vers la connexion admin", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(DEMO.client.email);
  await page.getByLabel("Mot de passe").fill(DEMO.client.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Mes devis" })).toBeVisible();
  await page.goto("/admin/contacts");
  await expect(page.getByRole("heading", { name: "Espace admin" })).toBeVisible();
});
