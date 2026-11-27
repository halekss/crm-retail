/// <reference path="../pb_data/types.d.ts" />
// Commandes fournisseurs : brouillon modifiable → « Commandée » (numéro, PDF, mail au fournisseur) → réception ligne par
// ligne → « Facturée » (facture fournisseur créée avec les mêmes lignes). Le statut ne s'écrit que par ces routes.

onRecordCreate((e) => {
  if (!e.record.getString("statut")) e.record.set("statut", "Brouillon");
  if (!e.record.getString("date_commande")) e.record.set("date_commande", require(`${__hooks}/outils.js`).maintenant());
  e.next();
}, "commandes_fournisseurs");

onRecordCreateRequest((e) => {
  if (!e.hasSuperuserAuth() && e.record.getString("statut") && e.record.getString("statut") !== "Brouillon") throw new BadRequestError("Une commande commence en brouillon.");
  e.next();
}, "commandes_fournisseurs");

// L'interface ne touche ni au statut ni aux champs calculés ; hors brouillon, seules les notes et la date de livraison changent.
onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const modifies = require(`${__hooks}/outils.js`).champsModifies(e.record);
    // (déclaré ici : dans PocketBase, une constante du haut du fichier n'est pas visible dans un hook)
    const serveur = ["statut", "numero", "reference", "id_achat", "date_envoi", "fichier", "montant_ht", "montant_tva", "montant_ttc"];
    if (modifies.some((c) => serveur.includes(c))) throw new BadRequestError("Le statut et les montants d'une commande suivent ses lignes et ses étapes.");
    if (e.record.original().getString("statut") !== "Brouillon" && modifies.some((c) => !["notes", "date_livraison_prevue"].includes(c))) {
      throw new BadRequestError("Une commande passée ne se modifie plus (sauf les notes et la date de livraison).");
    }
  }
  e.next();
}, "commandes_fournisseurs");

onRecordDeleteRequest((e) => {
  if (!e.hasSuperuserAuth() && e.record.getString("statut") !== "Brouillon") throw new BadRequestError("Seul un brouillon se supprime : annulez la commande.");
  e.next();
}, "commandes_fournisseurs");

// « Commander » : numéro CF-AAAA-NNN, bon de commande en PDF, statut « Commandée ». Avec { envoyer: true }, le PDF part
// au fournisseur par mail (SMTP de l'instance). Tout se fait d'un bloc : si le mail échoue, la commande reste en brouillon.
routerAdd("POST", "/api/admin/commandes_fournisseurs/{id}/commander", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const cmd = require(`${__hooks}/commandes.js`);
  const envoyer = !!(e.requestInfo().body || {}).envoyer;
  const c = e.app.findRecordById("commandes_fournisseurs", e.request.pathValue("id"));
  if (c.getString("statut") !== "Brouillon") throw new BadRequestError("Cette commande est déjà passée.");
  if (!require(`${__hooks}/lignes.js`).de(e.app, "commandes_fournisseurs", c.id).length) throw new BadRequestError("Ajoutez au moins un article à la commande.");
  const f = e.app.findRecordById("fournisseurs", c.getString("id_fournisseur"));
  if (envoyer && !f.getString("email")) throw new BadRequestError("Le fournisseur n'a pas d'adresse e-mail : complétez sa fiche, ou passez la commande sans l'envoyer.");
  e.app.runInTransaction((tx) => {
    const x = tx.findRecordById("commandes_fournisseurs", c.id);
    cmd.numeroter(tx, x);
    x.set("statut", "Commandée");
    x.set("date_commande", o.maintenant());
    tx.save(x);
    const pdf = cmd.pdf(tx, x);
    x.set("fichier", $filesystem.fileFromBytes(pdf, `Commande-${x.getString("reference")}.pdf`));
    if (envoyer) x.set("date_envoi", o.maintenant());
    tx.save(x);
    if (envoyer) require(`${__hooks}/mails.js`).commande(tx, x, f, pdf);
    c.set("reference", x.getString("reference"));
  });
  o.journaliser(e.app, envoyer ? "commande : envoyée au fournisseur" : "commande : passée", c.getString("reference"), f.getString("nom"), e.auth.email());
  return e.json(200, { ok: true, reference: c.getString("reference") });
}, $apis.requireAuth("comptes_admin"));

// Réception : { quantites: { idLigne: quantité reçue au total } } ou { tout: true }. Statut « Reçue partiellement » ou « Reçue ».
routerAdd("POST", "/api/admin/commandes_fournisseurs/{id}/recevoir", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const cmd = require(`${__hooks}/commandes.js`);
  const body = e.requestInfo().body || {};
  const c = e.app.findRecordById("commandes_fournisseurs", e.request.pathValue("id"));
  if (!["Commandée", "Reçue partiellement"].includes(c.getString("statut"))) throw new BadRequestError("Seule une commande passée et pas encore entièrement reçue se réceptionne.");
  const lignes = require(`${__hooks}/lignes.js`).de(e.app, "commandes_fournisseurs", c.id);
  const quantites = body.tout ? Object.fromEntries(lignes.map((l) => [l.id, l.getFloat("quantite")])) : (body.quantites || {});
  e.app.runInTransaction((tx) => {
    for (const l of lignes) {
      if (!(l.id in quantites)) continue;
      const q = Number(quantites[l.id]);
      if (!(q >= 0) || q > l.getFloat("quantite") + 1e-9) throw new BadRequestError(`Quantité reçue invalide pour « ${l.getString("designation")} » (entre 0 et ${l.getFloat("quantite")}).`);
      const delta = q - l.getFloat("quantite_recue");
      l.set("quantite_recue", q);
      tx.saveNoValidate(l);
      require(`${__hooks}/stock.js`).mouvement(tx, { id_prestation: l.getString("id_prestation"), quantite: delta, type: "Réception", id_commande: c.id, motif: `${delta < 0 ? "Correction de la réception" : "Réception"} ${c.getString("reference")}`, auteur: e.auth.email() });
    }
    const x = tx.findRecordById("commandes_fournisseurs", c.id);
    x.set("statut", cmd.statutReception(require(`${__hooks}/lignes.js`).de(tx, "commandes_fournisseurs", c.id)));
    tx.save(x);
    c.set("statut", x.getString("statut"));
  });
  o.journaliser(e.app, "commande : réception", c.getString("reference"), c.getString("statut"), e.auth.email());
  return e.json(200, { ok: true, statut: c.getString("statut") });
}, $apis.requireAuth("comptes_admin"));

// « Facturer » : crée la facture fournisseur (achat « À payer ») avec les lignes de la commande, puis « Facturée ».
// Le numéro de facture du fournisseur se saisit ensuite sur la fiche de l'achat.
routerAdd("POST", "/api/admin/commandes_fournisseurs/{id}/facturer", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const c = e.app.findRecordById("commandes_fournisseurs", e.request.pathValue("id"));
  if (!["Commandée", "Reçue partiellement", "Reçue"].includes(c.getString("statut"))) throw new BadRequestError("Seule une commande passée, pas encore facturée, se facture.");
  let achatId = "";
  e.app.runInTransaction((tx) => {
    const a = new Record(tx.findCollectionByNameOrId("achats"));
    a.set("description", `Commande ${c.getString("reference")}`);
    a.set("id_fournisseur", c.getString("id_fournisseur"));
    a.set("notes", `Facture de la commande ${c.getString("reference")}.`);
    tx.save(a);
    const col = tx.findCollectionByNameOrId("lignes");
    for (const l of require(`${__hooks}/lignes.js`).de(tx, "commandes_fournisseurs", c.id)) {
      const n = new Record(col);
      n.set("id_achat", a.id);
      for (const ch of ["ordre", "designation", "quantite", "prix_unitaire_ht", "taux_tva", "id_prestation"]) n.set(ch, l.get(ch));
      tx.save(n);
    }
    const x = tx.findRecordById("commandes_fournisseurs", c.id);
    x.set("id_achat", a.id);
    x.set("statut", "Facturée");
    tx.save(x);
    achatId = a.id;
  });
  o.journaliser(e.app, "commande : facturée", c.getString("reference"), achatId, e.auth.email());
  return e.json(200, { ok: true, id_achat: achatId });
}, $apis.requireAuth("comptes_admin"));

routerAdd("POST", "/api/admin/commandes_fournisseurs/{id}/annuler", (e) => {
  const c = e.app.findRecordById("commandes_fournisseurs", e.request.pathValue("id"));
  if (["Facturée", "Annulée"].includes(c.getString("statut"))) throw new BadRequestError("Une commande facturée ou déjà annulée ne s'annule pas.");
  c.set("statut", "Annulée");
  e.app.save(c);
  require(`${__hooks}/outils.js`).journaliser(e.app, "commande : annulée", c.getString("reference") || c.id, "", e.auth.email());
  return e.json(200, { ok: true });
}, $apis.requireAuth("comptes_admin"));

// PDF du bon de commande (aperçu d'un brouillon, ou nouvelle copie). Enregistré sur la fiche seulement après la commande.
routerAdd("POST", "/api/interne/commandes_fournisseurs/{id}/pdf", (e) => {
  const c = e.app.findRecordById("commandes_fournisseurs", e.request.pathValue("id"));
  return e.blob(200, "application/pdf", require(`${__hooks}/commandes.js`).pdf(e.app, c));
}, $apis.requireAuth("_superusers", "comptes_admin"));
