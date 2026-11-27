// Paiements des factures (clients) et des achats (factures fournisseurs). Chargé avec require(`${__hooks}/paiements.js`).

const arrondi = (n) => Math.round(Number(n || 0) * 100) / 100;
const MODES = ["Virement", "Chèque", "Carte", "Espèces", "Autre"];

/** Parent d'un paiement : { collection, champ, id }. */
function parent(p) {
  return p.getString("id_achat")
    ? { collection: "achats", champ: "id_achat", id: p.getString("id_achat") }
    : { collection: "factures", champ: "id_facture", id: p.getString("id_facture") };
}

/**
 * Enregistre un paiement (route admin « payee ») : date, mode et montant (par défaut, le reste à payer).
 * `ouvert(r)` renvoie un message d'erreur si le document ne peut pas recevoir de paiement.
 */
function enregistrer(e, collection, ouvert) {
  const o = require(`${__hooks}/outils.js`);
  const body = e.requestInfo().body;
  const mode = String(body.mode_paiement || "");
  if (!MODES.includes(mode)) throw new BadRequestError("Mode de paiement attendu : " + MODES.join(", ") + ".");
  const date = String(body.date_paiement || "").slice(0, 10);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestError("Date attendue au format AAAA-MM-JJ.");
  const r = e.app.findRecordById(collection, e.request.pathValue("id"));
  const refus = ouvert(r);
  if (refus) throw new BadRequestError(refus);
  const reste = arrondi(r.getFloat("montant_ttc") - r.getFloat("montant_regle"));
  const montant = body.montant === undefined || body.montant === null || body.montant === "" ? reste : arrondi(Number(body.montant));
  if (!(montant > 0)) throw new BadRequestError("Le montant doit être positif.");
  if (montant > reste + 0.005) throw new BadRequestError(`Le montant dépasse le reste à payer (${reste.toFixed(2).replace(".", ",")} €).`);
  const p = new Record(e.app.findCollectionByNameOrId("paiements"));
  p.set(collection === "achats" ? "id_achat" : "id_facture", r.id);
  p.set("date", (date || o.maintenant().slice(0, 10)) + " 00:00:00.000Z");
  p.set("montant", montant);
  p.set("mode", mode);
  e.app.save(p);
  const nom = collection === "achats" ? "achat" : "facture";
  o.journaliser(e.app, `${nom} : paiement`, r.getString("reference") || r.getString("description"), `${montant} € (${mode})`, e.auth.email());
  return e.json(200, { ok: true, id: p.id });
}

/** Achat : montant réglé et statut (« Payée » quand tout est réglé, sinon « À payer »). */
function reglerAchat(app, id) {
  let a;
  try { a = app.findRecordById("achats", id); } catch (_) { return; }
  const regle = arrondi(app.findRecordsByFilter("paiements", "id_achat = {:id}", "", 0, 0, { id }).reduce((s, p) => s + p.getFloat("montant"), 0));
  a.set("montant_regle", regle);
  a.set("statut", regle > 0 && regle >= arrondi(a.getFloat("montant_ttc")) - 0.005 ? "Payée" : "À payer");
  app.save(a);
}

/** Recalcule le document d'un paiement. */
function regler(app, p) {
  const x = parent(p);
  if (x.collection === "achats") reglerAchat(app, x.id);
  else require(`${__hooks}/factures.js`).regler(app, x.id);
}

module.exports = { enregistrer, regler, reglerAchat, parent, arrondi };
