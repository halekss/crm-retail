#!/bin/sh
# Publie l'application dans le volume servi par Caddy.
set -eu
rm -rf /srv/app/* && cp -r /web/app/. /srv/app/
