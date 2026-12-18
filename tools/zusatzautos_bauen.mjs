// 16.12.2026 Gregor: „insgesamt sollen 30 % mehr Autos vorhanden sein“ – sucht freie Plätze und schreibt zombi3d/gemeinsam/zusatzautos_daten.mjs (feste Liste, Server UND Client gleich).
// Plätze: leere Parkbuchten, Lücken neben geparkten Autos auf Parkplätzen, Straßenrand (halb auf dem Gehweg wie tools/autos_gehweg.mjs). Frei heißt: kein Haus, Baum, Zaun,
// Möbel, Fahrzeug, Garagentor, keine Einmündung, kein Zebrastreifen; gegenüber bleibt die Fahrbahn befahrbar, und das Fahrnetz der KI verliert keine Kante. Deterministisch.
// Aufruf: node tools/zusatzautos_bauen.mjs [Anzahl]   (nach Änderungen an Straßen, Häusern oder Autos erneut; die Zahl der übrigen Autos darf sich dabei ändern)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HIER = path.dirname(fileURLToPath(import.meta.url)), ZIEL = path.join(HIER, '../zombi3d/gemeinsam/zusatzautos_daten.mjs'), ORDNER = path.join(HIER, '../zombi3d/client/welt');
const schreiben = l => fs.writeFileSync(ZIEL, `// 16.12.2026 Zusätzliche Autos (30 % mehr) – erzeugt von tools/zusatzautos_bauen.mjs, NICHT von Hand ändern. [x, z, Richtung, Art, offen]
// offen: Türen, die offen stehen (Bits 1 vorn links, 2 vorn rechts, 4 hinten links, 8 hinten rechts, 16 Kofferraum)
export const ZUSATZAUTOS = [\n${l.map(a => '  ' + JSON.stringify([a.x, a.z, a.w, a.art, a.offen])).join(',\n')}\n];\n`);
const alt = fs.existsSync(ZIEL) ? fs.readFileSync(ZIEL, 'utf8') : null; schreiben([]);   // ohne die alten rechnen
const { ladeWelt } = await import('../zombi3d/server/welt.mjs'), { fahrNetz } = await import('../zombi3d/server/strassennetz.mjs'), { FAHRZEUGE, mitMassen } = await import('../zombi3d/gemeinsam/fahrzeuge.mjs'), { glatteLinie, istFahrbahn } = await import('../zombi3d/gemeinsam/bodenkarte.mjs'), { imPolygon } = await import('../zombi3d/gemeinsam/kollision.mjs');
const welt = ladeWelt(ORDNER), K = welt.kollision, sj = JSON.parse(fs.readFileSync(path.join(ORDNER, 'strassen.json'), 'utf8')), basis = JSON.parse(fs.readFileSync(path.join(ORDNER, 'behaelter.json'), 'utf8')).autos.length;
const ANZAHL = Number(process.argv[2] ?? Math.round(basis * 0.3)), hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const alle = mitMassen(welt.autos).map(a => ({ x: a.x, z: a.z, w: a.w, l: a.l, b: a.b, art: a.art })), neu = [];
const lokal = (a, x, z) => { const ux = Math.sin(a.w), uz = Math.cos(a.w), dx = x - a.x, dz = z - a.z; return [Math.max(0, Math.abs(dx * ux + dz * uz) - a.l / 2), Math.max(0, Math.abs(dx * uz - dz * ux) - a.b / 2)]; };
const autoAbstand = (x, z) => { let m = 99; for (const a of alle) if (Math.abs(a.x - x) < 12 && Math.abs(a.z - z) < 12) m = Math.min(m, Math.hypot(...lokal(a, x, z))); return m; };
const proben = (p, l, b) => { const aus = [], ux = Math.sin(p.w), uz = Math.cos(p.w); for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) aus.push([p.x + ux * l / 2 * i / 4 + uz * b / 2 * j / 2, p.z + uz * l / 2 * i / 4 - ux * b / 2 * j / 2]); return aus; };
const wege = sj.strassen.filter(s => s.p?.length >= 4).map(s => ({ s, p: s.t === 'rail' || s.p.length < 6 ? s.p : glatteLinie(s.p) }));
const strecke = (x, z, p) => { let m = null; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l2 = dx * dx + dz * dz || 1e-9, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * u, z - az - dz * u); if (!m || d < m.d) m = { d }; } return m?.d ?? 99; };
const FUSS = new Set(['footway', 'path', 'cycleway', 'pedestrian', 'track']);
function frei(p, art, luft, ohne = null) {
  const F = FAHRZEUGE[art], pr = proben(p, F.l + 0.3, F.b + 0.2);
  if (welt.gelaende.tg?.nah(p.x, p.z) || Math.hypot(p.x - welt.start.x, p.z - welt.start.z) < 14) return false;
  for (const [x, z] of pr) if (!welt.grenze.innen(x, z) || K.blockiert(x, z, 0.12) || K.torFrei?.imStreifen(x, z, 0.3) || autoAbstand(x, z) < luft) return false;
  for (const { s, p: q } of wege) { if (s === ohne) continue; const d = strecke(p.x, p.z, q) - (s.b ?? 2) / 2; if (d > 9) continue; if (d < (s.t === 'rail' ? 5 : FUSS.has(s.t) ? (ohne ? 3 : 1.2) : ohne ? 6 : 1.2)) return false; }
  if (ohne) { for (const z of sj.zebra ?? []) if (Math.hypot(z[0] - p.x, z[1] - p.z) < 9) return false; for (const l of sj.laternen ?? []) if (pr.some(([x, z]) => Math.hypot(l[0] - x, l[1] - z) < 0.45)) return false; }
  const hoehen = pr.map(([x, z]) => welt.gelaende.terrainAn(x, z)); return Math.max(...hoehen) - Math.min(...hoehen) < 0.9;
}
const ARTEN = ['stufenheck', 'stufenheck', 'stufenheck', 'stufenheck', 'stufenheck', 'stufenheck', 'stufenheck', 'stufenheck', 'stufenheck', 'rostlaube'];   // Türen zum Öffnen und die sparsamsten Modelle
const rund = p => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), w: +p.w.toFixed(4) });
let zaehler = { bucht: 0, platz: 0, rand: 0 };
function setze(p, wo, luft, ohne) {
  let art = ARTEN[Math.floor(hash(p.x, p.z, 1) * ARTEN.length)]; if (art === 'rostlaube' && wo === 'bucht') art = 'stufenheck';
  if (!frei(p, art, luft, ohne)) return false;
  const F = FAHRZEUGE[art], a = { ...rund(p), art, offen: 0 };
  if (art === 'stufenheck' && hash(p.x, p.z, 2) < 0.3) {   // manche stehen offen da: nur Türen, die Platz haben
    const ux = Math.sin(p.w), uz = Math.cos(p.w), platz = (vor, quer) => { const x = p.x + ux * vor + uz * quer, z = p.z + uz * vor - ux * quer; return !K.blockiert(x, z, 0.35) && autoAbstand(x, z) > 0.4; };
    const h = hash(p.x, p.z, 3), wunsch = h < 0.35 ? 1 : h < 0.5 ? 2 : h < 0.62 ? 3 : h < 0.74 ? 16 : h < 0.84 ? 17 : h < 0.92 ? 5 : 31;
    for (const [bit, vor, quer] of [[1, 0.6, 1.5], [2, 0.6, -1.5], [4, -0.5, 1.4], [8, -0.5, -1.4], [16, -2.9, 0]]) if (wunsch & bit && platz(vor, quer)) a.offen |= bit;
  }
  neu.push(a); alle.push({ ...a, l: F.l, b: F.b }); zaehler[wo]++; return true;
}
// 1. leere Parkbuchten
for (const b of welt.parkbuchten.buchten) { if (b.auto || hash(b.x, b.z, 5) > 0.75) continue; setze({ x: b.x, z: b.z, w: b.w + (hash(b.x, b.z, 4) < 0.5 ? 0 : Math.PI) }, 'bucht', 0.25, null); }
// 2. Parkplätze: neben einem geparkten Auto, gleiche Richtung
const parken = (sj.parken ?? []).map(f => { const q = []; for (let i = 0; i + 1 < f.length; i += 2) q.push([f[i], f[i + 1]]); return q; }), aufPlatz = [];
alle.forEach(a => { if (!['opel', 'limousine', 'passat', 'golf', 'octavia'].includes(a.art) || !parken.some(q => imPolygon(q, a.x, a.z))) return; for (const s of [1, -1]) for (const d of [2.6, 5.2]) aufPlatz.push({ x: a.x + Math.cos(a.w) * s * d, z: a.z - Math.sin(a.w) * s * d, w: a.w + (hash(a.x, a.z, 6 + s) < 0.3 ? Math.PI : 0), q: parken.find(q => imPolygon(q, a.x, a.z)) }); });
aufPlatz.sort((a, b) => hash(a.x, a.z, 7) - hash(b.x, b.z, 7)); for (const p of aufPlatz) { if (zaehler.platz >= ANZAHL * 0.35) break; if (proben(p, 4.8, 1.9).every(([x, z]) => imPolygon(p.q, x, z))) setze(p, 'platz', 0.45, null); }
// 3. Straßenrand, gleichmäßig über die Stadt: je Zelle (80 m) höchstens n, n wächst
const rand = []; for (const { s, p } of wege) {
  if (!['residential', 'living_street', 'unclassified', 'tertiary'].includes(s.t) || !istFahrbahn(s) || s.b < 5) continue;
  for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], L = Math.hypot(dx, dz); if (L < 0.5) continue; const ux = dx / L, uz = dz / L;
    for (let u = 0; u < L; u += 1.5) for (const seite of [1, -1]) { const geh = seite > 0 ? s.gr : s.gl; if (!(geh >= 1.2)) continue; const ab = s.b / 2 + 0.05, x = p[i] + ux * u - uz * seite * ab, z = p[i + 1] + uz * u + ux * seite * ab; rand.push({ x, z, w: Math.atan2(ux, uz) + (seite > 0 ? 0 : Math.PI) + (hash(x, z, 8) - 0.5) * 0.06, s, gx: p[i] + ux * u + uz * seite * ab, gz: p[i + 1] + uz * u - ux * seite * ab }); } }
}
rand.sort((a, b) => hash(a.x, a.z, 9) - hash(b.x, b.z, 9)); const zellen = new Map(), zk = p => Math.floor(p.x / 80) + '|' + Math.floor(p.z / 80);
for (let n = 1; n < 9 && neu.length < ANZAHL; n++) for (const p of rand) {
  if (neu.length >= ANZAHL) break; if ((zellen.get(zk(p)) ?? 0) >= n || p.weg) continue;
  if (autoAbstand(p.gx, p.gz) < 3.5) { p.weg = true; continue; }   // gegenüber parkt schon eins: Fahrbahn frei lassen
  if (setze(p, 'rand', 0.9, p.s)) zellen.set(zk(p), (zellen.get(zk(p)) ?? 0) + 1); p.weg = true;
}
// Fahrnetz der KI: keine Kante darf fehlen; schuldige Autos fliegen wieder heraus
const kanten = w => { const m = new Set(); fahrNetz(w).knoten.forEach((k, i) => { for (const j of k.nach.keys()) m.add(i + '-' + j); }); return m.size; };
const soll = kanten(welt); const pruefe = l => { K.setzeAutos([...welt.autos, ...l.map(a => ({ ...a, typ: 0 }))]); return kanten({ ...welt, autos: [...welt.autos, ...l] }); };
let liste = neu, raus = 0; if (pruefe(liste) < soll) { const gut = []; const teil = l => { if (pruefe([...gut, ...l]) === soll) { gut.push(...l); return; } if (l.length === 1) { raus++; return; } const h = l.length >> 1; teil(l.slice(0, h)); teil(l.slice(h)); }; teil(liste); liste = gut; }
schreiben(liste); const z = {}; for (const a of liste) z[a.art] = (z[a.art] ?? 0) + 1;
console.log(`${liste.length} von ${ANZAHL} Autos (bisher ${basis}), Plätze`, zaehler, 'Arten', z, 'mit offenen Türen', liste.filter(a => a.offen).length, 'wegen Fahrnetz gestrichen', raus, 'Kanten', soll);
process.exit(0);
