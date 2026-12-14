// Fonctions communes aux hooks. Dans PocketBase, chaque hook s'exécute à part :
// on charge ce fichier avec require(`${__hooks}/outils.js`) à l'intérieur du hook.

const PREFIXES = { clients: "CLI", contacts: "CON", echanges: "ECH", devis: "DEV", missions: "MIS", prestations: "PRE" };
const NUMEROS = { clients: "numero_client", contacts: "numero_contact", echanges: "numero_echange", devis: "numero_devis", missions: "numero_mission", prestations: "numero_prestation" };

/** Nom normalisé : minuscules, sans accents, lettres et chiffres seulement. */
function normaliser(texte) {
  return String(texte || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function estAdmin(auth) {
  if (!auth) return false;
  const nom = auth.collection().name;
  return nom === "comptes_admin" || nom === "_superusers";
}

function estClient(auth) {
  return !!auth && auth.collection().name === "comptes_clients";
}

/** Champs dont la valeur a changé entre l'enregistrement et sa version d'origine. */
function champsModifies(record) {
  const origine = record.original();
  const modifies = [];
  for (const champ of record.collection().fields) {
    const nom = champ.getName();
    if (nom === "updated" || nom === "created" || nom === "id") continue;
    if (JSON.stringify(record.get(nom)) !== JSON.stringify(origine.get(nom))) modifies.push(nom);
  }
  return modifies;
}

/** Attribue le numéro suivant et le code lisible (DEV-031) si la fiche n'en a pas encore. */
function numeroter(app, record) {
  const col = record.collection().name;
  const champ = NUMEROS[col];
  if (!champ) return;
  if (!record.getInt(champ)) {
    let max = 0;
    try {
      const derniers = app.findRecordsByFilter(col, `${champ} > 0`, `-${champ}`, 1, 0);
      if (derniers.length) max = derniers[0].getInt(champ);
    } catch (_) {}
    record.set(champ, max + 1);
  }
  if (!record.getString("code")) {
    record.set("code", `${PREFIXES[col]}-${String(record.getInt(champ)).padStart(3, "0")}`);
  }
}

function maintenant() {
  return new DateTime().string();
}

function journaliser(app, action, cible, details, auteur) {
  const r = new Record(app.findCollectionByNameOrId("journal"));
  r.set("action", action); r.set("cible", cible); r.set("details", details || ""); r.set("auteur", auteur || "système");
  app.save(r);
}

/** T2 : rattache un contact à son entreprise (client existant par nom normalisé, sinon client créé en Prospect). */
function rattacher(e) {
  e.next();
  const r = e.record;
  if (r.getString("id_client") || !r.getString("entreprise_normalise")) return;
  const app = e.app;
  let client = null;
  try { client = app.findFirstRecordByData("clients", "nom_normalise", r.getString("entreprise_normalise")); } catch (_) {}
  let etat = "Existant";
  if (!client) {
    client = new Record(app.findCollectionByNameOrId("clients"));
    client.set("nom_entreprise", r.getString("entreprise_saisie").trim());
    client.set("statut", "Prospect");
    client.set("date_premier_contact", new DateTime().string().slice(0, 10) + " 00:00:00.000Z");
    app.save(client);
    etat = "Créé";
  }
  r.set("id_client", client.id);
  r.set("rattachement", etat);
  app.saveNoValidate(r);
}

/** Identité de l'émetteur (table « emetteur », une seule fiche). Valeurs par défaut si la fiche manque. */
function emetteur(app) {
  const v = {
    nom_commercial: "", activite: "", nom: "", mentions: "", email: "", iban: "", taux_tva: 0, mention_pied: "",
    forme_juridique: "", capital: "", siren: "", adresse: "", numero_tva: "", rcs: "", tva_debits: false, franchise_tva: false, penalites_retard: "", escompte: "",
  };
  try {
    const r = app.findFirstRecordByFilter("emetteur", "id != ''");
    for (const k of Object.keys(v)) v[k] = k === "taux_tva" ? r.getFloat(k) : ["tva_debits", "franchise_tva"].includes(k) ? r.getBool(k) : r.getString(k) || v[k];
  } catch (_) { /* pas encore de fiche */ }
  return v;
}

/** Logo texte : nom commercial, dernier caractère en citron. Échappé. */
function logo(nom) {
  const e = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return nom.length > 1 ? `${e(nom.slice(0, -1))}<span class="citron">${e(nom.slice(-1))}</span>` : e(nom);
}

module.exports = { emetteur, logo, rattacher, normaliser, estAdmin, estClient, champsModifies, numeroter, maintenant, journaliser };
