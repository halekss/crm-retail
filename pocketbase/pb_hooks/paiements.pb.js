/// <reference path="../pb_data/types.d.ts" />
// Paiements d'une facture : créés par la route « payee » (factures.pb.js), supprimés depuis la fiche en cas d'erreur
// de saisie. Chaque changement recalcule montant_regle et le statut de la facture (factures.js : regler).

onRecordDeleteRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const f = e.app.findRecordById("factures", e.record.getString("id_facture"));
    if (f.getString("statut") === "Annulée") throw new BadRequestError("Cette facture est annulée par un avoir : ses paiements ne se modifient plus.");
    require(`${__hooks}/outils.js`).journaliser(e.app, "facture : paiement supprimé", f.getString("reference"), `${e.record.getFloat("montant")} €`, e.auth.email());
  }
  e.next();
}, "paiements");

onRecordAfterCreateSuccess((e) => { require(`${__hooks}/factures.js`).regler(e.app, e.record.getString("id_facture")); e.next(); }, "paiements");
onRecordAfterDeleteSuccess((e) => { require(`${__hooks}/factures.js`).regler(e.app, e.record.getString("id_facture")); e.next(); }, "paiements");
