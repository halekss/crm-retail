#!/bin/sh
# Restaure une sauvegarde chiffrée dans le volume de PocketBase (les données actuelles sont remplacées).
# Usage (depuis deploy/) : SAUVEGARDE_PHRASE=... ./restaurer.sh sauvegardes/crm-AAAA-MM-JJ_HHMM.tar.gz.enc [projet]
set -eu
archive=$1; projet=${2:-crm}
fichier_env=${FICHIER_ENV:-.env}
[ -n "${SAUVEGARDE_PHRASE:-}" ] || { echo "SAUVEGARDE_PHRASE manquante"; exit 1; }
tmp=$(mktemp -d)
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:SAUVEGARDE_PHRASE -in "$archive" | tar -C "$tmp" -xzf -
docker compose --env-file "$fichier_env" -p "$projet" stop pocketbase
docker run --rm -v "${projet}_pocketbase_donnees:/v" -v "$tmp/pocketbase:/s:ro" alpine sh -c 'rm -rf /v/* && cp -r /s/. /v/ && chown -R 10001 /v'
rm -rf "$tmp"
docker compose --env-file "$fichier_env" -p "$projet" start pocketbase
echo "Restauration terminée depuis $archive"
