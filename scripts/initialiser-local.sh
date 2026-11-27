#!/usr/bin/env bash
# Crée .env.local (réglages locaux, chmod 600) s'il n'existe pas. Ne remplace jamais un fichier existant.
set -euo pipefail
cd "$(dirname "$0")/.."
f=.env.local
[ -f "$f" ] && { echo "$f existe déjà"; exit 0; }
umask 077
cat > "$f" <<FIN
APP_URL=http://localhost:5181
SMTP_HOTE=127.0.0.1
SMTP_PORT=1025
SMTP_EXPEDITEUR=ne-pas-repondre@demo.localhost
GOTENBERG_URL=http://127.0.0.1:3008
FIN
chmod 600 "$f"
echo "$f créé"
