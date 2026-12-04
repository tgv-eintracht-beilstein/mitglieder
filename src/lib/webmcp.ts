/**
 * WebMCP-Anbindung (clientseitig, ohne Server).
 *
 * WebMCP (https://webmachinelearning.github.io/webmcp/) ist ein Entwurf der
 * Web Machine Learning Community Group (kein W3C-Standard). Eine Seite
 * registriert per `document.modelContext.registerTool()` JavaScript-Werkzeuge,
 * die Browser-Agenten (z. B. in Chrome/Edge, Origin Trial) aufrufen können.
 *
 * Datenschutz-Grundsatz für dieses Portal:
 *  - Die Werkzeuge LESEN KEINE Formular- oder Mitgliederdaten (kein localStorage,
 *    kein Adressbuch, keine Unterschrift, kein Profil, kein Netzwerkaufruf).
 *  - Sie liefern nur feste Seiteninfos, rechnen mit den vom Agenten übergebenen
 *    Zahlen oder öffnen eine Formularseite.
 *  - Es gibt bewusst kein Werkzeug, das Formularfelder befüllt oder ausliest.
 *  - Ohne Browser-Unterstützung passiert nichts (Feature-Erkennung, kein Polyfill).
 */
import { berechneAuszahlung, zahlungsartErforderlich, zeilenBetrag, KM_SATZ } from "@/lib/auszahlung";

export const FORMULARE = [
  { id: "reisekosten", titel: "Reisekostenabrechnung", pfad: "/reisekosten", hinweis: "Fahrten mit km-Pauschale (0,30 € je km), optional Aufwandsspende." },
  { id: "uebungsleiterpauschale", titel: "Übungsleiterpauschale", pfad: "/uebungsleiterpauschale", hinweis: "Stundenabrechnung (Viertelstunden), optional Aufwandsspende." },
  { id: "ehrenamtspauschale", titel: "Ehrenamtspauschale", pfad: "/ehrenamtspauschale", hinweis: "Pauschale mit optionalem Verzicht als Spende." },
  { id: "ehrenkodex", titel: "Ehrenkodex", pfad: "/ehrenkodex", hinweis: "Ehrenkodex zum Unterschreiben." },
  { id: "selbstverpflichtungserklaerung", titel: "Selbstverpflichtungserklärung", pfad: "/selbstverpflichtungserklaerung", hinweis: "Selbstverpflichtungserklärung zum Unterschreiben." },
] as const;

type ToolInput = Record<string, unknown>;

export interface WebMcpTool {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations?: { readOnlyHint?: boolean; consequentialHint?: boolean };
  execute: (input: ToolInput) => Promise<string>;
}

const MAX_ZEILEN = 200;

function zahl(v: unknown, min: number, max: number): number | null {
  if (v === undefined || v === null) return 0;
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) return null;
  return v;
}

export function berechneAuszahlungTool(input: ToolInput): string {
  const zeilen = input.zeilen;
  if (!Array.isArray(zeilen) || zeilen.length > MAX_ZEILEN) {
    return JSON.stringify({ fehler: `zeilen muss eine Liste mit höchstens ${MAX_ZEILEN} Einträgen sein.` });
  }
  let summe = 0;
  for (const z of zeilen) {
    if (typeof z !== "object" || z === null) return JSON.stringify({ fehler: "Jede Zeile muss ein Objekt sein." });
    const r = z as Record<string, unknown>;
    const km = zahl(r.km, 0, 10000);
    const satz = zahl(r.satz, 0, 500);
    const zeit = (x: unknown) => (x === undefined ? "" : typeof x === "string" && /^\d{1,2}:\d{2}$/.test(x) ? x : null);
    const von = zeit(r.von);
    const bis = zeit(r.bis);
    if (km === null || satz === null || von === null || bis === null) {
      return JSON.stringify({ fehler: "Ungültige Zeile: km und satz brauchen Zahlen ≥ 0, von/bis das Format HH:MM." });
    }
    summe += zeilenBetrag({ km, satz, von, bis });
  }
  const spende = zahl(input.spende, 0, 1_000_000);
  if (spende === null) return JSON.stringify({ fehler: "spende muss eine Zahl ≥ 0 sein." });
  const a = berechneAuszahlung(summe, spende);
  return JSON.stringify({
    aufwandEuro: a.aufwand,
    spendeEuro: a.spende,
    auszahlbetragEuro: a.auszahlbetrag,
    spendeGekuerzt: a.spendeGekuerzt,
    zahlungsartUndBankverbindungNoetig: zahlungsartErforderlich(a),
    hinweis: a.vollSpende
      ? "Voller Betrag gespendet: Das Formular zeigt nur den Spendenhinweis, keine Bar-/Bankangaben."
      : a.auszahlbetrag > 0
        ? "Es bleibt ein Auszahlbetrag: Zahlungsart (bar oder Überweisung) ist anzugeben."
        : "Weder Auszahlbetrag noch Spende: Das Formular ist so nicht vollständig.",
  });
}

export function buildTools(navigate: (pfad: string) => void): WebMcpTool[] {
  return [
    {
      name: "tgv_formulare_auflisten",
      title: "Formulare auflisten",
      description: "Listet die Formulare im TGV-Mitgliederportal (Reisekosten, Übungsleiterpauschale usw.) mit Pfad und Kurzbeschreibung. Liest keine Nutzerdaten.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => JSON.stringify(FORMULARE),
    },
    {
      name: "tgv_auszahlung_berechnen",
      title: "Auszahlbetrag berechnen",
      description:
        `Rechnet mit den übergebenen Zahlen aus, wie hoch der Auszahlbetrag einer Reisekosten- oder Übungsleiterabrechnung nach Aufwandsspende ist und ob Zahlungsart/Bankverbindung nötig sind. ` +
        `Reisekosten: ${KM_SATZ.toFixed(2).replace(".", ",")} € je km. Übungsleiter: Stunden aus von/bis (Viertelstunden) mal Satz. ` +
        "Speichert nichts und liest keine Formulardaten.",
      inputSchema: {
        type: "object",
        properties: {
          zeilen: {
            type: "array",
            maxItems: MAX_ZEILEN,
            description: "Eine Zeile je Fahrt bzw. Einsatz.",
            items: {
              type: "object",
              properties: {
                km: { type: "number", minimum: 0, description: "Gefahrene Kilometer (Reisekosten)." },
                von: { type: "string", pattern: "^\\d{1,2}:\\d{2}$", description: "Beginn HH:MM (Übungsleiter)." },
                bis: { type: "string", pattern: "^\\d{1,2}:\\d{2}$", description: "Ende HH:MM (Übungsleiter)." },
                satz: { type: "number", minimum: 0, description: "Stundensatz in € (Übungsleiter)." },
              },
            },
          },
          spende: { type: "number", minimum: 0, description: "Aufwandsspende in € (optional, Standard 0)." },
        },
        required: ["zeilen"],
      },
      annotations: { readOnlyHint: true },
      execute: async (input) => berechneAuszahlungTool(input),
    },
    {
      name: "tgv_formular_oeffnen",
      title: "Formular öffnen",
      description: "Öffnet eine Formularseite des Portals. Füllt nichts aus; die Person trägt ihre Angaben selbst ein.",
      inputSchema: {
        type: "object",
        properties: { formular: { type: "string", enum: FORMULARE.map((f) => f.id), description: "Kennung des Formulars." } },
        required: ["formular"],
      },
      annotations: { readOnlyHint: false, consequentialHint: false },
      execute: async (input) => {
        const f = FORMULARE.find((x) => x.id === input.formular);
        if (!f) return JSON.stringify({ fehler: "Unbekanntes Formular.", erlaubt: FORMULARE.map((x) => x.id) });
        navigate(f.pfad);
        return JSON.stringify({ geoeffnet: f.titel, pfad: f.pfad });
      },
    },
  ];
}

interface ModelContextLike {
  registerTool: (tool: WebMcpTool, options?: { signal?: AbortSignal }) => unknown;
}

/** document.modelContext (Chrome ≥ 152); navigator.modelContext nur für ältere Chrome-Versionen. */
export function findModelContext(doc: Document, nav: Navigator): ModelContextLike | null {
  const d = (doc as unknown as { modelContext?: ModelContextLike }).modelContext;
  const n = (nav as unknown as { modelContext?: ModelContextLike }).modelContext;
  const mc = d ?? n;
  return mc && typeof mc.registerTool === "function" ? mc : null;
}

/** Registriert die Werkzeuge, falls der Browser WebMCP kann. Rückgabe: Aufräumfunktion. */
export function registerPortalTools(
  doc: Document,
  nav: Navigator,
  navigate: (pfad: string) => void,
): () => void {
  const mc = findModelContext(doc, nav);
  if (!mc) return () => {};
  const controller = new AbortController();
  for (const tool of buildTools(navigate)) {
    try {
      Promise.resolve(mc.registerTool(tool, { signal: controller.signal })).catch(() => {});
    } catch {
      // Experimentelle API: Fehler dürfen die Seite nie beeinträchtigen.
    }
  }
  return () => controller.abort();
}
