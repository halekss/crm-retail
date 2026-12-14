// Calculs des pages Chiffres et Tableau de bord. Fonctions pures : aucun appel réseau.
// Une période est un texte « AAAA-MM » (un mois) ou « AAAA » (une année) : on compare le début de la date PocketBase
// (« 2026-03-15 10:00:00.000Z »). Aucun arrondi ici : on arrondit au centime à l'affichage seulement.

/** Facture, champs utiles seulement. */
export interface Facture {
  type: string; // Facture | Acompte | Solde | Avoir
  statut: string; // Brouillon | Envoyée | Payée | Annulée
  montant_ht: number;
  montant_ttc: number;
}

/** Paiement reçu (collection paiements), avec sa facture en `expand.id_facture`. `montant` est TTC. */
export interface Paiement {
  date: string;
  montant: number;
  expand?: { id_facture?: Facture };
}

/** Achat, champs utiles seulement. `id_categorie` vide = sans catégorie. */
export interface Achat {
  date_achat: string;
  montant_ht: number;
  montant_ttc: number;
  id_categorie?: string;
}

export type NiveauAlerte = "aucune" | "approche" | "depasse";
export type NiveauAlerteTva = NiveauAlerte | "tolerance_depassee";

export interface Seuil<N extends string> {
  /** CA HT encaissé de l'année. */
  ca: number;
  /** Seuil de base (€). */
  seuil: number;
  /** ca / seuil en %, non plafonné. */
  pourcent: number;
  niveau: N;
}

export interface Depenses { ttc: number; ht: number }
export interface Resultat { ca: number; depensesHt: number; depensesTtc: number; resultat: number }
export interface MoisSerie { mois: string; ca: number; depensesTtc: number }
export interface DepenseCategorie { categorie: string; ttc: number }

// Seuils 2026 (€). Source franchise de TVA : https://www.service-public.gouv.fr/particuliers/vosdroits/F21746
export const TVA_SERVICES = { seuil: 37_500, tolerance: 41_250 };
export const TVA_COMMERCE = { seuil: 85_000, tolerance: 93_500 };
// Plafond micro-entreprise. Source : https://www.service-public.gouv.fr/particuliers/vosdroits/F32353
export const MICRO_SERVICES = 83_600;
export const MICRO_COMMERCE = 203_100;
export const ACTIVITE_COMMERCE = "Vente de marchandises";
export const SANS_CATEGORIE = "Sans catégorie";
/** Part du seuil à partir de laquelle on prévient. */
export const SEUIL_APPROCHE = 0.8;

const somme = (l: number[]) => l.reduce((a, b) => a + (b || 0), 0);
const dans = (date: string | undefined, periode: string) => !!date && date.startsWith(periode);

/**
 * Règle 1 : paiements de factures (directes, acomptes, soldes) reçus dans la période, à leur date : un règlement en
 * plusieurs fois compte dans chaque mois où il est encaissé. Paiements d'achats, avoirs et factures annulées exclus.
 */
export function recettes<P extends Paiement>(paiements: P[], periode: string): P[] {
  return paiements.filter((p) => {
    const f = p.expand?.id_facture;
    return !!f && f.type !== "Avoir" && f.statut !== "Annulée" && dans(p.date, periode);
  });
}

/** Part HT d'un paiement TTC, au prorata de sa facture. */
export function htEncaisse(p: Paiement): number {
  const f = p.expand?.id_facture;
  return f && f.montant_ttc ? (p.montant * f.montant_ht) / f.montant_ttc : 0;
}

/** Règle 2 : CA encaissé HT de la période. */
export const caEncaisse = (paiements: Paiement[], periode: string) => somme(recettes(paiements, periode).map(htEncaisse));

/** Règle 3 : dépenses de la période (TTC, et HT pour le résultat). */
export function depenses(achats: Achat[], periode: string): Depenses {
  const l = achats.filter((a) => dans(a.date_achat, periode));
  return { ttc: somme(l.map((a) => a.montant_ttc)), ht: somme(l.map((a) => a.montant_ht)) };
}

/** Règle 4 : résultat = CA encaissé − dépenses HT. */
export function resultat(paiements: Paiement[], achats: Achat[], periode: string): Resultat {
  const ca = caEncaisse(paiements, periode);
  const d = depenses(achats, periode);
  return { ca, depensesHt: d.ht, depensesTtc: d.ttc, resultat: ca - d.ht };
}

/** Règle 5 : cotisation URSSAF (taux en %) ; sert aussi pour l'impôt libératoire (taux saisi, 0 par défaut). */
export const cotisation = (ca: number, tauxPourcent = 0) => (ca * tauxPourcent) / 100;

/** Seuils de commerce ou de services selon l'activité choisie. */
export const estCommerce = (activite: string) => activite === ACTIVITE_COMMERCE;

function niveau(ca: number, seuil: number): NiveauAlerte {
  return ca > seuil ? "depasse" : ca >= seuil * SEUIL_APPROCHE ? "approche" : "aucune";
}

/** Règle 6 : franchise de TVA, sur le CA HT encaissé de l'année civile. */
export function seuilTva(caAnnee: number, activite: string): Seuil<NiveauAlerteTva> & { tolerance: number } {
  const { seuil, tolerance } = estCommerce(activite) ? TVA_COMMERCE : TVA_SERVICES;
  const n: NiveauAlerteTva = caAnnee > tolerance ? "tolerance_depassee" : niveau(caAnnee, seuil);
  return { ca: caAnnee, seuil, tolerance, pourcent: (caAnnee / seuil) * 100, niveau: n };
}

/** Règle 6 : plafond micro-entreprise. */
export function seuilMicro(caAnnee: number, activite: string): Seuil<NiveauAlerte> {
  const seuil = estCommerce(activite) ? MICRO_COMMERCE : MICRO_SERVICES;
  return { ca: caAnnee, seuil, pourcent: (caAnnee / seuil) * 100, niveau: niveau(caAnnee, seuil) };
}

/** Règle 7 : 12 mois (janvier à décembre) de l'année : CA encaissé HT et dépenses TTC. */
export function serieMensuelle(paiements: Paiement[], achats: Achat[], annee: number): MoisSerie[] {
  return Array.from({ length: 12 }, (_, i) => {
    const mois = `${annee}-${String(i + 1).padStart(2, "0")}`;
    return { mois, ca: caEncaisse(paiements, mois), depensesTtc: depenses(achats, mois).ttc };
  });
}

/**
 * Règle 8 : dépenses TTC par catégorie sur l'année, de la plus grosse à la plus petite.
 * `nomsCategories` : id de catégorie → nom ; id inconnu ou vide = « Sans catégorie ».
 */
export function depensesParCategorie(achats: Achat[], annee: number, nomsCategories: Record<string, string>): DepenseCategorie[] {
  const total = new Map<string, number>();
  for (const a of achats.filter((x) => dans(x.date_achat, String(annee)))) {
    const nom = (a.id_categorie && nomsCategories[a.id_categorie]) || SANS_CATEGORIE;
    total.set(nom, (total.get(nom) ?? 0) + (a.montant_ttc || 0));
  }
  return [...total].map(([categorie, ttc]) => ({ categorie, ttc })).sort((a, b) => b.ttc - a.ttc);
}
