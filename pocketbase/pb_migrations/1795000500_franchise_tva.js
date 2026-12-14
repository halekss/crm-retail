/// <reference path="../pb_data/types.d.ts" />
// Franchise en base de TVA (art. 293 B du CGI) sur l'émetteur : la mention s'imprime sur les factures, qui ne partent
// qu'à 0 % de TVA (contrôle à l'envoi, pb_hooks/factures.js).
migrate((app) => {
  const em = app.findCollectionByNameOrId("emetteur");
  em.fields.add(new Field({ name: "franchise_tva", type: "bool" }));
  app.save(em);
}, (app) => {
  const em = app.findCollectionByNameOrId("emetteur");
  em.fields.removeByName("franchise_tva");
  app.save(em);
});
