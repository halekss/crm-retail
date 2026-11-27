// Commandes fournisseurs, chargé avec require(`${__hooks}/commandes.js`).

const arrondi = (n) => Math.round(Number(n || 0) * 100) / 100;
const echapper = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const montant = (n) => arrondi(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const date = (s) => (s ? String(s).slice(0, 10).split("-").reverse().join("/") : "");
const annee = () => String(new Date(Date.now() + 3600 * 1000).getUTCFullYear()); // année à Paris, à une heure près

/** Numéro suivant et référence CF-AAAA-NNN, attribués au passage en « Commandée ». */
function numeroter(app, c) {
  if (c.getInt("numero")) return;
  let max = 0;
  const derniers = app.findRecordsByFilter("commandes_fournisseurs", "numero > 0", "-numero", 1, 0);
  if (derniers.length) max = derniers[0].getInt("numero");
  c.set("numero", max + 1);
  c.set("reference", `CF-${annee()}-${String(max + 1).padStart(3, "0")}`);
}

/** Statut de réception d'après les lignes : tout reçu → « Reçue », une partie → « Reçue partiellement », rien → « Commandée ». */
function statutReception(lignes) {
  const recu = lignes.filter((l) => l.getFloat("quantite_recue") > 0);
  if (!recu.length) return "Commandée";
  return lignes.every((l) => l.getFloat("quantite_recue") >= l.getFloat("quantite") - 1e-9) ? "Reçue" : "Reçue partiellement";
}

/** Bon de commande en PDF (gabarit gabarits/commande.html, rendu par Gotenberg). */
function pdf(app, c) {
  const o = require(`${__hooks}/outils.js`);
  const em = o.emetteur(app);
  const f = app.findRecordById("fournisseurs", c.getString("id_fournisseur"));
  const rendu = require(`${__hooks}/lignes.js`).rendu(app, "commandes_fournisseurs", c.id);
  const valeurs = {
    titre: "Bon de commande", reference: echapper(c.getString("reference") || "brouillon"), date_commande: date(c.getString("date_commande")),
    logo: o.logo(em.nom_commercial), marque: echapper(em.nom_commercial), activite: echapper(em.activite),
    emetteur_nom: echapper(em.nom), emetteur_mentions: echapper(em.mentions).replace(/\n/g, "<br>"), emetteur_email: echapper(em.email),
    fournisseur: echapper(f.getString("nom")), fournisseur_adresse: echapper(f.getString("adresse")).replace(/\n/g, "<br>"), fournisseur_email: echapper(f.getString("email")),
    livraison: c.getString("date_livraison_prevue") ? `Le ${date(c.getString("date_livraison_prevue"))}` : "Dès que possible",
    tableau: rendu ? rendu.tableau : "<p>Aucun article.</p>", lignes_tva: rendu ? rendu.tva : "",
    montant_ht: montant(c.getFloat("montant_ht")), montant_ttc: montant(c.getFloat("montant_ttc")),
    notes: echapper(c.getString("notes") || "Merci de rappeler la référence de cette commande sur le bon de livraison et la facture.").replace(/\n/g, "<br>"),
    mention_pied: echapper(em.mention_pied),
  };
  const dossier = `${__hooks}/gabarits`;
  const html = toString($os.readFile(`${dossier}/commande.html`)).replace(/\{\{(\w+)\}\}/g, (_, k) => (k in valeurs ? valeurs[k] : ""));
  const form = new FormData();
  form.append("files", $filesystem.fileFromBytes(html, "index.html"));
  for (const p of ["SpaceGrotesk-Bold", "WorkSans-Regular", "WorkSans-Medium", "IBMPlexMono-Medium"]) form.append("files", $filesystem.fileFromPath(`${dossier}/${p}.woff2`));
  form.append("preferCssPageSize", "true");
  form.append("printBackground", "true");
  const rep = $http.send({ url: `${$os.getenv("GOTENBERG_URL") || "http://127.0.0.1:3008"}/forms/chromium/convert/html`, method: "POST", body: form, timeout: 60 });
  if (rep.statusCode !== 200) throw new InternalServerError(`Gotenberg : ${rep.statusCode}`);
  return rep.body;
}

module.exports = { numeroter, statutReception, pdf, arrondi };
