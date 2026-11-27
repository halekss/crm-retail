import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { Button, Input, Label } from "@crm/ui";
import { Cadre } from "../../composants/Cadre";
import { pb, messageErreur } from "../../lib/pb";
import { useSession } from "../../lib/session";

export function Connexion() {
  const { role } = useSession();
  const nav = useNavigate();
  const etat = useLocation().state as { retour?: string } | null;
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  if (role === "client") return <Navigate to="/devis" replace />;

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErreur(""); setEnvoi(true);
    try {
      await pb.collection("comptes_clients").authWithPassword(String(f.get("email")).trim().toLowerCase(), String(f.get("password")));
      nav(etat?.retour?.startsWith("/") && !etat.retour.startsWith("/admin") ? etat.retour : "/devis", { replace: true });
    } catch (err) {
      setErreur((err as { status?: number }).status === 400 ? "E-mail ou mot de passe incorrect." : messageErreur(err));
    } finally { setEnvoi(false); }
  }

  return (
    <Cadre titre="Espace client" intro="Retrouvez vos devis et l’avancement de vos missions.">
      <form onSubmit={valider} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-2"><Label htmlFor="email">Adresse e-mail</Label><Input id="email" name="email" type="email" autoComplete="email" required /></div>
        <div className="flex flex-col gap-2"><Label htmlFor="password">Mot de passe</Label><Input id="password" name="password" type="password" autoComplete="current-password" required /></div>
        {erreur && <p role="alert" className="text-sm text-corail">{erreur}</p>}
        <Button type="submit" disabled={envoi}>{envoi ? "Connexion…" : "Se connecter"}</Button>
        <Link to="/mot-de-passe" className="text-sm text-citron underline-offset-4 hover:underline">Mot de passe oublié ?</Link>
      </form>
      <p className="mt-8 text-sm text-secondaire">Pas encore de compte ? Il est créé pour vous au démarrage de votre mission.</p>
    </Cadre>
  );
}
