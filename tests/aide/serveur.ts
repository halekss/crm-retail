import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
import net from "node:net";
import PocketBase from "pocketbase";
import { demarrerSmtp, type Mail } from "./smtp";

const RACINE = resolve(import.meta.dirname, "../..");
export const PB_BIN = process.env.PB_BIN ?? [join(RACINE, "pocketbase/pocketbase"), join(homedir(), "pocketbase/pocketbase")].find(existsSync)!;
export const SUPER = { email: "tests@exemple.test", password: "mot-de-passe-de-test-123" };

async function portLibre(): Promise<number> {
  const s = net.createServer();
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
  const p = (s.address() as net.AddressInfo).port;
  await new Promise((ok) => s.close(ok));
  return p;
}

export type Banc = { url: string; admin: PocketBase; mails: Mail[]; arreter: () => Promise<void> };

/** Démarre une base PocketBase vide (migrations et hooks du dépôt), avec un SMTP de test. */
export async function demarrerBanc(env: Record<string, string> = {}): Promise<Banc> {
  const dossier = mkdtempSync(join(tmpdir(), "crm-pb-"));
  const smtp = await demarrerSmtp();
  const port = await portLibre();
  const args = [`--dir=${dossier}`, `--migrationsDir=${join(RACINE, "pocketbase/pb_migrations")}`, `--hooksDir=${join(RACINE, "pocketbase/pb_hooks")}`];
  execFileSync(PB_BIN, ["migrate", "up", ...args], { stdio: "ignore" });
  execFileSync(PB_BIN, ["superuser", "upsert", SUPER.email, SUPER.password, ...args], { stdio: "ignore" });
  const proc: ChildProcess = spawn(PB_BIN, ["serve", "--automigrate=false", `--http=127.0.0.1:${port}`, ...args], {
    env: { ...process.env, SMTP_HOTE: "127.0.0.1", SMTP_PORT: String(smtp.port), PB_FACTEUR_LIMITES: "100", APP_URL: "http://app.test", ...env },
    stdio: process.env.PB_LOGS ? "inherit" : "ignore",
  });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${url}/api/health`)).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const admin = new PocketBase(url);
  admin.autoCancellation(false);
  await admin.collection("_superusers").authWithPassword(SUPER.email, SUPER.password);
  // Émetteur complet (mentions exigées à l'envoi des factures) ; tests/facture-directe.test.ts teste la fiche vide.
  const [em] = await admin.collection("emetteur").getFullList();
  if (em) await admin.collection("emetteur").update(em.id, { nom: "Émetteur de test", siren: "123456789", adresse: "1 rue des Tests, 75000 Paris", numero_tva: "FR12123456789" });
  return {
    url, admin, mails: smtp.mails,
    arreter: async () => { proc.kill(); await smtp.arreter(); rmSync(dossier, { recursive: true, force: true }); },
  };
}

export function client(url: string): PocketBase {
  const pb = new PocketBase(url);
  pb.autoCancellation(false);
  return pb;
}
