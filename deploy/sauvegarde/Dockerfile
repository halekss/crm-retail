FROM alpine:3.22
RUN apk add --no-cache sqlite openssl tzdata && cp /usr/share/zoneinfo/Europe/Paris /etc/localtime
COPY sauvegarde/sauvegarder.sh /sauvegarder.sh
CMD ["sh", "-c", "while true; do if [ \"$(date +%H)\" = \"$HEURE\" ]; then sh /sauvegarder.sh; sleep 3700; fi; sleep 600; done"]
