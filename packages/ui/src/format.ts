const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function formatEuros(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? "" : euros.format(v);
}

/** Date PocketBase (« 2026-11-04 12:00:00.000Z ») en « 04/11/2026 ». Chaîne vide si absente. */
export function formatDateCourte(v: string | null | undefined): string {
  if (!v) return "";
  const d = new Date(v.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
}
