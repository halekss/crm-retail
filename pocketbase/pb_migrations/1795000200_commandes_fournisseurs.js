/// <reference path="../pb_data/types.d.ts" />
// Commandes fournisseurs (modèle Dolibarr) : brouillon à lignes → « Commandée » (numéro CF-AAAA-NNN, bon de commande
// en PDF envoyé au fournisseur) → réception ligne par ligne (« Reçue partiellement », « Reçue ») → « Facturée »
// (facture fournisseur créée avec les mêmes lignes). « Annulée » à tout moment avant la facture.
// Les lignes gagnent la quantité reçue. Accès : compte admin seulement.

const ADMIN = '@request.auth.collectionName = "comptes_admin"';

migrate((app) => {
  const fournisseurs = app.findCollectionByNameOrId("fournisseurs");
  const achats = app.findCollectionByNameOrId("achats");
  const c = new Collection({
    type: "base",
    name: "commandes_fournisseurs",
    listRule: ADMIN, viewRule: ADMIN, createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
    fields: [
      { name: "numero", type: "number", onlyInt: true },
      { name: "reference", type: "text", max: 30 },
      { name: "id_fournisseur", type: "relation", collectionId: fournisseurs.id, maxSelect: 1, required: true, cascadeDelete: false },
      { name: "date_commande", type: "date" },
      { name: "date_livraison_prevue", type: "date" },
      { name: "statut", type: "select", maxSelect: 1, values: ["Brouillon", "Commandée", "Reçue partiellement", "Reçue", "Facturée", "Annulée"] },
      { name: "montant_ht", type: "number" },
      { name: "montant_tva", type: "number" },
      { name: "montant_ttc", type: "number" },
      { name: "fichier", type: "file", maxSelect: 1, maxSize: 10485760, protected: true, mimeTypes: ["application/pdf"] },
      { name: "date_envoi", type: "date" },
      { name: "id_achat", type: "relation", collectionId: achats.id, maxSelect: 1, cascadeDelete: false },
      { name: "notes", type: "text", max: 2000 },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE INDEX idx_commandes_statut ON commandes_fournisseurs (statut)",
      "CREATE UNIQUE INDEX idx_commandes_numero ON commandes_fournisseurs (numero) WHERE numero > 0",
    ],
  });
  app.save(c);

  const lignes = app.findCollectionByNameOrId("lignes");
  lignes.fields.add(new Field({ name: "id_commande", type: "relation", collectionId: c.id, maxSelect: 1, cascadeDelete: true }));
  lignes.fields.add(new Field({ name: "quantite_recue", type: "number", min: 0 }));
  lignes.indexes = [...(lignes.indexes || []), "CREATE INDEX idx_lignes_commande ON lignes (id_commande)"];
  app.save(lignes);

  const ev = app.findCollectionByNameOrId("evenements");
  ev.fields.add(new Field({ name: "id_commande", type: "relation", collectionId: c.id, maxSelect: 1, cascadeDelete: true }));
  app.save(ev);
}, (app) => {
  for (const [nom, champs] of [["evenements", ["id_commande"]], ["lignes", ["id_commande", "quantite_recue"]]]) {
    const x = app.findCollectionByNameOrId(nom);
    x.indexes = (x.indexes || []).filter((i) => !i.includes("idx_lignes_commande"));
    for (const ch of champs) x.fields.removeByName(ch);
    app.save(x);
  }
  app.delete(app.findCollectionByNameOrId("commandes_fournisseurs"));
});
