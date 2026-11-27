# DESIGN.md · CRM (admin et espace client)

Identité visuelle du CRM : direction **« Pupitre »**, entrée active du menu en aplat citron.
Elle s'applique à l'admin (`apps/app/src/admin`, `apps/app/src/pages/admin`) et guide l'espace client.

## Personnalité

**Net, rapide, sûr.** Un pupitre de pilotage : tout se lit d'un coup d'œil, chaque chiffre a sa source, rien ne décore.
L'outil quotidien du dirigeant d'abord (dense), lisible aussi par un utilisateur occasionnel.

Surtout pas : un logiciel de compta austère gris sur gris ; une « app IA » (dégradé violet, cartes flottantes,
ombres floues, emoji) ; un tableur.

Référence de structure : Cockpit (Tephraaa/cockpit, d'après le Sales CRM de Kargul Studio). On reprend sa structure
(menu latéral, chiffres clés, graphiques, tableaux denses à étiquettes), pas ses couleurs.

## Palette (tokens)

Fond quasi noir, une seule couleur d'action (citron), une seule couleur d'alerte (corail). Contrastes mesurés sur `fond`.

| Token | Valeur | Usage | Contraste |
|---|---|---|---|
| `fond` | `#0b0c0e` | fond de l'application | |
| `panneau` | `#121418` | survol de ligne, champs, recherche | |
| `releve` | `#171a1f` | ligne sélectionnée, menu déroulant ouvert | |
| `filet` | `#1d2128` | séparation des zones (1 px) | décoratif |
| `filet-faible` | `#1a1d22` | séparation des lignes de tableau | décoratif |
| `eteint` | `#1b1f25` | segment éteint, fond d'étiquette neutre | décoratif |
| `texte` | `#f2f4f0` | texte principal, chiffres | 17,7 |
| `texte-2` | `#a3a9b3` | libellés, sources, valeurs secondaires | 8,3 |
| `texte-3` | `#7c828c` | en-têtes de colonnes, dates, aides | 5,1 |
| `citron` | `#c8f135` | action principale, entrée active, valeur clé, mois en cours | 15,0 |
| `citron-sourd` | `#6f8a22` | segments allumés hors valeur clé | 5,0 |
| `sur-citron` | `#0f1115` | texte et icônes posés sur citron | 14,5 sur citron |
| `corail` | `#ff6b4a` | alerte (pastilles, barres, bordure d'alerte) | 7,0 |
| `corail-texte` | `#ff8a70` | texte d'alerte | 8,5 |

Étiquettes teintées (texte sur fond à 13 % de la couleur) : vif `#d9f57a` sur `rgba(200,241,53,.13)`,
alerte `#ff9a82` sur `rgba(255,107,74,.14)`, neutre `#c9cdd3` sur `eteint`.

Règles : le citron ne sert jamais de décor. Une alerte n'est jamais portée par la couleur seule : toujours un mot
(« en retard », « Seuil dépassé »). Pas de dégradé, pas de transparence décorative.

## Typographie

Polices déjà en place (`packages/ui/fonts`). **Pas d'IBM Plex** dans l'admin :
les petites étiquettes passent en Work Sans.

| Rôle | Police | Taille / graisse | Détail |
|---|---|---|---|
| Titre de page | Space Grotesk | 22 px / 700 | interlettrage −0,3 px |
| Chiffre clé (tuile) | Space Grotesk | 32 px / 700 | −0,6 px, chiffres tabulaires |
| Chiffre de panneau | Space Grotesk | 30 px / 700 | −0,5 px |
| Titre de section | Space Grotesk | 17 px / 700 | |
| Étiquette de panneau | Work Sans | 12 px / 500 | capitales, interlettrage 1 px, `texte-2` |
| Texte, cellules | Work Sans | 14 px / 400 | interligne 1,45 |
| Méta, sources | Work Sans | 13 px / 400 | `texte-2` ou `texte-3` |
| Étiquette (tag) | Work Sans | 12 px / 500 | |

Tous les montants, pourcentages et dates en chiffres tabulaires (`font-variant-numeric: tabular-nums`).
Montants au format français : `3 240 €`, espace insécable fine avant `€` et `%`.

## Motif signature : la barre segmentée

Toute quantité se dessine en **segments** (petits rectangles de 7 × n px, écart 2 à 3 px), comme un VU-mètre :
graphique des 12 mois, étapes du pipeline, jauges de seuil (TVA, micro), chances de signer, objectif de l'année.
Segment éteint `eteint`, allumé `citron-sourd`, valeur clé (mois en cours, niveau atteint) `citron`, alerte `corail`.
Chaque barre segmentée a sa valeur écrite à côté : la barre se lit, le nombre fait foi.

## Structure et zones

- **Pas de cartes.** L'écran est une grille continue découpée par des filets de 1 px (`filet`). Les tuiles de chiffres
  clés partagent leurs bordures. Seuls les menus flottants, fenêtres et notifications sont des surfaces posées.
- Menu latéral fixe de 232 px, puis barre de titre (titre, date, recherche `Ctrl K`, actions), puis contenu.
- Grille de contenu : marges intérieures 22 à 24 px, zones de 18 px de haut en bas.
- Densité haute : le tableau de bord tient sur un écran de 900 px de haut sans défiler à 1440 px.

## Menu latéral

- Groupes nommés en petites capitales `texte-3` : Pilotage, Clients, Ventes, Argent, Réglages.
- Entrée : icône 16 px + libellé 14,5 px `texte-2`, hauteur 34 px, rayon 6 px. Survol : fond `panneau`, texte `texte`.
- **Entrée active : aplat `citron`, texte et icône `sur-citron`, graisse 500.**
- **Aucun compteur ni badge** dans le menu. Les volumes vivent dans les écrans.
- Pied du menu : objectif de l'année en barre segmentée, puis le compte connecté et « Se déconnecter ».

## Composants

- **Boutons** : hauteur 36 px, rayon 6 px. Principal : aplat `citron` / `sur-citron`. Secondaire : contour `filet`
  2 px plus clair (`#2a2f38`), texte `texte`. Danger : contour `corail`, texte `corail-texte`. Un seul bouton principal par zone.
- **Champs** : fond `panneau`, bordure `filet`, rayon 6 px, focus anneau 2 px `citron` décalé de 2 px.
- **Étiquettes** : rayon 4 px, teintes ci-dessus, jamais plus de deux par cellule (le reste en « +1 »).
- **Tableaux** : en-têtes 12 px `texte-3`, lignes 44 px séparées par `filet-faible`, survol `panneau`,
  première colonne cliquable (texte `texte`, soulignement au survol), montants alignés à droite.
- **Tuile de chiffre clé** : libellé, écart éventuel en étiquette (vif = hausse, alerte = retard), chiffre 32 px, détail.
- **Pastille d'action** : point de 7 px devant la prochaine action (corail = urgent, citron = nouveau, gris = normal).

## Iconographie, rayons, profondeur

- Icônes Lucide, trait 1,4 à 1,5, 16 px dans les menus et boutons, couleur héritée.
- Rayons : 4 px (étiquettes, segments arrondis à 1 px), 6 px (boutons, champs, entrées de menu), 10 px (fenêtres).
- Profondeur : aucune ombre dans l'écran. Une seule ombre pour ce qui flotte : `0 12px 32px rgba(0,0,0,.55)` + bordure `filet`.

## Mouvement

- Survol et focus : 120 ms, `ease-out`, couleur et fond seulement.
- Ouverture de menu, fenêtre, panneau latéral : 180 ms, `cubic-bezier(.2,.8,.2,1)`, opacité + 4 px de translation.
- Barres segmentées : les segments s'allument de bas en haut au premier affichage (20 ms d'écart, 400 ms au total), une seule fois.
- `prefers-reduced-motion` : tout mouvement à 0 ms.

## États (chaque écran les a tous)

- **Chargement** : la grille s'affiche tout de suite, les valeurs en segments éteints et tirets `—`, pas de spinner plein écran.
- **Vide** : une phrase qui dit quoi faire et le bouton qui le fait (« Aucun devis à vérifier. Les devis signés apparaîtront ici. »).
- **Erreur** : bandeau corail en tête de zone, message en clair et bouton « Réessayer ».
- **Focus clavier** : anneau citron visible partout ; `Ctrl K` ouvre la recherche ; `Échap` ferme.

## Accessibilité

Contrastes AA vérifiés ci-dessus. Cibles de 36 px minimum (44 px au téléphone). Barres segmentées avec `role="meter"`
ou valeur écrite à côté. Tableaux avec en-têtes `scope`. Alerte toujours écrite en mots.
