import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { berechneAuszahlung, roundToCents, zahlungsartErforderlich } from "../auszahlung";

// Alle Beträge sind erfunden.
const KM_RATE = 0.3;
const summe = (km: number[]) => km.reduce((s, k) => s + k * KM_RATE, 0);

describe("berechneAuszahlung", () => {
  it("Reisekosten: Gleitkomma-Rest bei voller Spende zählt als Auszahlbetrag 0", () => {
    const aufwandRoh = summe([36, 92, 28, 32, 50, 44]); // 84.60000000000001
    expect(aufwandRoh).not.toBe(84.6); // belegt das Gleitkomma-Rauschen
    const a = berechneAuszahlung(aufwandRoh, 84.6);
    expect(a.auszahlbetrag).toBe(0);
    expect(a.vollSpende).toBe(true);
    expect(zahlungsartErforderlich(a)).toBe(false);
  });

  it("Übungsleiter: volle Spende, glatter Betrag", () => {
    const a = berechneAuszahlung(120, 120);
    expect(a.vollSpende).toBe(true);
    expect(zahlungsartErforderlich(a)).toBe(false);
  });

  it("Teilspende: Auszahlbetrag > 0, Zahlungsart erforderlich", () => {
    const a = berechneAuszahlung(120, 20);
    expect(a.auszahlbetrag).toBe(100);
    expect(a.vollSpende).toBe(false);
    expect(zahlungsartErforderlich(a)).toBe(true);
  });

  it("keine Spende: Auszahlbetrag = Aufwand, Zahlungsart erforderlich", () => {
    const a = berechneAuszahlung(summe([10, 20]), 0);
    expect(a.auszahlbetrag).toBe(9);
    expect(a.vollSpende).toBe(false);
    expect(zahlungsartErforderlich(a)).toBe(true);
  });

  it("ein Cent Rest bleibt ein Rest", () => {
    const a = berechneAuszahlung(84.6, 84.59);
    expect(a.auszahlbetrag).toBe(0.01);
    expect(zahlungsartErforderlich(a)).toBe(true);
  });

  it("Spende über Aufwand wird gekürzt und gilt als volle Spende", () => {
    const a = berechneAuszahlung(50, 80);
    expect(a.spende).toBe(50);
    expect(a.spendeGekuerzt).toBe(true);
    expect(a.vollSpende).toBe(true);
  });

  it("Aufwand 0 und Spende 0: weder Spende noch Auszahlung", () => {
    const a = berechneAuszahlung(0, 0);
    expect(a.vollSpende).toBe(false);
    expect(a.auszahlbetrag).toBe(0);
  });

  it("Eigenschaft: Spende = auf Cent gerundeter Aufwand ergibt immer volle Spende", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 400 }), { minLength: 1, maxLength: 12 }), (km) => {
        const roh = summe(km);
        const a = berechneAuszahlung(roh, roundToCents(roh));
        return a.vollSpende && a.auszahlbetrag === 0;
      }),
    );
  });

  it("Eigenschaft: Auszahlbetrag nie negativ und nie größer als Aufwand", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 5000, noNaN: true }), fc.double({ min: 0, max: 6000, noNaN: true }), (aufwand, spende) => {
        const a = berechneAuszahlung(aufwand, spende);
        return a.auszahlbetrag >= 0 && a.auszahlbetrag <= a.aufwand;
      }),
    );
  });
});
