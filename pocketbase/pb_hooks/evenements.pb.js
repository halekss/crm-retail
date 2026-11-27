/// <reference path="../pb_data/types.d.ts" />
// Événements : tâches automatiques (synchronisées toutes les heures et à la demande) et date de réalisation.

cronAdd("taches_automatiques", "5 * * * *", () => {
  try { require(`${__hooks}/evenements.js`).synchroniser($app); }
  catch (err) { $app.logger().warn("tâches automatiques", "erreur", String(err)); }
});

// L'admin (Mission control, Tâches) demande une synchronisation à l'ouverture de la page.
routerAdd("POST", "/api/admin/evenements/synchroniser", (e) => {
  return e.json(200, require(`${__hooks}/evenements.js`).synchroniser(e.app));
}, $apis.requireAuth("comptes_admin"));

// Date de réalisation : posée quand une tâche passe à « Faite », retirée si elle revient « À faire ».
onRecordUpdate((e) => {
  const avant = e.record.original().getString("etat");
  const apres = e.record.getString("etat");
  if (apres === "Faite" && avant !== "Faite") e.record.set("date_faite", new DateTime().string());
  if (apres !== "Faite") e.record.set("date_faite", "");
  e.next();
}, "evenements");

onRecordCreate((e) => {
  if (!e.record.getString("etat")) e.record.set("etat", "À faire");
  if (!e.record.getString("origine")) e.record.set("origine", "Manuelle");
  if (e.record.getString("etat") === "Faite" && !e.record.getString("date_faite")) e.record.set("date_faite", new DateTime().string());
  e.next();
}, "evenements");
