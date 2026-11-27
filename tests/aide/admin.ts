import type PocketBase from "pocketbase";
import { client, type Banc } from "./serveur";
import { texteDuMail } from "./smtp";

export const MDP_TEST = "Admin-de-test-2026!";

/** Connexion admin complète (mot de passe puis code reçu par mail). */
export async function connecterAdmin(banc: Banc, email = "admin@exemple.test"): Promise<PocketBase> {
  try { await banc.admin.collection("comptes_admin").create({ email, password: MDP_TEST, passwordConfirm: MDP_TEST }); } catch {}
  const pb = client(banc.url);
  const err = await pb.collection("comptes_admin").authWithPassword(email, MDP_TEST).catch((e) => e);
  const avant = banc.mails.length;
  const { otpId } = await pb.collection("comptes_admin").requestOTP(email);
  for (let i = 0; i < 50 && banc.mails.length === avant; i++) await new Promise((r) => setTimeout(r, 100));
  const code = texteDuMail(banc.mails.at(-1)!).match(/\b(\d{8})\b/)![1];
  await pb.collection("comptes_admin").authWithOTP(otpId, code, { mfaId: err.response.mfaId });
  return pb;
}
