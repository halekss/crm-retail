import { describe, expect, it } from "vitest";
import {
  type Achat, type Paiement, caEncaisse, cotisation, depenses, depensesParCategorie, recettes, resultat, serieMensuelle, seuilMicro, seuilTva,
} from "./chiffres";

// Paiement de `ttc` € le `date`, sur une facture HT = TTC / 1,2 (sauf montants donnés).
const f = (type: string, statut: string, ht: number, date = "", factureHt = ht): Paiement =>
  ({ date, montant: ht * 1.2, expand: { id_facture: { type, statut, montant_ht: factureHt, montant_ttc: factureHt * 1.2 } } });
const a = (date: string, ht: number, ttc: number, cat?: string): Achat => ({ date_achat: date, montant_ht: ht, montant_ttc: ttc, id_categorie: cat });

const factures = [
  f("Acompte", "Payée", 100, "2026-03-05 10:00:00.000Z"),
  f("Solde", "Payée", 250, "2026-03-31 23:00:00.000Z"),
  f("Solde", "Payée", 40, "2026-04-01 00:00:00.000Z"),
  f("Avoir", "Payée", 999, "2026-03-10 10:00:00.000Z"),
  f("Solde", "Annulée", 999, "2026-03-10 10:00:00.000Z"),
  f("Solde", "Envoyée", 999),
];

describe("règle 1 et 2 : recettes et CA encaissé", () => {
  it("compte les paiements des factures, acomptes et soldes, à leur date", () => {
    expect(recettes(factures, "2026-03")).toHaveLength(2);
    expect(caEncaisse(factures, "2026-03")).toBe(350);
  });
  it("ignore avoir, annulée et paiement sans date", () => {
    expect(caEncaisse(factures, "2026")).toBe(390);
  });
  it("paiement partiel : HT au prorata, chaque part dans son mois (facture de 1 000 € HT réglée 40 % / 60 %)", () => {
    const l = [f("Facture", "Payée", 400, "2026-11-20 10:00:00.000Z", 1000), f("Facture", "Payée", 600, "2026-12-05 10:00:00.000Z", 1000)];
    expect(caEncaisse(l, "2026-11")).toBeCloseTo(400);
    expect(caEncaisse(l, "2026-12")).toBeCloseTo(600);
  });
  it("3 paiements partiels d'une facture soldée : les parts HT redonnent son HT (facture 833,33 € HT / 1 000 € TTC)", () => {
    const p = (montant: number, date: string): Paiement => ({ date, montant, expand: { id_facture: { type: "Facture", statut: "Payée", montant_ht: 833.33, montant_ttc: 1000 } } });
    const l = [p(333.33, "2026-01-10"), p(333.33, "2026-02-10"), p(333.34, "2026-03-10")];
    expect(caEncaisse(l, "2026")).toBeCloseTo(833.33, 2);
    expect(caEncaisse(l, "2026-01") + caEncaisse(l, "2026-02") + caEncaisse(l, "2026-03")).toBeCloseTo(833.33, 2);
  });
  it("facture encore « Envoyée » avec un acompte reçu : l'acompte compte", () => {
    expect(caEncaisse([f("Facture", "Envoyée", 300, "2026-05-02 10:00:00.000Z", 1000)], "2026-05")).toBeCloseTo(300);
  });
  it("paiement d'un achat (sans facture) ignoré", () => {
    expect(caEncaisse([{ date: "2026-05-02 10:00:00.000Z", montant: 50 }], "2026")).toBe(0);
  });
  it("mois sans données = 0", () => expect(caEncaisse(factures, "2026-07")).toBe(0));
  it("l'année change à la date de paiement", () => {
    const l = [f("Solde", "Payée", 10, "2025-12-31 12:00:00.000Z"), f("Solde", "Payée", 20, "2026-01-01 00:00:00.000Z")];
    expect(caEncaisse(l, "2025")).toBe(10);
    expect(caEncaisse(l, "2026")).toBe(20);
  });
});

describe("règles 3 et 4 : dépenses et résultat", () => {
  const achats = [a("2026-03-02", 10, 12), a("2026-03-20", 50, 60), a("2026-04-02", 5, 6)];
  it("somme TTC et HT du mois", () => expect(depenses(achats, "2026-03")).toEqual({ ttc: 72, ht: 60 }));
  it("résultat = CA − dépenses HT", () =>
    expect(resultat(factures, achats, "2026-03")).toEqual({ ca: 350, depensesHt: 60, depensesTtc: 72, resultat: 290 }));
  it("mois vide", () => expect(resultat([], [], "2026-03")).toEqual({ ca: 0, depensesHt: 0, depensesTtc: 0, resultat: 0 }));
});

describe("règle 5 : URSSAF et impôt", () => {
  it("CA × taux / 100", () => expect(cotisation(1000, 26.1)).toBeCloseTo(261));
  it("impôt facultatif : 0 par défaut", () => expect(cotisation(1000)).toBe(0));
});

describe("règle 6 : seuils", () => {
  it("TVA services : 79 % aucune, 80 % approche, 100 % approche, au-delà depasse, > tolérance", () => {
    expect(seuilTva(29_624, "Prestations de services").niveau).toBe("aucune");
    expect(seuilTva(30_000, "Prestations de services").niveau).toBe("approche");
    expect(seuilTva(37_500, "Prestations de services").niveau).toBe("approche");
    expect(seuilTva(37_501, "Prestations de services").niveau).toBe("depasse");
    expect(seuilTva(41_250, "Prestations de services").niveau).toBe("depasse");
    expect(seuilTva(41_251, "Prestations de services").niveau).toBe("tolerance_depassee");
  });
  it("commerce = seuils commerce, les autres activités = services", () => {
    expect(seuilTva(0, "Vente de marchandises")).toMatchObject({ seuil: 85_000, tolerance: 93_500 });
    expect(seuilTva(0, "Profession libérale réglementée").seuil).toBe(37_500);
    expect(seuilMicro(0, "Vente de marchandises").seuil).toBe(203_100);
    expect(seuilMicro(0, "Prestations de services").seuil).toBe(83_600);
  });
  it("micro : niveaux et pourcentage", () => {
    expect(seuilMicro(66_879, "Prestations de services").niveau).toBe("aucune");
    expect(seuilMicro(66_880, "Prestations de services").niveau).toBe("approche");
    expect(seuilMicro(83_601, "Prestations de services").niveau).toBe("depasse");
    expect(seuilMicro(41_800, "Prestations de services").pourcent).toBeCloseTo(50);
  });
});

describe("règle 7 : série mensuelle", () => {
  it("12 mois, CA HT et dépenses TTC", () => {
    const s = serieMensuelle(factures, [a("2026-04-02", 5, 6)], 2026);
    expect(s).toHaveLength(12);
    expect(s[0]).toEqual({ mois: "2026-01", ca: 0, depensesTtc: 0 });
    expect(s[2].ca).toBe(350);
    expect(s[3]).toEqual({ mois: "2026-04", ca: 40, depensesTtc: 6 });
    expect(s[11].mois).toBe("2026-12");
  });
});

describe("règle 8 : dépenses par catégorie", () => {
  it("regroupe, trie, et met les achats sans catégorie à part", () => {
    const achats = [a("2026-01-05", 0, 10, "c1"), a("2026-06-05", 0, 30, "c1"), a("2026-02-01", 0, 5), a("2026-02-01", 0, 7, "inconnue"), a("2025-12-31", 0, 99, "c1")];
    expect(depensesParCategorie(achats, 2026, { c1: "Matériel" })).toEqual([
      { categorie: "Matériel", ttc: 40 },
      { categorie: "Sans catégorie", ttc: 12 },
    ]);
  });
});
