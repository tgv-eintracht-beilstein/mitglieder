// Stundenberechnung für den Tätigkeitsnachweis (Übungsleiterpauschale).
// Die Einzelstunden ergeben sich aus "von"/"bis" und werden auf Viertelstunden gerundet.

export function calcStunden(von: string, bis: string): number {
  if (!von || !bis) return 0;
  const [vh, vm] = von.split(":").map(Number);
  const [bh, bm] = bis.split(":").map(Number);
  const diff = (bh * 60 + bm) - (vh * 60 + vm);
  return diff > 0 ? Math.round(diff / 15) * 0.25 : 0;
}

/**
 * Summe der geleisteten Stunden über alle Zeilen.
 * Gerechnet wird in Viertelstunden (ganzzahlig), damit keine Gleitkomma-Reste entstehen.
 * Leere oder ungültige Zeiten zählen als 0.
 */
export function summeStunden(rows: readonly { von: string; bis: string }[]): number {
  const viertel = rows.reduce((sum, r) => {
    const s = calcStunden(r.von, r.bis);
    return sum + (Number.isFinite(s) ? Math.round(s * 4) : 0);
  }, 0);
  return viertel / 4;
}

/** Deutsches Format mit Komma und zwei Nachkommastellen, z. B. 4,50. */
export function formatStunden(stunden: number): string {
  const v = Number.isFinite(stunden) ? stunden : 0;
  return v.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
