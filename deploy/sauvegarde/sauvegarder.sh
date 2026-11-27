#!/bin/sh
# Sauvegarde de PocketBase (base et fichiers) : copie cohérente des bases SQLite (.backup),
# archive chiffrée AES-256 (clé : SAUVEGARDE_PHRASE), GARDER_JOURS jours gardés (14 par défaut).
set -eu
jour=$(date +%Y-%m-%d_%H%M)
tmp=$(mktemp -d)
mkdir -p "$tmp/pocketbase"
for base in data.db auxiliary.db; do
  [ -f "/donnees/pocketbase/$base" ] && sqlite3 "/donnees/pocketbase/$base" ".backup '$tmp/pocketbase/$base'"
done
[ -d /donnees/pocketbase/storage ] && cp -r /donnees/pocketbase/storage "$tmp/pocketbase/"
tar -C "$tmp" -czf - . | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:SAUVEGARDE_PHRASE -out "/sauvegardes/crm-$jour.tar.gz.enc"
rm -rf "$tmp"
find /sauvegardes -name 'crm-*.tar.gz.enc' -mtime +"${GARDER_JOURS:-14}" -delete
echo "$(date -Iseconds) sauvegarde crm-$jour.tar.gz.enc ($(du -h "/sauvegardes/crm-$jour.tar.gz.enc" | cut -f1))"
