#!/usr/bin/env bash
# Envoie le projet sur le serveur, sans dépendances, données locales ni secrets.
# Usage : deploy/envoyer.sh UTILISATEUR@IP     (relançable : n'envoie que ce qui a changé)
set -euo pipefail
cd "$(dirname "$0")/.."
rsync -az --delete --exclude node_modules --exclude 'dist/' --exclude 'pocketbase/pb_data' --exclude '.env' --exclude '.env.*' \
  --exclude 'deploy/.env' --exclude 'deploy/sauvegardes*' --exclude 'test-results' --exclude 'playwright-report' --exclude '.git' --exclude 'floorplan' \
  ./ "$1:/opt/crm/"
echo "Projet envoyé dans /opt/crm sur $1."
