import net from "node:net";

export type Mail = { de: string; a: string[]; contenu: string };

/** Serveur SMTP minimal pour les tests : accepte tout, garde les messages en mémoire, n'envoie rien. */
export async function demarrerSmtp(): Promise<{ port: number; mails: Mail[]; arreter: () => Promise<void> }> {
  const mails: Mail[] = [];
  const serveur = net.createServer((sock) => {
    let tampon = "";
    let enDonnees = false;
    let courant: Mail = { de: "", a: [], contenu: "" };
    sock.write("220 test\r\n");
    sock.on("data", (morceau) => {
      tampon += morceau.toString("utf8");
      let i: number;
      while ((i = tampon.indexOf("\r\n")) >= 0) {
        const ligne = tampon.slice(0, i);
        tampon = tampon.slice(i + 2);
        if (enDonnees) {
          if (ligne === ".") { enDonnees = false; mails.push(courant); courant = { de: "", a: [], contenu: "" }; sock.write("250 ok\r\n"); }
          else courant.contenu += ligne + "\n";
          continue;
        }
        const cmd = ligne.slice(0, 4).toUpperCase();
        if (cmd === "EHLO" || cmd === "HELO") sock.write("250 test\r\n");
        else if (cmd === "MAIL") { courant.de = ligne; sock.write("250 ok\r\n"); }
        else if (cmd === "RCPT") { courant.a.push(ligne.replace(/.*<(.+)>.*/, "$1")); sock.write("250 ok\r\n"); }
        else if (cmd === "DATA") { enDonnees = true; sock.write("354 suite\r\n"); }
        else if (cmd === "QUIT") { sock.write("221 fin\r\n"); sock.end(); }
        else sock.write("250 ok\r\n");
      }
    });
  });
  await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
  const port = (serveur.address() as net.AddressInfo).port;
  return { port, mails, arreter: () => new Promise((ok) => serveur.close(() => ok())) };
}

/** Décode le corps d'un mail (quoted-printable ou base64) pour y chercher un code ou un lien. */
export function texteDuMail(m: Mail): string {
  const qp = m.contenu.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const b64 = [...m.contenu.matchAll(/^([A-Za-z0-9+/=]{40,})$/gm)].map((x) => Buffer.from(x[1], "base64").toString("utf8")).join("\n");
  return qp + "\n" + b64;
}
