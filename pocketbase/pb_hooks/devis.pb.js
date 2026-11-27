/// <reference path="../pb_data/types.d.ts" />
// PDF des devis (identité de l'émetteur : table « emetteur »).
// Gabarit gabarits/devis.html, rendu par Gotenberg (libre, sur le réseau interne). Le PDF est enregistré dans
// devis.fichier et renvoyé (bouton « PDF » de l'admin ; l'envoi au client l'utilise aussi).
routerAdd("POST", "/api/interne/devis/{id}/pdf", (e) => {
  const d = e.app.findRecordById("devis", e.request.pathValue("id"));
  const pdf = require(`${__hooks}/devis.js`).pdf(e.app, d);
  e.response.header().set("X-Devis-Reference", d.getString("reference"));
  return e.blob(200, "application/pdf", pdf);
}, $apis.requireAuth("_superusers", "comptes_admin"));
