// Verschiebbare Touch-Knöpfe: Lage je Ausrichtung (hoch/quer) in localStorage. Gespeichert wird der Versatz gegenüber der Grundlage aus dem Stylesheet
// als Anteil der Bildschirmbreite/-höhe (so passt er auch nach Größenänderung oder Drehen des Geräts). Reine Funktionen, der Speicher wird übergeben
// (window.localStorage oder ein Ersatz in Tests; null = kein Speicher, alles läuft trotzdem).
export const LAGE_SCHLUESSEL = 'zombi3d.touchlage';
export const LANG_DRUECKEN_MS = 600;   // so lange einen Knopf drücken, bis er sich verschieben lässt
export const ZITTER_PX = 10;           // bei mehr Fingerweg vorher gilt es nicht als Drücken-und-Halten

export const ausrichtung = (b, h) => (h > b ? 'hoch' : 'quer');

const sauber = o => {
  const r = {};
  if (o && typeof o === 'object') for (const [id, v] of Object.entries(o)) if (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && Math.abs(v[0]) <= 2 && Math.abs(v[1]) <= 2) r[id] = [v[0], v[1]];
  return r;
};
export function lageLaden(speicher) {
  try { const o = JSON.parse(speicher?.getItem(LAGE_SCHLUESSEL) ?? '{}'); return { hoch: sauber(o?.hoch), quer: sauber(o?.quer) }; } catch { return { hoch: {}, quer: {} }; }
}
export function lageSpeichern(speicher, lage) {
  try { speicher?.setItem(LAGE_SCHLUESSEL, JSON.stringify(lage)); return true; } catch { return false; }
}
export function lageLoeschen(speicher) { try { speicher?.removeItem(LAGE_SCHLUESSEL); } catch { /* egal */ } return { hoch: {}, quer: {} }; }

// Versatz (px) → Anteil und zurück
export const zuAnteil = (v, b, h) => [v.x / b, v.y / h];
export const zuPixel = (a, b, h) => ({ x: a[0] * b, y: a[1] * h });

// Versatz so begrenzen, dass der Knopf (Grundlage ohne Versatz) mit etwas Rand ganz im Bild bleibt
export function begrenzen(basis, v, b, h, rand = 4) {
  const lo = (min, max, x) => Math.min(max, Math.max(min, x));
  return { x: lo(rand - basis.left, b - rand - basis.right, v.x), y: lo(rand - basis.top, h - rand - basis.bottom, v.y) };
}
