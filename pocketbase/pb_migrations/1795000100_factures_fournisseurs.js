/// <reference path="../pb_data/types.d.ts" />
// Factures fournisseurs (modèle Dolibarr) : un achat devient une facture fournisseur, avec le numéro du fournisseur,
// une échéance, des lignes (même table que les devis et factures), plusieurs paiements et un statut « À payer » / « Payée ».
// Les fournisseurs reçoivent leurs coordonnées et un délai de paiement (échéance proposée à la saisie).
// Reprise : chaque achat existant est considéré comme payé à sa date (un paiement « Autre » du montant TTC).

migrate((app) => {
  const achats = app.findCollectionByNameOrId("achats");

  const f = app.findCollectionByNameOrId("fournisseurs");
  f.fields.add(new Field({ name: "email", type: "email" }));
  f.fields.add(new Field({ name: "telephone", type: "text", max: 40 }));
  f.fields.add(new Field({ name: "adresse", type: "text", max: 500 }));
  f.fields.add(new Field({ name: "siret", type: "text", max: 20 }));
  f.fields.add(new Field({ name: "iban", type: "text", max: 60 }));
  f.fields.add(new Field({ name: "delai_paiement", type: "number", onlyInt: true, min: 0, max: 120 }));
  f.fields.add(new Field({ name: "notes", type: "text", max: 2000 }));
  app.save(f);

  achats.fields.add(new Field({ name: "reference", type: "text", max: 60 }));
  achats.fields.add(new Field({ name: "date_echeance", type: "date" }));
  achats.fields.add(new Field({ name: "statut", type: "select", maxSelect: 1, values: ["À payer", "Payée"] }));
  achats.fields.add(new Field({ name: "montant_regle", type: "number" }));
  achats.indexes = [...(achats.indexes || []), "CREATE INDEX idx_achats_statut ON achats (statut)"];
  app.save(achats);

  const lignes = app.findCollectionByNameOrId("lignes");
  lignes.fields.add(new Field({ name: "id_achat", type: "relation", collectionId: achats.id, maxSelect: 1, cascadeDelete: true }));
  lignes.indexes = [...(lignes.indexes || []), "CREATE INDEX idx_lignes_achat ON lignes (id_achat)"];
  app.save(lignes);

  const paiements = app.findCollectionByNameOrId("paiements");
  paiements.fields.getByName("id_facture").required = false;
  paiements.fields.add(new Field({ name: "id_achat", type: "relation", collectionId: achats.id, maxSelect: 1, cascadeDelete: false }));
  paiements.indexes = [...(paiements.indexes || []), "CREATE INDEX idx_paiements_achat ON paiements (id_achat)"];
  app.save(paiements);

  const ev = app.findCollectionByNameOrId("evenements");
  ev.fields.add(new Field({ name: "id_achat", type: "relation", collectionId: achats.id, maxSelect: 1, cascadeDelete: true }));
  app.save(ev);

  for (const a of app.findAllRecords("achats")) {
    const ttc = a.getFloat("montant_ttc");
    if (ttc > 0) {
      const p = new Record(paiements);
      p.set("id_achat", a.id);
      p.set("date", a.getString("date_achat") || a.getString("created"));
      p.set("montant", ttc);
      p.set("mode", "Autre");
      app.saveNoValidate(p);
    }
    a.set("statut", "Payée");
    a.set("montant_regle", ttc);
    app.saveNoValidate(a);
  }
}, (app) => {
  for (const p of app.findRecordsByFilter("paiements", 'id_achat != ""', "", 0, 0)) app.delete(p);
  for (const [nom, champs] of [["evenements", ["id_achat"]], ["paiements", ["id_achat"]], ["lignes", ["id_achat"]],
    ["achats", ["reference", "date_echeance", "statut", "montant_regle"]],
    ["fournisseurs", ["email", "telephone", "adresse", "siret", "iban", "delai_paiement", "notes"]]]) {
    const c = app.findCollectionByNameOrId(nom);
    c.indexes = (c.indexes || []).filter((i) => !/idx_(achats_statut|lignes_achat|paiements_achat)/.test(i));
    for (const ch of champs) c.fields.removeByName(ch);
    if (nom === "paiements") c.fields.getByName("id_facture").required = true;
    app.save(c);
  }
});
