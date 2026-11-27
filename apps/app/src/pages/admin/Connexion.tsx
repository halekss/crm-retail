import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { Button, Input, Label } from "@crm/ui";
import { Cadre } from "../../composants/Cadre";
import { pb, messageErreur } from "../../lib/pb";
import { useSession } from "../../lib/session";

/** Connexion admin en deux étapes : mot de passe, puis code à usage unique reçu par mail. */
export function ConnexionAdmin() {
  const { role } = useSession();
  const nav = useNavigate();
  const [etape, setEtape] = useState<{ email: string; mfaId: string; otpId: string } | null>(null);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  if (role === "admin") return <Navigate to="/admin" replace />;

  async function motDePasse(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim().toLowerCase();
    setErreur(""); setEnvoi(true);
    try {
      await pb.collection("comptes_admin").authWithPassword(email, String(f.get("password")));
      setErreur("La double authentification n’est pas active : connexion refusée.");
      pb.authStore.clear();
    } catch (err) {
      const mfaId = (err as { response?: { mfaId?: string } }).response?.mfaId;
      if (!mfaId) { setErreur((err as { status?: number }).status === 400 ? "E-mail ou mot de passe incorrect." : messageErreur(err)); setEnvoi(false); return; }
      try {
        const { otpId } = await pb.collection("comptes_admin").requestOTP(email);
        setEtape({ email, mfaId, otpId });
      } catch (e2) { setErreur(messageErreur(e2)); }
    }
    setEnvoi(false);
  }

  async function code(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!etape) return;
    setErreur(""); setEnvoi(true);
    try {
      await pb.collection("comptes_admin").authWithOTP(etape.otpId, String(new FormData(e.currentTarget).get("code")).replace(/\s/g, ""), { mfaId: etape.mfaId });
      nav("/admin", { replace: true });
    } catch (err) {
      setErreur((err as { status?: number }).status === 400 ? "Code incorrect ou expiré." : messageErreur(err));
    } finally { setEnvoi(false); }
  }

  if (etape) {
    return (
      <Cadre titre="Code de connexion" intro={`Un code à 8 chiffres vient de partir vers ${etape.email}. Il expire dans 5 minutes.`}>
        <form onSubmit={code} className="flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-2"><Label htmlFor="code">Code reçu</Label><Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" required autoFocus /></div>
          {erreur && <p role="alert" className="text-sm text-corail">{erreur}</p>}
          <Button type="submit" disabled={envoi}>{envoi ? "Vérification…" : "Valider"}</Button>
          <button type="button" className="cursor-pointer text-left text-sm text-citron" onClick={() => { setEtape(null); setErreur(""); }}>Recommencer</button>
        </form>
      </Cadre>
    );
  }
  return (
    <Cadre titre="Espace admin" intro="Mot de passe, puis code reçu par mail.">
      <form onSubmit={motDePasse} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-2"><Label htmlFor="email">Adresse e-mail</Label><Input id="email" name="email" type="email" autoComplete="username" required /></div>
        <div className="flex flex-col gap-2"><Label htmlFor="password">Mot de passe</Label><Input id="password" name="password" type="password" autoComplete="current-password" required /></div>
        {erreur && <p role="alert" className="text-sm text-corail">{erreur}</p>}
        <Button type="submit" disabled={envoi}>{envoi ? "Vérification…" : "Continuer"}</Button>
      </form>
    </Cadre>
  );
}
