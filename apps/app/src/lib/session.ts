import { useSyncExternalStore } from "react";
import { pb, roleCourant, type Role } from "./pb";

function abonner(cb: () => void) { return pb.authStore.onChange(cb); }
let dernier: { role: Role; email: string } = { role: null, email: "" };
function lire() {
  const role = roleCourant();
  const email = pb.authStore.record?.email ?? "";
  if (role !== dernier.role || email !== dernier.email) dernier = { role, email };
  return dernier;
}

/** La session courante (rôle et e-mail), mise à jour à la connexion et à la déconnexion. */
export function useSession() {
  return useSyncExternalStore(abonner, lire, lire);
}

export function deconnecter() {
  pb.authStore.clear();
}
