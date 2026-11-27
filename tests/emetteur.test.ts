// Émetteur : une seule fiche, reprise à la migration, lue par la route publique « marque », modifiable par l'admin seulement.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type PocketBase from "pocketbase";
import { demarrerBanc, client, type Banc } from "./aide/serveur";
import { connecterAdmin } from "./aide/admin";

let banc: Banc;
let pb: PocketBase;
beforeAll(async () => { banc = await demarrerBanc(); pb = await connecterAdmin(banc); });
afterAll(async () => banc?.arreter());

describe("emetteur", () => {
  it("fiche unique, nom commercial public, modification réservée à l'admin", async () => {
    const anonyme = client(banc.url);
    expect(await anonyme.send("/api/public/marque", {})).toEqual({ nom: "Mon entreprise" });
    await expect(anonyme.collection("emetteur").getFullList()).resolves.toEqual([]); // règle admin : liste vide pour un anonyme
    await expect(pb.collection("emetteur").create({ nom_commercial: "X", nom: "Y" })).rejects.toBeTruthy();

    const [fiche] = await pb.collection("emetteur").getFullList();
    expect(fiche).toMatchObject({ nom_commercial: "Mon entreprise", taux_tva: 20 });
    await pb.collection("emetteur").update(fiche.id, { nom_commercial: "Atelier Roux", taux_tva: 20 });
    expect(await anonyme.send("/api/public/marque", {})).toEqual({ nom: "Atelier Roux" });
    await pb.collection("emetteur").update(fiche.id, { nom_commercial: "Mon entreprise", taux_tva: 20 });
  });
});
