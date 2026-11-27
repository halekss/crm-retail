# Construit l'application, puis la publie dans un volume servi par Caddy.
FROM node:22-alpine AS construction
RUN corepack enable
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages ./packages
COPY apps ./apps
RUN pnpm install --frozen-lockfile
ARG VITE_SITE_URL
ARG VITE_APP_URL
ENV VITE_SITE_URL=$VITE_SITE_URL VITE_APP_URL=$VITE_APP_URL
RUN cd apps/app && pnpm exec vite build

FROM node:22-alpine
RUN adduser -D -u 10002 web && mkdir -p /srv/app && chown web /srv/app
WORKDIR /web
COPY --from=construction /src/apps/app/dist ./app
COPY deploy/web/demarrer.sh /web/demarrer.sh
USER web
CMD ["sh", "/web/demarrer.sh"]
