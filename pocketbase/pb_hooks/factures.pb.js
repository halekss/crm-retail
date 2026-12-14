/// <reference path="../pb_data/types.d.ts" />
// Factures : facture directe (créée à la main), acompte et solde créés depuis un devis validé,
// envoi par mail depuis le CRM (PDF Gotenberg joint),
// paiement noté sur la facture, annulation par avoir. Une facture qui n'est plus en brouillon ne se modifie plus.
// Mentions légales contrôlées à l'envoi (factures.js, mentionsManquantes) : pas de Factur-X pour l'instant.

// Créer la facture d'acompte ou de solde d'un devis validé. Le solde déduit les acomptes déjà facturés.
routerAdd("POST", "/api/admin/devis/{id}/facturer", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const f = require(`${__hooks}/factures.js`);
  const type = String(e.requestInfo().body.type || "");
  if (type !== "Acompte" && type !== "Solde") throw new BadRequestError("Type attendu : Acompte ou Solde.");
  const d = e.app.findRecordById("devis", e.request.pathValue("id"));
  if (d.getString("statut_validation") !== "Validé") throw new BadRequestError("Le devis doit être signé et validé avant d'être facturé.");

  const factures = e.app.findRecordsByFilter("factures", `id_devis = {:d} && statut != "Annulée" && type != "Avoir"`, "", 0, 0, { d: d.id });
  if (factures.some((x) => x.getString("type") === "Solde")) throw new BadRequestError("Ce devis a déjà sa facture de solde.");

  const acomptes = factures.filter((x) => x.getString("type") === "Acompte");
  let montants;
  if (type === "Acompte") {
    const pct = d.getFloat("acompte_pourcentage");
    if (!(pct > 0)) throw new BadRequestError("Ce devis ne prévoit pas d'acompte (pourcentage vide).");
    montants = f.partDe(d, pct / 100);
  } else {
    montants = f.resteApres(d, acomptes);
  }

  // Devis à lignes : la facture reçoit ses lignes (les totaux sont recalculés). Sinon, montants du devis.
  let r;
  e.app.runInTransaction((tx) => {
    r = new Record(tx.findCollectionByNameOrId("factures"));
    r.set("type", type);
    r.set("statut", "Brouillon");
    for (const champ of ["id_client", "id_contact", "id_mission"]) r.set(champ, d.getString(champ));
    r.set("id_devis", d.id);
    r.set("date_facture", f.jour(0));
    r.set("date_echeance", f.jour(30));
    const pro = f.clientPro(tx, r);
    if (pro) r.set("adresse_livraison", pro.getString("adresse_livraison"));
    for (const [k, v] of Object.entries(montants)) r.set(k, v);
    tx.save(r);
    require(`${__hooks}/lignes.js`).depuisDevis(tx, r, d, acomptes);
  });
  o.journaliser(e.app, `facture : ${type.toLowerCase()} créé`, d.getString("reference") || d.getString("code"), "", e.auth.email());
  return e.json(200, { id: r.id });
}, $apis.requireAuth("comptes_admin"));

// « Valider et envoyer » : la facture reçoit son numéro (F-AAAA-NNN), son PDF est enregistré et part au client par mail
// (SMTP de l'instance). Tout se fait d'un bloc : si le mail ne part pas, la facture reste en brouillon, sans numéro.
routerAdd("POST", "/api/admin/factures/{id}/envoyer", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const f = require(`${__hooks}/factures.js`);
  const r = e.app.findRecordById("factures", e.request.pathValue("id"));
  if (r.getString("statut") !== "Brouillon") throw new BadRequestError("Cette facture a déjà été envoyée.");
  if (!r.getString("id_contact")) throw new BadRequestError("Cette facture n'a pas de destinataire.");
  const contact = e.app.findRecordById("contacts", r.getString("id_contact"));
  if (!contact.getString("email")) throw new BadRequestError("Le destinataire n'a pas d'adresse e-mail.");
  let refOrigine = "";
  e.app.runInTransaction((tx) => {
    const x = tx.findRecordById("factures", r.id);
    if (!x.getString("id_client")) x.set("id_client", contact.getString("id_client"));
    f.daterAEnvoi(x);
    if (!x.getString("categorie_operation")) x.set("categorie_operation", f.categorieDeduite(tx, x));
    const manque = f.mentionsManquantes(tx, x);
    if (manque.length) throw new BadRequestError(`Mentions obligatoires manquantes : ${manque.join(", ")}.`);
    f.numeroter(tx, x);
    tx.save(x);
    const pdf = f.pdf(tx, x);
    x.set("fichier", $filesystem.fileFromBytes(pdf, `Facture-${x.getString("reference")}.pdf`));
    x.set("statut", "Envoyée");
    x.set("date_envoi", o.maintenant());
    tx.save(x);
    require(`${__hooks}/stock.js`).depuisFacture(tx, x);
    // L'avoir annule sa facture d'origine au moment où il est émis (numéroté et envoyé), pas avant.
    let origine = null;
    if (x.getString("type") === "Avoir") {
      origine = tx.findRecordById("factures", x.getString("id_facture_origine"));
      if (!["Envoyée", "Payée"].includes(origine.getString("statut"))) throw new BadRequestError("La facture d'origine de cet avoir n'est plus annulable.");
      origine.set("statut", "Annulée");
      tx.save(origine);
    }
    require(`${__hooks}/mails.js`).facture(tx, x, contact, pdf);
    r.set("reference", x.getString("reference"));
    if (origine) refOrigine = origine.getString("reference");
  });
  o.journaliser(e.app, "facture : envoyée", r.getString("reference"), contact.getString("email"), e.auth.email());
  if (refOrigine) o.journaliser(e.app, "facture : annulée par avoir", refOrigine, r.getString("reference"), e.auth.email());
  return e.json(200, { ok: true, reference: r.getString("reference") });
}, $apis.requireAuth("comptes_admin"));

// Paiement reçu : date, mode et montant (par défaut, le reste à payer). Plusieurs paiements possibles ; la facture
// passe « Payée » quand tout est réglé (pb_hooks/paiements.pb.js). Un paiement ne dépasse pas le reste à payer.
routerAdd("POST", "/api/admin/factures/{id}/payee", (e) => {
  return require(`${__hooks}/paiements.js`).enregistrer(e, "factures", (r) => {
    if (r.getString("statut") !== "Envoyée") return "Seule une facture envoyée et pas encore réglée reçoit un paiement.";
    if (r.getString("type") === "Avoir") return "Un avoir ne se paie pas.";
    return "";
  });
}, $apis.requireAuth("comptes_admin"));

// « Relancer » une facture en retard : mail au client au ton du niveau suivant (1 rappel, 2 relance, 3 dernière relance
// amiable), PDF à jour joint, puis relance notée. Trois relances au plus.
routerAdd("POST", "/api/admin/factures/{id}/relancer", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const f = require(`${__hooks}/factures.js`);
  const r = e.app.findRecordById("factures", e.request.pathValue("id"));
  if (!f.enRetard(r)) throw new BadRequestError("Seule une facture envoyée, non payée et dont l'échéance est passée se relance.");
  const niveau = r.getInt("niveau_relance") + 1;
  if (niveau > 3) throw new BadRequestError("Trois relances déjà faites : passez par un appel ou un courrier.");
  if (!r.getString("id_contact")) throw new BadRequestError("Cette facture n'a pas de destinataire.");
  const contact = e.app.findRecordById("contacts", r.getString("id_contact"));
  if (!contact.getString("email")) throw new BadRequestError("Le destinataire n'a pas d'adresse e-mail.");
  require(`${__hooks}/mails.js`).relance(e.app, r, contact, f.pdf(e.app, r), niveau);
  r.set("niveau_relance", niveau);
  r.set("date_derniere_relance", f.jour(0));
  e.app.save(r);
  o.journaliser(e.app, "facture : relance envoyée", r.getString("reference"), `niveau ${niveau}`, e.auth.email());
  return e.json(200, { ok: true, niveau });
}, $apis.requireAuth("comptes_admin"));

// Annuler une facture envoyée : avoir en brouillon (montants négatifs). La facture d'origine est annulée à l'envoi de
// l'avoir (route « envoyer ») ; d'ici là, l'avoir se relit ou se supprime. Un seul avoir en préparation par facture.
routerAdd("POST", "/api/admin/factures/{id}/avoir", (e) => {
  const o = require(`${__hooks}/outils.js`);
  const f = require(`${__hooks}/factures.js`);
  const origine = e.app.findRecordById("factures", e.request.pathValue("id"));
  if (origine.getString("type") === "Avoir") throw new BadRequestError("On n'annule pas un avoir.");
  if (!["Envoyée", "Payée"].includes(origine.getString("statut"))) throw new BadRequestError("Seule une facture envoyée s'annule par un avoir. Un brouillon se supprime.");
  const enCours = e.app.findRecordsByFilter("factures", `type = "Avoir" && id_facture_origine = {:o}`, "", 1, 0, { o: origine.id });
  if (enCours.length) throw new BadRequestError("Un avoir est déjà en préparation pour cette facture : envoyez-le ou supprimez-le.");
  let avoir;
  e.app.runInTransaction((tx) => {
    avoir = new Record(tx.findCollectionByNameOrId("factures"));
    avoir.set("type", "Avoir");
    avoir.set("statut", "Brouillon");
    for (const champ of ["id_client", "id_contact", "id_mission", "id_devis", "categorie_operation", "adresse_livraison", "date_livraison", "ref_commande_client"]) avoir.set(champ, origine.getString(champ));
    avoir.set("id_facture_origine", origine.id);
    avoir.set("date_facture", f.jour(0));
    for (const k of ["montant_ht", "montant_tva", "montant_ttc"]) avoir.set(k, -origine.getFloat(k));
    tx.save(avoir);
    require(`${__hooks}/lignes.js`).inverser(tx, avoir, origine);
  });
  o.journaliser(e.app, "facture : avoir préparé", origine.getString("reference"), "", e.auth.email());
  return e.json(200, { id: avoir.id });
}, $apis.requireAuth("comptes_admin"));

// Facture directe créée depuis l'interface : toujours un brouillon de type « Facture », sans numéro. Le reste (statut,
// numéro, PDF, paiements) ne s'écrit que par les routes ci-dessus. Dates et adresse de livraison préremplies.
onRecordCreateRequest((e) => {
  if (!e.hasSuperuserAuth()) {
    const f = require(`${__hooks}/factures.js`);
    const r = e.record;
    for (const [k, v] of Object.entries({ type: "Facture", statut: "Brouillon", numero_facture: 0, reference: "", id_facture_origine: "", montant_regle: 0, niveau_relance: 0, date_envoi: "", date_paiement: "", mode_paiement: "", date_derniere_relance: "" })) r.set(k, v);
    if (!r.getString("date_facture")) r.set("date_facture", f.jour(0));
    if (!r.getString("date_echeance")) r.set("date_echeance", f.jour(30));
    const pro = f.clientPro(e.app, r);
    if (pro && !r.getString("adresse_livraison")) r.set("adresse_livraison", pro.getString("adresse_livraison"));
  }
  e.next();
}, "factures");

// Une facture numérotée (envoi demandé ou fait) est figée pour l'interface : seules les notes restent modifiables,
// et elle ne se supprime plus. (Les routes ci-dessus écrivent côté serveur ; un superutilisateur n'est pas concerné.)
onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth() && require(`${__hooks}/factures.js`).estFigee(e.record.original()) && !require(`${__hooks}/outils.js`).champsModifies(e.record).every((c) => c === "notes")) {
    throw new BadRequestError("Une facture envoyée ne se modifie plus : annulez-la par un avoir.");
  }
  // Facture à lignes : ses montants sont les totaux de ses lignes, ils ne s'écrivent pas à la main.
  if (!e.hasSuperuserAuth() && require(`${__hooks}/outils.js`).champsModifies(e.record).some((c) => c.startsWith("montant_"))
    && e.app.findRecordsByFilter("lignes", "id_facture = {:f}", "", 1, 0, { f: e.record.id }).length) {
    throw new BadRequestError("Les montants d'une facture à lignes sont calculés depuis ses lignes : modifiez les lignes.");
  }
  e.next();
}, "factures");
onRecordDeleteRequest((e) => {
  if (!e.hasSuperuserAuth() && require(`${__hooks}/factures.js`).estFigee(e.record)) throw new BadRequestError("Une facture numérotée ne se supprime pas : annulez-la par un avoir.");
  e.next();
}, "factures");

// PDF de la facture (gabarit gabarits/facture.html, rendu par Gotenberg). Appelé par l'admin et par l'envoi au client.
routerAdd("POST", "/api/interne/factures/{id}/pdf", (e) => {
  const f = require(`${__hooks}/factures.js`);
  const r = e.app.findRecordById("factures", e.request.pathValue("id"));
  const pdf = f.pdf(e.app, r);
  r.set("fichier", $filesystem.fileFromBytes(pdf, `Facture-${r.getString("reference") || r.id}.pdf`));
  e.app.save(r);
  e.response.header().set("X-Facture-Reference", r.getString("reference"));
  return e.blob(200, "application/pdf", pdf);
}, $apis.requireAuth("_superusers", "comptes_admin"));
