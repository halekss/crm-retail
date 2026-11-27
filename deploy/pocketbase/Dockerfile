# PocketBase du projet : version figée, téléchargement vérifié par son empreinte SHA-256.
FROM alpine:3.22 AS telechargement
ARG PB_VERSION=0.40.5
ARG PB_SHA256=1dbea1b01eb3dfe64953513859d01e759c96650c4e3264fa4eecd54b769382e4
RUN apk add --no-cache curl unzip \
 && curl -fsSL -o /tmp/pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip" \
 && echo "${PB_SHA256}  /tmp/pb.zip" | sha256sum -c - \
 && unzip /tmp/pb.zip pocketbase -d /usr/local/bin

FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata && adduser -D -H -u 10001 pb && mkdir -p /pb/pb_data && chown pb /pb/pb_data
COPY --from=telechargement /usr/local/bin/pocketbase /usr/local/bin/pocketbase
COPY pocketbase/pb_migrations /pb/pb_migrations
COPY pocketbase/pb_hooks /pb/pb_hooks
USER pb
WORKDIR /pb
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8090/api/health || exit 1
# --origins : seules les deux adresses du site appellent l'API depuis un navigateur.
CMD ["sh", "-c", "exec pocketbase serve --automigrate=false --http=0.0.0.0:8090 --dir=/pb/pb_data --migrationsDir=/pb/pb_migrations --hooksDir=/pb/pb_hooks --origins=${SITE_URL},${APP_URL}"]
