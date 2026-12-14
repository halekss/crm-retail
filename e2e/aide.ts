import { readFileSync } from "node:fs";

type Identifiants = { email: string; password: string };
/** Identifiants de démonstration : fichier JSON { admin, client, superutilisateur }, chemin dans DEMO_FICHIER (défaut « .demo.json » à la racine, ignoré par git). */
export const DEMO = JSON.parse(readFileSync(process.env.DEMO_FICHIER ?? ".demo.json", "utf8")) as { admin: Identifiants; client: Identifiants; superutilisateur: Identifiants };
const PB = "http://127.0.0.1:8098";

let jeton: Promise<string> | undefined;
/** Jeton superutilisateur réutilisé : PocketBase limite les connexions à 2 toutes les 3 s (429 au-delà). */
export function superUtilisateur(): Promise<string> {
  return (jeton ??= connexionSuperUtilisateur());
}

async function connexionSuperUtilisateur(): Promise<string> {
  const c = DEMO.superutilisateur;
  const r = await fetch(`${PB}/api/collections/_superusers/auth-with-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identity: c.email, password: c.password }) });
  return (await r.json()).token;
}

export async function pbAdmin(chemin: string, init: RequestInit = {}) {
  const t = await superUtilisateur();
  const r = await fetch(`${PB}${chemin}`, { ...init, headers: { Authorization: t, "Content-Type": "application/json", ...(init.headers || {}) } });
  return r.status === 204 ? null : r.json();
}

const mailsLus = new Set<string>();

/** Dernier code à 8 chiffres reçu dans Mailpit pour une adresse (un mail déjà lu n'est jamais repris : connexions rapprochées). */
export async function dernierCode(email: string, depuis: number): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const liste = await (await fetch(`http://127.0.0.1:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`)).json();
    const m = liste.messages?.[0];
    if (m && !mailsLus.has(m.ID) && new Date(m.Created).getTime() >= depuis - 1000) {
      const corps = await (await fetch(`http://127.0.0.1:8025/api/v1/message/${m.ID}`)).json();
      const code = String(corps.Text || corps.HTML).match(/\b(\d{8})\b/)?.[1];
      if (code) { mailsLus.add(m.ID); return code; }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Code non reçu dans Mailpit");
}
