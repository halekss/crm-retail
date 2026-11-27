// Fonctions des devis, chargées avec require(`${__hooks}/devis.js`).

/** PDF du devis (gabarit gabarits/devis.html, rendu par Gotenberg) : référence attribuée si besoin, PDF enregistré dans devis.fichier. */
function pdf(app, d) {
  const echapper = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const montant = (n) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const env = (k, v) => $os.getenv(k) || v;
  const o = require(`${__hooks}/outils.js`);
  const em = o.emetteur(app);

  app.expandRecord(d, ["id_contact", "id_client", "id_prestation"], null);
  const contact = d.expandedOne("id_contact");
  const client = d.expandedOne("id_client");
  const presta = d.expandedOne("id_prestation"); // facultative : un devis peut n'avoir que des lignes

  if (!d.getString("reference")) {
    const annee = String(new Date(Date.now() + 3600 * 1000).getUTCFullYear()); // année à Paris (à une heure près le 31 décembre)
    d.set("reference", `D-${annee}-${String(d.getInt("numero_devis")).padStart(3, "0")}`);
  }
  const ref = d.getString("reference");
  const jour = (d.getString("date_devis") || new Date().toISOString()).slice(0, 10).split("-").reverse().join("/");
  const livrables = presta ? String(presta.getString("livrables")).split(/\n+|(?<=\.)\s+(?=[A-ZÀ-Ý])/).map((s) => s.replace(/^[-•]\s*/, "").replace(/\.$/, "").trim()).filter(Boolean) : [];
  const delai = presta ? presta.getString("delai_indicatif") : "";
  const contenu = livrables.length || delai
    ? `<div class="sec"><h2>Contenu</h2>${livrables.length ? `<ul>${livrables.map((l) => `<li>${echapper(l)}</li>`).join("")}</ul>` : ""}${delai ? `<p style="margin:8px 0 0"><b>Délai indicatif :</b> ${echapper(delai)}</p>` : ""}</div>`
    : "";
  // Devis à lignes : tableau détaillé et TVA par taux. Sinon, une ligne avec le nom de la prestation.
  const rendu = require(`${__hooks}/lignes.js`).rendu(app, "devis", d.id);
  const valeurs = {
    tableau: rendu ? rendu.tableau : `<table><tr><th>Désignation</th><th class="r">Montant HT</th></tr><tr><td>${echapper(presta ? presta.getString("nom") : "Prestation")}</td><td class="r">${montant(d.getFloat("montant_ht"))} €</td></tr></table>`,
    lignes_tva: rendu ? rendu.tva : `<tr><td>TVA (${em.taux_tva} %)</td><td class="r">${montant(d.getFloat("montant_tva"))} €</td></tr>`,
    reference: echapper(ref), date_devis: jour,
    logo: o.logo(em.nom_commercial), marque: echapper(em.nom_commercial), activite: echapper(em.activite),
    emetteur_nom: echapper(em.nom), emetteur_mentions: echapper(em.mentions).replace(/\n/g, "<br>"), emetteur_email: echapper(em.email),
    client: echapper((client && client.getString("nom_entreprise")) || (contact && contact.getString("entreprise_saisie")) || ""),
    contact: echapper(contact ? `${contact.getString("prenom")} ${contact.getString("nom")}`.trim() : ""), email_contact: echapper(contact ? contact.getString("email") : ""),
    objet: echapper(presta ? presta.getString("nom") : "Devis"), contenu,
    montant_ht: montant(d.getFloat("montant_ht")), montant_tva: montant(d.getFloat("montant_tva")), montant_ttc: montant(d.getFloat("montant_ttc")),
    taux_tva: em.taux_tva, 
    mention_pied: echapper(em.mention_pied),
  };
  const dossier = `${__hooks}/gabarits`;
  const html = toString($os.readFile(`${dossier}/devis.html`)).replace(/\{\{(\w+)\}\}/g, (_, k) => (k in valeurs ? valeurs[k] : ""));

  const form = new FormData();
  form.append("files", $filesystem.fileFromBytes(html, "index.html"));
  for (const p of ["SpaceGrotesk-Bold", "WorkSans-Regular", "WorkSans-Medium", "IBMPlexMono-Medium"]) form.append("files", $filesystem.fileFromPath(`${dossier}/${p}.woff2`));
  form.append("preferCssPageSize", "true");
  form.append("printBackground", "true");
  const r = $http.send({ url: `${env("GOTENBERG_URL", "http://127.0.0.1:3008")}/forms/chromium/convert/html`, method: "POST", body: form, timeout: 60 });
  if (r.statusCode !== 200) throw new InternalServerError(`Gotenberg : ${r.statusCode}`);

  d.set("fichier", $filesystem.fileFromBytes(r.body, `Devis-${ref}.pdf`));
  app.save(d);
  return r.body;
}

module.exports = { pdf };
