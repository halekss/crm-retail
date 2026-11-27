// Lignes de devis, de facture et d'achat : totaux, recopie, rendu PDF. Chargé avec require(`${__hooks}/lignes.js`).

const arrondi = (n) => Math.round(Number(n || 0) * 100) / 100;
const echapper = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const montant = (n) => arrondi(n).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ").replace("-", "−");
const nombre = (n) => String(arrondi(n)).replace(".", ",");
const champDe = (collection) => ({ devis: "id_devis", factures: "id_facture", achats: "id_achat", commandes_fournisseurs: "id_commande" })[collection];

/** Lignes d'un devis, d'une facture ou d'un achat, dans l'ordre. */
function de(app, collection, id) {
  return app.findRecordsByFilter("lignes", `${champDe(collection)} = {:id}`, "ordre,created", 0, 0, { id });
}

/** Totaux : HT par ligne arrondi, TVA calculée par taux (sur la base HT du taux), TTC = HT + TVA. */
function totaux(lignes) {
  const bases = {};
  let ht = 0;
  for (const l of lignes) {
    const m = arrondi(l.getFloat("quantite") * l.getFloat("prix_unitaire_ht"));
    ht += m;
    const t = String(l.getFloat("taux_tva"));
    bases[t] = (bases[t] || 0) + m;
  }
  const tvas = Object.keys(bases).map((t) => ({ taux: Number(t), base: arrondi(bases[t]), tva: arrondi((bases[t] * Number(t)) / 100) }))
    .sort((a, b) => a.taux - b.taux);
  const tva = arrondi(tvas.reduce((s, x) => s + x.tva, 0));
  return { montant_ht: arrondi(ht), montant_tva: tva, montant_ttc: arrondi(ht + tva), tvas };
}

/** Recalcule les montants du devis ou de la facture à partir de ses lignes. */
function recalculer(app, collection, id) {
  if (!id) return;
  let r;
  try { r = app.findRecordById(collection, id); } catch (_) { return; } // parent supprimé (suppression en cascade)
  const t = totaux(de(app, collection, id));
  for (const k of ["montant_ht", "montant_tva", "montant_ttc"]) r.set(k, t[k]);
  app.save(r);
}

/** Recalcule le devis ou la facture d'une ligne. */
function recalculerParent(app, l) {
  if (l.getString("id_devis")) recalculer(app, "devis", l.getString("id_devis"));
  if (l.getString("id_facture")) recalculer(app, "factures", l.getString("id_facture"));
  if (l.getString("id_achat")) recalculer(app, "achats", l.getString("id_achat"));
  if (l.getString("id_commande")) recalculer(app, "commandes_fournisseurs", l.getString("id_commande"));
}

/** Ajoute une ligne à une facture. */
function ajouter(app, factureId, ordre, v) {
  const l = new Record(app.findCollectionByNameOrId("lignes"));
  l.set("id_facture", factureId);
  l.set("ordre", ordre);
  l.set("designation", v.designation);
  l.set("quantite", v.quantite ?? 1);
  l.set("prix_unitaire_ht", arrondi(v.prix_unitaire_ht));
  l.set("taux_tva", v.taux_tva || 0);
  if (v.id_prestation) l.set("id_prestation", v.id_prestation);
  app.save(l);
}

/** Lignes d'une facture déjà émise, ramenées à une ligne par taux de TVA (une facture sans ligne donne une ligne). */
function parTaux(app, f) {
  const lignes = de(app, "factures", f.id);
  if (lignes.length) return totaux(lignes).tvas;
  const ht = f.getFloat("montant_ht");
  return [{ taux: ht ? arrondi((f.getFloat("montant_tva") / ht) * 100) : 0, base: ht }];
}

/**
 * Remplit une facture créée depuis un devis qui a des lignes. Renvoie false si le devis n'a pas de ligne
 * (l'appelant garde alors l'ancien calcul sur les montants du devis).
 * Acompte : une ligne par taux de TVA (pourcentage de la base). Solde : les lignes du devis, moins les acomptes.
 */
function depuisDevis(app, facture, devis, acomptes) {
  const lignes = de(app, "devis", devis.id);
  if (!lignes.length) return false;
  const ref = devis.getString("reference") || devis.getString("code");
  let ordre = 0;
  if (facture.getString("type") === "Acompte") {
    const pct = devis.getFloat("acompte_pourcentage");
    const tvas = totaux(lignes).tvas;
    for (const g of tvas) {
      ajouter(app, facture.id, ordre++, {
        designation: `Acompte de ${nombre(pct)} % sur le devis ${ref}${tvas.length > 1 ? ` (TVA ${nombre(g.taux)} %)` : ""}`,
        prix_unitaire_ht: (g.base * pct) / 100, taux_tva: g.taux,
      });
    }
  } else {
    for (const l of lignes) {
      ajouter(app, facture.id, ordre++, {
        designation: l.getString("designation"), quantite: l.getFloat("quantite"), prix_unitaire_ht: l.getFloat("prix_unitaire_ht"),
        taux_tva: l.getFloat("taux_tva"), id_prestation: l.getString("id_prestation"),
      });
    }
    for (const a of acomptes) {
      const groupes = parTaux(app, a);
      for (const g of groupes) {
        ajouter(app, facture.id, ordre++, {
          designation: `Acompte ${a.getString("reference") || "(brouillon)"} déjà facturé${groupes.length > 1 ? ` (TVA ${nombre(g.taux)} %)` : ""}`,
          prix_unitaire_ht: -g.base, taux_tva: g.taux,
        });
      }
    }
  }
  return true;
}

/** Avoir : les lignes de la facture d'origine, prix inversés. Renvoie false si l'origine n'a pas de ligne. */
function inverser(app, avoir, origine) {
  const lignes = de(app, "factures", origine.id);
  lignes.forEach((l, i) => ajouter(app, avoir.id, i, {
    designation: l.getString("designation"), quantite: l.getFloat("quantite"), prix_unitaire_ht: -l.getFloat("prix_unitaire_ht"),
    taux_tva: l.getFloat("taux_tva"), id_prestation: l.getString("id_prestation"),
  }));
  return lignes.length > 0;
}

/** Tableau HTML des lignes et lignes de TVA des totaux, pour les gabarits PDF. null si pas de ligne. */
function rendu(app, collection, id) {
  const lignes = de(app, collection, id);
  if (!lignes.length) return null;
  const t = totaux(lignes);
  const corps = lignes.map((l) => `<tr><td>${echapper(l.getString("designation")).replace(/\n/g, "<br>")}</td>`
    + `<td class="r">${nombre(l.getFloat("quantite"))}</td><td class="r">${montant(l.getFloat("prix_unitaire_ht"))} €</td>`
    + `<td class="r">${nombre(l.getFloat("taux_tva"))} %</td><td class="r">${montant(l.getFloat("montant_ht"))} €</td></tr>`).join("");
  const tableau = `<table><tr><th>Désignation</th><th class="r">Qté</th><th class="r">PU HT</th><th class="r">TVA</th><th class="r">Montant HT</th></tr>${corps}</table>`;
  const tva = t.tvas.every((g) => g.taux === 0)
    ? `<tr><td>TVA non applicable, art. 293 B du CGI</td><td class="r">0,00 €</td></tr>`
    : t.tvas.filter((g) => g.taux > 0).map((g) => `<tr><td>TVA ${nombre(g.taux)} % sur ${montant(g.base)} €</td><td class="r">${montant(g.tva)} €</td></tr>`).join("");
  return { tableau, tva };
}

/** Une ligne ne se touche plus quand son devis est validé, sa facture figée ou son achat déjà payé (même en partie). */
function verifier(app, l) {
  const d = l.getString("id_devis");
  const f = l.getString("id_facture");
  const a = l.getString("id_achat");
  const c = l.getString("id_commande");
  if ([d, f, a, c].filter(Boolean).length !== 1) throw new BadRequestError("Une ligne appartient à un seul devis, facture, achat ou commande.");
  if (c && app.findRecordById("commandes_fournisseurs", c).getString("statut") !== "Brouillon") {
    throw new BadRequestError("Cette commande est passée : ses articles ne se modifient plus (réception par le bouton « Réceptionner »).");
  }
  if (a && app.findRecordById("achats", a).getFloat("montant_regle") > 0) {
    throw new BadRequestError("Cet achat a déjà des paiements : supprimez-les avant de changer ses lignes.");
  }
  if (d && app.findRecordById("devis", d).getString("statut_validation") === "Validé") {
    throw new BadRequestError("Ce devis est signé et validé : ses lignes ne se modifient plus.");
  }
  if (f && require(`${__hooks}/factures.js`).estFigee(app.findRecordById("factures", f))) {
    throw new BadRequestError("Une facture envoyée ne se modifie plus : annulez-la par un avoir.");
  }
}

module.exports = { arrondi, totaux, recalculer, recalculerParent, depuisDevis, inverser, rendu, verifier, de };
