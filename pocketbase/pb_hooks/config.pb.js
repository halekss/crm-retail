/// <reference path="../pb_data/types.d.ts" />
// Réglages appliqués à chaque démarrage, à partir des variables d'environnement (fichier .env, jamais dans le dépôt).

onBootstrap((e) => {
  e.next();
  const env = (k, defaut) => $os.getenv(k) || defaut;
  const s = e.app.settings();

  const marque = require(`${__hooks}/outils.js`).emetteur(e.app).nom_commercial || "CRM";
  s.meta.appName = marque;
  s.meta.appURL = env("APP_URL", "http://localhost:5181"); // adresse de l'espace client, utilisée dans les liens des mails
  s.meta.senderName = env("SMTP_NOM", marque);
  s.meta.senderAddress = env("SMTP_EXPEDITEUR", "ne-pas-repondre@example.com");
  s.meta.hideControls = env("PB_PRODUCTION", "") === "1";

  s.smtp.enabled = !!env("SMTP_HOTE", "");
  s.smtp.host = env("SMTP_HOTE", "");
  s.smtp.port = parseInt(env("SMTP_PORT", "1025"), 10);
  s.smtp.username = env("SMTP_UTILISATEUR", "");
  s.smtp.password = env("SMTP_MOT_DE_PASSE", "");
  s.smtp.tls = env("SMTP_TLS", "") === "1";

  // Derrière Caddy, l'adresse du visiteur arrive dans X-Forwarded-For.
  if (env("PB_DERRIERE_PROXY", "") === "1") {
    s.trustedProxy.headers = ["X-Forwarded-For"];
    s.trustedProxy.useLeftmostIP = false;
  }

  // Limites de débit par adresse IP (en plus des contrôles propres à chaque route publique).
  // PB_FACTEUR_LIMITES : multiplie les limites (tests automatiques seulement, 1 en production).
  const facteur = parseInt(env("PB_FACTEUR_LIMITES", "1"), 10) || 1;
  s.rateLimits.enabled = true;
  s.rateLimits.rules = [
    { label: "*:auth", maxRequests: 5, duration: 60 },
    { label: "*:requestPasswordReset", maxRequests: 3, duration: 600 },
    { label: "*:requestOTP", maxRequests: 3, duration: 300 },
    { label: "POST /api/public/formulaire", maxRequests: 5, duration: 3600 },
    { label: "POST /api/public/assistant", maxRequests: 30, duration: 3600 },
    { label: "POST /api/public/note", maxRequests: 20, duration: 3600 },
    { label: "GET /api/public/defi", maxRequests: 60, duration: 3600 },
    { label: "*:create", maxRequests: 60, duration: 60 },
    { label: "/api/", maxRequests: 300, duration: 60 },
  ].map((r) => ({ ...r, maxRequests: r.maxRequests * facteur }));

  s.logs.maxDays = 14;
  s.logs.logIP = false; // RGPD : pas d'adresse IP dans les journaux
  e.app.save(s);
});

// Nom commercial de l'émetteur (logo et titres de l'espace client et de l'admin). Public : rien de confidentiel.
routerAdd("GET", "/api/public/marque", (e) => {
  return e.json(200, { nom: require(`${__hooks}/outils.js`).emetteur(e.app).nom_commercial });
});
