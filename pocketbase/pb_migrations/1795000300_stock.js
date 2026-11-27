/// <reference path="../pb_data/types.d.ts" />
// Stock (modèle Dolibarr) : un article du catalogue est un « Service » ou un « Produit » ; seul un produit a un stock.
// Chaque entrée ou sortie est un mouvement, jamais modifié ni supprimé (une erreur se corrige par un mouvement inverse) :
// réception d'une commande fournisseur (+), facture envoyée (−), avoir envoyé (+), correction ou inventaire.
// stock_actuel = somme des mouvements, tenu à jour par pb_hooks/stock.js. Tâche « Réapprovisionner » sous le seuil.

const ADMIN = '@request.auth.collectionName = "comptes_admin"';

migrate((app) => {
  const p = app.findCollectionByNameOrId("prestations");
  p.fields.add(new Field({ name: "type", type: "select", maxSelect: 1, values: ["Service", "Produit"] }));
  p.fields.add(new Field({ name: "reference", type: "text", max: 60 }));
  p.fields.add(new Field({ name: "prix_achat", type: "number", min: 0 }));
  p.fields.add(new Field({ name: "stock_actuel", type: "number" }));
  p.fields.add(new Field({ name: "seuil_alerte", type: "number", min: 0 }));
  // Un client connecté lit le nom des articles de ses devis : il ne filtre ni ne trie sur le stock ou le seuil.
  const verrou = (t) => ` && (@request.query.filter = "" || @request.query.filter !~ "${t}") && (@request.query.sort = "" || @request.query.sort !~ "${t}")`;
  for (const k of ["listRule", "viewRule"]) p[k] = p[k].replace(/\)$/, `${verrou("stock")}${verrou("seuil")})`);
  app.save(p);
  for (const r of app.findAllRecords("prestations")) { r.set("type", "Service"); app.saveNoValidate(r); }

  const m = new Collection({
    type: "base",
    name: "mouvements_stock",
    listRule: ADMIN, viewRule: ADMIN, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "id_prestation", type: "relation", collectionId: p.id, maxSelect: 1, required: true, cascadeDelete: false },
      { name: "quantite", type: "number", required: true },
      { name: "type", type: "select", maxSelect: 1, required: true, values: ["Réception", "Vente", "Retour", "Correction", "Inventaire"] },
      { name: "date", type: "date", required: true },
      { name: "motif", type: "text", max: 300 },
      { name: "id_commande", type: "relation", collectionId: app.findCollectionByNameOrId("commandes_fournisseurs").id, maxSelect: 1, cascadeDelete: false },
      { name: "id_facture", type: "relation", collectionId: app.findCollectionByNameOrId("factures").id, maxSelect: 1, cascadeDelete: false },
      { name: "auteur", type: "text", max: 200 },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    ],
    indexes: ["CREATE INDEX idx_mouvements_article ON mouvements_stock (id_prestation, date)"],
  });
  app.save(m);

  const ev = app.findCollectionByNameOrId("evenements");
  ev.fields.add(new Field({ name: "id_prestation", type: "relation", collectionId: p.id, maxSelect: 1, cascadeDelete: true }));
  app.save(ev);
}, (app) => {
  const ev = app.findCollectionByNameOrId("evenements");
  ev.fields.removeByName("id_prestation");
  app.save(ev);
  app.delete(app.findCollectionByNameOrId("mouvements_stock"));
  const p = app.findCollectionByNameOrId("prestations");
  for (const ch of ["type", "reference", "prix_achat", "stock_actuel", "seuil_alerte"]) p.fields.removeByName(ch);
  app.save(p);
});
