import PocketBase, { AsyncAuthStore } from "pocketbase";

// La session reste dans l'onglet (sessionStorage) : fermée avec lui, jamais partagée avec un autre site.
const CLE = "crm-session";
const store = new AsyncAuthStore({
  save: async (s) => sessionStorage.setItem(CLE, s),
  clear: async () => sessionStorage.removeItem(CLE),
  initial: sessionStorage.getItem(CLE) ?? undefined,
});

export const pb = new PocketBase("/", store);
pb.autoCancellation(false);

export type Role = "client" | "admin" | null;
export function roleCourant(): Role {
  if (!pb.authStore.isValid || !pb.authStore.record) return null;
  const c = pb.authStore.record.collectionName;
  return c === "comptes_admin" ? "admin" : c === "comptes_clients" ? "client" : null;
}

/** Lien signé vers un fichier protégé (valable quelques minutes). */
export async function lienFichier(record: { id: string; collectionId: string; collectionName: string }, nom: string): Promise<string> {
  const token = await pb.files.getToken();
  return pb.files.getURL(record, nom, { token });
}

export function messageErreur(e: unknown): string {
  const r = e as { status?: number; response?: { message?: string } };
  if (r?.status === 0) return "Connexion au serveur impossible. Vérifiez votre connexion et réessayez.";
  if (r?.status === 429) return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
  return r?.response?.message || "Une erreur est survenue. Réessayez dans un instant.";
}
