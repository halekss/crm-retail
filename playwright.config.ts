import { defineConfig } from "@playwright/test";

// Parcours dans un vrai navigateur, sur la base locale du projet (8098) et le serveur Vite (5181).
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  // NAVIGATEUR=firefox : le Chromium de test se bloque parfois sous WSL (voir docs/erreurs-connues.md).
  use: { baseURL: "http://localhost:5181", locale: "fr-FR", timezoneId: "Europe/Paris", screenshot: "only-on-failure", browserName: (process.env.NAVIGATEUR as "chromium" | "firefox") ?? "chromium" },
  webServer: [
    { command: "pnpm --filter @crm/app dev", url: "http://localhost:5181/connexion", reuseExistingServer: true },
  ],
});
