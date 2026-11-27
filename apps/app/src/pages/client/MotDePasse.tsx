import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Button, Input, Label } from "@crm/ui";
import { Cadre } from "../../composants/Cadre";
import { pb, messageErreur } from "../../lib/pb";

/** Mot de passe oublié (demande du lien) ou choix du mot de passe (lien reçu, y compris l'invitation). */
export function MotDePasse() {
  const [params] = useSearchParams();
  const jeton = params.get("jeton");
  const [etat, setEtat] = useState<"saisie" | "envoi" | "fait">("saisie");
  const [erreur, setErreur] = useState("");

  async function demander(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEtat("envoi"); setErreur("");
    try {
      await pb.collection("comptes_clients").requestPasswordReset(String(new FormData(e.currentTarget).get("email")).trim().toLowerCase());
      setEtat("fait");
    } catch (err) { setErreur(messageErreur(err)); setEtat("saisie"); }
  }

  async function choisir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const mdp = String(f.get("password")), conf = String(f.get("confirmation"));
    if (mdp.length < 10) return setErreur("Choisissez au moins 10 caractères.");
    if (mdp !== conf) return setErreur("Les deux mots de passe ne sont pas identiques.");
    setEtat("envoi"); setErreur("");
    try { await pb.collection("comptes_clients").confirmPasswordReset(jeton!, mdp, conf); setEtat("fait"); }
    catch { setErreur("Ce lien n’est plus valable. Demandez-en un nouveau ci-dessous."); setEtat("saisie"); }
  }

  if (jeton) {
    return (
      <Cadre titre="Choisir un mot de passe" intro="Il protège l’accès à vos devis et à vos missions.">
        {etat === "fait" ? (
          <div role="status" className="flex flex-col gap-4"><p>Votre mot de passe est enregistré.</p><Link to="/connexion" className="text-citron">Se connecter</Link></div>
        ) : (
          <form onSubmit={choisir} className="flex flex-col gap-5" noValidate>
            <div className="flex flex-col gap-2"><Label htmlFor="password">Nouveau mot de passe</Label><Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required aria-describedby="aide-mdp" /><p id="aide-mdp" className="text-xs text-secondaire">10 caractères au moins.</p></div>
            <div className="flex flex-col gap-2"><Label htmlFor="confirmation">Le même, une seconde fois</Label><Input id="confirmation" name="confirmation" type="password" autoComplete="new-password" required /></div>
            {erreur && <p role="alert" className="text-sm text-corail">{erreur} {erreur.includes("lien") && <Link to="/mot-de-passe" className="text-citron">Nouveau lien</Link>}</p>}
            <Button type="submit" disabled={etat === "envoi"}>{etat === "envoi" ? "Enregistrement…" : "Enregistrer"}</Button>
          </form>
        )}
      </Cadre>
    );
  }
  return (
    <Cadre titre="Mot de passe oublié" intro="Indiquez votre adresse e-mail : vous recevez un lien pour en choisir un nouveau.">
      {etat === "fait" ? (
        <p role="status">Si un compte existe pour cette adresse, un e-mail vient de partir. Pensez à regarder dans les indésirables.</p>
      ) : (
        <form onSubmit={demander} className="flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-2"><Label htmlFor="email">Adresse e-mail</Label><Input id="email" name="email" type="email" autoComplete="email" required /></div>
          {erreur && <p role="alert" className="text-sm text-corail">{erreur}</p>}
          <Button type="submit" disabled={etat === "envoi"}>{etat === "envoi" ? "Envoi…" : "Recevoir le lien"}</Button>
        </form>
      )}
      <Link to="/connexion" className="mt-6 inline-block text-sm text-citron">Retour à la connexion</Link>
    </Cadre>
  );
}
