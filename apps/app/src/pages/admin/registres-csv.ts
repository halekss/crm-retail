export type CelluleCsv = string | number | null | undefined;

const dateFr = (s: string) => (/^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s);

/** Texte CSV pour tableur français : `;`, BOM UTF-8, virgule décimale, dates JJ/MM/AAAA. Les nombres sont écrits sans guillemets. */
export function construireCsv(entetes: string[], lignes: CelluleCsv[][]): string {
  const cel = (v: CelluleCsv) => {
    if (typeof v === "number") return v.toFixed(2).replace(".", ",");
    const s = dateFr(v ?? "");
    const t = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // pas de formule exécutée par le tableur
    return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return "﻿" + [entetes, ...lignes].map((l) => l.map(cel).join(";")).join("\r\n");
}

export function telechargerCsv(nom: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: nom }).click();
  URL.revokeObjectURL(url);
}
