/// <reference path="../pb_data/types.d.ts" />
// Règles métier appliquées par le serveur, quelle que soit l'application qui écrit.

// Numéros et codes lisibles (CLI-001, CON-001...).
onRecordCreate((e) => {
  require(`${__hooks}/outils.js`).numeroter(e.app, e.record);
  e.next();
}, "clients", "contacts", "echanges", "devis", "missions", "prestations");

// Clients : nom normalisé pour le rattachement automatique des contacts.
onRecordCreate((e) => {
  e.record.set("nom_normalise", require(`${__hooks}/outils.js`).normaliser(e.record.getString("nom_entreprise")));
  e.next();
}, "clients");
onRecordUpdate((e) => {
  e.record.set("nom_normalise", require(`${__hooks}/outils.js`).normaliser(e.record.getString("nom_entreprise")));
  e.next();
}, "clients");

// Contacts : date d'arrivée et nom d'entreprise normalisé.
onRecordCreate((e) => {
  const o = require(`${__hooks}/outils.js`);
  if (!e.record.getString("date_creation")) e.record.set("date_creation", o.maintenant());
  e.record.set("entreprise_normalise", o.normaliser(e.record.getString("entreprise_saisie")));
  e.next();
}, "contacts");
onRecordUpdate((e) => {
  e.record.set("entreprise_normalise", require(`${__hooks}/outils.js`).normaliser(e.record.getString("entreprise_saisie")));
  e.next();
}, "contacts");

// Rattacher un contact à son entreprise (client existant par nom normalisé, sinon client créé en Prospect).
onRecordAfterCreateSuccess((e) => require(`${__hooks}/outils.js`).rattacher(e), "contacts");
onRecordAfterUpdateSuccess((e) => require(`${__hooks}/outils.js`).rattacher(e), "contacts");

// Devis : dates de dépôt du signé et de changement de validation.
onRecordUpdate((e) => {
  const o = require(`${__hooks}/outils.js`);
  const modifies = o.champsModifies(e.record);
  if (modifies.includes("fichier_signe")) e.record.set("date_depot_signe", o.maintenant());
  if (modifies.includes("statut_validation")) e.record.set("date_modif_validation", o.maintenant());
  e.next();
}, "devis");

// Client connecté : il ne peut modifier que fichier_signe, et seulement le remplir.
onRecordUpdateRequest((e) => {
  const o = require(`${__hooks}/outils.js`);
  if (o.estClient(e.auth)) {
    const interdits = o.champsModifies(e.record).filter((c) => c !== "fichier_signe");
    if (interdits.length) throw new ForbiddenError("Seul le devis signé peut être déposé.");
    const fichier = e.record.get("fichier_signe");
    if (!fichier || fichier === "") throw new BadRequestError("Joignez votre devis signé (PDF, JPG ou PNG).");
  }
  e.next();
}, "devis");

// Compte client : il ne peut changer que son nom et son mot de passe.
onRecordUpdateRequest((e) => {
  const o = require(`${__hooks}/outils.js`);
  if (o.estClient(e.auth)) {
    const interdits = o.champsModifies(e.record).filter((c) => !["nom", "password", "tokenKey"].includes(c));
    if (interdits.length) throw new ForbiddenError("Modification non autorisée.");
  }
  e.next();
}, "comptes_clients");

// Devis validé (signé et vérifié) : la mission est créée et reliée au devis, une seule fois.
onRecordAfterUpdateSuccess((e) => {
  const d = e.record;
  if (d.getString("statut_validation") === "Validé" && !d.getString("id_mission")) {
    const o = require(`${__hooks}/outils.js`);
    const presta = d.getString("id_prestation") ? e.app.findRecordById("prestations", d.getString("id_prestation")).getString("nom") : "";
    const m = new Record(e.app.findCollectionByNameOrId("missions"));
    m.set("nom_mission", presta || `Devis ${d.getString("reference") || d.getString("code")}`);
    for (const champ of ["id_client", "id_prestation"]) m.set(champ, d.getString(champ));
    m.set("budget", d.getFloat("montant_ht"));
    m.set("statut", "En cours");
    m.set("date_debut", o.maintenant());
    e.app.save(m);
    d.set("id_mission", m.id);
    e.app.saveNoValidate(d);
    o.journaliser(e.app, "mission : créée depuis le devis", d.getString("reference") || d.getString("code"), m.getString("code"), "");
  }
  e.next();
}, "devis");

// Missions : date du dernier changement de statut.
onRecordUpdate((e) => {
  const o = require(`${__hooks}/outils.js`);
  if (o.champsModifies(e.record).includes("statut")) e.record.set("date_modif_statut", o.maintenant());
  e.next();
}, "missions");

// Champs internes jamais renvoyés aux clients ni aux visiteurs.
onRecordEnrich((e) => {
  if (!require(`${__hooks}/outils.js`).estAdmin(e.requestInfo.auth)) {
    const caches = { clients: ["statut", "secteur_activite", "date_premier_contact", "nom_normalise", "numero_client"], missions: ["budget"], prestations: ["prix_base", "prix_achat", "stock_actuel", "seuil_alerte"] };
    for (const champ of caches[e.record.collection().name] || []) e.record.hide(champ);
  }
  e.next();
}, "clients", "missions", "prestations");
