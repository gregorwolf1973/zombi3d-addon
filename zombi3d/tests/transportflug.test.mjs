// 19.12. A400M (gemeinsam/transportflug.mjs, server/transportflug.mjs): Landebahn frei, Ablauf stetig, Server lädt Verstärkung und Nachschub aus
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { A400, LANDEBAHN, zeitplan, flugLage, palettenOrte } from '../gemeinsam/transportflug.mjs';
import { Transportflug, FLIEGERFAUST } from '../server/transportflug.mjs';
import { NACHSCHUB } from '../server/auftraege.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), WELT = path.join(hier, '..', 'client', 'welt_koenigsdorf');
const J = f => JSON.parse(fs.readFileSync(path.join(WELT, f), 'utf8'));
const L = LANDEBAHN.koenigsdorf, eben = () => 600;

test('Landebahn Königsdorf: frei von Häusern, Bäumen und allem aus verteidigung.json', () => {
  const hind = [], V = J('verteidigung.json');
  for (const p of J('haeuser_grund.json')) for (const q of p) hind.push([q[0], q[1], 2]);
  for (const t of J('baeume.json')) hind.push([t[0], t[1], 3]);
  const linie = (pts, r) => { for (let i = 0; i < pts.length; i++) { hind.push([pts[i][0], pts[i][1], r]); if (i) { const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2); for (let k = 1; k < n; k++) hind.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, r]); } } };
  const linien = (x, r) => { if (!Array.isArray(x)) { if (x && typeof x === 'object') for (const w of Object.values(x)) linien(w, r); return; } if (x.length && Array.isArray(x[0]) && typeof x[0][0] === 'number') return linie(x, r); for (const w of x) linien(w, r); };
  linien(V.panzergraben.linien, 6); linien(V.draht, 3); linien(V.stuetzpunkte, 5); linien(V.zweite_linie, 5); linien(V.erdwerke, 5);
  for (const q of [...V.drachenzaehne, ...V.igel, ...V.verhau, ...(V.tote ?? [])]) hind.push([q[0], q[1], 3]);
  for (const q of V.krater) hind.push([q[0], q[1], q[2] + 2]);
  for (const q of [...V.panzerstellungen, ...V.attrappen]) hind.push([q.x, q.z, 8]);
  const ux = Math.cos(L.winkel), uz = Math.sin(L.winkel), drin = [];
  for (const [x, z, r] of hind) { const a = (x - L.x) * ux + (z - L.z) * uz, q = -(x - L.x) * uz + (z - L.z) * ux; if (Math.abs(a) < L.lang / 2 && Math.abs(q) < L.breit / 2 + r) drin.push([x, z]); }
  assert.deepEqual(drin.slice(0, 5), [], `${drin.length} Hindernisse auf der Bahn`);
});

test('Flugablauf: stetig, am Boden auf dem Gelände, Rampe nur im Stand offen', () => {
  const Z = zeitplan(); let alt = null;
  assert.equal(flugLage(-1, L, eben), null); assert.equal(flugLage(Z.ende + 1, L, eben), null);
  for (let t = 0; t < Z.ende; t += 0.1) {
    const l = flugLage(t, L, eben);
    if (alt) assert.ok(Math.hypot(l.x - alt.x, l.y - alt.y, l.z - alt.z) < 0.1 * A400.abflugV + 1, `Sprung bei ${t.toFixed(1)} s (${alt.phase} → ${l.phase})`);
    if (['ausrollen', 'oeffnen', 'entladen', 'schliessen', 'wenden', 'startlauf'].includes(l.phase)) assert.equal(l.y, 600);
    if (l.rampe > 0) assert.equal(l.v, 0, 'Rampe offen nur im Stand');
    assert.ok(l.y >= 600 - 1e-6, 'nie unter dem Boden'); alt = l;
  }
  const halt = flugLage(Z.entladen, L, eben), ux = Math.cos(L.winkel), uz = Math.sin(L.winkel);
  assert.ok(Math.abs((halt.x - L.x) * ux + (halt.z - L.z) * uz) < L.lang / 2 - 100, 'Halteplatz auf der Bahn');
  assert.ok(Z.ende < 300, 'Besuch kürzer als 5 Minuten');
});

function raumAttrappe(rnd) {
  const gesendet = [], trupps = [], hin = [];
  const raum = {
    einst: { spielart: 'gefecht', level: 'koenigsdorf' }, clients: [], lauf: new Map(), aufgaben: { runde: 1 },
    welt: { gelaende: { terrainAn: () => 600 }, meta: J('meta.json') },
    broadcast: (art, m) => gesendet.push([art, m]),
    boden: { legeHin: (it, x, z) => hin.push([it, x, z]) },
    gegner: { front: { x: 0, z: 0, d: 0 }, spieler: () => new Map(), trupp: (...a) => { trupps.push(a); return a[1]; } },
  };
  return { raum, gesendet, trupps, hin, T: new Transportflug(raum, rnd) };
}

test('Server: kommt einmal pro Runde, lädt Verstärkung und Nachschub aus, verschwindet wieder', () => {
  const { gesendet, trupps, hin, T, raum } = raumAttrappe(() => 0.99);   // 0.99: keine Fliegerfaust
  const Z = zeitplan();
  for (let t = 0; t < A400.ankunft - 1; t += 0.5) T.schritt(0.5);
  assert.equal(T.f, null, 'vor der Ankunftszeit nicht unterwegs');
  for (let t = 0; t < 2; t += 0.5) T.schritt(0.5);
  assert.ok(T.f, 'nach A400.ankunft s im Anflug');
  for (let t = 0; t < Z.ende + 2; t += 0.25) T.schritt(0.25);
  assert.equal(T.f, null);
  assert.equal(trupps.length, 4); assert.equal(trupps.reduce((n, t) => n + t[1], 0), A400.soldaten); assert.ok(trupps.every(t => t[5] === 'bw'));
  assert.equal(hin.length, A400.paletten * NACHSCHUB.length);
  assert.ok(gesendet.some(([a, m]) => a === 'a4' && m[0] === 't' && m[2] === 'koenigsdorf'));
  assert.deepEqual(gesendet.filter(([a]) => a === 'a4').at(-1)[1], ['weg']);
  for (let t = 0; t < 600; t += 1) T.schritt(1);
  assert.equal(T.f, null, 'nur einmal pro Runde');
  raum.aufgaben.runde = 2; for (let t = 0; t < A400.ankunft + 1; t += 1) T.schritt(1);
  assert.ok(T.f, 'in der nächsten Runde wieder');
  const p = palettenOrte(flugLage(Z.entladen, LANDEBAHN.koenigsdorf, () => 600));
  assert.ok(hin.every(([, x, z]) => p.some(q => Math.hypot(q.x - x, q.z - z) < 1.5)), 'Nachschub liegt bei den Paletten');
});

test('Server: Fliegerfaust schickt Rakete und Täuschkörper, im Geretsried-Level kommt keiner', () => {
  const { gesendet, T } = raumAttrappe(() => 0.1);   // 0.1: beide Fliegerfäuste, Treffer
  assert.ok(T.starten());
  for (let t = 0; t < 40; t += 0.25) T.schritt(0.25);
  const fk = gesendet.filter(([a, m]) => a === 'a4' && m[0] === 'fk'), rk = gesendet.filter(([a]) => a === 'rk');
  assert.equal(fk.length, 1); assert.equal(rk.length, 1); assert.equal(fk[0][1][8], 1);
  const ms = fk[0][1][7]; assert.ok(ms > 0 && ms < FLIEGERFAUST.reich / FLIEGERFAUST.tempo * 1000 + 1);
  const g = raumAttrappe(() => 0.5); g.raum.einst.level = 'geretsried';
  assert.equal(g.T.starten(), false); for (let t = 0; t < A400.ankunft + 5; t += 1) g.T.schritt(1); assert.equal(g.T.f, null);
});

// 20.12. Gregor: A400M wendet im Bogen und fährt nicht durch die Kisten; Flugfeld ohne Büsche
test('Wendebogen: glatt, Rumpf und Flügel mindestens 3 m von den Kisten, bleibt auf dem Flugfeld', async () => {
  const { flugfeldRechteck } = await import('../gemeinsam/transportflug.mjs');
  const Z = zeitplan(), halt = flugLage(Z.entladen, L, eben), kisten = palettenOrte(halt), R = flugfeldRechteck(L), ux = Math.cos(L.winkel), uz = Math.sin(L.winkel);
  let alt = null, minD = 1e9, drehAlt = null;
  for (let t = Z.oeffnen; t < Z.abflug; t += 0.05) {
    const l = flugLage(t, L, eben), sx = Math.sin(l.w), sz = Math.cos(l.w), qx = Math.cos(l.w), qz = -Math.sin(l.w);
    if (alt && l.phase === 'wenden') assert.ok(Math.hypot(l.x - alt.x, l.z - alt.z) < 0.05 * 3.2, `Sprung bei ${t.toFixed(2)} s`);
    if (l.phase === 'wenden') {   // Umriss: Rumpf 4 m breit von Heck -16 bis Nase +14, Flügel 42,4 m breit zwischen -6 und +4
      const d = Math.atan2(Math.sin(l.w - (alt?.w ?? l.w)), Math.cos(l.w - (alt?.w ?? l.w))); if (drehAlt !== null) assert.ok(Math.abs(d - drehAlt) < 0.01, 'Drehung ruckt'); drehAlt = d;
      for (const k of kisten) for (const [vorn, hinten, halb] of [[14, -16, 2], [4, -6, 21.2]]) {
        const rx = k.x - l.x, rz = k.z - l.z, a = rx * sx + rz * sz, q = rx * qx + rz * qz;
        const da = Math.max(hinten - a, 0, a - vorn), dq = Math.max(Math.abs(q) - halb, 0);
        minD = Math.min(minD, Math.hypot(da, dq) - 1.6);   // Kiste ≈ 1,6 m Halbdiagonale
      }
      const p = { x: l.x - L.x, z: l.z - L.z }, a = Math.abs(p.x * ux + p.z * uz), q = Math.abs(-p.x * uz + p.z * ux);
      assert.ok(a < R.halbLang && q + 21.2 < R.halbBreit + 0.5, 'bleibt auf dem Flugfeld');
    }
    alt = l;
  }
  assert.ok(minD >= A400.kistenAbstand, `Abstand zu den Kisten ${minD.toFixed(1)} m`);
  const start = flugLage(Z.startlauf, L, eben); assert.ok(Math.hypot(start.x - halt.x, start.z - halt.z) > 2 * A400.bogenR - 0.5, 'Startlauf auf der Parallelen');
  const ende = flugLage(Z.startlauf - 0.01, L, eben); assert.ok(Math.hypot(ende.x - start.x, ende.z - start.z) < 0.2);
});

test('Flugfeld: keine Büsche auf der Fläche, nur ein paar im Rand, Gras und Außenwelt bleiben', async () => {
  const { flugfeldPflanzenWeg, flugfeldRechteck } = await import('../gemeinsam/transportflug.mjs');
  const P = J('pflanzen.json'), vorher = P.p.length, R = flugfeldRechteck(L), ux = Math.cos(L.winkel), uz = Math.sin(L.winkel);
  const mass = p => { const dx = p[0] - L.x, dz = p[1] - L.z; return [Math.abs(dx * ux + dz * uz), Math.abs(-dx * uz + dz * ux)]; };
  const drin = p => { const [a, q] = mass(p); return a < R.halbLang && q < R.halbBreit; };
  const grasVor = P.p.filter(p => drin(p) && [7, 8].includes(p[2])).length, draussen = P.p.filter(p => !drin(p)).length;
  assert.equal(flugfeldPflanzenWeg(P, 'welt_koenigsdorf/'), vorher - P.p.length); assert.ok(vorher > P.p.length);
  assert.equal(P.p.filter(p => !drin(p)).length, draussen);
  const rest = P.p.filter(p => drin(p) && ![7, 8].includes(p[2]));
  assert.ok(rest.every(p => { const [a, q] = mass(p); return a > R.halbLang - R.rand || q > R.halbBreit - R.rand; }), 'innen nichts');
  assert.ok(P.p.filter(p => drin(p) && [7, 8].includes(p[2])).length === grasVor);
  assert.ok(rest.length < 60, `${rest.length} am Rand`);
  assert.equal(flugfeldPflanzenWeg({ p: [[0, 0, 0]] }, 'welt_geretsried/'), 0);
});

// ---------- 24.12. Kertsch: kurze Landung, Panzer an Bord, Einflug der Spieler ----------
import { mass, laderaumHoehe, anMaschine, freieSeite } from '../gemeinsam/transportflug.mjs';
import { FRACHT } from '../server/transportflug.mjs';
const K = LANDEBAHN.kertsch, MK = mass(K), ZK = zeitplan(MK), eb = () => 5;

test('Kertsch: Halt auf dem Streifen in der Nähe der Basis, Start vor dem Bahnende, Lage stetig', () => {
  const h = flugLage(ZK.entladen, K, eb), ux = Math.cos(K.winkel), uz = Math.sin(K.winkel), laengs = (h.x - K.x) * ux + (h.z - K.z) * uz, quer = -(h.x - K.x) * uz + (h.z - K.z) * ux;
  assert.ok(Math.abs(laengs) < K.lang / 2 - 40 && Math.abs(quer) < K.breit / 2 - 5, `Halt ${laengs.toFixed(0)}/${quer.toFixed(0)}`);
  assert.ok(Math.hypot(h.x + 577, h.z - 136) < 140, 'nicht weiter als 140 m vom Startplatz');
  assert.ok(h.x < -480, 'nicht näher an der Front');
  const ab = flugLage(ZK.abflug + 0.05, K, eb), sAb = (ab.x - K.x) * ux + (ab.z - K.z) * uz; assert.ok(sAb < K.lang / 2 + 5, 'hebt auf der Bahn ab');
  let alt = null; for (let t = 0; t < ZK.ende; t += 0.1) { const l = flugLage(t, K, eb); if (alt) assert.ok(Math.hypot(l.x - alt.x, l.y - alt.y, l.z - alt.z) < 8, 'Sprung bei ' + t.toFixed(1)); alt = l; }
});

test('Kertsch: Laderaumboden, Rampe und Paletten', () => {
  const h = flugLage(ZK.entladen, K, eb), hoehe = (v, q = 0) => { const p = anMaschine(h, v, q); return laderaumHoehe(h, p.x, p.z); };
  assert.equal(hoehe(5), 1.45); assert.ok(hoehe(-5.4) > 0.6 && hoehe(-5.4) < 0.85); assert.equal(hoehe(-9), 0); assert.equal(hoehe(5, 4), 0);
  const P = palettenOrte(h, 3, K), s = freieSeite(h, K); for (const p of P) { const q = ((p.x - h.x) * Math.cos(h.w) - (p.z - h.z) * Math.sin(h.w)) * s; assert.ok(q > 7, 'Paletten auf der freien Seite'); }
  const w = flugLage(ZK.wenden + MK.wendenS / 2, K, eb); assert.ok(((w.x - h.x) * Math.cos(h.w) - (w.z - h.z) * Math.sin(h.w)) * s < -5, 'er wendet zur anderen Seite');
});

test('Kertsch: Einflug – Spieler an Bord, Ausstieg hinter der Rampe, Überspringen, danach weitere Flüge', () => {
  const { gesendet, T, raum } = raumAttrappe(() => 0.99); raum.einst.level = 'kertsch'; raum.welt.start = [{ x: -577, z: 136 }];
  const l = (bot = false) => ({ bot, x: 0, z: 0, ebene: 0, fz: null, queue: [], platz: 0 }); raum.lauf.set('a', l()); raum.lauf.set('b', l()); raum.lauf.set('bot', l(true));
  T.schritt(0.1); assert.ok(T.f?.einflug); assert.ok([...raum.lauf.values()].every(q => q.anBord)); assert.deepEqual(gesendet.find(([a, m]) => a === 'a4' && m[0] === 'an')[1][1], ['a', 'b', 'bot']);
  assert.ok(T.ueberspringen('b')); assert.equal(raum.lauf.get('b').anBord, false); assert.equal(raum.lauf.get('b').x, -577); T.schritt(0.1); assert.equal(raum.lauf.get('b').anBord, false, 'steigt nicht wieder ein');
  const h = flugLage(ZK.entladen, K, () => 600); for (let t = 0; t < ZK.entladen + 3; t += 0.25) T.schritt(0.25);
  for (const s of ['a', 'bot']) { const q = raum.lauf.get(s); assert.equal(q.anBord, false); assert.ok(Math.hypot(q.x - h.x, q.z - h.z) < 14); assert.ok((q.x - h.x) * Math.sin(h.w) + (q.z - h.z) * Math.cos(h.w) < A400.rampeEnde); }
  for (let t = 0; t < ZK.ende && T.f?.einflug; t += 0.5) T.schritt(0.5); assert.equal(T.f, null); assert.ok(T.warte <= K.zwischen + 1, 'die zweite Maschine kommt gleich danach');
  for (let t = 0; t < K.zwischen + 1; t += 0.5) T.schritt(0.5); assert.ok(T.f && !T.f.einflug, 'zweiter Flug bringt nur Nachschub'); assert.equal(raum.lauf.get('a').anBord, false);
});
