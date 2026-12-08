// Soldatengesichter (BW 0.99.7, Seite N 1.0): Die Rocketbox-Soldaten beider Seiten (MIT) tragen als Abwechslung auch andere Rocketbox-Gesichter (tools/echt/bw_gesichter.mjs):
// die Bundeswehr Gesichter von Zivilisten der Stadt, die Gegner (Seite N) Gesichter von Rocketbox-Berufsfiguren und der anderen N-Soldaten – nie dieselben wie die BW.
// Je Figur eine Liste von Varianten: Variante n liegt als Kopftextur in client/modelle/bwgesichter/<figur>_<n>.webp, mit `koerper` dazu <figur>_<n>_koerper.webp (Hände im Hautton
// des Gesichts). Variante 0 ist das eigene Gesicht der Figur (GLB unverändert). avatar/datei/hals: nur für das Werkzeug (Quelle, Übergang zum Hals in der UV-Höhe).
export const GESICHTER = Object.freeze({
  bw_m5: [{ avatar: 'Male_Adult_01', koerper: true }, { avatar: 'Male_Adult_13' }, { avatar: 'Male_Adult_03', koerper: true }],
  bw_m6: [{ avatar: 'Male_Adult_12', koerper: true }, { avatar: 'Male_Adult_06', koerper: true }],
  bw_f1: [{ avatar: 'Female_Adult_04' }, { avatar: 'Female_Adult_09' }, { avatar: 'Female_Adult_02' }],
  bw_f2: [{ avatar: 'Female_Adult_01' }, { avatar: 'Female_Adult_14' }],
  // Seite N (g_s6 nutzt die Figur g_s5 = doctortex, ohne Varianten; g_s7 die Figur g_s4)
  g_s1: [{ avatar: 'Police_Male_03' }, { avatar: 'Police_Male_05' }, { avatar: 'Military_Male_03' }],
  g_s2: [{ avatar: 'Police_Male_03', datei: 'm156', koerper: true }, { avatar: 'Medical_Male_05', koerper: true }, { avatar: 'Military_Male_01', koerper: true }],
  g_s3: [{ avatar: 'Police_Male_04', koerper: true }, { avatar: 'Medical_Male_03', koerper: true }, { avatar: 'Military_Male_04', koerper: true }],
  g_s4: [{ avatar: 'Military_Male_02' }, { avatar: 'Medical_Male_05' }],
});
// Variante je Soldat: fest aus seiner Id (gleich bei jedem Spieler und nach jedem Neuladen), 0 = eigenes Gesicht
export function gesichtVariante(figur, id) {
  const n = GESICHTER[figur]?.length ?? 0; if (!n) return 0;
  let h = 2166136261; for (const z of String(id)) h = Math.imul(h ^ z.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13;
  return (h >>> 0) % (n + 1);
}
// 1.0 (Gregor): jede Variante ist auch ein eigener Held „<figur>_g<n>“ – Figur, Clips, Griffe und Stärken der Grundfigur, dazu fest das Gesicht n (regeln.mjs HELDEN_*_GESICHT)
export const GESICHT_HELDEN = Object.entries(GESICHTER).flatMap(([f, l]) => l.map((_, i) => `${f}_g${i + 1}`));
export function heldBasis(n) { const m = /^(.+)_g(\d+)$/.exec(n ?? ''); return m && GESICHTER[m[1]]?.[m[2] - 1] ? { figur: m[1], gesicht: +m[2] } : { figur: n, gesicht: 0 }; }
