// 0.98.3 Panzer: Abstand/Ausweichen (nicht ineinander fahren), querfeldein statt nur Straße, Scheinwerfer an der Wanne, Feuerton, Funk-Vorladen, Drohnensicht ohne Dunst
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { bahnPunkt, bahnWinkel } from '../server/strassennetz.mjs';
import { gelaendeWeg, pruefer, abstandZurBahn } from '../server/gelaendeweg.mjs';
import { abstandZurHuelle } from '../server/fahren.mjs';
import { ABST } from '../server/kolonne.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { LAMPEN_FEST } from '../gemeinsam/fahrlicht.mjs';
import { funkVon, FUNKSPRUECHE } from '../gemeinsam/funk.mjs';
import { schleifeBauen, feuerPegel, FEUER_TON } from '../client/feuerton.mjs';
import { welt, freierPort, bis } from './hilfe.mjs';

const lies = d => readFileSync(new URL('../' + d, import.meta.url), 'utf8');

test('Querfeldein: der Weg führt um ein Haus herum, nie hindurch, ohne Treppen', () => {
  const kol = welt.kollision, hopt = { ohne: -1, panzer: true, baeumeFrei: true, buescheFrei: true, fahrzeug: true, tempo: 0 }, P = pruefer(welt, 't80');
  let geprueft = 0;
  for (const p of kol.polys.slice(0, 4000)) {
    if (p.tot || p.x1 - p.x0 < 12 || p.x1 - p.x0 > 40 || p.z1 - p.z0 < 8 || p.z1 - p.z0 > 40) continue;
    const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, a = { x: p.x0 - 28, z: cz }, b = { x: p.x1 + 28, z: cz };
    if (!P.frei(a.x, a.z) || !P.frei(b.x, b.z)) continue;
    let gerade = true; for (let t = 0; t <= 1; t += 0.02) if (!P.frei(a.x + (b.x - a.x) * t, a.z, 1.5)) gerade = false;
    if (gerade) continue;   // das Haus liegt nicht im Weg
    const w = gelaendeWeg(welt, 't80', a, b); if (!w) continue;
    for (let s = 0; s <= w.lang; s += 2) { const [x, z] = bahnPunkt(w, s); assert.ok(!kol.blockiert(x, z, 1.4, 0, hopt) && (welt.innen?.hausAn?.(x, z) ?? -1) < 0, `Weg frei bei s=${s.toFixed(0)} (${x.toFixed(0)}, ${z.toFixed(0)})`); }
    console.log(`   Umweg ${w.lang.toFixed(0)} m für ${Math.hypot(b.x - a.x, b.z - a.z).toFixed(0)} m Luftlinie`);
    assert.ok(w.lang < Math.hypot(b.x - a.x, b.z - a.z) * 4, 'kein Riesenumweg: ' + w.lang.toFixed(0));
    let knick = 0; for (let s = 9; s + 9 < w.lang; s += 3) { const d = Math.abs(Math.atan2(Math.sin(bahnWinkel(w, s + 3) - bahnWinkel(w, s - 3)), Math.cos(bahnWinkel(w, s + 3) - bahnWinkel(w, s - 3)))); knick = Math.max(knick, d); }
    assert.ok(knick < 1.5, 'keine scharfen Knicke: ' + knick.toFixed(2));
    if (++geprueft >= 5) break;
  }
  assert.ok(geprueft >= 2, 'Häuser gefunden, die im Weg stehen: ' + geprueft);
});

test('Querfeldein: Kettenfahrzeuge dürfen über Wiese und Zäune, Räder meiden Zäune', () => {
  const a = pruefer(welt, 't80'), b = pruefer(welt, 'kamaz');
  assert.ok(a.kette && !b.kette && a.r > 1.5);
});

test('Kolonne: stehender eigener Panzer auf der Bahn weicht an den Rand, Fahrzeuge überlappen nie', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {});
    await bis(() => an.state?.spieler?.has(an.sessionId));
    const raum = matchMaker.getLocalRoomById(an.roomId), l = raum.lauf.get(an.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, grund: 0, jeSpieler: 0, kolonne: 0, grossangriff: 0, vorruecken: false, stuetzpunkt: false });
    l.suUnsterblich = true; raum.kolonnen.feinde = () => [];
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; if (bisDa?.()) return true; } return false; };
    takt(0.5);
    const K = raum.kolonnen.starten('n', l, [350, 600], ['t80']); assert.ok(K, 'Kolonne');
    K.vorruecken = true;
    // zweiter Panzer steht auf der Bahn, 70 m voraus, der Seite N zugehörig (kein Teil der Kolonne)
    const sB = K.s + 70, [bx, bz] = bahnPunkt(K.bahn, sB), wB = bahnWinkel(K.bahn, sB);
    const g = raum.fahr.liste.find(q => q.art === 't80' && q.nr !== undefined && !q.kolonne && !q.platt && !K.glieder.includes(q)); assert.ok(g, 'freier Panzer');
    raum.fahr.postenFreigeben(g.nr, bx, bz, wB, wB); raum.kolonnen.bemannen(g, 'n', true);
    const andere = [...K.glieder, g]; let minGap = Infinity, ueber = 0;
    const pruef = () => { for (const p of andere) for (const q of andere) if (p !== q) { const d = abstandZurHuelle(q, p.x, p.z); if (d <= 0) ueber++; minGap = Math.min(minGap, d); } };
    const weg0 = Math.hypot(g.x - bx, g.z - bz), bahn0 = K.bahn;
    let schritte = 0; takt(150, () => { if (++schritte % 4 === 0) pruef(); return K.s > sB + 40 || K.phase === 'kampf'; });
    const weg = Math.hypot(g.x - bx, g.z - bz), seite = abstandZurBahn(bahn0, 0, bahn0.lang, g.x, g.z);
    console.log(`   Blocker bewegt ${weg0.toFixed(1)} → ${weg.toFixed(1)} m, Abstand zur Bahn ${seite.toFixed(1)} m, kleinste Lücke ${minGap.toFixed(1)} m, Überlappungen ${ueber}, K.s ${K.s.toFixed(0)}/${sB.toFixed(0)}`);
    assert.equal(ueber, 0, 'nie ineinander');
    assert.ok(minGap > 1, 'Mindestlücke ' + minGap.toFixed(1));
    assert.ok(K.s > sB || seite >= ABST.seite, 'Blocker am Straßenrand (≥ ' + ABST.seite + ' m): ' + seite.toFixed(1));
    assert.ok(K.s > sB - 10, 'Kolonne ist am Blocker vorbei gekommen oder wartet geordnet: ' + K.s.toFixed(0) + ' / ' + sB.toFixed(0));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

// 16.12. Gregor: „Panzer auf der Straße werden von anderen einfach durchfahren, die sollten eigentlich auf die Seite fahren“
test('Konvoi und Nachschub-Lkw: fahren nicht durch einen Panzer auf der Straße – der fährt an den Rand, alle kommen vorbei', async () => {
  const { huellenNah } = await import('../server/kolonne.mjs'), T = { l: 7, b: 3.6 };
  assert.ok(huellenNah(0, 0, 0, T, { ...T, x: 3, z: 3, w: 0.5 }) && !huellenNah(0, 0, 0, T, { ...T, x: 4, z: 0, w: 0 }) && !huellenNah(0, 0, 0, T, { ...T, x: 0, z: 7.2, w: Math.PI }));
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {}); await bis(() => an.state?.spieler?.has(an.sessionId));
    const raum = matchMaker.getLocalRoomById(an.roomId), l = raum.lauf.get(an.sessionId), KS = raum.kolonnen, fahr = raum.fahr;
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, grund: 0, jeSpieler: 0, kolonne: 0, grossangriff: 0, vorruecken: false, stuetzpunkt: false, auftraege: false }); l.suUnsterblich = true; KS.feinde = () => [];
    const A = KS.starten('n', l, [350, 600], ['t80']); assert.ok(A, 'Bahn'); const bahn = A.bahn; A.glieder[0].kolonne = null; KS.liste.length = 0; fahr.hinstellen(A.glieder[0], bahn.p[0][0] + 60, bahn.p[0][1] + 60, 0);
    const lkw = fahr.liste.filter(g => g.art === 'unimog' && !g.platt).slice(0, 2); assert.equal(lkw.length, 2);
    const K = { nr: -1, seite: 'bw', bahn, s: 20, v: 5, phase: 'auftrag', glieder: lkw, abgesessen: true, vorruecken: false };
    lkw.forEach((g, i) => { const q = KS.pose(K, i); fahr.hinstellen(g, q.x, q.z, q.w); Object.assign(g, { klasse: null, kolonne: { K, i } }); }); KS.mitfahren(K);
    const g = fahr.liste.find(q => q.art === 'leopard' && q.nr !== undefined && !q.kolonne && !q.platt), [bx, bz] = bahnPunkt(bahn, 85); assert.ok(fahr.hinstellen(g, bx, bz, bahnWinkel(bahn, 85)));
    let ueber = 0, i = 0; for (; i < 120 * 20 && K.s < 130; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; for (const q of lkw) if (huellenNah(q.x, q.z, q.w, q, g, -0.3)) ueber++; }
    console.log(`   nach ${(i / 20).toFixed(0)} s bei ${K.s.toFixed(0)} m, Panzer ${Math.hypot(g.x - bx, g.z - bz).toFixed(1)} m zur Seite, Überlappungen ${ueber}`);
    assert.equal(ueber, 0, 'nie ineinander'); assert.ok(K.s >= 130, 'vorbei: ' + K.s.toFixed(0)); assert.ok(!(K.durch > 0), 'nicht mit Gewalt');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Scheinwerfer: Militärfahrzeuge mit festen Maßen an der Wanne (nicht am Turm)', () => {
  for (const art of ['leopard', 'pzh']) { const L = LAMPEN_FEST[art]; assert.ok(L && L[1] < 1.5 && L[3] < 1.6 && L[0] > 1, art); assert.ok(FAHRZEUGE[art].kl, art); }
  assert.match(lies('client/fahrlicht.mjs'), /vz = \(t\.kv \?\? 0\) \+ t\.kl \/ 2/);
});

test('Feuergeräusch: nahtlose Schleife, Pegel nach Abstand und Größe, höchstens 3 Schleifen', () => {
  const rate = 8000, n = rate * 6, kan = [new Float32Array(n).map((_, i) => Math.sin(i / 20) * 0.2 * (1 + Math.sin(i / 3000)) + (i < rate ? 0.3 : 0))];
  const s = schleifeBauen(kan, rate);
  assert.equal(s.length, n - Math.round(FEUER_TON.ueber * rate));
  assert.ok(Math.abs(s[0] - s[s.length - 1]) < 0.08, 'Anfang und Ende gleich: ' + s[0] + ' / ' + s.at(-1));
  assert.equal(feuerPegel(FEUER_TON.weit + 1), 0); assert.ok(feuerPegel(5) > feuerPegel(30)); assert.ok(feuerPegel(10, 1) > feuerPegel(10, 0.1));
  assert.equal(FEUER_TON.max, 3);
});

test('Funk: Vorladen steht nicht hinter einem Zeilenkommentar; Sprüche ohne Aufnahme geben das Funk-Piepen', () => {
  const q = lies('client/spiel.mjs');
  assert.ok(/^\s+setTimeout\(\(\) => \{ for \(const d of FUNK_DATEIEN\) ton\.festeDatei\((spracheDatei\()?d\)?\); \}, 20000\);/m.test(q), 'Vorladen auf eigener Zeile');
  assert.ok(!/\/\/[^\n]*FUNK_DATEIEN\) ton\.festeDatei/.test(q), 'nicht im Kommentar');
  assert.match(q, /ton\.funkPiep\(\)/);
  assert.ok(funkVon('📻 Funk: „Feind weicht aus. Stellung halten. Ende.“'));
  assert.equal(funkVon('Volle Deckung! Granateinschlag!'), null, 'ohne 📻 kein Funk');
  assert.ok(FUNKSPRUECHE.length >= 12);
});

test('Drohnensicht: Nebel und Dunst aus', () => {
  assert.match(lies('client/szene.mjs'), /s\.drohneNebel = an =>/);
  assert.match(lies('client/grafikbausteine.mjs'), /smoothstep\( 1500\.0, 2500\.0, fogNear \)/);
  assert.match(lies('client/spiel.mjs'), /szene\.drohneNebel\(drohne\.aktiv\)/);
});
