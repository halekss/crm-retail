/// <reference path="../pb_data/types.d.ts" />
// Achats (factures fournisseurs) : statut « À payer » à la saisie, échéance proposée selon le délai du fournisseur,
// paiement par la route « payee » (plusieurs paiements possibles, statut « Payée » quand tout est réglé).

onRecordCreate((e) => {
  const r = e.record;
  if (!r.getString("statut")) r.set("statut", "À payer");
  if (!r.getString("date_achat")) r.set("date_achat", require(`${__hooks}/outils.js`).maintenant());
  if (!r.getString("date_echeance") && r.getString("id_fournisseur")) {
    const delai = e.app.findRecordById("fournisseurs", r.getString("id_fournisseur")).getInt("delai_paiement");
    const d = new Date(Date.parse(r.getString("date_achat").slice(0, 10)) + delai * 86400000);
    r.set("date_echeance", d.toISOString().slice(0, 10) + " 00:00:00.000Z");
  }
  e.next();
}, "achats");

// Le statut et le montant réglé suivent les paiements : l'interface ne les écrit pas. Un montant TTC qui change
// (lignes ajoutées, correction) recalcule le statut.
onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const interdits = require(`${__hooks}/outils.js`).champsModifies(e.record).filter((c) => ["statut", "montant_regle"].includes(c));
    if (interdits.length) throw new BadRequestError("Le statut d'un achat suit ses paiements.");
  }
  e.next();
}, "achats");
onRecordAfterUpdateSuccess((e) => {
  const avant = e.record.original();
  if (avant.getFloat("montant_ttc") !== e.record.getFloat("montant_ttc")) require(`${__hooks}/paiements.js`).reglerAchat(e.app, e.record.id);
  e.next();
}, "achats");

// Un achat qui a des paiements ne se supprime pas : supprimer d'abord les paiements.
onRecordDeleteRequest((e) => {
  if (e.app.findRecordsByFilter("paiements", "id_achat = {:id}", "", 1, 0, { id: e.record.id }).length) {
    throw new BadRequestError("Cet achat a des paiements : supprimez-les d'abord.");
  }
  e.next();
}, "achats");

routerAdd("POST", "/api/admin/achats/{id}/payee", (e) => {
  return require(`${__hooks}/paiements.js`).enregistrer(e, "achats", (r) => (r.getString("statut") === "Payée" ? "Cet achat est déjà réglé." : ""));
}, $apis.requireAuth("comptes_admin"));
