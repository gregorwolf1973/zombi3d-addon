// Ränder der Karte (0.39.0): Spielfläche mit Zäunen, Wänden und Quarantänesperren (gemeinsam/grenze.mjs), Kollision für alle (auch Panzer und Schüsse), Wegfeld der Zombies,
// Prüfung gegen die Kartendaten (Häuser, Türen, Behälter, Parkplätze, Fahrzeuge, Fahrwege, Evakuierung), Kulissendaten und Alpenpanorama.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Grenze, KANTEN } from '../gemeinsam/grenze.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { Wegfeld } from '../server/wegfeld.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { pruefeRaender } from '../../tools/raender_pruefen.mjs';

const quadrat = (kante = 'zaun') => new Grenze({ ring: [[-50, -50], [50, -50], [50, 50], [-50, 50]], kante: [kante, kante, kante, kante], kisten: [[0, 40, 3, 1, 0.5, 'lkw']], sperren: [] });

test('Grenze: draußen und an der Kante blockiert, innen frei; Dicke je Art; Kästen blockieren', () => {
  const g = quadrat('zaun');
  assert.equal(g.zu(0, 0, 0.3), false); assert.equal(g.zu(80, 0, 0.3), true); assert.equal(g.zu(0, -80, 0.3), true);
  const d = KANTEN.zaun.dicke; assert.equal(g.zu(49 - d - 0.35, 0, 0.35), false, 'knapp vor der Kante frei'); assert.equal(g.zu(50 - d - 0.34, 0, 0.35), true, 'näher als Dicke + Radius: blockiert');
  assert.equal(g.zu(50.2, 0, 0.1), true, 'schon draußen');
  assert.equal(g.zu(0, 40, 0.3), true, 'im Kasten'); assert.equal(g.zu(0, 20, 0.3), false);
  assert.equal(quadrat('hecke').zu(50 - 0.6, 0, 0.3), true, 'Hecke ist dicker (0,5 m)'); assert.equal(quadrat('zaun').zu(50 - 0.6, 0, 0.3), false);
  assert.equal(g.innen(0, 0), true); assert.equal(g.innen(60, 0), false);
});

test('Kollision: Randwand bleibt als Rückfall, die Grenze hält Figuren und alle Fahrzeugarten auf (auch beim Gleiten und Panzern)', () => {
  const k = new Kollision([], { groesse: 400, xw: -200, zn: -200 }); k.setzeGrenze(quadrat('beton'));
  assert.equal(k.blockiert(0, 0, 0.3), false); assert.equal(k.blockiert(60, 0, 0.3), true);
  let [x, z] = [40, 0]; for (let i = 0; i < 80; i++) [x, z] = k.bewege(x, z, x + 0.5, z + 0.1, 0.3, 0); assert.ok(x < 50 - KANTEN.beton.dicke, 'Spieler kommt nicht hindurch: ' + x);
  for (const hopt of [{ baeumeFrei: true, buescheFrei: true, panzer: true }, { staemmeFrei: true }]) { let [px, pz] = [40, 10]; for (let i = 0; i < 120; i++) [px, pz] = k.bewege(px, pz, px + 0.7, pz, 0.6, 0, hopt); assert.ok(px < 50, 'Panzer/Zombie kommt nicht hindurch: ' + px); }
  assert.equal(k.blockiert(0, 0, 0.3), false);
  k.setzeGrenze(null); assert.equal(k.blockiert(60, 0, 0.3), false, 'ohne Grenze gilt nur die Randwand');
});

test('Schüsse: Zaun, Wand und Sperre halten, was darunter fliegt; darüber geht es hinweg', () => {
  const g = new Grenze({ ring: [[-50, -50], [50, -50], [50, 50], [-50, 50]], kante: ['beton', 'beton', 'beton', 'beton'], kisten: [] });
  const k = new Kollision([], { groesse: 400, xw: -200, zn: -200 }); k.setzeGrenze(g);
  const gel = { hoeheAn: () => 0 };
  const flach = schiesse({ o: [0, 0.6, 0], d: [1, 0, 0], auge: [0, 0.6, 0], reichweite: 100, kollision: k, gelaende: gel });
  assert.equal(flach.art, 'wand'); assert.ok(Math.abs(flach.punkt[0] - 50) < 0.5, 'trifft die Wand bei x = 50: ' + flach.punkt);
  const hoch = schiesse({ o: [0, 1.4, 0], d: [1, 0, 0], auge: [0, 1.4, 0], reichweite: 100, kollision: k, gelaende: gel });
  assert.notEqual(hoch.art, 'wand', 'über der Betonleitwand (0,82 m) fliegt der Schuss weiter');
});

test('Wegfeld: Zellen jenseits der Grenze sind für Zombies gesperrt und im Feld nie erreichbar', () => {
  const k = new Kollision([], { groesse: 400, xw: -200, zn: -200 }); k.setzeGrenze(quadrat('bauzaun'));
  const w = new Wegfeld(k, { groesse: 400, xw: -200, zn: -200 });
  const zelle = (x, z) => w.zelle(x, z);
  assert.equal(w.gesperrt[zelle(70, 0)], 0, 'weit draußen ist nicht „nah“ und wird nicht einzeln geprüft'); assert.equal(w.gesperrt[zelle(51, 0)], 1); assert.equal(w.gesperrt[zelle(49.7, 0)], 1); assert.equal(w.gesperrt[zelle(40, 0)], 0);
  w.bauen([{ x: 40, z: 0, sid: 'a' }]);
  assert.ok(w.feld[zelle(30, 0)] > 0); let draussen = 0; for (let x = 52; x < 150; x += 3) for (let z = -100; z < 100; z += 3) if (w.feld[zelle(x, z)] >= 0) draussen++;
  assert.equal(draussen, 0, 'das Feld läuft nicht über den Zaun');
});

const g = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'grenze.json'), 'utf8')), R = rahmen(welt.meta);

test('grenze.json: im Uhrzeigersinn, alle Arten bekannt, schrumpft die Karte nur (nichts außerhalb des Quadrats), Sperren und Kästen drinnen', () => {
  const n = g.ring.length; let flaeche = 0; for (let i = 0; i < n; i++) flaeche += g.ring[i][0] * g.ring[(i + 1) % n][1] - g.ring[(i + 1) % n][0] * g.ring[i][1];
  assert.ok(flaeche / 2 > 0, 'Uhrzeigersinn auf dem Bildschirm (x Ost, z Süd): positive Fläche'); assert.ok(flaeche / 2 < R.g * R.g * 0.95, 'kleiner als das Quadrat: ' + Math.round(flaeche / 2));
  assert.ok(flaeche / 2 > R.g * R.g * 0.6, 'aber nicht viel kleiner (Spielfläche bleibt groß)');
  assert.equal(g.kante.length, n); for (const a of g.kante) assert.ok(KANTEN[a], 'Art ' + a);
  for (const [x, z] of g.ring) assert.ok(x > R.xw && x < R.xe && z > R.zn && z < R.zs, `Ringpunkt ${x}, ${z} im Quadrat`);
  const arten = new Set(g.kante); for (const a of ['zaun', 'bauzaun', 'hecke', 'gelaender', 'beton']) assert.ok(arten.has(a), 'Art kommt vor: ' + a);   // 0.48.0: keine Lärmschutzwand mehr (Zaun westlich der B 11)
  assert.ok(g.sperren.length >= 40 && g.sperren.some(s => s.art === 'strasse') && g.sperren.some(s => s.art === 'weg'), 'Sperren an Straßen und Wegen: ' + g.sperren.length);
  assert.ok(g.kisten.some(k => k[5].startsWith('wrack')) && g.kisten.some(k => k[5] === 'lkw') && g.kisten.some(k => k[5] === 'gitter') && g.kisten.some(k => k[5] === 'schild') && g.kisten.some(k => k[5] === 'mast'));
  const gr = new Grenze(g); for (const k of g.kisten) assert.ok(gr.innen(k[0], k[1]), 'Kasten drinnen: ' + k);
});

test('Ränder gegen die Kartendaten: keine Häuser abgeschnitten, Türen/Behälter/Parkplätze/Autos/Fahrbahnen/Evakuierung frei, Sperren an jeder hinausführenden Straße, Wegfeld = Kollision', async () => {
  const erg = await pruefeRaender(path.join(WELT_ORDNER, '..', '..'), { schnell: true });
  assert.deepEqual(erg.verstoesse, [], JSON.stringify(erg.verstoesse));
  assert.equal(erg.zahlen.sperren.ohneSperre, 0); assert.equal(erg.zahlen.fahrbahn.blockiert, 0); assert.ok(erg.zahlen.haeuser.drinnen > 3000 && erg.zahlen.haeuser.draussen < 500);
  assert.ok(erg.zahlen.autos.drinnen > 600 && erg.zahlen.evakOrte.amRand === 0);
});

test('Spielfläche: Spawns, Wege und Startplatz bleiben innen; Punkte außerhalb sind blockiert, mit Abstand zur Kante frei', () => {
  const k = welt.kollision, gr = welt.grenze; assert.ok(gr, 'Grenze geladen'); k.setzeGrenze(gr);
  let drin = 0, draussen = 0, falsch = 0; for (let i = 0; i < 4000; i++) { const x = R.xw + ((i * 7919) % 1500), z = R.zn + ((i * 104729) % 1500), innen = gr.innen(x, z); if (innen) drin++; else draussen++; if (!innen && !k.blockiert(x, z, 0.3)) falsch++; }
  assert.equal(falsch, 0, 'draußen ist alles blockiert'); assert.ok(drin > 2000 && draussen > 100);
  for (const s of welt.start ?? []) assert.ok(gr.innen(s.x, s.z) && !k.blockiert(s.x, s.z, 0.3), 'Startplatz innen und frei');
  // Wegfeld wie Kollision: jede Zelle jenseits der Kante ist gesperrt oder nicht erreichbar (Feld vom Startplatz aus)
  const st = (welt.start ?? [{ x: 0, z: 0 }])[0]; welt.wegfeld.bauen([{ x: st.x, z: st.z, sid: 't' }]);
  let leck = 0; for (let q = 0; q < gr.n; q++) { const s = gr.seg[q], nx = s.z1 - s.z0, nz = -(s.x1 - s.x0), l = Math.hypot(nx, nz) || 1, x = (s.x0 + s.x1) / 2 + nx / l * 3, z = (s.z0 + s.z1) / 2 + nz / l * 3, c = welt.wegfeld.zelle(x, z); if (c >= 0 && welt.wegfeld.feld[c] >= 0) leck++; }
  assert.equal(leck, 0, 'das Wegfeld reicht nirgends über die Ränder'); k.setzeGrenze(null);
});

test('Kulisse: 64 Kacheln um die Spielkarte (nicht darin), Höhen, Bodenbild, Häuser, Wald; Wasser und Alpenpanorama vorhanden', () => {
  const dir = path.join(WELT_ORDNER, 'kulisse'), k = JSON.parse(fs.readFileSync(path.join(dir, 'kulisse.json'), 'utf8'));
  assert.equal(k.groesse, 2500); assert.equal(k.kacheln.length, 64); assert.ok(k.wasser.length >= 10 && k.hoehe.h.length === k.hoehe.n * k.hoehe.n);
  let haeuser = 0, baeume = 0;
  for (const [i, j] of k.kacheln) {
    const x0 = k.xw + i * k.kachel, z0 = k.zn + k.groesse - (j + 1) * k.kachel;
    assert.ok(!(x0 >= R.xw && x0 + k.kachel <= R.xe && z0 >= R.zn && z0 + k.kachel <= R.zs), `Kachel ${i}/${j} liegt nicht in der Spielkarte`);
    const d = JSON.parse(fs.readFileSync(path.join(dir, `k_${i}_${j}.json`), 'utf8')); assert.equal(d.h.length, 21); assert.equal(d.h[0].length, 21); assert.ok(fs.statSync(path.join(dir, `k_${i}_${j}.jpg`)).size > 2000);
    assert.ok(d.baeume.length <= 900); haeuser += d.haeuser.length; baeume += d.baeume.length;
    for (const h of d.haeuser) { const cx = h.r.reduce((s, p) => s + p[0], 0) / h.r.length, cz = h.r.reduce((s, p) => s + p[1], 0) / h.r.length; assert.ok(!(cx > R.xw + 6 && cx < R.xe - 6 && cz > R.zn + 6 && cz < R.zs - 6), 'Kulissenhaus nicht in der Spielkarte'); assert.ok(h.f > h.g && h.r.length >= 3 && h.r.length <= 14); }
  }
  assert.ok(haeuser > 800 && baeume > 8000, `Häuser ${haeuser}, Bäume ${baeume}`);
  const a = JSON.parse(fs.readFileSync(path.join(dir, 'alpen.json'), 'utf8')); assert.equal(a.breite, 8192); assert.ok(a.quelle.includes('Copernicus') && fs.statSync(path.join(dir, 'alpen.png')).size > 5000);
  const png = fs.readFileSync(path.join(dir, 'alpen.png')); assert.equal(png.readUInt32BE(16), 8192); assert.equal(png.readUInt32BE(20), 256);
});

test('Öffentliches Repo: weder Wohnstraße noch Wohnadresse in den neuen Daten', () => {
  const ordner = [WELT_ORDNER]; const gesucht = []; while (ordner.length) { const o = ordner.pop(); for (const e of fs.readdirSync(o, { withFileTypes: true })) { const p = path.join(o, e.name); if (e.isDirectory()) { if (e.name !== 'innen' && e.name !== 'kacheln') ordner.push(p); } else if (/grenze|kulisse|alpen/.test(p) || p.includes(path.sep + 'kulisse' + path.sep)) gesucht.push(p); } }
  assert.ok(gesucht.length > 100);
  for (const p of gesucht) { const t = fs.readFileSync(p, p.endsWith('.json') ? 'utf8' : 'latin1'); assert.ok(!new RegExp('veil' + 'chen', 'i').test(t), p); }
});

test('Bundeswehrposten (0.63.0): keine Zelte mehr; Marder am Posten', () => {
  const gr = new Grenze(JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'grenze.json'), 'utf8')));
  assert.equal(gr.kasten.filter(k => k.art.startsWith('zelt')).length, 0);
  for (const p of gr.posten) assert.ok(gr.kasten.find(k => k.art === 'marder' && Math.hypot(k.cx - p.x, k.cz - p.z) < 45), 'Marder am Posten ' + p.name);
});
