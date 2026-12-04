/**
 * Auszahlbetrag-Logik für Übungsleiterpauschale und Reisekostenabrechnung.
 *
 * Hintergrund: Der Aufwand wird aus Gleitkommazahlen summiert (z. B. km * 0,30 €).
 * 6 Fahrten mit 36+92+28+32+50+44 km ergeben 84.60000000000001 statt 84.6.
 * Wird dann exakt dieser Betrag gespendet ("84.60"), bleibt rechnerisch ein Rest
 * von 1.4e-14 €. Die Anzeige rundet auf "0,00 €", aber `auszahlbetrag === 0` war
 * falsch – das Formular verlangte Bar/Bank trotz voller Spende.
 * Deshalb wird hier auf ganze Cent gerundet, bevor verglichen wird.
 */

/** Auf ganze Cent runden (Gleitkomma-Rauschen wird abgefangen). */
export function roundToCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const cents = Math.round(Number((value * 100).toPrecision(12)));
  return cents / 100;
}

export interface Auszahlung {
  /** Aufwandsentschädigung, auf Cent gerundet */
  aufwand: number;
  /** Aufwandsspende, auf Cent gerundet und höchstens so hoch wie der Aufwand */
  spende: number;
  /** Auszahlbetrag, auf Cent gerundet, nie negativ */
  auszahlbetrag: number;
  /** Die Spende war höher als der Aufwand und wurde gekürzt */
  spendeGekuerzt: boolean;
  /** Voller Betrag gespendet: nichts wird ausgezahlt, keine Zahlungsart nötig */
  vollSpende: boolean;
}

export function berechneAuszahlung(aufwandRoh: number, spendeRoh: number): Auszahlung {
  const aufwand = roundToCents(aufwandRoh);
  const spendeEingabe = Math.max(0, roundToCents(spendeRoh));
  const spendeGekuerzt = spendeEingabe > aufwand;
  const spende = Math.min(spendeEingabe, aufwand);
  const auszahlbetrag = Math.max(0, roundToCents(aufwand - spende));
  return {
    aufwand,
    spende,
    auszahlbetrag,
    spendeGekuerzt,
    vollSpende: auszahlbetrag === 0 && spende > 0,
  };
}

/** Bar/Bank (Zahlungsart, IBAN) wird nur gefragt, wenn etwas ausgezahlt wird. */
export function zahlungsartErforderlich(a: Auszahlung): boolean {
  return a.auszahlbetrag > 0;
}

/** Kilometerpauschale in €/km (wie in den Formularen und PDFs). */
export const KM_SATZ = 0.3;

/** Stunden aus "HH:MM"-Zeiten, auf Viertelstunden gerundet (wie im Formular). */
export function stundenAusZeiten(von: string, bis: string): number {
  const m1 = /^(\d{1,2}):(\d{2})$/.exec(von ?? "");
  const m2 = /^(\d{1,2}):(\d{2})$/.exec(bis ?? "");
  if (!m1 || !m2) return 0;
  const diff = (Number(m2[1]) * 60 + Number(m2[2])) - (Number(m1[1]) * 60 + Number(m1[2]));
  return diff > 0 ? Math.round(diff / 15) * 0.25 : 0;
}

/** Betrag einer Zeile (ungerundet, wie in den Formularen): Stunden * Satz + km * KM_SATZ. */
export function zeilenBetrag(z: { von?: string; bis?: string; satz?: number; km?: number }): number {
  return stundenAusZeiten(z.von ?? "", z.bis ?? "") * (z.satz || 0) + (z.km || 0) * KM_SATZ;
}
