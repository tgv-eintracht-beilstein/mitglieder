import { describe, it, expect, vi } from "vitest";
import { buildTools, registerPortalTools, berechneAuszahlungTool, findModelContext, FORMULARE } from "../webmcp";

// Alle Daten erfunden. Es wird eine Fake-modelContext-Schnittstelle verwendet.
function fakeEnv(withApi: boolean) {
  const registered: { name: string; signal?: AbortSignal }[] = [];
  const modelContext = {
    registerTool: vi.fn(async (tool: { name: string }, options?: { signal?: AbortSignal }) => {
      registered.push({ name: tool.name, signal: options?.signal });
    }),
  };
  const doc = (withApi ? { modelContext } : {}) as unknown as Document;
  const nav = {} as Navigator;
  return { doc, nav, modelContext, registered };
}

describe("WebMCP-Registrierung", () => {
  it("ohne Browser-Unterstützung passiert nichts", () => {
    const env = fakeEnv(false);
    expect(findModelContext(env.doc, env.nav)).toBeNull();
    const cleanup = registerPortalTools(env.doc, env.nav, () => {});
    expect(() => cleanup()).not.toThrow();
  });

  it("registriert genau die drei datenfreien Werkzeuge und räumt per AbortSignal auf", () => {
    const env = fakeEnv(true);
    const cleanup = registerPortalTools(env.doc, env.nav, () => {});
    expect(env.registered.map((r) => r.name)).toEqual([
      "tgv_formulare_auflisten", "tgv_auszahlung_berechnen", "tgv_formular_oeffnen",
    ]);
    expect(env.registered[0].signal?.aborted).toBe(false);
    cleanup();
    expect(env.registered[0].signal?.aborted).toBe(true);
  });

  it("verwendet navigator.modelContext als Rückfall für ältere Chrome-Versionen", () => {
    const env = fakeEnv(false);
    const nav = { modelContext: { registerTool: vi.fn(async () => {}) } } as unknown as Navigator;
    registerPortalTools(env.doc, nav, () => {});
    expect((nav as unknown as { modelContext: { registerTool: ReturnType<typeof vi.fn> } }).modelContext.registerTool).toHaveBeenCalledTimes(3);
  });

  it("eine ablehnende registerTool-Promise stört die Seite nicht", async () => {
    const doc = { modelContext: { registerTool: vi.fn(async () => { throw new Error("schon registriert"); }) } } as unknown as Document;
    expect(() => registerPortalTools(doc, {} as Navigator, () => {})).not.toThrow();
    await Promise.resolve();
  });
});

describe("WebMCP-Werkzeuge", () => {
  const navigate = vi.fn();
  const tools = Object.fromEntries(buildTools(navigate).map((t) => [t.name, t]));

  it("Werkzeugnamen und Schemas sind gültig (ASCII, ≤ 128 Zeichen, Beschreibung gesetzt)", () => {
    for (const t of Object.values(tools)) {
      expect(t.name).toMatch(/^[A-Za-z0-9_.-]{1,128}$/);
      expect(t.description.length).toBeGreaterThan(0);
      expect((t.inputSchema as { type: string }).type).toBe("object");
    }
  });

  it("Formularliste ist statisch", async () => {
    const out = JSON.parse(await tools.tgv_formulare_auflisten.execute({}));
    expect(out).toEqual(JSON.parse(JSON.stringify(FORMULARE)));
  });

  it("Berechnung Reisekosten: volle Spende, keine Zahlungsangaben nötig", async () => {
    const out = JSON.parse(berechneAuszahlungTool({ zeilen: [36, 92, 28, 32, 50, 44].map((km) => ({ km })), spende: 84.6 }));
    expect(out.aufwandEuro).toBe(84.6);
    expect(out.auszahlbetragEuro).toBe(0);
    expect(out.zahlungsartUndBankverbindungNoetig).toBe(false);
  });

  it("Berechnung Übungsleiter: Teilspende, Zahlungsangaben nötig", async () => {
    const out = JSON.parse(berechneAuszahlungTool({ zeilen: [{ von: "18:00", bis: "20:00", satz: 20 }], spende: 10 }));
    expect(out.aufwandEuro).toBe(40);
    expect(out.auszahlbetragEuro).toBe(30);
    expect(out.zahlungsartUndBankverbindungNoetig).toBe(true);
  });

  it("ungültige Eingaben ergeben einen Fehlertext statt einer Ausnahme", () => {
    for (const bad of [{}, { zeilen: "x" }, { zeilen: [{ km: -1 }] }, { zeilen: [{ von: "abc" }] }, { zeilen: [], spende: -5 }, { zeilen: [null] }]) {
      expect(JSON.parse(berechneAuszahlungTool(bad as never)).fehler).toBeTruthy();
    }
  });

  it("Formular öffnen: nur bekannte Pfade, sonst Fehler ohne Navigation", async () => {
    navigate.mockClear();
    const ok = JSON.parse(await tools.tgv_formular_oeffnen.execute({ formular: "reisekosten" }));
    expect(ok.pfad).toBe("/reisekosten");
    expect(navigate).toHaveBeenCalledWith("/reisekosten");
    navigate.mockClear();
    const bad = JSON.parse(await tools.tgv_formular_oeffnen.execute({ formular: "https://evil.example/" }));
    expect(bad.fehler).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("keine Werkzeug-Implementierung greift auf Browser-Speicher oder Netzwerk zu", async () => {
    const src = (await import("node:fs")).readFileSync(new URL("../webmcp.ts", import.meta.url), "utf8")
      .split("\n").filter((l) => !l.trim().startsWith("*") && !l.trim().startsWith("//") && !l.trim().startsWith("/*")).join("\n");
    for (const verboten of ["localStorage", "sessionStorage", "fetch(", "XMLHttpRequest", "indexedDB", "syncLoad", "addressBook"]) {
      expect(src).not.toContain(verboten);
    }
  });
});
