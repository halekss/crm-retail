// Dates en heure de Paris à l'écran, en UTC (« AAAA-MM-JJ HH:MM:SS.000Z ») dans PocketBase.
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Jour (AAAA-MM-JJ) et heure (HH:MM) à Paris d'un instant, en ms. */
function partiesParis(ms: number) {
  const p = Object.fromEntries(FMT.formatToParts(ms).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}

/** Date PocketBase (UTC) vers jour et heure à Paris ; null si vide. */
export function versParis(utc?: string | null) {
  const ms = utc ? new Date(utc.replace(" ", "T")).getTime() : NaN;
  return Number.isNaN(ms) ? null : partiesParis(ms);
}

/** Jour et heure saisis à Paris vers une date PocketBase (UTC). */
export function depuisParis(jour: string, heure = "00:00"): string {
  const [y, m, d] = jour.split("-").map(Number);
  const [h, mi] = heure.split(":").map(Number);
  const voulu = Date.UTC(y, m - 1, d, h, mi);
  let t = voulu;
  for (let i = 0; i < 2; i++) { const p = partiesParis(t); const [py, pm, pd] = p.jour.split("-").map(Number); const [ph, pmi] = p.heure.split(":").map(Number); t += voulu - Date.UTC(py, pm - 1, pd, ph, pmi); }
  return new Date(t).toISOString().replace("T", " ");
}

export const aujourdhuiParis = () => partiesParis(Date.now()).jour;

/** Ajoute des jours à un AAAA-MM-JJ (calcul de calendrier pur). */
export function ajouterJours(jour: string, n: number): string {
  const [y, m, d] = jour.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Lundi de la semaine d'un AAAA-MM-JJ. */
export function lundiDe(jour: string): string {
  const [y, m, d] = jour.split("-").map(Number);
  return ajouterJours(jour, -((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7));
}

export const formatJour = (jour: string, opts: Intl.DateTimeFormatOptions) => new Date(`${jour}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC", ...opts });
