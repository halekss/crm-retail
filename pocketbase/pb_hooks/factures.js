// Fonctions des factures, chargées avec require(`${__hooks}/factures.js`) dans les routes de factures.pb.js.

const arrondi = (n) => Math.round(Number(n || 0) * 100) / 100;

/** Montants d'une part du devis (acompte) : HT et TVA arrondis au centime, TTC = HT + TVA. */
function partDe(devis, k) {
  const ht = arrondi(devis.getFloat("montant_ht") * k);
  const tva = arrondi(devis.getFloat("montant_tva") * k);
  return { montant_ht: ht, montant_tva: tva, montant_ttc: arrondi(ht + tva) };
}

/** Montants du solde : le devis moins les acomptes déjà facturés. */
function resteApres(devis, acomptes) {
  const somme = (k) => acomptes.reduce((s, a) => s + a.getFloat(k), 0);
  const ht = arrondi(devis.getFloat("montant_ht") - somme("montant_ht"));
  const tva = arrondi(devis.getFloat("montant_tva") - somme("montant_tva"));
  return { montant_ht: ht, montant_tva: tva, montant_ttc: arrondi(ht + tva) };
}

/** Date du jour à Paris (à une heure près), décalée de n jours, au format date de PocketBase. */
function jour(n) {
  const d = new Date(Date.now() + 3600 * 1000 + n * 86400 * 1000);
  return d.toISOString().slice(0, 10) + " 00:00:00.000Z";
}

/** Numéro suivant et référence F-AAAA-NNN, attribués à l'envoi (un brouillon supprimé ne laisse pas de trou). */
function numeroter(app, r) {
  if (r.getInt("numero_facture")) return;
  let max = 0;
  try {
    const derniers = app.findRecordsByFilter("factures", "numero_facture > 0", "-numero_facture", 1, 0);
    if (derniers.length) max = derniers[0].getInt("numero_facture");
  } catch (_) {}
  r.set("numero_facture", max + 1);
  r.set("reference", `F-${jour(0).slice(0, 4)}-${String(max + 1).padStart(3, "0")}`);
}

/** Une facture numérotée (envoi demandé ou fait) ne se modifie plus et ne se supprime plus depuis l'interface. */
function estFigee(r) {
  return r.getString("statut") !== "Brouillon" || r.getInt("numero_facture") > 0;
}

/** Facture envoyée, non payée, échéance passée (date du jour à Paris). */
function enRetard(r) {
  const echeance = r.getString("date_echeance").slice(0, 10);
  return r.getString("statut") === "Envoyée" && r.getString("type") !== "Avoir" && echeance !== "" && echeance < jour(0).slice(0, 10);
}

/** PDF de la facture : gabarit gabarits/facture.html rempli, puis converti par Gotenberg. */
function pdf(app, r) {
  const echapper = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const montant = (n) => arrondi(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const date = (s) => (s ? String(s).slice(0, 10).split("-").reverse().join("/") : "");
  const env = (k, d) => $os.getenv(k) || d;
  const o = require(`${__hooks}/outils.js`);
  const em = o.emetteur(app);

  app.expandRecord(r, ["id_contact", "id_client", "id_devis", "id_devis.id_prestation", "id_facture_origine"], null);
  const contact = r.expandedOne("id_contact");
  const client = r.expandedOne("id_client");
  const devis = r.expandedOne("id_devis");
  const presta = devis ? devis.expandedOne("id_prestation") : null;
  const origine = r.expandedOne("id_facture_origine");
  const type = r.getString("type");
  const refDevis = devis ? devis.getString("reference") || devis.getString("code") : "";
  const nomPresta = presta ? presta.getString("nom") : "Prestation";
  const ligne = (texte, ht) => `<tr><td>${echapper(texte)}</td><td class="r">${montant(ht)} €</td></tr>`;

  let lignes = "";
  if (type === "Acompte") {
    lignes = ligne(`Acompte de ${devis ? devis.getFloat("acompte_pourcentage") : ""} % sur le devis ${refDevis} : ${nomPresta}`, r.getFloat("montant_ht"));
  } else if (type === "Avoir") {
    lignes = ligne(`Avoir annulant la facture ${origine ? origine.getString("reference") : ""}`, r.getFloat("montant_ht"));
  } else {
    lignes = ligne(`${nomPresta}${refDevis ? ` (devis ${refDevis})` : ""}`, devis ? devis.getFloat("montant_ht") : r.getFloat("montant_ht"));
    if (devis) {
      const acomptes = app.findRecordsByFilter("factures", `id_devis = {:d} && type = "Acompte" && statut != "Annulée"`, "numero_facture", 0, 0, { d: devis.id });
      for (const a of acomptes) lignes += ligne(`Acompte ${a.getString("reference") || "(brouillon)"} déjà facturé`, -a.getFloat("montant_ht"));
    }
  }

  const paye = r.getString("statut") === "Payée";
  const paiement = type === "Avoir"
    ? `<p style="margin:0">Cet avoir annule la facture ${echapper(origine ? origine.getString("reference") : "")}. Il n'appelle aucun paiement.</p>`
    : paye
      ? `<p style="margin:0"><b>Facture réglée</b> le ${date(r.getString("date_paiement"))} (${echapper(r.getString("mode_paiement"))}). Merci.</p>`
      : (r.getFloat("montant_regle") > 0 ? `<p style="margin:0 0 4px">Déjà réglé : ${montant(r.getFloat("montant_regle"))} €. <b>Reste à payer : ${montant(r.getFloat("montant_ttc") - r.getFloat("montant_regle"))} €</b>.</p>` : "")
        + `<p style="margin:0">À régler avant le <b>${date(r.getString("date_echeance"))}</b>, par virement.</p><p style="margin:4px 0 0" class="mono">IBAN : ${echapper(em.iban || "[À COMPLÉTER]")}</p>`;

  // Facture à lignes : tableau détaillé et TVA par taux. Sinon, l'ancien tableau à une colonne.
  const rendu = require(`${__hooks}/lignes.js`).rendu(app, "factures", r.id);
  const tableau = rendu ? rendu.tableau : `<table><tr><th>Désignation</th><th class="r">Montant HT</th></tr>${lignes}</table>`;
  const lignesTva = rendu ? rendu.tva : `<tr><td>TVA (${em.taux_tva} %)</td><td class="r">${montant(r.getFloat("montant_tva"))} €</td></tr>`;

  const valeurs = {
    tableau, lignes_tva: lignesTva,
    titre: type === "Avoir" ? "Avoir" : type === "Acompte" ? "Facture d'acompte" : "Facture",
    reference: echapper(r.getString("reference") || "brouillon"), date_facture: date(r.getString("date_facture")),
    logo: o.logo(em.nom_commercial), marque: echapper(em.nom_commercial), activite: echapper(em.activite),
    emetteur_nom: echapper(em.nom), emetteur_mentions: echapper(em.mentions).replace(/\n/g, "<br>"), emetteur_email: echapper(em.email),
    client: echapper((client && client.getString("nom_entreprise")) || (contact && contact.getString("entreprise_saisie")) || ""),
    contact: echapper(contact ? `${contact.getString("prenom")} ${contact.getString("nom")}`.trim() : ""), email_contact: echapper(contact ? contact.getString("email") : ""),
    objet: echapper(nomPresta), lignes,
    montant_ht: montant(r.getFloat("montant_ht")), montant_tva: montant(r.getFloat("montant_tva")), montant_ttc: montant(r.getFloat("montant_ttc")),
    libelle_ttc: type === "Avoir" ? "Total TTC de l'avoir" : type === "Solde" && !r.getFloat("montant_regle") ? "Reste à payer TTC" : "Total TTC",
    taux_tva: em.taux_tva, paiement,
    mention_pied: echapper(em.mention_pied),
  };
  const dossier = `${__hooks}/gabarits`;
  const html = toString($os.readFile(`${dossier}/facture.html`)).replace(/\{\{(\w+)\}\}/g, (_, k) => (k in valeurs ? valeurs[k] : ""));

  const form = new FormData();
  form.append("files", $filesystem.fileFromBytes(html, "index.html"));
  for (const p of ["SpaceGrotesk-Bold", "WorkSans-Regular", "WorkSans-Medium", "IBMPlexMono-Medium"]) form.append("files", $filesystem.fileFromPath(`${dossier}/${p}.woff2`));
  form.append("preferCssPageSize", "true");
  form.append("printBackground", "true");
  const rep = $http.send({ url: `${env("GOTENBERG_URL", "http://127.0.0.1:3008")}/forms/chromium/convert/html`, method: "POST", body: form, timeout: 60 });
  if (rep.statusCode !== 200) throw new InternalServerError(`Gotenberg : ${rep.statusCode}`);
  return rep.body;
}

/**
 * Recalcule ce qui est réglé sur une facture à partir de ses paiements. Tout réglé : « Payée », avec la date et le mode
 * du dernier paiement ; sinon retour à « Envoyée ». Une facture annulée ou en brouillon garde son statut.
 */
function regler(app, id) {
  let f;
  try { f = app.findRecordById("factures", id); } catch (_) { return; }
  const ps = app.findRecordsByFilter("paiements", "id_facture = {:id}", "date,created", 0, 0, { id });
  const regle = arrondi(ps.reduce((s, p) => s + p.getFloat("montant"), 0));
  f.set("montant_regle", regle);
  const statut = f.getString("statut");
  if (statut === "Envoyée" || statut === "Payée") {
    const solde = ps.length > 0 && regle >= arrondi(f.getFloat("montant_ttc")) - 0.005;
    const dernier = ps[ps.length - 1];
    f.set("statut", solde ? "Payée" : "Envoyée");
    f.set("date_paiement", solde ? dernier.getString("date") : "");
    f.set("mode_paiement", solde ? dernier.getString("mode") : "");
  }
  app.save(f);
}

module.exports = { regler, enRetard, estFigee, partDe, resteApres, jour, numeroter, pdf, arrondi };
