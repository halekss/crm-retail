// Actions admin : réservées au compte admin, effets vérifiés en base.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { demarrerBanc, client, type Banc } from "./aide/serveur";
import { connecterAdmin, MDP_TEST } from "./aide/admin";
import { texteDuMail } from "./aide/smtp";

let banc: Banc;
beforeAll(async () => { banc = await demarrerBanc(); });
afterAll(async () => banc?.arreter());

describe("routes admin", () => {
  it("refusées sans compte et avec un compte client", async () => {
    await banc.admin.collection("comptes_clients").create({ email: "cli@example.com", password: MDP_TEST, passwordConfirm: MDP_TEST });
    const cli = client(banc.url);
    await cli.collection("comptes_clients").authWithPassword("cli@example.com", MDP_TEST);
    for (const pb of [client(banc.url), cli]) {
      for (const [m, chemin] of [["POST", "/api/admin/inviter"], ["POST", "/api/admin/effacer/x"], ["GET", "/api/admin/conservation"], ["POST", "/api/admin/devis/x/envoyer"]]) {
        const s = await pb.send(chemin, m === "GET" ? { method: m } : { method: m, body: {} }).then(() => 200, (e) => e.status);
        expect([401, 403], `${m} ${chemin}`).toContain(s);
      }
    }
  });

  it("inviter un client envoie le lien pour choisir son mot de passe", async () => {
    const pb = await connecterAdmin(banc);
    const avant = banc.mails.length;
    const c = await banc.admin.collection("contacts").create({ prenom: "Nouveau", nom: "Client", email: "Nouveau.Client@Example.com" });
    await expect(pb.send("/api/admin/inviter", { method: "POST", body: { email: "pirate@x.fr" } })).rejects.toMatchObject({ status: 400 });
    await pb.send("/api/admin/inviter", { method: "POST", body: { contact_id: c.id } });
    for (let i = 0; i < 50 && banc.mails.length === avant; i++) await new Promise((r) => setTimeout(r, 100));
    const mail = banc.mails.at(-1)!;
    expect(mail.a).toContain("nouveau.client@example.com");
    const jeton = texteDuMail(mail).match(/mot-de-passe\?jeton=([\w.-]+)/)?.[1];
    expect(jeton).toBeTruthy();
    const anon = client(banc.url);
    await anon.collection("comptes_clients").confirmPasswordReset(jeton!, "Choisi-par-le-client-1", "Choisi-par-le-client-1");
    await anon.collection("comptes_clients").authWithPassword("nouveau.client@example.com", "Choisi-par-le-client-1");
    expect(anon.authStore.isValid).toBe(true);
    expect(anon.authStore.record?.id_contact).toBe(c.id);
  });

  it("l'effacement RGPD supprime contact et échanges, garde les devis sans lien", async () => {
    const pb = await connecterAdmin(banc);
    const a = banc.admin;
    const c = await a.collection("contacts").create({ prenom: "Effacé", nom: "Bientôt", email: "efface@example.com" });
    await a.collection("echanges").create({ id_contact: c.id, resume: "Données à effacer" });
    const d = await a.collection("devis").create({ reference: "D-2026-900", id_contact: c.id, montant_ttc: 100 });
    const code = (await a.collection("contacts").getOne(c.id)).code;
    await expect(pb.send(`/api/admin/effacer/${c.id}`, { method: "POST", body: { confirmation: "mauvais" } })).rejects.toMatchObject({ status: 400 });
    const r = await pb.send(`/api/admin/effacer/${c.id}`, { method: "POST", body: { confirmation: code } });
    expect(r).toMatchObject({ ok: true, echanges: 1, devis_gardes: 1 });
    await expect(a.collection("contacts").getOne(c.id)).rejects.toMatchObject({ status: 404 });
    expect((await a.collection("devis").getOne(d.id)).id_contact).toBe("");
    const j = await a.collection("journal").getFirstListItem('action = "RGPD : effacement"');
    expect(j.cible).toBe(code);
    expect(JSON.stringify(j)).not.toContain("efface@example.com");
  });

  it("P4 : effacer un doublon ne supprime pas le compte du vrai client à la même adresse", async () => {
    const pb = await connecterAdmin(banc);
    const a = banc.admin;
    const vrai = await a.collection("contacts").create({ prenom: "Vrai", nom: "Client", email: "meme@example.com" });
    const doublon = await a.collection("contacts").create({ prenom: "Faux", nom: "Doublon", email: "meme@example.com" });
    const compte = await a.collection("comptes_clients").create({ email: "meme@example.com", password: MDP_TEST, passwordConfirm: MDP_TEST, id_contact: vrai.id });
    const code = (await a.collection("contacts").getOne(doublon.id)).code;
    await pb.send(`/api/admin/effacer/${doublon.id}`, { method: "POST", body: { confirmation: code } });
    expect((await a.collection("comptes_clients").getOne(compte.id)).id_contact).toBe(vrai.id);
  });

  it("« Valider et envoyer » envoie le devis au client, PDF joint", async () => {
    const pb = await connecterAdmin(banc);
    const c = await banc.admin.collection("contacts").create({ prenom: "Dest", email: "dest@example.com" });
    const d = await banc.admin.collection("devis").create({ reference: "D-2026-901", id_contact: c.id, statut_envoi: "À relire" });
    await pb.send(`/api/admin/devis/${d.id}/envoyer`, { method: "POST" });
    const vu = await banc.admin.collection("devis").getOne(d.id);
    expect(vu).toMatchObject({ statut_envoi: "Envoyé" });
    expect(vu.date_envoi).not.toBe("");
    const mail = banc.mails.at(-1)!;
    expect(mail.a.join()).toContain("dest@example.com");
    expect(mail.contenu).toContain("Devis-D-2026-901.pdf");
    await expect(pb.send(`/api/admin/devis/${d.id}/envoyer`, { method: "POST" })).rejects.toMatchObject({ status: 400 });
  });

  it("un devis validé crée sa mission, une seule fois", async () => {
    const a = banc.admin;
    const cli = await a.collection("clients").create({ nom_entreprise: "Atelier Roux" });
    const p = await a.collection("prestations").create({ nom: "Pose de cuisine" });
    const d = await a.collection("devis").create({ reference: "D-2026-950", id_client: cli.id, id_prestation: p.id, montant_ht: 4200, statut_envoi: "Envoyé" });
    await a.collection("devis").update(d.id, { statut_validation: "Validé" });
    const vu = await a.collection("devis").getOne(d.id, { expand: "id_mission" });
    expect(vu.expand?.id_mission).toMatchObject({ nom_mission: "Pose de cuisine", id_client: cli.id, budget: 4200, statut: "En cours" });
    await a.collection("devis").update(d.id, { statut_validation: "Validé", montant_ht: 4300 });
    expect(await a.collection("missions").getFullList({ filter: `id_client = "${cli.id}"` })).toHaveLength(1);
  });
});
