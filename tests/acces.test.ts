// Droits d'accès vérifiés sur une vraie base PocketBase (migrations et hooks du dépôt).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { demarrerBanc, client, type Banc } from "./aide/serveur";
import { texteDuMail } from "./aide/smtp";

let banc: Banc;
const ids: Record<string, string> = {};
const MDP = "Client-de-test-2026!";

const PDF = new Blob([`%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`], { type: "application/pdf" });
const FAUX_PDF = new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0, 0, 0, 0x04, 0, 0, 0, 0xff, 0xff])], { type: "application/pdf" });

beforeAll(async () => {
  banc = await demarrerBanc();
  const a = banc.admin;
  const presta = await a.collection("prestations").create({ nom: "Installation et réglages", prix_base: 900 });
  const cliA = await a.collection("clients").create({ nom_entreprise: "Green Foods", statut: "Client actif" });
  const cliB = await a.collection("clients").create({ nom_entreprise: "TechNova", statut: "Client actif" });
  // E-mail en majuscules dans la fiche, minuscules dans le compte (Review Focus 1).
  const conA = await a.collection("contacts").create({ prenom: "Sophie", nom: "Leroy", email: "Sophie.Leroy@GreenFoods.com", id_client: cliA.id });
  const conA2 = await a.collection("contacts").create({ prenom: "Paul", nom: "Leroy", email: "paul@greenfoods.com" });
  const conB = await a.collection("contacts").create({ prenom: "Marc", nom: "Nova", email: "marc@technova.fr", id_client: cliB.id });
  // Devis 1 : relié au client A. Devis 2 : relié seulement au contact A (sans client). Devis 3 : client B.
  const d1 = await a.collection("devis").create({ reference: "D-2026-101", id_client: cliA.id, id_prestation: presta.id, montant_ttc: 1080, statut_envoi: "Envoyé" });
  const d2 = await a.collection("devis").create({ reference: "D-2026-102", montant_ttc: 600, statut_envoi: "Envoyé", id_contact: conA.id });
  await a.collection("echanges").create({ id_contact: conA.id, id_devis: d2.id, resume: "Confidentiel" });
  // Attaque E1 : un tiers saisit « Green Foods » comme entreprise ; le rattachement automatique
  // le relie au client A. Même invité comme client, il ne doit voir que ses propres devis.
  const intrus = await a.collection("contacts").create({ prenom: "Ivan", nom: "Intrus", email: "ivan@intrus.fr", entreprise_saisie: "Green Foods" });
  const dIntrus = await a.collection("devis").create({ reference: "D-2026-106", id_contact: intrus.id, statut_envoi: "Envoyé" });
  const d3 = await a.collection("devis").create({ reference: "D-2026-103", id_client: cliB.id, statut_envoi: "Envoyé" });
  const d4 = await a.collection("devis").create({ reference: "D-2026-104", id_client: cliA.id, statut_envoi: "Envoyé", statut_validation: "Validé" });
  await a.collection("devis").create({ reference: "D-2026-105", id_client: cliA.id, statut_envoi: "À relire" });
  const m1 = await a.collection("missions").create({ nom_mission: "Mission A", id_client: cliA.id, budget: 3000, statut: "En cours" });
  await a.collection("missions").create({ nom_mission: "Mission B", id_client: cliB.id, budget: 5000, statut: "En cours" });
  await a.collection("comptes_clients").create({ email: "sophie.leroy@greenfoods.com", password: MDP, passwordConfirm: MDP, nom: "Sophie", id_contact: conA.id });
  await a.collection("comptes_clients").create({ email: "marc@technova.fr", password: MDP, passwordConfirm: MDP, id_contact: conB.id });
  await a.collection("comptes_clients").create({ email: "ivan@intrus.fr", password: MDP, passwordConfirm: MDP, id_contact: intrus.id });
  await a.collection("comptes_admin").create({ email: "admin@exemple.test", password: MDP, passwordConfirm: MDP });
  Object.assign(ids, { d1: d1.id, d2: d2.id, d3: d3.id, d4: d4.id, m1: m1.id, cliA: cliA.id, conA2: conA2.id, dIntrus: dIntrus.id });
});

afterAll(async () => banc?.arreter());

async function clientA() {
  const pb = client(banc.url);
  await pb.collection("comptes_clients").authWithPassword("sophie.leroy@greenfoods.com", MDP);
  return pb;
}

describe("visiteur anonyme", () => {
  it("ne voit pas le catalogue", async () => {
    const pb = client(banc.url);
    expect(await pb.collection("prestations").getFullList()).toHaveLength(0);
  });

  it("ne voit ni devis, ni contacts, ni échanges, ni missions", async () => {
    const pb = client(banc.url);
    for (const col of ["devis", "contacts", "echanges", "missions", "clients", "factures", "paiements", "achats", "emetteur", "journal"]) {
      const r = await pb.collection(col).getList(1, 50).catch((e) => ({ totalItems: -1, status: e.status }));
      expect(r.totalItems, col).toBeLessThanOrEqual(0);
    }
  });

  it("ne peut pas se créer un compte client ni admin", async () => {
    const pb = client(banc.url);
    await expect(pb.collection("comptes_clients").create({ email: "pirate@x.fr", password: MDP, passwordConfirm: MDP })).rejects.toMatchObject({ status: 400 });
    await expect(pb.collection("comptes_admin").create({ email: "pirate@x.fr", password: MDP, passwordConfirm: MDP })).rejects.toMatchObject({ status: 403 });
  });
});

describe("client connecté", () => {
  it("voit ses devis envoyés (les siens et ceux de son entreprise), pas ceux à relire ni ceux des autres", async () => {
    const pb = await clientA();
    const refs = (await pb.collection("devis").getFullList({ sort: "reference" })).map((d) => d.reference);
    expect(refs).toEqual(["D-2026-101", "D-2026-102", "D-2026-104"]);
    await expect(pb.collection("devis").getOne(ids.d3)).rejects.toMatchObject({ status: 404 });
  });

  it("ne reçoit pas les champs internes", async () => {
    const pb = await clientA();
    const m = await pb.collection("missions").getFullList();
    expect(m.map((x) => x.nom_mission)).toEqual(["Mission A"]);
    expect(m[0]).not.toHaveProperty("budget");
    const presta = await pb.collection("prestations").getFullList();
    expect(presta[0].nom).toBe("Installation et réglages");
    expect(presta[0]).not.toHaveProperty("prix_base");
  });

  it("ne lit que le nom de son entreprise, ni contacts, ni échanges, ni autres comptes", async () => {
    const pb = await clientA();
    const ents = await pb.collection("clients").getFullList();
    expect(ents.map((c) => c.nom_entreprise)).toEqual(["Green Foods"]);
    expect(ents[0]).not.toHaveProperty("statut");
    for (const col of ["contacts", "echanges", "comptes_admin"]) {
      const r = await pb.collection(col).getList(1, 50).catch(() => ({ totalItems: 0 }));
      expect(r.totalItems, col).toBe(0);
    }
    expect((await pb.collection("comptes_clients").getFullList()).length).toBe(1);
  });

  it("ne peut modifier que le devis signé", async () => {
    const pb = await clientA();
    await expect(pb.collection("devis").update(ids.d1, { montant_ttc: 1 })).rejects.toMatchObject({ status: 403 });
    await expect(pb.collection("devis").update(ids.d1, { statut_validation: "Validé" })).rejects.toMatchObject({ status: 403 });
    const fd = new FormData();
    fd.append("fichier_signe", PDF, "devis-signe.pdf");
    const r = await pb.collection("devis").update(ids.d1, fd);
    expect(r.fichier_signe).toMatch(/\.pdf$/);
    const vu = await banc.admin.collection("devis").getOne(ids.d1);
    expect(vu.date_depot_signe).not.toBe("");
    expect(vu.montant_ttc).toBe(1080);
  });

  it("refuse un faux PDF et un fichier de plus de 10 Mo", async () => {
    const pb = await clientA();
    const faux = new FormData();
    faux.append("fichier_signe", FAUX_PDF, "devis.pdf");
    await expect(pb.collection("devis").update(ids.d2, faux)).rejects.toMatchObject({ status: 400 });
    const gros = new FormData();
    gros.append("fichier_signe", new Blob([new Uint8Array(11 * 1024 * 1024)], { type: "application/pdf" }), "gros.pdf");
    await expect(pb.collection("devis").update(ids.d2, gros)).rejects.toMatchObject({ status: 400 });
  });

  it("ne peut pas déposer sur un devis déjà validé ni sur celui d'un autre", async () => {
    const pb = await clientA();
    const fd = () => { const f = new FormData(); f.append("fichier_signe", PDF, "s.pdf"); return f; };
    await expect(pb.collection("devis").update(ids.d4, fd())).rejects.toMatchObject({ status: 404 });
    await expect(pb.collection("devis").update(ids.d3, fd())).rejects.toMatchObject({ status: 404 });
  });

  it("ne lit le fichier signé qu'avec un jeton de fichier", async () => {
    const pb = await clientA();
    const d = await pb.collection("devis").getOne(ids.d1);
    const sans = await fetch(pb.files.getURL(d, d.fichier_signe));
    expect(sans.status).toBe(404);
    const jeton = await pb.files.getToken();
    const avec = await fetch(pb.files.getURL(d, d.fichier_signe, { token: jeton }));
    expect(avec.status).toBe(200);
    const autre = client(banc.url);
    await autre.collection("comptes_clients").authWithPassword("marc@technova.fr", MDP);
    const jetonB = await autre.files.getToken();
    expect((await fetch(pb.files.getURL(d, d.fichier_signe, { token: jetonB }))).status).toBe(404);
  });

  it("ne peut pas changer son e-mail", async () => {
    const pb = await clientA();
    await expect(pb.collection("comptes_clients").update(pb.authStore.record!.id, { emailVisibility: true, verified: true })).rejects.toMatchObject({ status: 403 });
  });
});

describe("attaques signalées par l'audit", () => {
  it("E1 : un nom d'entreprise tapé ne donne pas accès aux devis ni aux missions de cette entreprise", async () => {
    const pb = client(banc.url);
    await pb.collection("comptes_clients").authWithPassword("ivan@intrus.fr", MDP);
    const intrus = await banc.admin.collection("contacts").getFirstListItem('email = "ivan@intrus.fr"');
    expect(intrus.id_client).toBe(ids.cliA); // le rattachement automatique a bien eu lieu
    expect((await pb.collection("devis").getFullList()).map((d) => d.reference)).toEqual(["D-2026-106"]);
    expect(await pb.collection("missions").getFullList()).toHaveLength(0);
    expect(await pb.collection("clients").getFullList()).toHaveLength(0);
  });

  it("E1 : le rattachement vérifié par l'admin ouvre l'accès à l'entreprise", async () => {
    const intrus = await banc.admin.collection("contacts").getFirstListItem('email = "ivan@intrus.fr"');
    await banc.admin.collection("contacts").update(intrus.id, { rattachement: "Vérifié" });
    const pb = client(banc.url);
    await pb.collection("comptes_clients").authWithPassword("ivan@intrus.fr", MDP);
    expect((await pb.collection("missions").getFullList()).map((m) => m.nom_mission)).toEqual(["Mission A"]);
    await banc.admin.collection("contacts").update(intrus.id, { rattachement: "Existant" });
  });

  it("M1 : un champ caché ne se devine pas par filtre ni par tri", async () => {
    const pb = await clientA();
    expect((await pb.collection("missions").getList(1, 10)).totalItems).toBe(1);
    expect((await pb.collection("missions").getList(1, 10, { filter: "budget > 1" })).totalItems).toBe(0);
    expect((await pb.collection("missions").getList(1, 10, { sort: "budget" })).totalItems).toBe(0);
    expect((await pb.collection("prestations").getList(1, 10, { filter: "prix_base > 100" })).totalItems).toBe(0);
  });

  it("M1 : pas de filtre à travers une relation vers une collection fermée", async () => {
    const pb = await clientA();
    expect((await pb.collection("devis").getList(1, 10, { filter: 'id_contact.email ~ "@"' })).totalItems).toBe(0);
    expect((await pb.collection("devis").getList(1, 10, { filter: 'echanges_via_id_devis.resume ~ "Conf"' })).totalItems).toBe(0);
  });
});

describe("admin", () => {
  it("le mot de passe seul ne suffit pas : il faut le code reçu par mail", async () => {
    const pb = client(banc.url);
    const erreur = await pb.collection("comptes_admin").authWithPassword("admin@exemple.test", MDP).catch((e) => e);
    expect(erreur.status).toBe(401);
    const mfaId = erreur.response?.mfaId;
    expect(mfaId).toBeTruthy();
    expect(pb.authStore.isValid).toBe(false);
    const avant = banc.mails.length;
    const { otpId } = await pb.collection("comptes_admin").requestOTP("admin@exemple.test");
    for (let i = 0; i < 50 && banc.mails.length === avant; i++) await new Promise((r) => setTimeout(r, 100));
    const code = texteDuMail(banc.mails.at(-1)!).match(/\b(\d{8})\b/)?.[1];
    expect(code).toBeTruthy();
    await pb.collection("comptes_admin").authWithOTP(otpId, code!, { mfaId });
    expect(pb.authStore.isValid).toBe(true);
    const charge = JSON.parse(Buffer.from(pb.authStore.token.split(".")[1], "base64url").toString());
    expect(charge.exp - Date.now() / 1000).toBeLessThanOrEqual(7200);
    const tous = await pb.collection("devis").getFullList();
    expect(tous.length).toBe(6);
  });

  it("rattache un contact à son entreprise (T2)", async () => {
    const a = banc.admin;
    const c1 = await a.collection("contacts").create({ prenom: "Léa", email: "lea@x.fr", entreprise_saisie: "Green  Foods !" });
    const vu = await a.collection("contacts").getOne(c1.id);
    expect(vu.id_client).toBe(ids.cliA);
    expect(vu.rattachement).toBe("Existant");
    const c2 = await a.collection("contacts").create({ prenom: "Tom", email: "tom@y.fr", entreprise_saisie: "Boulangerie Été" });
    const vu2 = await a.collection("contacts").getOne(c2.id, { expand: "id_client" });
    expect(vu2.rattachement).toBe("Créé");
    expect(vu2.expand?.id_client.nom_normalise).toBe("boulangerieete");
    expect(vu2.expand?.id_client.statut).toBe("Prospect");
    expect(vu2.code).toMatch(/^CON-\d{3}$/);
  });
});
