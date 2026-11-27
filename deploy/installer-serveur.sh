#!/usr/bin/env bash
# Prépare un serveur Ubuntu 24.04 neuf pour une instance. À lancer UNE fois, en root :
#   scp deploy/installer-serveur.sh root@IP:  puis  ssh root@IP 'bash installer-serveur.sh NOM_UTILISATEUR'
# Ce qu'il fait, dans l'ordre (chaque étape est relançable sans risque) :
set -euo pipefail

UTILISATEUR=${1:?Indiquez le nom de l'utilisateur à créer, ex. : bash installer-serveur.sh exploitant}

echo "1. Mises à jour du système, puis mises à jour de sécurité automatiques"
apt-get update -q && DEBIAN_FRONTEND=noninteractive apt-get upgrade -yq
DEBIAN_FRONTEND=noninteractive apt-get install -yq unattended-upgrades ufw fail2ban ca-certificates curl git sqlite3
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "2. Fuseau horaire Europe/Paris"
timedatectl set-timezone Europe/Paris

echo "3. Utilisateur $UTILISATEUR (sans mot de passe, connexion par clé SSH seulement)"
id "$UTILISATEUR" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$UTILISATEUR"
mkdir -p /home/$UTILISATEUR/.ssh
# La clé SSH déposée pour root à la création du serveur est recopiée pour l'utilisateur.
[ -f /root/.ssh/authorized_keys ] && cp /root/.ssh/authorized_keys /home/$UTILISATEUR/.ssh/authorized_keys
chown -R $UTILISATEUR:$UTILISATEUR /home/$UTILISATEUR/.ssh && chmod 700 /home/$UTILISATEUR/.ssh && chmod 600 /home/$UTILISATEUR/.ssh/authorized_keys
echo "$UTILISATEUR ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/90-$UTILISATEUR && chmod 440 /etc/sudoers.d/90-$UTILISATEUR

echo "4. SSH : clé obligatoire, pas de connexion root, pas de mot de passe"
cat > /etc/ssh/sshd_config.d/90-crm.conf <<FIN
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
AllowUsers $UTILISATEUR
FIN
sshd -t && systemctl reload ssh

echo "5. Pare-feu : seulement SSH, HTTP et HTTPS (PocketBase reste interne)"
ufw default deny incoming && ufw default allow outgoing
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp
ufw --force enable

echo "6. Fail2ban : bannit les adresses qui ratent la connexion SSH"
systemctl enable --now fail2ban

echo "7. Docker (paquets officiels Ubuntu)"
DEBIAN_FRONTEND=noninteractive apt-get install -yq docker.io docker-compose-v2
usermod -aG docker $UTILISATEUR
systemctl enable --now docker
# Docker publie ses ports en contournant ufw : ici, seuls 80 et 443 sont publiés (8090 sur 127.0.0.1 seulement).

echo "8. Dossier de l'application"
mkdir -p /opt/crm && chown $UTILISATEUR:$UTILISATEUR /opt/crm

echo
echo "Serveur prêt. Suite : se connecter en « ssh $UTILISATEUR@IP », copier le dépôt dans /opt/crm"
echo "(deploy/envoyer.sh), créer deploy/.env à partir de .env.example, puis lancer docker compose."
