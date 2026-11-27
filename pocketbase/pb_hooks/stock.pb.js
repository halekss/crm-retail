/// <reference path="../pb_data/types.d.ts" />
// Stock : l'interface ne modifie jamais stock_actuel ; elle passe par la route « stock » (inventaire ou correction).

onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth() && require(`${__hooks}/outils.js`).champsModifies(e.record).includes("stock_actuel")) {
    throw new BadRequestError("Le stock suit les mouvements : faites un inventaire ou une correction.");
  }
  e.next();
}, "prestations");

// { mode: "inventaire", quantite: stock compté } ou { mode: "correction", quantite: écart (+/−), motif }.
routerAdd("POST", "/api/admin/prestations/{id}/stock", (e) => {
  const s = require(`${__hooks}/stock.js`);
  const b = e.requestInfo().body || {};
  const p = e.app.findRecordById("prestations", e.request.pathValue("id"));
  if (p.getString("type") !== "Produit") throw new BadRequestError("Seul un produit a un stock.");
  const q = Number(b.quantite);
  if (!Number.isFinite(q)) throw new BadRequestError("Quantité attendue.");
  const motif = String(b.motif || "").slice(0, 300);
  if (b.mode === "inventaire") {
    if (q < 0) throw new BadRequestError("Un stock compté n'est pas négatif.");
    s.mouvement(e.app, { id_prestation: p.id, quantite: q - p.getFloat("stock_actuel"), type: "Inventaire", motif: motif || "Inventaire", auteur: e.auth.email() });
  } else if (b.mode === "correction") {
    if (!q) throw new BadRequestError("Indiquez un écart différent de zéro.");
    if (!motif) throw new BadRequestError("Indiquez le motif de la correction (casse, perte, retour…).");
    s.mouvement(e.app, { id_prestation: p.id, quantite: q, type: "Correction", motif, auteur: e.auth.email() });
  } else throw new BadRequestError("Mode attendu : inventaire ou correction.");
  return e.json(200, { ok: true, stock: e.app.findRecordById("prestations", p.id).getFloat("stock_actuel") });
}, $apis.requireAuth("comptes_admin"));
