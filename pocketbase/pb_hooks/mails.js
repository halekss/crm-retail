// Mails envoyés par le CRM lui-même (SMTP de l'instance, réglé dans .env), sans outil d'automatisation.
// Chargé avec require(`${__hooks}/mails.js`). L'expéditeur est celui des réglages ; la réponse va à l'e-mail de l'émetteur.

const echapper = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const euros = (n) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €";
const date = (s) => (s ? String(s).slice(0, 10).split("-").reverse().join("/") : "");

/** Envoie un mail texte (et sa version HTML), avec un PDF joint si fourni. Lève une erreur si le SMTP refuse. */
function envoyer(app, { a, objet, lignes, pdf, nomPdf }) {
  const em = require(`${__hooks}/outils.js`).emetteur(app);
  const meta = app.settings().meta;
  const texte = lignes.join("\n");
  const msg = new MailerMessage({
    from: { address: meta.senderAddress, name: meta.senderName },
    to: [{ address: a }],
    subject: objet,
    text: texte,
    html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.5">${lignes.map((l) => echapper(l)).join("<br>")}</div>`,
  });
  if (em.email) msg.headers = { "Reply-To": em.email };
  let lecteur = null;
  try {
    if (pdf) {
      lecteur = $filesystem.fileFromBytes(pdf, nomPdf).reader.open();
      msg.attachments = { [nomPdf]: lecteur };
    }
    app.newMailClient().send(msg);
  } catch (err) {
    throw new BadRequestError(`Le mail n'est pas parti (${String(err).slice(0, 160)}). Vérifiez le SMTP de l'instance.`);
  } finally {
    if (lecteur) lecteur.close();
  }
}

/** Formule de fin : nom légal et nom commercial de l'émetteur. */
function signature(app) {
  const em = require(`${__hooks}/outils.js`).emetteur(app);
  return [em.nom, em.nom_commercial !== em.nom ? em.nom_commercial : ""].filter(Boolean);
}

const bonjour = (contact) => `Bonjour ${contact.getString("prenom")},`.replace(" ,", ",");
const espace = () => $os.getenv("APP_URL") || "";

/** Devis au client, PDF joint. */
function devis(app, d, contact, pdf) {
  const presta = d.getString("id_prestation") ? app.findRecordById("prestations", d.getString("id_prestation")).getString("nom") : "";
  const ref = d.getString("reference");
  envoyer(app, {
    a: contact.getString("email"), objet: `Votre devis ${ref}`, pdf, nomPdf: `Devis-${ref}.pdf`,
    lignes: [bonjour(contact), "", `Voici le devis ${ref}${presta ? ` pour « ${presta} »` : ""}, d'un montant de ${euros(d.getFloat("montant_ttc"))} TTC. Il est en pièce jointe.`, "",
      `Pour l'accepter, ouvrez votre espace client : ${espace()}`, "", "Je reste disponible pour toute question.", "", "Bien cordialement,", ...signature(app)],
  });
}

/** Facture, facture d'acompte ou avoir au client, PDF joint. */
function facture(app, f, contact, pdf) {
  const type = f.getString("type");
  const ref = f.getString("reference");
  const nom = type === "Avoir" ? "l'avoir" : type === "Acompte" ? "la facture d'acompte" : "la facture";
  const objet = (type === "Avoir" ? "Votre avoir " : type === "Acompte" ? "Votre facture d'acompte " : "Votre facture ") + ref;
  const paiement = type === "Avoir"
    ? "Il annule la facture précédente et n'appelle aucun paiement."
    : `Montant à régler : ${euros(f.getFloat("montant_ttc"))}, avant le ${date(f.getString("date_echeance"))}. Les coordonnées bancaires figurent sur le document.`;
  envoyer(app, {
    a: contact.getString("email"), objet, pdf, nomPdf: `${type === "Avoir" ? "Avoir" : "Facture"}-${ref}.pdf`,
    lignes: [bonjour(contact), "", `Voici ${nom} ${ref}. Elle est en pièce jointe.`, "", paiement, "",
      `Vous la retrouvez aussi dans votre espace client : ${espace()}`, "", "Je reste disponible pour toute question.", "", "Bien cordialement,", ...signature(app)],
  });
}

/** Relance d'une facture impayée : 1 rappel, 2 relance, 3 dernière relance amiable. PDF à jour joint. */
function relance(app, f, contact, pdf, niveau) {
  const ref = f.getString("reference");
  const regle = f.getFloat("montant_regle");
  const rappel = `la facture ${ref} ${regle ? `(reste à payer : ${euros(f.getFloat("montant_ttc") - regle)})` : `de ${euros(f.getFloat("montant_ttc"))}`}, arrivée à échéance le ${date(f.getString("date_echeance"))}`;
  const corps = {
    1: [`Petit rappel : ${rappel}, n'apparaît pas encore comme réglée de mon côté.`, "S'il s'agit d'un oubli, vous trouverez la facture en pièce jointe. Si le paiement est déjà parti, merci de ne pas tenir compte de ce message."],
    2: [`Je reviens vers vous au sujet de ${rappel}, qui reste en attente de règlement.`, "Si quelque chose bloque (question sur la facture, délai à prévoir), dites-le-moi : on trouvera une solution."],
    3: [`Malgré mes précédents messages, ${rappel}, n'est toujours pas réglée.`, "Il s'agit de ma dernière relance amiable : merci de procéder au règlement sous 8 jours, ou de me contacter pour convenir d'un échéancier."],
  }[niveau];
  envoyer(app, {
    a: contact.getString("email"), objet: (niveau === 3 ? "Dernière relance : facture " : niveau === 2 ? "Relance : facture " : "Rappel : facture ") + ref,
    pdf, nomPdf: `Facture-${ref}.pdf`,
    lignes: [bonjour(contact), "", ...corps, "", "Les coordonnées bancaires figurent sur la facture.", "", "Bien cordialement,", ...signature(app)],
  });
}

/** Bon de commande au fournisseur, PDF joint. */
function commande(app, c, fournisseur, pdf) {
  const ref = c.getString("reference");
  const livraison = c.getString("date_livraison_prevue") ? `Livraison souhaitée le ${date(c.getString("date_livraison_prevue"))}.` : "";
  envoyer(app, {
    a: fournisseur.getString("email"), objet: `Bon de commande ${ref}`, pdf, nomPdf: `Commande-${ref}.pdf`,
    lignes: ["Bonjour,", "", `Veuillez trouver ci-joint notre bon de commande ${ref}, d'un montant de ${euros(c.getFloat("montant_ttc"))} TTC.`, ...(livraison ? ["", livraison] : []), "",
      "Merci de rappeler cette référence sur le bon de livraison et sur la facture.", "", "Bien cordialement,", ...signature(app)],
  });
}

module.exports = { envoyer, devis, facture, relance, commande };
