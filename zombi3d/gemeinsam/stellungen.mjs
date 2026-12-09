// 0.99.46 Sandsackwälle der Bundeswehr-Stellungen (server/stellungen.mjs, client/stellungenklient.mjs): Maße und Kollision, auf Server und Client gleich
export const WAND = { vorn: 1.8, seite: 1.0, b: 0.38, h: 1.0, nied: 0.6 };   // nied: niedriger Abschnitt vor dem MG-Schützen (kniet dahinter)   // halbe Längen vorn/seitlich, halbe Breite, Höhe (m)
// [x, z, Gier der Längsachse, halbe Länge, Höhe (optional, sonst WAND.h)] → Hindernisse (gemeinsam/hindernisse.mjs): l/b volle Länge/Breite
export function waelleAls(waelle) { return waelle.map(([x, z, w, a, h]) => ({ x, z, w, l: 2 * a, b: 2 * WAND.b, h: h || WAND.h, sand: true })); }
// Nachricht 'stg' { w: [[x·100, z·100, Gier·100, a·100, h·100]] } → Wälle
export function waelleAus(m) { return (m?.w ?? []).map(q => q.map(v => v / 100)); }
// Stacheldrahtrollen: 'stg' { d: [[x·100, z·100, Gier·100, halbe Länge·100]] }
export function drahtAus(m) { return (m?.d ?? []).map(q => q.map(v => v / 100)); }
