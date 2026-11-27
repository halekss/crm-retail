import { expect, test } from "vitest";
import { ajouterJours, depuisParis, lundiDe, versParis } from "./dates";

test("Paris <-> UTC, été et hiver", () => {
  expect(depuisParis("2026-07-10", "09:00")).toBe("2026-07-10 07:00:00.000Z");
  expect(depuisParis("2026-11-20", "09:00")).toBe("2026-11-20 08:00:00.000Z");
  expect(versParis("2026-11-20 23:30:00.000Z")).toEqual({ jour: "2026-11-21", heure: "00:30" });
  expect(lundiDe("2026-11-22")).toBe("2026-11-16");
  expect(ajouterJours("2026-12-31", 1)).toBe("2027-01-01");
});
