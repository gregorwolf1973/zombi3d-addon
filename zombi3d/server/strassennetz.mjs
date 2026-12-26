// Fahrnetz für den Zivilverkehr (0.32.0) aus welt/strassen.json: Knoten alle ≤ 3 m auf den befahrbaren Straßenzügen, Anschlüsse an Einmündungen verbunden
// (die Züge enden selten genau aufeinander). Verbindungen, an denen ein Auto weder rechts noch mittig noch links vorbeikommt (Haus, Baum, geparktes Fahrzeug),
// entfallen. Routen mit Dijkstra; Zufahrten (service) zählen weiter und sind nie Fahrtziel. Je Welt einmal gebaut.
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';

const FAHRBAR = new Set(['residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'service']);
const SCHRITT = 3, ANSCHLUSS = 5, KREUZUNG = 2, RAND = 14;   // m
const ZUFAHRT_FAKTOR = 1.8;
const JE_WELT = new WeakMap();

// rechts neben der Mitte (Fahrtrichtung w) um q m versetzt
export const versatz = ([x, z], w, q) => [x - Math.cos(w) * q, z + Math.sin(w) * q];
export const spur = breite => Math.max(0, Math.min(1.3, breite / 4));   // rechte Fahrspur (schmale Wege: fast mittig)
const PROBE = 'sprinter';   // das größte Zivilauto
const winkelD = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// 23.12. Der Schießstand ist eine Kopie der Karte mit denselben Straßen: Er übernimmt das fertige Netz, statt es beim ersten Beitritt neu zu rechnen (1,7 s Stillstand am PC, auf HA ein Mehrfaches)
export const netzTeilen = (kopie, welt) => { JE_WELT.set(kopie, fahrNetz(welt)); };
export function fahrNetz(welt) {
  let n = JE_WELT.get(welt); if (n) return n;
  const knoten = [], R = rahmen(welt.meta);
  const dazu = (x, z, s, nr) => knoten.push({ i: knoten.length, x, z, s: nr, b: s.b ?? 4, zufahrt: s.t === 'service', nach: new Map() }) - 1;
  const verbinden = (a, b) => { if (a === b) return; const l = Math.hypot(knoten[a].x - knoten[b].x, knoten[a].z - knoten[b].z), f = knoten[a].zufahrt || knoten[b].zufahrt ? ZUFAHRT_FAKTOR : 1; knoten[a].nach.set(b, l * f); knoten[b].nach.set(a, l * f); };
  (welt.strassen ?? []).forEach((s, nr) => {
    if (!FAHRBAR.has(s.t)) return;
    let vor = null;
    for (let i = 0; i < s.p.length; i += 2) {
      const bx = s.p[i], bz = s.p[i + 1], ax = i ? s.p[i - 2] : bx, az = i ? s.p[i - 1] : bz, m = i ? Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SCHRITT)) : 1;
      for (let k = 1; k <= m; k++) {
        const x = ax + (bx - ax) * k / m, z = az + (bz - az) * k / m;
        if (x < R.xw + RAND || x > R.xe - RAND || z < R.zn + RAND || z > R.zs - RAND) { vor = null; continue; }   // am Kartenrand endet das Netz
        const neu = dazu(x, z, s, nr); if (vor !== null) verbinden(vor, neu); vor = neu;
      }
    }
  });
  const raster = Raster.vonPunkten(knoten, k => [k.x, k.z], 8);   // nur Nachbarn prüfen (die Karte darf groß sein)
  for (const a of knoten) {
    const ende = a.nach.size < 2; let best = null, bd = ende ? ANSCHLUSS : KREUZUNG;
    for (const b of raster.bereich(a.x - bd, a.z - bd, a.x + bd, a.z + bd).sort((p, q) => p.i - q.i)) { if (b.s === a.s) continue; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < bd) { bd = d; best = b; } }
    if (best) verbinden(a.i, best.i);
  }
  if (welt.kollision) for (const a of knoten) for (const j of [...a.nach.keys()]) {
    if (j < a.i) continue;
    const b = knoten[j], w = Math.atan2(b.x - a.x, b.z - a.z), q = spur(Math.min(a.b, b.b)), mitte = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    const passt = [q, 0, -q].some(v => [mitte, [b.x, b.z]].every(p => { const [x, z] = versatz(p, w, v); return fahrzeugFrei(welt.kollision, PROBE, -1, x, z, w); }));
    if (!passt) { a.nach.delete(j); b.nach.delete(a.i); }
  }
  JE_WELT.set(welt, n = { knoten });
  return n;
}

// 23.12. größtes zusammenhängendes Stück des Netzes: Straßen, die durch Sperren, Gräben oder den Kartenrand abgehängt sind, gehören nicht dazu
function hauptnetz(netz) {
  if (netz.haupt) return netz.haupt; const gesehen = new Set(); let gross = new Set();
  for (const k of netz.knoten) { if (gesehen.has(k.i)) continue; const teil = new Set([k.i]), offen = [k.i]; gesehen.add(k.i); while (offen.length) for (const j of netz.knoten[offen.pop()].nach.keys()) if (!gesehen.has(j)) { gesehen.add(j); teil.add(j); offen.push(j); } if (teil.size > gross.size) gross = teil; }
  return netz.haupt = gross;
}
// haupt: nur Knoten, zu denen man von überall fahren kann
export function naechsterKnoten(netz, x, z, haupt = false) {
  let best = null, bd = Infinity; const erlaubt = haupt ? hauptnetz(netz) : null;
  for (const k of netz.knoten) { if (erlaubt && !erlaubt.has(k.i)) continue; const d = (k.x - x) ** 2 + (k.z - z) ** 2; if (d < bd) { bd = d; best = k; } }
  return best;
}

// Zufällige Route ab Knoten `start` zu einem Ziel auf einer Straße (40–260 m Fahrstrecke, nahe `heim`). blick: Fahrtrichtung – ohne `wenden` geht es nicht rückwärts
// (Sackgasse → null; dann mit wenden fragen). Ergebnis: [[x, z] …] oder null
const ZIEL_BIS = 260;   // m Fahrstrecke: weiteste Entfernung eines Ziels
export function route(netz, start, { blick = null, heim, weit = 190, rnd = Math.random, meiden = null }) {
  const k = netz.knoten, dist = new Float64Array(k.length).fill(Infinity), vor = new Int32Array(k.length).fill(-1), offen = [[0, start.i]];
  dist[start.i] = 0;
  const raus = () => { const o = offen[0], l = offen.pop(); if (offen.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= offen.length) break; if (c + 1 < offen.length && offen[c + 1][0] < offen[c][0]) c++; if (offen[c][0] >= l[0]) break; offen[i] = offen[c]; i = c; } offen[i] = l; } return o; };
  const rein = e => { let i = offen.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (offen[p][0] <= e[0]) break; offen[i] = offen[p]; i = p; } offen[i] = e; };
  while (offen.length) {
    const [d, i] = raus(); if (d > dist[i]) continue;
    if (d > ZIEL_BIS) break;   // 26.12. weiter liegt kein Ziel: vorher jedes Mal das ganze Netz (Kertsch 8800 Knoten, hinstellen fragt bis zu 120-mal – Takte von 100 ms und mehr)
    for (const [j, l] of k[i].nach) {
      // von Start weg (die ersten Meter) nicht nach hinten
      if (blick !== null && d < 7 && Math.hypot(k[j].x - start.x, k[j].z - start.z) > 1.5 && winkelD(Math.atan2(k[j].x - start.x, k[j].z - start.z), blick) > 1.9) continue;
      if (meiden?.has(j) && j !== start.i) continue;
      if (d + l < dist[j]) { dist[j] = d + l; vor[j] = i; rein([d + l, j]); }
    }
  }
  const ziele = k.filter(q => !q.zufahrt && dist[q.i] >= 40 && dist[q.i] <= ZIEL_BIS && Math.hypot(q.x - heim.x, q.z - heim.z) <= weit);
  if (!ziele.length) return null;
  let i = ziele[Math.floor(rnd() * ziele.length)].i; const aus = [];
  while (i >= 0) { aus.push([k[i].x, k[i].z]); i = vor[i]; }
  return aus.reverse();
}

// Linienzug glätten (Ecken abschneiden, zweimal) und mit Streckenlängen versehen: { p, s, lang }
export function bahnVon(punkte) {
  let p = punkte.filter((q, i) => !i || Math.hypot(q[0] - punkte[i - 1][0], q[1] - punkte[i - 1][1]) > 0.2);
  for (let n = 0; n < 2 && p.length > 2; n++) {
    const q = [p[0]];
    for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1]; q.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]); }
    q.push(p.at(-1)); p = q;
  }
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { p, s, lang: s.at(-1) };
}
export function bahnPunkt(b, s) {
  const { p } = b; if (p.length < 2) return p[0];
  let lo = 0, hi = p.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b.s[m] <= s) lo = m; else hi = m; }
  const l = b.s[hi] - b.s[lo] || 1, f = Math.max(0, Math.min(1, (s - b.s[lo]) / l));
  return [p[lo][0] + (p[hi][0] - p[lo][0]) * f, p[lo][1] + (p[hi][1] - p[lo][1]) * f];
}
// Richtung (wie `blick`) bei s: von etwas dahinter nach etwas voraus
export function bahnWinkel(b, s) {
  const a = bahnPunkt(b, Math.max(0, Math.min(s - 1.5, b.lang - 3))), c = bahnPunkt(b, Math.min(b.lang, Math.max(s + 2.5, 3)));
  return Math.atan2(c[0] - a[0], c[1] - a[1]);
}
