import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useSession } from "../lib/session";
import type { Role } from "../lib/pb";

/** Renvoie vers la bonne connexion sans le bon compte. Les droits réels sont vérifiés par le serveur. */
export function Garde({ role, children }: { role: Exclude<Role, null>; children: ReactNode }) {
  const session = useSession();
  const { pathname } = useLocation();
  if (session.role !== role) {
    const cible = role === "admin" ? "/admin/connexion" : "/connexion";
    return <Navigate to={cible} replace state={{ retour: pathname }} />;
  }
  return <>{children}</>;
}
