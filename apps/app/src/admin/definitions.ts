// Description des pages admin : une liste (colonnes, filtres, recherche) et une fiche (champs) par collection.
// Les options des listes sont celles du schéma PocketBase (migration).

export type Champ = {
  nom: string;
  label: string;
  type: "texte" | "long" | "email" | "nombre" | "euros" | "date" | "case" | "choix" | "choix-multiple" | "date-heure" | "lien" | "fichier" | "lecture";
  /** Champ en lecture : affichage en euros. */
  format?: "euros";
  options?: string[];
  lien?: { collection: string; libelle: string; filtre?: string };
  aide?: string;
  /** Champ fichier : autorise le dépôt depuis la fiche (sinon lecture seule, ex. PDF produits par le serveur). */
  depot?: boolean;
};
export type Colonne = { cle: string; label: string; type?: "date" | "euros" | "badge" | "case" | "extrait"; calcul?: (r: Record<string, any>) => unknown };

/** Facture envoyée, non payée, échéance passée (même règle que le serveur). */
export const enRetard = (r: Record<string, any>) =>
  r.statut === "Envoyée" && r.type !== "Avoir" && !!r.date_echeance && String(r.date_echeance).slice(0, 10) < new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
/** Facture fournisseur à payer dont l'échéance est passée. */
export const achatEnRetard = (r: Record<string, any>) =>
  r.statut === "À payer" && !!r.date_echeance && String(r.date_echeance).slice(0, 10) < new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
/** Commande fournisseur passée ou reçue en partie, dont la livraison prévue est dépassée (même règle que la tâche de relance). */
export const commandeEnRetard = (r: Record<string, any>) =>
  ["Commandée", "Reçue partiellement"].includes(r.statut) && !!r.date_livraison_prevue && String(r.date_livraison_prevue).slice(0, 10) < new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
/** Produit dont le stock est au seuil d'alerte ou en dessous (seuil > 0). */
export const stockBas = (r: Record<string, any>) => r.type === "Produit" && Number(r.seuil_alerte) > 0 && Number(r.stock_actuel) <= Number(r.seuil_alerte);
/** Quantité avec son signe : « +5 », « −2 ». */
export const signe = (q: unknown) => { const n = Number(q) || 0; return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`; };
export type Filtre = { champ: string; label: string; options: string[]; defaut?: string };
export type Definition = {
  collection: string;
  titre: string;
  intro?: string;
  filtreBase?: string;
  tri: string;
  expand?: string;
  recherche: string[];
  colonnes: Colonne[];
  filtres?: Filtre[];
  champs: Champ[];
  creation?: boolean;
  /** Nom affiché quand la fiche n'a ni code ni référence (ex. facture en brouillon). */
  titreFiche?: (r: Record<string, any>) => string;
};

const O = {
  statutClient: ["Prospect", "Client actif", "Client inactif"],
  source: ["Saisie manuelle", "Téléphone", "E-mail", "Site web", "Recommandation", "Salon", "Autre"],
  rattachement: ["Existant", "Créé", "Vérifié"],
  urgence: ["Haute", "Moyenne", "Basse"],
  role: ["Décisionnaire", "Interlocuteur technique", "Autre"],
  typeEchange: ["Appel", "Réunion", "E-mail", "Visio", "Autre"],
  statutEnvoi: ["À relire", "Envoyé"],
  statutValidation: ["À traiter", "Validé", "À vérifier"],
  statutMission: ["En cours", "Terminée", "En pause"],
  typeEvenement: ["Rendez-vous", "Appel", "Mail", "Tâche"],
  etatEvenement: ["À faire", "Faite", "Annulée"],
};

const lienClient: Champ = { nom: "id_client", label: "Entreprise", type: "lien", lien: { collection: "clients", libelle: "nom_entreprise" } };
const lienContact: Champ = { nom: "id_contact", label: "Contact", type: "lien", lien: { collection: "contacts", libelle: "email" } };
const lienPresta: Champ = { nom: "id_prestation", label: "Prestation", type: "lien", lien: { collection: "prestations", libelle: "nom" } };
const lienMission: Champ = { nom: "id_mission", label: "Mission", type: "lien", lien: { collection: "missions", libelle: "nom_mission" } };

const CHAMPS_CONTACT: Champ[] = [
  { nom: "code", label: "Code", type: "lecture" },
  { nom: "prenom", label: "Prénom", type: "texte" }, { nom: "nom", label: "Nom", type: "texte" },
  { nom: "email", label: "E-mail", type: "email" }, { nom: "telephone", label: "Téléphone", type: "texte" },
  { nom: "fonction", label: "Fonction", type: "texte" }, { nom: "entreprise_saisie", label: "Entreprise saisie", type: "texte", aide: "Rattachée automatiquement à une entreprise si le lien est vide." },
  lienClient, { nom: "rattachement", label: "Rattachement", type: "choix", options: O.rattachement },
  { nom: "source", label: "Source", type: "choix", options: O.source }, lienPresta,
  { nom: "urgence", label: "Urgence", type: "choix", options: O.urgence },
  { nom: "role_decision", label: "Rôle", type: "choix", options: O.role },
  { nom: "message", label: "Message", type: "long" },
  { nom: "consentement", label: "Consentement", type: "texte" },
  { nom: "date_creation", label: "Arrivée", type: "lecture" },
];
const COLONNES_CONTACT: Colonne[] = [
  { cle: "code", label: "Code" }, { cle: "prenom+nom", label: "Nom" }, { cle: "expand.id_client.nom_entreprise|entreprise_saisie", label: "Entreprise" },
  { cle: "email", label: "E-mail" }, { cle: "source", label: "Source", type: "badge" }, { cle: "urgence", label: "Urgence", type: "badge" },
  { cle: "date_creation", label: "Arrivée", type: "date" },
];

export const DEFINITIONS: Record<string, Definition> = {
  leads: {
    collection: "contacts", titre: "Leads à traiter", intro: "Les demandes des prospects, les plus récentes d’abord.",
    filtreBase: "id_client.statut != 'Client actif' && id_client.statut != 'Client inactif'", tri: "-date_creation", expand: "id_client,id_prestation",
    recherche: ["nom", "prenom", "email", "entreprise_saisie", "message"], colonnes: COLONNES_CONTACT,
    filtres: [{ champ: "urgence", label: "Urgence", options: O.urgence }, { champ: "source", label: "Source", options: O.source }],
    champs: CHAMPS_CONTACT,
  },
  contacts: {
    collection: "contacts", titre: "Contacts", tri: "-date_creation", expand: "id_client,id_prestation", recherche: ["nom", "prenom", "email", "entreprise_saisie", "telephone"],
    colonnes: COLONNES_CONTACT, filtres: [{ champ: "source", label: "Source", options: O.source }, { champ: "rattachement", label: "Rattachement", options: O.rattachement }],
    champs: CHAMPS_CONTACT, creation: true,
  },
  rattachements: {
    collection: "contacts", titre: "Rattachements à vérifier", intro: "Contacts reliés automatiquement à une entreprise créée pour eux. Vérifiez puis passez-les en « Vérifié ».",
    filtreBase: "rattachement = 'Créé'", tri: "-date_creation", expand: "id_client", recherche: ["nom", "prenom", "email", "entreprise_saisie"],
    colonnes: [{ cle: "code", label: "Code" }, { cle: "prenom+nom", label: "Nom" }, { cle: "entreprise_saisie", label: "Entreprise saisie" }, { cle: "expand.id_client.nom_entreprise", label: "Entreprise reliée" }, { cle: "rattachement", label: "Rattachement", type: "badge" }],
    champs: CHAMPS_CONTACT,
  },
  relances: {
    collection: "echanges", titre: "Relances", intro: "Relances échues et non faites.",
    filtreBase: "relance_faite = false && date_prochaine_action != '' && date_prochaine_action <= @todayEnd", tri: "date_prochaine_action", expand: "id_contact,id_contact.id_client",
    recherche: ["resume", "prochaine_action"],
    colonnes: [{ cle: "date_prochaine_action", label: "Échéance", type: "date" }, { cle: "expand.id_contact.prenom+expand.id_contact.nom", label: "Contact" }, { cle: "expand.id_contact.expand.id_client.nom_entreprise", label: "Entreprise" }, { cle: "prochaine_action", label: "Prochaine action" }],
    filtres: [{ champ: "type", label: "Type", options: O.typeEchange }],
    champs: [
      { nom: "code", label: "Code", type: "lecture" }, lienContact, lienMission, { nom: "date_echange", label: "Date de l’échange", type: "date" },
      { nom: "type", label: "Type", type: "choix", options: O.typeEchange }, { nom: "resume", label: "Résumé", type: "long" },
      { nom: "prochaine_action", label: "Prochaine action", type: "texte" }, { nom: "date_prochaine_action", label: "Échéance", type: "date" },
      { nom: "relance_faite", label: "Relance faite", type: "case" },
      { nom: "id_devis", label: "Devis", type: "lien", lien: { collection: "devis", libelle: "reference" } },
    ],
  },
  echanges: {
    collection: "echanges", titre: "Échanges", tri: "-date_echange", expand: "id_contact", recherche: ["resume", "prochaine_action"],
    colonnes: [{ cle: "code", label: "Code" }, { cle: "date_echange", label: "Date", type: "date" }, { cle: "type", label: "Type", type: "badge" }, { cle: "expand.id_contact.prenom+expand.id_contact.nom", label: "Contact" }, { cle: "resume", label: "Résumé", type: "extrait" }, { cle: "relance_faite", label: "Relance faite", type: "case" }],
    filtres: [{ champ: "type", label: "Type", options: O.typeEchange }], champs: [], creation: true,
  },
  clients: {
    collection: "clients", titre: "Clients", tri: "nom_entreprise", recherche: ["nom_entreprise", "code"],
    colonnes: [{ cle: "code", label: "Code" }, { cle: "nom_entreprise", label: "Entreprise" }, { cle: "secteur_activite", label: "Secteur" }, { cle: "statut", label: "Statut", type: "badge" }, { cle: "date_premier_contact", label: "Premier contact", type: "date" }],
    filtres: [{ champ: "statut", label: "Statut", options: O.statutClient }],
    champs: [{ nom: "code", label: "Code", type: "lecture" }, { nom: "nom_entreprise", label: "Entreprise", type: "texte" }, { nom: "secteur_activite", label: "Secteur", type: "texte" }, { nom: "statut", label: "Statut", type: "choix", options: O.statutClient }, { nom: "date_premier_contact", label: "Premier contact", type: "date" },
      { nom: "particulier", label: "Client particulier", type: "case", aide: "Non coché : client professionnel. SIREN et adresse de facturation sont alors exigés pour lui envoyer une facture." },
      { nom: "siren", label: "SIREN (9 chiffres)", type: "texte" }, { nom: "numero_tva", label: "N° de TVA intracommunautaire", type: "texte" },
      { nom: "adresse_facturation", label: "Adresse de facturation", type: "long" }, { nom: "adresse_livraison", label: "Adresse de livraison, si différente", type: "long" }],
    creation: true,
  },
  missions: {
    collection: "missions", titre: "Missions", tri: "-date_debut", expand: "id_client,id_prestation", recherche: ["nom_mission", "description", "code"],
    colonnes: [{ cle: "code", label: "Code" }, { cle: "nom_mission", label: "Mission" }, { cle: "expand.id_client.nom_entreprise", label: "Client" }, { cle: "statut", label: "Statut", type: "badge" }, { cle: "date_debut", label: "Début", type: "date" }, { cle: "date_fin_prevue", label: "Fin prévue", type: "date" }, { cle: "budget", label: "Budget", type: "euros" }],
    filtres: [{ champ: "statut", label: "Statut", options: O.statutMission }],
    champs: [{ nom: "code", label: "Code", type: "lecture" }, { nom: "nom_mission", label: "Mission", type: "texte" }, lienClient, lienPresta, { nom: "description", label: "Description", type: "long" }, { nom: "date_debut", label: "Début", type: "date" }, { nom: "date_fin_prevue", label: "Fin prévue", type: "date" }, { nom: "budget", label: "Budget HT (jamais montré au client)", type: "euros" }, { nom: "statut", label: "Statut", type: "choix", options: O.statutMission }],
    creation: true,
  },
  devis: {
    collection: "devis", titre: "Devis", intro: "Par défaut, les devis signés à vérifier. Changez le filtre pour voir les autres.", tri: "-date_devis,-created", expand: "id_client,id_contact,id_prestation",
    recherche: ["reference", "code"],
    colonnes: [{ cle: "reference", label: "Référence" }, { cle: "expand.id_client.nom_entreprise", label: "Client" }, { cle: "expand.id_prestation.nom", label: "Prestation" }, { cle: "date_devis", label: "Date", type: "date" }, { cle: "montant_ttc", label: "TTC", type: "euros" }, { cle: "statut_envoi", label: "Envoi", type: "badge" }, { cle: "statut_validation", label: "Validation", type: "badge" }],
    filtres: [{ champ: "statut_validation", label: "Validation", options: O.statutValidation, defaut: "À vérifier" }, { champ: "statut_envoi", label: "Envoi", options: O.statutEnvoi }],
    champs: [
      { nom: "code", label: "Code", type: "lecture" }, { nom: "reference", label: "Référence", type: "texte" }, lienClient, lienContact, lienPresta, lienMission,
      { nom: "date_devis", label: "Date du devis", type: "date" }, { nom: "montant_ht", label: "Montant HT", type: "euros" }, { nom: "montant_tva", label: "TVA", type: "euros" }, { nom: "montant_ttc", label: "Montant TTC", type: "euros" },
      { nom: "acompte_pourcentage", label: "Acompte demandé (%)", type: "nombre", aide: "Vide = pas d’acompte. Sinon, la facture d’acompte se crée depuis cette fiche une fois le devis validé." },
      { nom: "statut_envoi", label: "Envoi", type: "choix", options: O.statutEnvoi }, { nom: "date_envoi", label: "Date d’envoi", type: "date" },
      { nom: "fichier", label: "Devis envoyé (PDF)", type: "fichier" }, { nom: "fichier_signe", label: "Devis signé déposé", type: "fichier" },
      { nom: "date_depot_signe", label: "Déposé le", type: "lecture" },
      { nom: "statut_validation", label: "Validation", type: "choix", options: O.statutValidation },
    ],
  },
  factures: {
    collection: "factures", titre: "Factures", intro: "Créées à la main (« Nouveau ») ou depuis un devis validé (acompte, puis solde). Une facture envoyée ne se modifie plus : on l’annule par un avoir.", tri: "-date_facture,-created", expand: "id_client,id_devis",
    recherche: ["reference", "notes"],
    titreFiche: (r) => `${r.type === "Acompte" ? "Facture d’acompte" : r.type === "Avoir" ? "Avoir" : "Facture"} ${r.reference || "en brouillon"}`,
    colonnes: [{ cle: "reference", label: "Référence" }, { cle: "type", label: "Type", type: "badge" }, { cle: "expand.id_client.nom_entreprise", label: "Client" }, { cle: "date_facture", label: "Date", type: "date" }, { cle: "montant_ttc", label: "TTC", type: "euros" }, { cle: "statut", label: "Statut", type: "badge", calcul: (r) => (enRetard(r) ? "En retard" : r.statut) }, { cle: "date_echeance", label: "Échéance", type: "date" }],
    filtres: [{ champ: "statut", label: "Statut", options: ["Brouillon", "Envoyée", "Payée", "Annulée"] }, { champ: "type", label: "Type", options: ["Facture", "Acompte", "Solde", "Avoir"] }],
    champs: [
      { nom: "reference", label: "Référence", type: "lecture", aide: "Attribuée à l’envoi." }, { nom: "type", label: "Type", type: "lecture" }, { nom: "statut", label: "Statut", type: "lecture" },
      lienClient, lienContact, { nom: "id_devis", label: "Devis", type: "lien", lien: { collection: "devis", libelle: "reference" } }, lienMission,
      { nom: "date_facture", label: "Date de la facture", type: "date", aide: "Remplacée par la date du jour à l’envoi" }, { nom: "date_echeance", label: "Échéance", type: "date", aide: "Recalculée à l’envoi, avec le même délai" },
      { nom: "categorie_operation", label: "Catégorie d’opération", type: "choix", options: ["Livraison de biens", "Prestation de services", "Mixte"], aide: "Vide : déduite à l’envoi des articles des lignes (produits, services ou les deux)." },
      { nom: "date_livraison", label: "Livraison ou fin de prestation", type: "date", aide: "Si différente de la date de la facture." },
      { nom: "adresse_livraison", label: "Adresse de livraison", type: "long", aide: "Reprise de la fiche client ; à remplir si différente de l’adresse de facturation." },
      { nom: "ref_commande_client", label: "N° de commande du client", type: "texte" },
      { nom: "montant_ht", label: "Montant HT", type: "lecture", format: "euros", aide: "Calculé à partir des lignes." }, { nom: "montant_tva", label: "TVA", type: "lecture", format: "euros" }, { nom: "montant_ttc", label: "Montant TTC", type: "lecture", format: "euros" },
      { nom: "fichier", label: "Facture envoyée (PDF)", type: "fichier" }, { nom: "date_envoi", label: "Envoyée le", type: "lecture" },
      { nom: "date_paiement", label: "Payée le", type: "lecture" }, { nom: "mode_paiement", label: "Mode de paiement", type: "lecture" },
      { nom: "niveau_relance", label: "Relances faites", type: "lecture" }, { nom: "date_derniere_relance", label: "Dernière relance", type: "lecture" },
      { nom: "notes", label: "Notes", type: "long" },
    ],
    creation: true,
  },
  commandes_fournisseurs: {
    collection: "commandes_fournisseurs", titre: "Commandes fournisseurs", intro: "Bons de commande à vos fournisseurs : brouillon, commande, réception des articles, puis facture fournisseur.", tri: "-created", expand: "id_fournisseur",
    recherche: ["reference", "notes"],
    titreFiche: (r) => r.reference || "Commande en brouillon",
    colonnes: [{ cle: "reference", label: "Référence" }, { cle: "expand.id_fournisseur.nom", label: "Fournisseur" }, { cle: "date_commande", label: "Date de commande", type: "date" }, { cle: "date_livraison_prevue", label: "Livraison prévue", type: "date" }, { cle: "montant_ttc", label: "TTC", type: "euros" }, { cle: "statut", label: "Statut", type: "badge", calcul: (r) => (commandeEnRetard(r) ? "En retard" : r.statut) }],
    filtres: [{ champ: "statut", label: "Statut", options: ["Brouillon", "Commandée", "Reçue partiellement", "Reçue", "Facturée", "Annulée"] }],
    champs: [
      { nom: "reference", label: "Référence", type: "lecture", aide: "Attribuée à la commande." }, { nom: "statut", label: "Statut", type: "lecture" },
      { nom: "id_fournisseur", label: "Fournisseur", type: "lien", lien: { collection: "fournisseurs", libelle: "nom" } },
      { nom: "date_commande", label: "Commandée le", type: "lecture" }, { nom: "date_livraison_prevue", label: "Livraison prévue", type: "date" },
      { nom: "montant_ht", label: "Montant HT", type: "lecture", format: "euros" }, { nom: "montant_tva", label: "TVA", type: "lecture", format: "euros" }, { nom: "montant_ttc", label: "Montant TTC", type: "lecture", format: "euros" },
      { nom: "fichier", label: "Bon de commande (PDF)", type: "fichier" }, { nom: "date_envoi", label: "Envoyée le", type: "lecture" },
      { nom: "notes", label: "Notes", type: "long" },
    ],
    creation: true,
  },
  achats: {
    collection: "achats", titre: "Factures fournisseurs", intro: "Factures et tickets de vos fournisseurs. Elles alimentent la page Chiffres et le registre des achats.", tri: "-date_achat,-created", expand: "id_fournisseur,id_categorie",
    recherche: ["description", "reference", "notes"],
    titreFiche: (r) => r.description || r.reference || "Facture fournisseur",
    colonnes: [{ cle: "date_achat", label: "Date", type: "date" }, { cle: "reference", label: "Référence" }, { cle: "expand.id_fournisseur.nom", label: "Fournisseur" }, { cle: "description", label: "Description" }, { cle: "montant_ttc", label: "TTC", type: "euros" }, { cle: "date_echeance", label: "Échéance", type: "date" }, { cle: "statut", label: "Statut", type: "badge", calcul: (r) => (achatEnRetard(r) ? "En retard" : r.statut) }],
    filtres: [{ champ: "statut", label: "Statut", options: ["À payer", "Payée"] }],
    champs: [
      { nom: "description", label: "Description", type: "texte" }, { nom: "reference", label: "N° de facture du fournisseur", type: "texte" },
      { nom: "date_achat", label: "Date de l’achat", type: "date" }, { nom: "date_echeance", label: "Échéance", type: "date", aide: "Proposée selon le délai de paiement du fournisseur" },
      { nom: "id_fournisseur", label: "Fournisseur", type: "lien", lien: { collection: "fournisseurs", libelle: "nom" } },
      { nom: "id_categorie", label: "Catégorie", type: "lien", lien: { collection: "categories", libelle: "nom" } },
      { nom: "montant_ht", label: "Montant HT", type: "euros", aide: "Saisie à la main, ou calculée depuis les lignes" }, { nom: "montant_tva", label: "TVA", type: "euros" }, { nom: "montant_ttc", label: "Montant TTC", type: "euros" },
      { nom: "statut", label: "Statut", type: "lecture" }, { nom: "montant_regle", label: "Montant réglé", type: "lecture", format: "euros" },
      { nom: "justificatif", label: "Justificatif (PDF ou image)", type: "fichier", depot: true, aide: "PDF, JPG ou PNG, 10 Mo maximum. Un nouveau fichier remplace l’ancien." }, { nom: "notes", label: "Notes", type: "long" },
    ],
    creation: true,
  },
  fournisseurs: {
    collection: "fournisseurs", titre: "Fournisseurs", tri: "nom", recherche: ["nom", "email"],
    colonnes: [{ cle: "nom", label: "Nom" }, { cle: "email", label: "E-mail" }, { cle: "telephone", label: "Téléphone" }, { cle: "delai_paiement", label: "Délai (j)" }],
    champs: [
      { nom: "nom", label: "Nom", type: "texte" }, { nom: "email", label: "E-mail", type: "email" }, { nom: "telephone", label: "Téléphone", type: "texte" },
      { nom: "adresse", label: "Adresse", type: "long" }, { nom: "siret", label: "SIRET", type: "texte" }, { nom: "iban", label: "IBAN", type: "texte" },
      { nom: "delai_paiement", label: "Délai de paiement (jours)", type: "nombre", aide: "Jours entre la facture et son échéance" }, { nom: "notes", label: "Notes", type: "long" },
    ],
    creation: true,
  },
  categories: {
    collection: "categories", titre: "Catégories", intro: "Les catégories de dépenses, pour le graphique de la page Chiffres.", tri: "nom", recherche: ["nom"],
    colonnes: [{ cle: "nom", label: "Catégorie" }], champs: [{ nom: "nom", label: "Nom", type: "texte" }], creation: true,
  },
  taux_urssaf: {
    collection: "taux_urssaf", titre: "Taux URSSAF", intro: "Un taux de cotisations par activité, en pourcentage du chiffre d’affaires encaissé.", tri: "activite", recherche: ["activite"],
    titreFiche: (r) => r.activite || "Taux URSSAF",
    colonnes: [{ cle: "activite", label: "Activité" }, { cle: "taux", label: "Taux (%)" }],
    champs: [{ nom: "activite", label: "Activité", type: "texte" }, { nom: "taux", label: "Taux (%)", type: "nombre" }], creation: true,
  },
  prestations: {
    collection: "prestations", titre: "Catalogue", intro: "Vos services et produits, repris dans les devis, factures et commandes. Seuls les produits ont un stock.", tri: "nom", recherche: ["nom", "description", "reference"],
    colonnes: [
      { cle: "nom", label: "Nom" }, { cle: "reference", label: "Référence" }, { cle: "type", label: "Type", type: "badge" }, { cle: "prix_base", label: "Prix de vente HT", type: "euros" },
      { cle: "stock_actuel", label: "Stock", type: "badge", calcul: (r) => (r.type !== "Produit" ? "" : stockBas(r) ? `${Number(r.stock_actuel) || 0} · à réapprovisionner` : String(Number(r.stock_actuel) || 0)) },
    ],
    filtres: [{ champ: "type", label: "Type", options: ["Service", "Produit"] }],
    champs: [
      { nom: "type", label: "Type", type: "choix", options: ["Service", "Produit"] }, { nom: "reference", label: "Référence", type: "texte" },
      { nom: "nom", label: "Nom", type: "texte" }, { nom: "description", label: "Description", type: "long" }, { nom: "livrables", label: "Livrables", type: "long" },
      { nom: "delai_indicatif", label: "Délai indicatif", type: "texte" }, { nom: "prix_base", label: "Prix de vente HT", type: "euros" },
      { nom: "prix_achat", label: "Prix d’achat HT", type: "euros", aide: "Repris dans les commandes et factures fournisseurs" },
      { nom: "seuil_alerte", label: "Seuil d’alerte", type: "nombre", aide: "Sous ce stock, une tâche « Réapprovisionner » apparaît" },
      { nom: "stock_actuel", label: "Stock actuel", type: "lecture" },
    ],
    creation: true,
  },
  mouvements_stock: {
    collection: "mouvements_stock", titre: "Mouvements de stock", intro: "Les entrées et sorties de stock, jamais modifiées. Une erreur se corrige par une correction ou un inventaire depuis la fiche de l’article.", tri: "-created", expand: "id_prestation", recherche: ["motif"],
    colonnes: [
      { cle: "date", label: "Date", type: "date" }, { cle: "expand.id_prestation.nom", label: "Article" }, { cle: "type", label: "Type", type: "badge" },
      { cle: "quantite", label: "Quantité", calcul: (r) => signe(r.quantite) }, { cle: "motif", label: "Motif" },
    ],
    champs: [
      { nom: "date", label: "Date", type: "lecture" }, lienPresta, { nom: "type", label: "Type", type: "lecture" }, { nom: "quantite", label: "Quantité", type: "lecture" },
      { nom: "motif", label: "Motif", type: "lecture" }, { nom: "auteur", label: "Auteur", type: "lecture" },
      { nom: "id_commande", label: "Commande fournisseur", type: "lien", lien: { collection: "commandes_fournisseurs", libelle: "reference" } },
      { nom: "id_facture", label: "Facture", type: "lien", lien: { collection: "factures", libelle: "reference" } },
    ],
  },
  emetteur: {
    collection: "emetteur", titre: "Émetteur", intro: "Votre identité sur les devis, les factures, les mails et l’espace client. Une seule fiche.", tri: "-updated", recherche: [],
    titreFiche: (r) => r.nom_commercial || "Émetteur",
    colonnes: [{ cle: "nom_commercial", label: "Nom commercial" }, { cle: "nom", label: "Nom légal" }, { cle: "email", label: "E-mail" }],
    champs: [
      { nom: "nom_commercial", label: "Nom commercial (logo, titres, expéditeur des mails)", type: "texte" }, { nom: "activite", label: "Activité (sous le logo des PDF)", type: "texte" },
      { nom: "nom", label: "Nom légal", type: "texte" }, { nom: "email", label: "E-mail affiché sur les PDF", type: "email" },
      { nom: "forme_juridique", label: "Forme juridique (SAS, SARL, EI…)", type: "texte" }, { nom: "capital", label: "Capital social (société)", type: "texte", aide: "Ex. « 1 000 € ». Vide pour une entreprise individuelle." },
      { nom: "siren", label: "SIREN (9 chiffres)", type: "texte", aide: "Exigé pour envoyer une facture." }, { nom: "adresse", label: "Adresse du siège", type: "long", aide: "Exigée pour envoyer une facture." },
      { nom: "numero_tva", label: "N° de TVA intracommunautaire", type: "texte", aide: "Exigé dès qu’une facture porte de la TVA." }, { nom: "rcs", label: "RCS ou RM et ville", type: "texte", aide: "Ex. « RCS Lyon 123 456 789 »." },
      { nom: "tva_debits", label: "TVA payée d’après les débits", type: "case", aide: "Coché : la mention s’affiche sur les factures." },
      { nom: "franchise_tva", label: "Franchise en base de TVA", type: "case", aide: "Coché : une facture ne part qu’à 0 % de TVA, sans n° de TVA exigé (la mention « art. 293 B du CGI » s’imprime avec la TVA à 0 %)." },
      { nom: "penalites_retard", label: "Pénalités de retard (factures aux professionnels)", type: "texte" }, { nom: "escompte", label: "Escompte (factures aux professionnels)", type: "texte" },
      { nom: "mentions", label: "Autres mentions, une par ligne", type: "long" }, { nom: "iban", label: "IBAN (factures)", type: "texte" },
      { nom: "taux_tva", label: "TVA par défaut des nouvelles lignes (%)", type: "nombre", aide: "0 en franchise de TVA : la mention « art. 293 B du CGI » s’affiche alors sur les PDF." },
      { nom: "mention_pied", label: "Mention en pied de page des PDF", type: "texte" },
    ],
  },
  evenements: {
    collection: "evenements", titre: "Événements", intro: "Rendez-vous, appels, mails et tâches, à la main ou créés automatiquement.", tri: "-debut", expand: "id_contact,id_client", recherche: ["titre", "lieu", "notes"],
    titreFiche: (r) => r.titre,
    colonnes: [{ cle: "titre", label: "Titre" }, { cle: "type", label: "Type", type: "badge" }, { cle: "etat", label: "État", type: "badge" }, { cle: "debut", label: "Début", type: "date" }, { cle: "origine", label: "Origine" }],
    filtres: [{ champ: "type", label: "Type", options: O.typeEvenement }, { champ: "etat", label: "État", options: O.etatEvenement }],
    champs: [
      { nom: "titre", label: "Titre", type: "texte" }, { nom: "type", label: "Type", type: "choix", options: O.typeEvenement }, { nom: "etat", label: "État", type: "choix", options: O.etatEvenement },
      { nom: "debut", label: "Début (heure de Paris)", type: "date-heure" }, { nom: "fin", label: "Fin (heure de Paris)", type: "date-heure" }, { nom: "lieu", label: "Lieu", type: "texte" },
      { nom: "origine", label: "Origine", type: "choix", options: ["Manuelle", "Automatique"] }, { nom: "declencheur", label: "Déclencheur", type: "lecture" }, { nom: "date_faite", label: "Faite le", type: "lecture" },
      lienContact, lienClient,
      { nom: "id_devis", label: "Devis", type: "lien", lien: { collection: "devis", libelle: "reference" } },
      { nom: "id_facture", label: "Facture", type: "lien", lien: { collection: "factures", libelle: "reference" } }, lienMission,
      { nom: "notes", label: "Notes", type: "long" },
    ],
  },
  journal: {
    collection: "journal", titre: "Journal", intro: "Actions sensibles : envois de devis, invitations, effacements.", tri: "-created", recherche: ["action", "cible", "auteur"],
    colonnes: [{ cle: "created", label: "Quand", type: "date" }, { cle: "action", label: "Action" }, { cle: "cible", label: "Cible" }, { cle: "auteur", label: "Par" }],
    champs: [],
  },
};
DEFINITIONS.echanges.champs = DEFINITIONS.relances.champs;
