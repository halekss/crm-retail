/// <reference path="../pb_data/types.d.ts" />
// Facture directe et mentions de la réforme (facturation électronique, sept. 2027) :
// - type « Facture » : une facture sans devis, créée à la main ;
// - émetteur : identité légale en champs (forme, capital, SIREN, adresse, TVA, RCS), option TVA sur les débits,
//   pénalités de retard et escompte ;
// - client : SIREN, n° de TVA, adresses, « particulier » (non coché = client professionnel : mentions B2B exigées) ;
// - facture : catégorie d'opération, adresse et date de livraison, n° de commande du client.
// Tous les champs sont facultatifs en base : le contrôle se fait à l'envoi (pb_hooks/factures.js, mentionsManquantes).

const SIREN = "^[0-9]{9}$";

migrate((app) => {
  const em = app.findCollectionByNameOrId("emetteur");
  for (const f of [
    { name: "forme_juridique", type: "text", max: 100 },
    { name: "capital", type: "text", max: 60 },
    { name: "siren", type: "text", max: 9, pattern: SIREN },
    { name: "adresse", type: "text", max: 500 },
    { name: "numero_tva", type: "text", max: 20 },
    { name: "rcs", type: "text", max: 100 },
    { name: "tva_debits", type: "bool" },
    { name: "penalites_retard", type: "text", max: 300 },
    { name: "escompte", type: "text", max: 300 },
  ]) em.fields.add(new Field(f));
  app.save(em);
  for (const r of app.findAllRecords("emetteur")) {
    r.set("penalites_retard", "Pénalités de retard : trois fois le taux d'intérêt légal.");
    r.set("escompte", "Pas d'escompte pour paiement anticipé.");
    // Les mentions de départ (« SIRET : à compléter… ») sont remplacées par les champs ci-dessus.
    if (r.getString("mentions") === "SIRET : à compléter\nAdresse : à compléter") r.set("mentions", "");
    app.saveNoValidate(r);
  }

  const c = app.findCollectionByNameOrId("clients");
  for (const f of [
    { name: "particulier", type: "bool" },
    { name: "siren", type: "text", max: 9, pattern: SIREN },
    { name: "numero_tva", type: "text", max: 20 },
    { name: "adresse_facturation", type: "text", max: 500 },
    { name: "adresse_livraison", type: "text", max: 500 },
  ]) c.fields.add(new Field(f));
  app.save(c);

  const fa = app.findCollectionByNameOrId("factures");
  fa.fields.getByName("type").values = ["Facture", "Acompte", "Solde", "Avoir"];
  for (const f of [
    { name: "categorie_operation", type: "select", maxSelect: 1, values: ["Livraison de biens", "Prestation de services", "Mixte"] },
    { name: "adresse_livraison", type: "text", max: 500 },
    { name: "date_livraison", type: "date" },
    { name: "ref_commande_client", type: "text", max: 100 },
  ]) fa.fields.add(new Field(f));
  app.save(fa);
}, (app) => {
  const fa = app.findCollectionByNameOrId("factures");
  for (const n of ["categorie_operation", "adresse_livraison", "date_livraison", "ref_commande_client"]) fa.fields.removeByName(n);
  fa.fields.getByName("type").values = ["Acompte", "Solde", "Avoir"];
  app.save(fa);
  const c = app.findCollectionByNameOrId("clients");
  for (const n of ["particulier", "siren", "numero_tva", "adresse_facturation", "adresse_livraison"]) c.fields.removeByName(n);
  app.save(c);
  const em = app.findCollectionByNameOrId("emetteur");
  for (const n of ["forme_juridique", "capital", "siren", "adresse", "numero_tva", "rcs", "tva_debits", "penalites_retard", "escompte"]) em.fields.removeByName(n);
  app.save(em);
});
