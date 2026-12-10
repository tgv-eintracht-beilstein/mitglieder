import { describe, it, expect } from "vitest";
import { calcStunden, summeStunden, formatStunden } from "@/lib/stunden";

// Alle Zeiten sind erfunden.
const z = (von: string, bis: string) => ({ von, bis });

describe("summeStunden", () => {
  it("0 Zeilen ergibt 0", () => {
    expect(summeStunden([])).toBe(0);
  });

  it("1 Zeile", () => {
    expect(summeStunden([z("18:00", "19:15")])).toBe(1.25);
  });

  it("mehrere Zeilen mit Viertelstunden: 1,25 + 0,5 + 2,75 = 4,5", () => {
    expect(summeStunden([z("18:00", "19:15"), z("10:00", "10:30"), z("16:00", "18:45")])).toBe(4.5);
  });

  it("leere und ungültige Zeiten zählen als 0", () => {
    const rows = [z("", ""), z("18:00", ""), z("", "19:00"), z("abc", "def"), z("20:00", "19:00"), z("09:00", "11:00")];
    expect(summeStunden(rows)).toBe(2);
  });

  it("rundet wie die Einzelzeile auf Viertelstunden", () => {
    expect(calcStunden("18:00", "18:20")).toBe(0.25);
    expect(summeStunden([z("18:00", "18:20"), z("18:00", "18:20"), z("18:00", "18:20")])).toBe(0.75);
  });

  it("viele Viertelstunden ohne Gleitkomma-Rest", () => {
    const rows = Array.from({ length: 12 }, () => z("18:00", "18:15"));
    expect(summeStunden(rows)).toBe(3);
  });
});

describe("formatStunden", () => {
  it("deutsches Format mit Komma und zwei Nachkommastellen", () => {
    expect(formatStunden(4.5)).toBe("4,50");
    expect(formatStunden(0)).toBe("0,00");
    expect(formatStunden(1.25)).toBe("1,25");
    expect(formatStunden(1234.5)).toBe("1.234,50");
  });
});
