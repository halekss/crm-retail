/// <reference path="../pb_data/types.d.ts" />
// Lignes de devis, de facture et d'achat : montant de la ligne et totaux du parent recalculés à chaque changement,
// lignes figées quand le devis est validé ou la facture envoyée (superutilisateur exempté).

onRecordCreateRequest((e) => {
  if (!e.hasSuperuserAuth()) require(`${__hooks}/lignes.js`).verifier(e.app, e.record);
  e.next();
}, "lignes");
onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const l = require(`${__hooks}/lignes.js`);
    const avant = e.record.original();
    l.verifier(e.app, avant);
    if (avant.getString("id_devis") !== e.record.getString("id_devis") || avant.getString("id_facture") !== e.record.getString("id_facture") || avant.getString("id_achat") !== e.record.getString("id_achat") || avant.getString("id_commande") !== e.record.getString("id_commande")) {
      throw new BadRequestError("Une ligne ne change pas de document : supprimez-la et recréez-la.");
    }
  }
  e.next();
}, "lignes");
onRecordDeleteRequest((e) => {
  if (!e.hasSuperuserAuth()) require(`${__hooks}/lignes.js`).verifier(e.app, e.record);
  e.next();
}, "lignes");

// Montant HT de la ligne = quantité × prix unitaire, arrondi au centime.
onRecordCreate((e) => {
  e.record.set("montant_ht", require(`${__hooks}/lignes.js`).arrondi(e.record.getFloat("quantite") * e.record.getFloat("prix_unitaire_ht")));
  e.next();
}, "lignes");
onRecordUpdate((e) => {
  e.record.set("montant_ht", require(`${__hooks}/lignes.js`).arrondi(e.record.getFloat("quantite") * e.record.getFloat("prix_unitaire_ht")));
  e.next();
}, "lignes");

// Totaux du devis ou de la facture.
onRecordAfterCreateSuccess((e) => { require(`${__hooks}/lignes.js`).recalculerParent(e.app, e.record); e.next(); }, "lignes");
onRecordAfterUpdateSuccess((e) => { require(`${__hooks}/lignes.js`).recalculerParent(e.app, e.record); e.next(); }, "lignes");
onRecordAfterDeleteSuccess((e) => { require(`${__hooks}/lignes.js`).recalculerParent(e.app, e.record); e.next(); }, "lignes");
