// Captures pleine page d'une adresse en 3 largeurs : node scripts/capturer.mjs <url> <dossier> [prefixe]
import { chromium } from "@playwright/test";
const [url, dossier, prefixe = "page"] = process.argv.slice(2);
const navigateur = await chromium.launch();
for (const [nom, largeur] of [["ordinateur", 1440], ["tablette", 768], ["mobile", 390]]) {
  const page = await navigateur.newPage({ viewport: { width: largeur, height: 900 }, reducedMotion: "reduce" });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dossier}/${prefixe}-${nom}.png`, fullPage: true });
  await page.close();
}
await navigateur.close();
