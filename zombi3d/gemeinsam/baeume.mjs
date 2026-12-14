// Bäume (0.33.0, Server UND Client): welche Art an welchem Platz steht, wo ihr Stamm auf Körperhöhe liegt und wie dick er dort ist.
// Aus diesen Werten kommen der Kollisionskreis (gemeinsam/kollision.mjs) und die Ausrichtung von Modell und Fernbild (client/pflanzen.mjs):
// der Stamm steht genau über dem Platz aus client/welt/baeume.json, so wie die Kollision.
import { BAUM_PROFIL } from './baumprofil.mjs';

export const BAUM_ARTEN = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5', 'Pine_1', 'Pine_2', 'Pine_3'];
export const BAUM_QUER = 0.7;   // Baummodelle schmaler als hoch: sonst wären die Stämme zu dick
export const KOERPER_VON = 0.3, KOERPER_BIS = 1.6;   // m über dem Boden: in diesem Bereich stößt man an den Stamm
// 0.99.44 Gregor: „Die dicken Bäume etwas dünneren Stamm machen“ – die Laubbäume (CommonTree, 15 m: Stamm bis 1,4 m dick) unten auf 60 %, bis zum Kronenansatz
// (Anteil 0,18 bis 0,35 der Höhe) weich zurück auf das Modell. Gilt fürs Modell (client/pflanzen.mjs) und den Kollisionskreis (stammMasse).
export const STAMM_DUENN = { faktor: 0.6, von: 0.18, bis: 0.35, arten: 5 };
export function stammDuenn(art, f) {
  if (art >= STAMM_DUENN.arten) return 1;
  const u = Math.max(0, Math.min(1, (f - STAMM_DUENN.von) / (STAMM_DUENN.bis - STAMM_DUENN.von)));
  return STAMM_DUENN.faktor + (1 - STAMM_DUENN.faktor) * u * u * (3 - 2 * u);
}
// 0.99.44 Gregor: „Die sollen auch mal auf 1 m Höhe abbrechen, nicht immer entwurzelt werden“ – fest aus Baum und Fallrichtung (Server und Client gleich, ohne neue Nachricht):
// der Stumpf bleibt stehen (Hindernis, übersteigbar wie niedrige Bäume), der Rest fällt mit dem Fuß auf den Stumpf
export const KNICK = { hoehe: 1.0, anteil: 0.45, rMin: 0.12 };
export const baumKnickt = (k, w, r) => r >= KNICK.rMin && ortZufall(k * 1.618 + 0.5, Math.round(w * 100) * 0.0731) < KNICK.anteil;

export const ortZufall = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
// Art je Baum fest, Drehung ebenfalls aus dem Platz. 0.99.152 Gregor 11.12. (Paket L4): oberbayerischer Fichten-/Mischwald – 55 % Nadelbaum (Pine_*), 45 % Laubbaum
// (vorher 30/70). Kollision (stammMasse) und Modell rechnen damit gleich, Server und Client.
export const NADEL_ANTEIL = 0.55;
export const baumArt = (x, z) => { if (haselOrte.size && haselOrte.has(ortSchluessel(x, z))) return HASEL_ART; const r = ortZufall(x, z), l = 1 - NADEL_ANTEIL; return Math.min(7, r < l ? Math.floor(r / l * 5) : 5 + Math.floor((r - l) / NADEL_ANTEIL * 3)); };

// 12.12. Gregor: „In der Stadt müssen die meisten Bäume kleiner werden, mit einem viel dünneren Stamm, evtl. mehrere kleine Stämme, wie ein Haselstrauch.
// Dicht gewachsen und nur ca. 3–4 m hoch. Die können als Gerippe stehen bleiben, wenn sie von einer Granate getroffen werden. Panzer und auch Autos können drüberfahren.“
// Bäume bis HASEL.abstand m an einer Hausecke werden Haselsträucher (Art HASEL_ART; jeder zehnte bleibt ein großer Baum). Sie bleiben in der Baumliste
// (Index, Weltstand, Nachrichten unverändert), aber: Höhe 3–4 m, Fußgänger stoßen an (wie Büsche), Fahrzeuge, Schüsse und Blicke gehen durch.
// Explosion → kahl (nur die Ruten, HASEL_KAHL, server/zerstoerung.mjs), Fahrzeug darüber → umgedrückt und plattgewalzt (bleibt liegen, kein Stamm am Boden).
// Server und Client rufen haselMarkieren mit derselben Liste und denselben Häusern auf (server/welt.mjs, client/welt.mjs), vor allem anderen.
export const HASEL_ART = 8, HASEL_KAHL = 9;
export const HASEL = { abstand: 25, gross: 0.1, hMin: 3, hMax: 4, radius: 0.7 };
const haselOrte = new Set();
const ortSchluessel = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
export const istHaselArt = art => art === HASEL_ART || art === HASEL_KAHL;
export const istHasel = b => !!b && haselOrte.has(ortSchluessel(b[0], b[1]));
// baeume: Liste aus baeume.json (wird verändert: Höhe der Sträucher), grund: haeuser_grund.json (Umrisse [[x, z], …]). Gibt die Zahl der Sträucher zurück.
const haselHoehe = b => +(HASEL.hMin + (HASEL.hMax - HASEL.hMin) * ortZufall(b[0] + 7.7, b[1] - 2.3)).toFixed(1);
export function haselMarkieren(baeume, grund) {
  if (!baeume?.length || !grund?.length) return 0;   // Orte sammeln sich (mehrere Level, Stand-Welt): Schlüssel ist der Platz auf 10 cm
  const Z = HASEL.abstand, gitter = new Map(), zelle = (x, z) => Math.floor(x / Z) + ',' + Math.floor(z / Z);
  for (const h of grund) for (const [x, z] of h) { const k = zelle(x, z); if (!gitter.has(k)) gitter.set(k, []); gitter.get(k).push(x, z); }
  const nah = (x, z) => { const i0 = Math.floor(x / Z), j0 = Math.floor(z / Z); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = gitter.get(i + ',' + j); if (l) for (let q = 0; q < l.length; q += 2) if ((l[q] - x) ** 2 + (l[q + 1] - z) ** 2 < Z * Z) return true; } return false; };
  let n = 0;
  for (const b of baeume) {
    if (haselOrte.has(ortSchluessel(b[0], b[1]))) { b[2] = haselHoehe(b); n++; continue; }   // schon markiert (zweite Ladung derselben Welt)
    if (!nah(b[0], b[1]) || ortZufall(b[1] * 0.37 + 3.1, b[0] * 0.53) < HASEL.gross) continue;
    haselOrte.add(ortSchluessel(b[0], b[1])); b[2] = haselHoehe(b); n++;
  }
  return n;
}
export const baumDreh = (x, z) => ortZufall(z, x) * Math.PI * 2;

// Stammschnitt der Art in der Höhe f (Anteil der Baumhöhe), zwischen den Messhöhen geradlinig: [x, z, r]
export function schnittBei(art, f) {
  if (istHaselArt(art)) return [0, 0, 0.004];   // Hasel: viele dünne Ruten, kein Stamm (Schüsse gehen durch, gemeinsam/kollision.mjs baumStrahl)
  const p = BAUM_PROFIL[art];
  let i = 1; while (i < p.length - 1 && p[i][0] < f) i++;
  const a = p[i - 1], b = p[i], u = Math.max(0, Math.min(1, (f - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * u);
}
// Stamm eines Baums der Art `art` und Höhe h (m) auf Körperhöhe: mx/mz = Mitte im Modell (Anteil der Höhe, vor Drehung und Stauchung),
// r = Kollisionsradius in m: mittlere Dicke plus die halbe Neigung des Stamms auf diesem Stück
export function stammMasse(art, h) {
  if (istHaselArt(art)) return { mx: 0, mz: 0, r: HASEL.radius };   // dichter Strauch: Fußgänger kommen nicht durch (wie große Büsche)
  const s = Array.from({ length: 6 }, (_, i) => schnittBei(art, (KOERPER_VON + (KOERPER_BIS - KOERPER_VON) * i / 5) / h));
  const mitte = k => (Math.min(...s.map(q => q[k])) + Math.max(...s.map(q => q[k]))) / 2, mx = mitte(0), mz = mitte(1);
  const dick = s.reduce((a, q, i) => a + q[2] * stammDuenn(art, (KOERPER_VON + (KOERPER_BIS - KOERPER_VON) * i / 5) / h), 0) / s.length, neigung = Math.max(...s.map(q => Math.hypot(q[0] - mx, q[1] - mz)));
  return { mx, mz, r: (dick + neigung / 2) * h * BAUM_QUER };
}
// 11.12. Gregor („am Baum vorbei geschossen, in der Luft Holz getroffen“): Schüsse prüfen den sichtbaren Stamm in der Höhe der Kugel (schief, nach oben dünner),
// nicht den senkrechten Laufkreis. Weltlage wie client/pflanzen.mjs baumMatrix. baum = [x, z, Höhe, …], y = m über dem Fuß → [Mitte x, Mitte z, Radius]
export function stammSchnittWelt([x, z, h = 6], y) {
  const art = baumArt(x, z), { mx, mz } = stammMasse(art, h), f = y / h, [cx, cz, r] = schnittBei(art, f), q = h * BAUM_QUER;
  const dx = (cx - mx) * q, dz = (cz - mz) * q, w = baumDreh(x, z), s = Math.sin(w), c = Math.cos(w);
  return [x + dx * c + dz * s, z - dx * s + dz * c, r * stammDuenn(art, f) * q];
}
// Baumliste aus baeume.json ([x, z, Höhe, größter Radius?]) → [x, z, Höhe, Kollisionsradius]. Der vierte Wert der Datei deckelt einzelne Bäume,
// die sonst eine Tür, einen Behälter oder ein Fahrzeug zustellen würden (tools/hindernisse_pruefen.mjs).
export const mitStamm = baeume => baeume.map(([x, z, h, hoechstens]) => [x, z, h, +Math.min(stammMasse(baumArt(x, z), h ?? 6).r, hoechstens ?? Infinity).toFixed(3)]);
