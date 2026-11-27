/// <reference path="../pb_data/types.d.ts" />
// Actions de l'espace admin. Toutes exigent un compte comptes_admin (double authentification faite).

// « Valider et envoyer » : PDF du devis enregistré et envoyé au client par mail (SMTP de l'instance).
// Le client l'accepte depuis son espace client.
routerAdd("POST", "/api/admin/devis/{id}/envoyer", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const d = e.app.findRecordById("devis", e.request.pathValue("id"));
  if (d.getString("statut_envoi") === "Envoyé") throw new BadRequestError("Ce devis a déjà été envoyé.");
  if (!d.getString("id_contact")) throw new BadRequestError("Ce devis n'a pas de destinataire.");
  const contact = e.app.findRecordById("contacts", d.getString("id_contact"));
  if (!contact.getString("email")) throw new BadRequestError("Le destinataire n'a pas d'adresse e-mail.");
  const pdf = require(`${__hooks}/devis.js`).pdf(e.app, d);
  require(`${__hooks}/mails.js`).devis(e.app, d, contact, pdf);
  d.set("statut_envoi", "Envoyé");
  d.set("date_envoi", o.maintenant());
  e.app.save(d);
  o.journaliser(e.app, "devis : envoyé", d.getString("reference") || d.getString("code"), contact.getString("email"), e.auth.email());
  return e.json(200, { ok: true });
}, $apis.requireAuth("comptes_admin"));

// Inviter un client : le compte est relié à une fiche contact choisie par l'admin (c'est elle qui donne les droits),
// puis le client reçoit le lien pour choisir son mot de passe.
routerAdd("POST", "/api/admin/inviter", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const b = e.requestInfo().body || {};
  const idContact = String(b.contact_id || "");
  if (!/^[a-z0-9]{15}$/.test(idContact)) throw new BadRequestError("Choisissez la fiche contact du client.");
  const contact = e.app.findRecordById("contacts", idContact);
  const email = contact.getString("email").trim().toLowerCase();
  if (!email) throw new BadRequestError("Cette fiche n'a pas d'adresse e-mail.");
  let compte;
  try { compte = e.app.findAuthRecordByEmail("comptes_clients", email); } catch (_) {}
  if (compte && compte.getString("id_contact") && compte.getString("id_contact") !== idContact) throw new BadRequestError("Un compte existe déjà pour cette adresse, relié à une autre fiche.");
  if (!compte) {
    compte = new Record(e.app.findCollectionByNameOrId("comptes_clients"));
    compte.setEmail(email);
    compte.setRandomPassword();
    compte.setVerified(true);
  }
  compte.set("nom", `${contact.getString("prenom")} ${contact.getString("nom")}`.trim());
  compte.set("id_contact", idContact);
  e.app.save(compte);
  $mails.sendRecordPasswordReset(e.app, compte);
  o.journaliser(e.app, "compte client : invitation", contact.getString("code"), "", e.auth.email());
  const verifie = !contact.getString("id_client") || !["Existant", "Créé"].includes(contact.getString("rattachement"));
  return e.json(200, { ok: true, id: compte.id, entreprise_visible: verifie });
}, $apis.requireAuth("comptes_admin"));

// Droit à l'effacement : supprime le contact, ses échanges et son compte ; les devis sont gardés 10 ans sans lien vers la personne.
routerAdd("POST", "/api/admin/effacer/{id}", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const b = e.requestInfo().body || {};
  const c = e.app.findRecordById("contacts", e.request.pathValue("id"));
  if (b.confirmation !== c.getString("code")) throw new BadRequestError("Recopiez le code du contact pour confirmer.");
  const code = c.getString("code");
  const email = c.getString("email");
  let bilan = {};
  e.app.runInTransaction((tx) => {
    const echanges = tx.findRecordsByFilter("echanges", "id_contact = {:id}", "", 0, 0, { id: c.id });
    for (const r of echanges) tx.delete(r);
    const devis = tx.findRecordsByFilter("devis", "id_contact = {:id}", "", 0, 0, { id: c.id });
    for (const r of devis) { r.set("id_contact", ""); tx.saveNoValidate(r); }
    for (const r of tx.findRecordsByFilter("comptes_clients", "id_contact = {:id}", "", 0, 0, { id: c.id })) tx.delete(r);
    // Par adresse, seulement un compte sans fiche reliée : un doublon créé par un tiers avec la même adresse
    // ne doit pas faire supprimer le compte d'un vrai client.
    if (email) {
      try { const compte = tx.findAuthRecordByEmail("comptes_clients", email); if (!compte.getString("id_contact")) tx.delete(compte); } catch (_) {}
    }
    tx.delete(c);
    bilan = { echanges: echanges.length, devis_gardes: devis.length };
  });
  o.journaliser(e.app, "RGPD : effacement", code, JSON.stringify(bilan), e.auth.email());
  return e.json(200, { ok: true, ...bilan });
}, $apis.requireAuth("comptes_admin"));

// Données qui dépassent leur durée de conservation (affichées au tableau de bord ; l'effacement reste une décision de l'admin).
routerAdd("GET", "/api/admin/conservation", (e) => {
  const ans = (n) => new Date(Date.now() - n * 365.25 * 24 * 3600 * 1000).toISOString().replace("T", " ");
  const prospects = [];
  for (const c of e.app.findRecordsByFilter("contacts", "id_client.statut != 'Client actif' && id_client.statut != 'Client inactif'", "", 0, 0)) {
    let dernier = c.getString("date_creation") || c.getString("created");
    for (const ech of e.app.findRecordsByFilter("echanges", "id_contact = {:id}", "-date_echange", 1, 0, { id: c.id })) {
      if (ech.getString("date_echange") > dernier) dernier = ech.getString("date_echange");
    }
    if (dernier && dernier < ans(3)) prospects.push({ id: c.id, code: c.getString("code"), dernier });
  }
  const clients = e.app.findRecordsByFilter("clients", "statut = 'Client inactif' && updated < {:d}", "", 0, 0, { d: ans(3) })
    .map((c) => ({ id: c.id, code: c.getString("code"), nom: c.getString("nom_entreprise") }));
  const devis = e.app.findRecordsByFilter("devis", "date_devis != '' && date_devis < {:d}", "", 0, 0, { d: ans(10) })
    .map((d) => ({ id: d.id, code: d.getString("code"), reference: d.getString("reference") }));
  return e.json(200, { prospects, clients, devis });
}, $apis.requireAuth("comptes_admin"));
