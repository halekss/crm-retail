// Tâches automatiques (déclencheurs façon Dolibarr), chargé avec require(`${__hooks}/evenements.js`).
// Chaque règle donne : les fiches qui demandent une action, et pour chacune une clé unique (« declencheur »).
// La synchronisation crée la tâche manquante, et clôt (« Faite ») la tâche automatique dont la situation est réglée.

function aujourdhui() {
  return new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10); // jour à Paris, à une heure près
}

function chercher(app, collection, filtre, params) {
  try { return app.findRecordsByFilter(collection, filtre, "", 0, 0, params || {}); } catch (_) { return []; }
}

/** Les règles. `cles` : clés encore actives ; `taches` : tâches à créer (une par clé). */
function regles(app) {
  const jour = aujourdhui();
  const taches = [];
  for (const d of chercher(app, "devis", 'statut_validation = "À vérifier"')) {
    taches.push({ cle: `devis_a_verifier:${d.id}`, titre: `Vérifier le devis ${d.getString("reference") || d.getString("code")}`, id_devis: d.id, id_client: d.getString("id_client"), id_contact: d.getString("id_contact"), debut: jour });
  }
  for (const f of chercher(app, "factures", 'statut = "Envoyée" && type != "Avoir" && date_echeance != "" && date_echeance < {:jour}', { jour: `${jour} 00:00:00.000Z` })) {
    taches.push({ cle: `facture_en_retard:${f.id}`, titre: `Relancer la facture ${f.getString("reference")}`, id_facture: f.id, id_client: f.getString("id_client"), id_contact: f.getString("id_contact"), debut: jour });
  }
  for (const x of chercher(app, "achats", 'statut = "À payer" && date_echeance != "" && date_echeance <= {:jour}', { jour: `${jour} 23:59:59.999Z` })) {
    taches.push({ cle: `achat_a_payer:${x.id}`, titre: `Payer ${x.getString("reference") ? "la facture fournisseur " + x.getString("reference") : "l'achat « " + x.getString("description") + " »"}`, id_achat: x.id, debut: jour });
  }
  for (const c of chercher(app, "commandes_fournisseurs", '(statut = "Commandée" || statut = "Reçue partiellement") && date_livraison_prevue != "" && date_livraison_prevue < {:jour}', { jour: `${jour} 00:00:00.000Z` })) {
    taches.push({ cle: `commande_en_retard:${c.id}`, titre: `Relancer le fournisseur : commande ${c.getString("reference")} pas encore livrée`, id_commande: c.id, debut: jour });
  }
  for (const p of chercher(app, "prestations", 'type = "Produit" && seuil_alerte > 0 && stock_actuel <= seuil_alerte')) {
    taches.push({ cle: `reappro:${p.id}`, titre: `Réapprovisionner « ${p.getString("nom")} » (stock : ${p.getFloat("stock_actuel")})`, id_prestation: p.id, debut: jour });
  }
  for (const e of chercher(app, "echanges", 'relance_faite = false && date_prochaine_action != "" && date_prochaine_action <= {:fin}', { fin: `${jour} 23:59:59.999Z` })) {
    const date = e.getString("date_prochaine_action").slice(0, 10);
    taches.push({ cle: `relance:${e.id}:${date}`, titre: e.getString("prochaine_action") || "Relancer le contact", id_contact: e.getString("id_contact"), id_mission: e.getString("id_mission"), debut: date });
  }
  return taches;
}

/** Crée les tâches manquantes et clôt celles qui ne sont plus d'actualité. Renvoie le bilan. */
function synchroniser(app) {
  const taches = regles(app);
  const actives = new Set(taches.map((t) => t.cle));
  const col = app.findCollectionByNameOrId("evenements");
  let crees = 0, closes = 0;
  for (const t of taches) {
    let existe = null;
    try { existe = app.findFirstRecordByData("evenements", "declencheur", t.cle); } catch (_) {}
    if (existe) continue;
    const r = new Record(col);
    r.set("titre", t.titre.slice(0, 200));
    r.set("type", "Tâche");
    r.set("etat", "À faire");
    r.set("origine", "Automatique");
    r.set("declencheur", t.cle);
    r.set("debut", `${t.debut} 00:00:00.000Z`);
    for (const champ of ["id_devis", "id_facture", "id_achat", "id_commande", "id_prestation", "id_client", "id_contact", "id_mission"]) if (t[champ]) r.set(champ, t[champ]);
    app.save(r);
    crees++;
  }
  for (const r of chercher(app, "evenements", 'origine = "Automatique" && etat = "À faire"')) {
    if (actives.has(r.getString("declencheur"))) continue;
    r.set("etat", "Faite");
    r.set("date_faite", new DateTime().string());
    app.save(r);
    closes++;
  }
  return { crees, closes };
}

module.exports = { synchroniser, regles, aujourdhui };
