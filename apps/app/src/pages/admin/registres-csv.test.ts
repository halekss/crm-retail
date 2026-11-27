import { describe, expect, it } from "vitest";
import { construireCsv } from "./registres-csv";

describe("construireCsv", () => {
  it("BOM, séparateur ;, virgule décimale, dates françaises et échappement", () => {
    const csv = construireCsv(["Date", "Client", "Montant"], [["2026-03-05 12:00:00.000Z", 'Dupont; "SARL"\nParis', 1234.5], ["2026-03-06", "=cmd", -10]]);
    expect(csv.startsWith("﻿Date;Client;Montant\r\n")).toBe(true);
    expect(csv).toContain('05/03/2026;"Dupont; ""SARL""\nParis";1234,50');
    expect(csv).toContain("06/03/2026;'=cmd;-10,00");
  });
});
