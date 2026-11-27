// Stock des produits du catalogue, chargé avec require(`${__hooks}/stock.js`).
// Un mouvement n'est jamais modifié ni supprimé : stock_actuel = somme des mouvements de l'article.

const arrondi = (n) => Math.round(Number(n || 0) * 1000) / 1000;

/** Recalcule le stock d'un article. */
function recalculer(app, id) {
  const p = app.findRecordById("prestations", id);
  const total = app.findRecordsByFilter("mouvements_stock", "id_prestation = {:id}", "", 0, 0, { id }).reduce((s, m) => s + m.getFloat("quantite"), 0);
  p.set("stock_actuel", arrondi(total));
  app.saveNoValidate(p);
}

/** Enregistre un mouvement sur un produit (rien pour un service ou une quantité nulle) et met le stock à jour. */
function mouvement(app, v) {
  if (!v.id_prestation || !arrondi(v.quantite)) return;
  const p = app.findRecordById("prestations", v.id_prestation);
  if (p.getString("type") !== "Produit") return;
  const m = new Record(app.findCollectionByNameOrId("mouvements_stock"));
  m.set("id_prestation", p.id);
  m.set("quantite", arrondi(v.quantite));
  m.set("type", v.type);
  m.set("date", v.date || require(`${__hooks}/outils.js`).maintenant());
  for (const k of ["motif", "id_commande", "id_facture", "auteur"]) if (v[k]) m.set(k, v[k]);
  app.save(m);
  recalculer(app, p.id);
}

/** Facture envoyée : sortie de stock pour chaque ligne d'un produit ; avoir : retour en stock. */
function depuisFacture(app, f) {
  const avoir = f.getString("type") === "Avoir";
  for (const l of require(`${__hooks}/lignes.js`).de(app, "factures", f.id)) {
    const q = Math.abs(l.getFloat("quantite"));
    mouvement(app, { id_prestation: l.getString("id_prestation"), quantite: avoir ? q : -q, type: avoir ? "Retour" : "Vente", id_facture: f.id, motif: `${avoir ? "Avoir" : "Facture"} ${f.getString("reference")}` });
  }
}

module.exports = { mouvement, recalculer, depuisFacture };
