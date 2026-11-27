/// <reference path="../pb_data/types.d.ts" />
// Paiements d'une facture ou d'un achat : créés par les routes « payee », supprimés depuis la fiche en cas d'erreur
// de saisie. Un paiement appartient à un seul document. Chaque changement recalcule montant_regle et le statut.

onRecordCreate((e) => {
  if (!!e.record.getString("id_facture") === !!e.record.getString("id_achat")) throw new BadRequestError("Un paiement appartient soit à une facture, soit à un achat.");
  e.next();
}, "paiements");

onRecordDeleteRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const o = require(`${__hooks}/outils.js`);
    const x = require(`${__hooks}/paiements.js`).parent(e.record);
    const doc = e.app.findRecordById(x.collection, x.id);
    if (x.collection === "factures" && doc.getString("statut") === "Annulée") throw new BadRequestError("Cette facture est annulée par un avoir : ses paiements ne se modifient plus.");
    o.journaliser(e.app, `${x.collection === "achats" ? "achat" : "facture"} : paiement supprimé`, doc.getString("reference") || doc.getString("description"), `${e.record.getFloat("montant")} €`, e.auth.email());
  }
  e.next();
}, "paiements");

onRecordAfterCreateSuccess((e) => { require(`${__hooks}/paiements.js`).regler(e.app, e.record); e.next(); }, "paiements");
onRecordAfterDeleteSuccess((e) => { require(`${__hooks}/paiements.js`).regler(e.app, e.record); e.next(); }, "paiements");
