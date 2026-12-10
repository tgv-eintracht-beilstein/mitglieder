import { describe, it, expect, vi } from "vitest";
import path from "node:path";
import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { Document } from "@/lib/pdf";
import { AufwandsformularDoc, type AufwandsformularState } from "@/lib/pdf-forms";

// Alle Daten in diesem Test sind erfunden (Max Mustermann, Beispielstraße, Spielbetrag).

// Schriften und Logo liegen im Browser unter /fonts bzw. /tgv-logo-sm.png (public/).
// Im Node-Test werden die Schriftpfade auf public/ umgebogen und Bilder weggelassen.
vi.mock("@react-pdf/renderer", async (importOriginal) => {
  const m = await importOriginal<typeof import("@react-pdf/renderer")>();
  const publicDir = path.resolve(__dirname, "../../../public");
  const register = m.Font.register.bind(m.Font);
  m.Font.register = ((cfg: { family: string; fonts?: { src: string; fontWeight?: number }[] }) =>
    register({ ...cfg, fonts: cfg.fonts?.map((f) => ({ ...f, src: path.join(publicDir, f.src) })) } as never)) as typeof m.Font.register;
  return { ...m, Image: () => null };
});

function basis(over: Partial<AufwandsformularState>): AufwandsformularState {
  return {
    nachname: "Mustermann", vorname: "Max", strasse: "Beispielstraße 1", plzOrt: "12345 Beispielstadt",
    geburtsdatum: "2000-01-01", telefon: "0000 000000", email: "max@example.invalid",
    abteilung: "Fußball", uebungsleiterKategorie: "",
    monatVon: "2026-09", monatBis: "2026-11",
    iban: "", aufwandsspende: "",
    zahlungBar: false, zahlungUeberweisung: false,
    steuerVollHoehe: false, steuerBisZu: false, steuerBisZuBetrag: "", steuerNicht: false,
    signature: "", overrideDate: null, rows: [],
    ...over,
  };
}

// Reisekosten: 36+92+28+32+50+44 km à 0,30 € = 84,60 € (Summe in Gleitkomma: 84.60000000000001)
const kmZeilen = [36, 92, 28, 32, 50, 44].map((km, i) => ({
  id: i + 1, datum: `2026-10-${String(i + 1).padStart(2, "0")}`, von: "", bis: "", satz: "", km: String(km), beschreibung: "Testspiel",
}));
// Übungsleiter: 2 Stunden à 20 € = 40,00 €
const stundenZeilen = [{ id: 1, datum: "2026-10-05", von: "18:00", bis: "20:00", satz: "20", km: "", beschreibung: "Training" }];

const reise = { title: "Reisekostenabrechnung", showKm: true, showStunden: false, showSteuererklärung: false, showVerzicht: false };
const uebung = { title: "Übungsleiterpauschale", showKm: false, showStunden: true, showSteuererklärung: false, showVerzicht: false, showKategorie: true };

async function pdfText(state: AufwandsformularState, config: typeof reise | typeof uebung): Promise<string> {
  const buf = await renderToBuffer(
    <Document><AufwandsformularDoc state={state} config={config} dateValue="Beispielstadt, 01.12.2026" /></Document>,
  );
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  let text = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    text += content.items.map((i) => ("str" in i ? i.str : "")).join(" ") + "\n";
  }
  return text.normalize("NFC").replace(/\s+/g, " ");
}

const BAR = "Auszahlbetrag bar erhalten";
const BANK = "überweisen auf nachfolgende Bankverbindung";
const DANKE = "Vielen Dank für Ihre Spende";

const faelle = [
  { name: "Reisekostenabrechnung", config: reise, rows: kmZeilen, voll: "84.60", teil: "20.00" },
  { name: "Übungsleiterpauschale", config: uebung, rows: stundenZeilen, voll: "40.00", teil: "10.00" },
];

describe.each(faelle)("PDF $name", ({ config, rows, voll, teil }) => {
  it("volle Spende: nur Spendenhinweis, weder Bar noch Bankverbindung", async () => {
    const t = await pdfText(basis({ rows, aufwandsspende: voll }), config);
    expect(t).toContain(DANKE);
    expect(t).not.toContain(BAR);
    expect(t).not.toContain(BANK);
  });

  it("volle Spende: auch mit gesetzter Zahlungsart und IBAN aus früherem Stand keine Zahlungsangaben", async () => {
    const t = await pdfText(
      basis({ rows, aufwandsspende: voll, zahlungUeberweisung: true, iban: "DE89370400440532013000" }),
      config,
    );
    expect(t).toContain(DANKE);
    expect(t).not.toContain(BANK);
    expect(t).not.toContain("DE89 3704 0044 0532 0130 00");
  });

  it("Teilspende: Bar/Bank bleiben wie bisher", async () => {
    const t = await pdfText(basis({ rows, aufwandsspende: teil, zahlungUeberweisung: true, iban: "DE89370400440532013000" }), config);
    expect(t).not.toContain(DANKE);
    expect(t).toContain(BAR);
    expect(t).toContain(BANK);
    expect(t).toContain("DE89 3704 0044 0532 0130 00");
  });

  it("ohne Spende: Bar/Bank bleiben wie bisher", async () => {
    const t = await pdfText(basis({ rows, zahlungBar: true }), config);
    expect(t).not.toContain(DANKE);
    expect(t).toContain(BAR);
    expect(t).toContain(BANK);
  });
});

// ── Summe Stunden (Übungsleiterpauschale) ──
describe("PDF Summe Stunden", () => {
  // 1,25 + 0,5 + 2,75 = 4,5 Stunden; 1,25·20 + 0,5·20 + 2,75·15 = 76,25 €
  const viertel = [
    { id: 1, datum: "2026-10-05", von: "18:00", bis: "19:15", satz: "20", km: "", beschreibung: "Training A" },
    { id: 2, datum: "2026-10-06", von: "10:00", bis: "10:30", satz: "20", km: "", beschreibung: "Training B" },
    { id: 3, datum: "2026-10-07", von: "16:00", bis: "18:45", satz: "15", km: "", beschreibung: "Training C" },
  ];

  it("Übungsleiterpauschale: Summenzeile mit Gesamtstunden im deutschen Format", async () => {
    const t = await pdfText(basis({ rows: viertel }), uebung);
    expect(t).toMatch(/Summe Stunden 4,50/);
    expect(t).toContain("Aufwandsentschädigung");
    expect(t).toContain("76.25 €");
  });

  it("Übungsleiterpauschale: ohne Zeilen steht 0,00", async () => {
    const t = await pdfText(basis({ rows: [] }), uebung);
    expect(t).toMatch(/Summe Stunden 0,00/);
  });

  it("Reisekostenabrechnung: keine Summenzeile für Stunden", async () => {
    const t = await pdfText(basis({ rows: kmZeilen }), reise);
    expect(t).not.toContain("Summe Stunden");
  });
});
