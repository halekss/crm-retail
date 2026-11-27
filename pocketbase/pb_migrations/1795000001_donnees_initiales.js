/// <reference path="../pb_data/types.d.ts" />
// Données de départ d'une instance : taux de cotisation des micro-entrepreneurs (modifiables dans Taux URSSAF)
// et la fiche Émetteur, neutre, à remplir dans Réglages > Émetteur avant le premier devis.

const TAUX = [
  { activite: "Vente de marchandises", taux: 12.3 },
  { activite: "Prestations de services", taux: 26.1 },
  { activite: "Profession libérale réglementée", taux: 24.6 },
];

migrate((app) => {
  const taux = app.findCollectionByNameOrId("taux_urssaf");
  for (const v of TAUX) {
    const r = new Record(taux);
    r.load(v);
    app.save(r);
  }
  const em = new Record(app.findCollectionByNameOrId("emetteur"));
  em.load({
    nom_commercial: "Mon entreprise", activite: "", nom: "Nom légal à compléter",
    mentions: "SIRET : à compléter\nAdresse : à compléter", email: "", iban: "", taux_tva: 20, mention_pied: "",
  });
  app.save(em);
}, (app) => {
  for (const nom of ["taux_urssaf", "emetteur"]) for (const r of app.findAllRecords(nom)) app.delete(r);
});
