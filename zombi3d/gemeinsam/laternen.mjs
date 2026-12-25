// Straßenlaternen (P4): Standorte aus den Weltdaten (welt/strassen.json, Feld `laternen` aus der amtlichen Karte), entlang der Straßen ergänzt, und ihr
// Zustand (an, kaputt, flackert) – fest aus dem Standort, alle Spieler sehen dasselbe. Reine Rechnung ohne three.js. Gezeichnet in client/laternen.mjs.
// Die Masten sind bewusst KEIN Hindernis (Server, Bots und Fahrzeuge bleiben unverändert).
import { imPolygon } from './kollision.mjs';
import { mitMassen } from './fahrzeuge.mjs';
import { lichtCfg, wurf, gleicherTakt } from './nachtlicht.mjs';
import { Raster } from './raster.mjs';
import { rahmenVon } from './karte.mjs';
import { glatteLinie, istFahrbahn } from './bodenkarte.mjs';
import { FAHRZEUGE, PANZERKLASSE, FAHRKLASSE } from './fahrzeuge.mjs';

export const MAST_HOEHE = 4.9, ARM = 0.95;              // m: Leuchtenkopf, Ausladung zur Straße
export const ABSTAND_NEU = 28, ABSTAND_MIN = 9;         // m: Lücken ab diesem Abstand werden gefüllt; zwei Masten nie näher
const WEG = new Set(['footway', 'path', 'cycleway']);
const BELEUCHTET = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);   // hier wird ergänzt (Zufahrten bleiben dunkel)

// 0.99.28 Gregor 7.12.: „Laternen auf den Gehweg“ – Masten stehen GEHWEG_AB m hinter dem Bordstein (auf dem Gehweg; ohne Gehweg wie bisher RAND_AB hinter der Fahrbahn),
// gemessen an den gezeichneten, geglätteten Straßen; die Laternen der Karte rücken dorthin, wenn eine beleuchtete Straße höchstens FANG m entfernt ist.
export const GEHWEG_AB = 0.5, RAND_AB = 0.6, FANG = 9;
const glattMerk = new WeakMap(), gp = s => { let p = glattMerk.get(s); if (!p) glattMerk.set(s, p = s.p && s.p.length >= 6 ? glatteLinie(s.p) : s.p); return p; };
const seitenAb = (s, rechts) => { const g = rechts ? s.gr : s.gl; return s.b / 2 + (g >= 1 ? Math.min(GEHWEG_AB, g / 2) : RAND_AB); };
const abstandStrecke = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * u, z - az - dz * u); };

// Prüfung eines Standorts: null = frei, sonst Grund ('rand' | 'haus' | 'fahrbahn' | 'weg' | 'auto' | 'baum')
export function mastPruefen({ ringe, strassen, autos, baeume, halb }, x, z) {
  const R = rahmenVon(halb); if (x < R.xw + 4 || x > R.xe - 4 || z < R.zn + 4 || z > R.zs - 4) return 'rand';
  for (const s of strassen) {
    const p = gp(s), min = WEG.has(s.t) ? s.b * 0.5 : s.b / 2 + 0.25;
    for (let i = 0; i + 3 < p.length; i += 2) if (abstandStrecke(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]) < min) return WEG.has(s.t) ? 'weg' : 'fahrbahn';
  }
  for (const r of ringe) {
    if (Math.abs(r[0][0] - x) > 90 || Math.abs(r[0][1] - z) > 90) continue;
    if (imPolygon(r, x, z)) return 'haus';
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (abstandStrecke(x, z, r[j][0], r[j][1], r[i][0], r[i][1]) < 0.6) return 'haus';
  }
  if (autos.some(a => Math.hypot(a.x - x, a.z - z) < a.l / 2 + 0.7)) return 'auto';
  if (baeume.some(b => Math.abs(b[0] - x) < 1 && Math.abs(b[1] - z) < 1)) return 'baum';
  return null;
}

// Von allem nur, was bei (x, z) in die Prüfung eingehen kann (Ortsraster, 0.36.0: sonst wüchse der Aufwand mit dem Quadrat der Kartenfläche)
function umgebung({ ringe, strassen, autos, baeume, halb }) {
  const S = new Raster(16), R = Raster.vonRingen(ringe, 1, 16), A = new Raster(16), B = Raster.vonPunkten(baeume, b => b, 16);
  strassen.forEach((s, nr) => { const r = (s.b || 0) / 2 + 1; for (let i = 0; i + 3 < s.p.length; i += 2) S.setze(Math.min(s.p[i], s.p[i + 2]) - r, Math.min(s.p[i + 1], s.p[i + 3]) - r, Math.max(s.p[i], s.p[i + 2]) + r, Math.max(s.p[i + 1], s.p[i + 3]) + r, nr); });
  for (const a of autos) { const r = a.l / 2 + 1; A.setze(a.x - r, a.z - r, a.x + r, a.z + r, a); }
  return (x, z) => ({ halb, ringe: R.bei(x, z), strassen: [...new Set(S.bei(x, z))].sort((a, b) => a - b).map(nr => strassen[nr]), autos: A.bei(x, z), baeume: B.bereich(x - 1, z - 1, x + 1, z + 1) });
}

// Standorte: [{ x, z, nx, nz (zur Straße, Richtung des Auslegers), neu (ergänzt) }]
export function laternenOrte({ strassen, ringe, autos = [], baeume = [], halb }) {
  const welt = { ringe, strassen: strassen?.strassen ?? [], autos: mitMassen(autos), baeume, halb }, aus = [], bei = umgebung(welt), gesetzt = new Raster(ABSTAND_NEU);
  const nah = (x, z, r) => gesetzt.bereich(x - r, z - r, x + r, z + r).some(l => Math.hypot(l.x - x, l.z - z) < r);
  const nimm = (x, z, nx, nz, neu) => { if (nah(x, z, ABSTAND_MIN) || mastPruefen(bei(x, z), x, z)) return false; const l = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, nx, nz, neu }; aus.push(l); gesetzt.punkt(l.x, l.z, l); return true; };
  // 1. die Laternen der Karte; steht eine ungünstig, rückt sie ein Stück von der Straße weg oder längs
  for (const [x0, z0, nx0, nz0] of strassen?.laternen ?? []) {
    let x = x0, z = z0, nx = nx0, nz = nz0, best = null, bd = FANG;
    for (const s of bei(x0, z0).strassen) {   // nächste beleuchtete Straße: auf ihren Gehweg
      if (!BELEUCHTET.has(s.t) || !istFahrbahn(s)) continue; const p = gp(s);
      for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l2 = dx * dx + dz * dz; if (l2 < 1e-4) continue;
        const u = Math.max(0, Math.min(1, ((x0 - ax) * dx + (z0 - az) * dz) / l2)), fx = ax + dx * u, fz = az + dz * u, d = Math.hypot(x0 - fx, z0 - fz);
        if (d < bd) { bd = d; best = { s, fx, fz, l: Math.sqrt(l2), dx, dz, rechts: dx * (z0 - az) - dz * (x0 - ax) > 0 }; } }
    }
    if (best) { const { s, fx, fz, l, dx, dz, rechts } = best, ux = -dz / l, uz = dx / l, v = rechts ? 1 : -1, ab = seitenAb(s, rechts); x = fx + ux * v * ab; z = fz + uz * v * ab; nx = -ux * v; nz = -uz * v; }   // (ux, uz) = (−dz, dx)/l zeigt auf die Seite „rechts“ (gr) im Sinn von gemeinsam/bodenkarte.mjs
    for (const [weg, quer] of best ? [[0, 0], [0, 1.5], [0, -1.5], [0, 3], [0, -3], [0.4, 0]] : [[0, 0], [0.6, 0], [1.2, 0], [2, 0], [0, 1.5], [0, -1.5], [0.8, 3], [0.8, -3]]) if (nimm(x - nx * weg - nz * quer, z - nz * weg + nx * quer, nx, nz, false)) break;
  }
  // 2. Lücken entlang der Straßen füllen, abwechselnd links und rechts (Gehwegseite zuerst)
  for (const s of welt.strassen) {
    if (!BELEUCHTET.has(s.t)) continue;
    const p = gp(s); let weg = 6, seite = 1;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz); if (l < 0.01) continue;
      for (; weg < l; weg += 3) {
        const x = ax + dx / l * weg, z = az + dz / l * weg, ux = -dz / l, uz = dx / l;
        if (nah(x, z, ABSTAND_NEU)) continue;
        const gehweg = s.gl && !s.gr ? -1 : s.gr && !s.gl ? 1 : seite;
        for (const v of [gehweg, -gehweg]) { const ab = seitenAb(s, v > 0); if (nimm(x + ux * v * ab, z + uz * v * ab, -ux * v, -uz * v, true)) { seite = -v; break; } }
      }
      weg -= l;
    }
  }
  return aus;
}

// Zustand je Laterne zu den Einstellungen: { …ort, art: 'an' | 'aus' | 'kaputt' | 'flackert', phase, rgb, stark }
export function laternenZustand(orte, cfg) {
  const c = lichtCfg(cfg);
  const liste = orte.map(o => {
    const id = `laterne#${Math.round(o.x * 10)}/${Math.round(o.z * 10)}`, kaputt = wurf(id + '|kaputt') < c.kaputt / 100, flackert = wurf(id + '|flackern') < c.flackern / 100;
    const art = !c.laternen ? 'aus' : kaputt ? 'kaputt' : flackert ? 'flackert' : 'an', kalt = wurf(id + '|farbe') < 0.15;
    return { ...o, art, kaputt, phase: art === 'flackert' ? 0.05 + 0.9 * wurf(id + '|phase') : 0, rgb: kalt ? [0.82, 0.9, 1] : [1, 0.76, 0.46], stark: 0.85 + 0.15 * wurf(id + '|stark') };
  });
  const takt = gleicherTakt(liste.map(l => ({ x: l.x + l.nx * ARM, z: l.z + l.nz * ARM, phase: l.phase })));   // 25.12. Nachbarn mit überlappendem Schein flackern gemeinsam (Lampe und Boden)
  return liste.map((l, i) => (l.phase === takt[i].phase ? l : { ...l, phase: takt[i].phase }));
}
// 0.99.28 Gregor 7.12.: „überfährt ein Panzer eine Laterne, knickt sie um und ist zu 70 % kaputt“ – Kettenfahrzeuge und Radpanzer walzen die Masten um (Richtung: Fahrtrichtung);
// ob sie danach noch brennt, steht fest im Standort (alle Spieler sehen dasselbe). Umgeknickt liegt der Kopf MAST_HOEHE · cos(UMKNICK_REST) neben dem Fuß.
export const UMKNICK_KAPUTT = 0.7, UMKNICK_WINKEL = 1.38, UMKNICK_DAUER = 0.7;
export const walzt = art => !!PANZERKLASSE[art] || FAHRKLASSE[art] === 'panzer';
// Liegt der Mastfuß (l.x, l.z) unter der Hülle von Fahrzeug f { art, x, z, w }?
export function ueberfaehrt(f, l, rand = 0.15) {
  const F = FAHRZEUGE[f.art]; if (!F) return false;
  const s = Math.sin(f.w), c = Math.cos(f.w), dx = l.x - f.x, dz = l.z - f.z, lang = dx * s + dz * c - (F.kv ?? 0), quer = dx * c - dz * s;
  return Math.abs(lang) < (F.kl ?? F.l) / 2 + rand && Math.abs(quer) < F.b / 2 + rand;
}
export function umknicken(z, w) {
  const id = `laterne#${Math.round(z.x * 10)}/${Math.round(z.z * 10)}`, kaputt = z.kaputt || wurf(id + '|umgeknickt') < UMKNICK_KAPUTT;
  return { ...z, um: w, kaputt, art: z.art === 'aus' ? 'aus' : kaputt ? 'kaputt' : z.art };
}
// Lichtquellen für die Lichtkarte (unter dem Leuchtenkopf)
export const laternenQuellen = zustaende => zustaende.filter(l => l.art === 'an' || l.art === 'flackert').map(l => ({ art: 'laterne', x: l.um === undefined ? l.x + l.nx * ARM : l.x + Math.sin(l.um) * MAST_HOEHE * 0.95, z: l.um === undefined ? l.z + l.nz * ARM : l.z + Math.cos(l.um) * MAST_HOEHE * 0.95, rgb: l.rgb, stark: l.stark * (l.um === undefined ? 1 : 0.45), phase: l.phase }));   // umgeknickt: liegt am Boden, schwächerer Schein
