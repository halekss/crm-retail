# crm-retail

CRM et facturation auto-hébergés pour une petite activité (commerce ou service) : clients et contacts, échanges, pipeline, agenda et tâches, catalogue, devis et factures à lignes, paiements, relances d'impayés, achats, registres et espace client. Une instance par entreprise, sans abonnement à un service tiers.

Le CRM fonctionne seul. Des automatisations (scénarios n8n) pourront s'y brancher en option ; elles ne sont pas dans ce dépôt.

## Architecture

| Dossier | Contenu |
|---|---|
| `apps/app` | Application web (React + Vite) : espace admin (pilotage, pipeline, listes et fiches, devis et factures à lignes, paiements, registres, chiffres) et espace client (mes devis, mes missions) |
| `packages/ui` | Charte graphique (couleurs, polices, Tailwind) et composants partagés |
| `pocketbase/pb_migrations` | Schéma complet (`1795000000_schema.js`) et données de départ ; chaque évolution ajoute une migration |
| `pocketbase/pb_hooks` | Règles métier côté serveur : numérotation, totaux des lignes, factures figées, paiements, relances, envoi des mails (SMTP de l'instance), PDF (Gotenberg) |
| `deploy` | Docker Compose d'une instance (Caddy, PocketBase, Gotenberg, sauvegardes chiffrées), installation d'un serveur, restauration |
| `tests`, `e2e` | Tests automatiques sur des bases jetables, parcours dans le navigateur |

Les droits sont écrits côté serveur (règles PocketBase et hooks) : l'interface n'en est qu'une façade. Charte de l'interface : `DESIGN.md` ; toute nouvelle page la suit.

## Lancer en local

1. `pnpm install` puis `./scripts/initialiser-local.sh` (crée `.env.local`).
2. `docker compose -f deploy/compose.local.yml up -d` : Mailpit (mails de test, http://localhost:8025) et Gotenberg (PDF).
3. PocketBase sur http://127.0.0.1:8098 (binaire PocketBase 0.40 dans `~/pocketbase/`) :
   `cd pocketbase && set -a && . ../.env.local && set +a && ~/pocketbase/pocketbase serve --automigrate=false --http=127.0.0.1:8098 --dir=$PWD/pb_data --migrationsDir=$PWD/pb_migrations --hooksDir=$PWD/pb_hooks`
   (ou le service `services/pocketbase-crm-retail.service`). Créer un superutilisateur : `~/pocketbase/pocketbase superuser upsert EMAIL MOT_DE_PASSE --dir=pocketbase/pb_data`.
4. `pnpm dev:app` : application sur http://localhost:5181 (admin sur `/admin`, connexion avec un code reçu par mail).
5. Données de démonstration : créer `.demo.json` à la racine avec `{"superutilisateur": {"email": "...", "password": "..."}}`, puis `python3 scripts/donnees_demo.py` (nécessite `requests`, relançable sans doublons ; ajoute un compte admin et un compte client de démo dans ce fichier, ignoré par git). Le script remplit chaque module (clients, catalogue et stock, devis, factures, commandes fournisseurs, achats, échanges, tâches) en passant par les vraies routes admin ; PocketBase, Gotenberg et Mailpit doivent tourner. PocketBase limite les connexions : ne l'enchaîne pas plus de deux ou trois fois de suite.
6. Remplir Réglages > Émetteur (nom commercial, mentions légales, IBAN, TVA par défaut) avant le premier devis.

## Tests

- `pnpm test` : droits d'accès, règles métier, envois de mails, PDF (ceux-ci sautés si Gotenberg ne répond pas).
- `npx playwright test` : parcours client et admin dans le navigateur (instance locale et données de démo).

## Règles de travail

- Une branche par fonctionnalité, relue par l'autre avant fusion dans `main`.
- Migrations : une par changement de structure, testée sur une copie de `pb_data` (montée, retour arrière, remontée). **Arrêter PocketBase avant d'écrire une migration** : il redémarre quand `pb_hooks` change et applique alors les migrations en attente.
- Dépôt neutre : aucune donnée réelle, adresse, nom ou réglage personnel. Les valeurs de test restent dans des fichiers locaux ignorés par git (`.env.local`, `.demo.json`).
- Pas de nouvelle dépendance sans accord. Secrets hors du dépôt ; gitleaks bloque tout envoi qui en contiendrait (`git config core.hooksPath .githooks`).
- Tout texte visible en français.

## Feuille de route

Déjà là : clients, contacts et rattachement automatique à l'entreprise, échanges, pipeline, agenda et tâches automatiques, catalogue, devis et factures à lignes (TVA par taux, acompte, solde, avoir), envoi par mail avec PDF, devis validé → mission, paiements multiples, relances d'impayés en 3 niveaux, factures fournisseurs (référence, échéance selon le délai du fournisseur, lignes, paiements partiels, tâche « Payer » à l'échéance), commandes fournisseurs (bon de commande PDF envoyé au fournisseur, réception par ligne, transformation en facture fournisseur, tâche de relance en cas de retard), stock des produits (mouvements à la réception, à la facture et à l'avoir, inventaire, correction, tâche de réapprovisionnement), registres (livre des recettes, registre des achats) avec export CSV, chiffres, identité de l'émetteur, espace client.

À construire :

1. **Banque** : import de relevés, rapprochement avec paiements et achats.
2. **Conformité** : facturation électronique (Factur-X), export vers un outil de compta.
3. **Produit** : rôles et comptes multiples, assistant de mise en route d'une instance, installation par client.
4. **Ventes** : facture sans devis (type « Facture » en plus d'Acompte, Solde, Avoir), modèles de mails modifiables dans l'admin.
