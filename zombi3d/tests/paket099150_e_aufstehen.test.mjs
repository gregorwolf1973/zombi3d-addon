// 0.99.150 Paket E (Gregor 11.12.: „Hüfte gleitet beim Aufstehen ~0,5 m“): Der Aufsteh-Clip bezieht die Hüfte auf den Standort am Ende (Füße bleiben am Platz), der Server
// rückt Soldaten beim Aufstehen um aufstehRueck zurück (server/gegner_ki.mjs aufstehenRuecken), client/lagewechsel.mjs zählt für Figuren ohne Zurückrücken den Gleitanteil g dazu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { aufstehenRuecken, hinlegenVor } from '../server/gegner_ki.mjs';
import { hinlegVor, HINLEG_VERSATZ, aufstehRueck, AUFSTEH_VERSATZ, HUEFT_ANTEIL, AUFSTEHEN_S, HINLEGEN_S, LAGE_GLEIT, SPIELER_HUEFTE, SPIELER_LAGE_S, SPIELER_LAGE_TEMPO } from '../gemeinsam/lagezeiten.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { zombieHoehe } from '../gemeinsam/regeln.mjs';

const D = JSON.parse(fs.readFileSync(new URL('../client/daten/bewegung_lage.json', import.meta.url))), A = D.clips.aufstehen;

test('Daten: Aufstehen endet am Standort, beginnt AUFSTEH_VERSATZ Hüfthöhen davor; Gleitanteil g ergibt den alten Weg (Anfang und Ende 0)', () => {
  assert.equal(A.wurzel, 'ende'); assert.equal(A.g.length, A.bilder * 2);
  const n = A.bilder, h = i => [A.h[i * 3] / 1e4, A.h[i * 3 + 2] / 1e4], g = i => [A.g[i * 2] / 1e4, A.g[i * 2 + 1] / 1e4];
  assert.deepEqual(h(n - 1), [0, 0]); assert.ok(Math.abs(h(0)[1] - AUFSTEH_VERSATZ) < 0.01, 'vorn: ' + h(0)[1]); assert.ok(Math.abs(h(0)[0]) < 0.15, 'seitlich wenig');
  for (const i of [0, n - 1]) { const s = [h(i)[0] + g(i)[0], h(i)[1] + g(i)[1]]; assert.ok(Math.hypot(...s) < 1e-3, 'alter Weg beginnt/endet bei 0: ' + s); }
  // 0.99.150 (Spielfiguren): Hinlegen ebenso mit fester Wurzel (Standort am Anfang); LAGE_GLEIT = g(Anfang) − g(Ende) je Clip
  for (const [k, c] of Object.entries(D.clips)) { const m = c.bilder - 1; assert.ok(c.g, k); assert.deepEqual([(c.g[0] - c.g[m * 2]) / 1e4, (c.g[1] - c.g[m * 2 + 1]) / 1e4], [...LAGE_GLEIT[k === 'aufstehen' ? 'auf' : 'ab']], k); }
  assert.deepEqual([D.clips.hinlegen.h[0], D.clips.hinlegen.h[2]], [0, 0], 'Hinlegen beginnt am Standort');
});
test('Server: Soldat rückt beim Aufstehen entgegen der Blickrichtung zurück, nicht durch Wände', () => {
  const k = new Kollision([[[-5, -3.2], [5, -3.2], [5, -10], [-5, -10]]], 250, []), z = { id: 3, typ: 0, x: 0, z: 0, blick: 0, ebene: 0 };
  const r = aufstehRueck(zombieHoehe(3, 0)); assert.ok(r > 0.4 && r < 0.6, 'etwa 0,5 m: ' + r);
  aufstehenRuecken(z, { kollision: k }); assert.ok(Math.abs(z.z + r) < 1e-6 && Math.abs(z.x) < 1e-6, 'zurück: ' + z.z);
  const w = { id: 3, typ: 0, x: 0, z: -2.6, blick: 0, ebene: 0 }; aufstehenRuecken(w, { kollision: k }); assert.ok(w.z > -3.2 + 0.3, 'vor der Wand: ' + w.z);
  assert.ok(HUEFT_ANTEIL > 0.48 && HUEFT_ANTEIL < 0.52, "gemessen g_s1 0,493, bw_m5 0,505");
});

// ---- Client (client/lagewechsel.mjs) auf dem Mixamo-Testskelett wie in tests/paket097_aufstehen.test.mjs: Weg der Zehen und Sprünge der Hüfte beim Aufstehen ----
const threeUrl = new URL('../client/lib/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(threeUrl)}, shortCircuit: true } : n(s, c); }`));
const THREE = await import('three');
const LW = await import('../client/lagewechsel.mjs');
LW.lageBewegungSetzen(D);
function skelett() {
  const szene = new THREE.Group(), b = (name, el, x, y, z) => { const o = new THREE.Bone(); o.name = name; o.position.set(x, y, z); el.add(o); return o; };
  const hips = b('Hips', szene, 0, 0.98, 0), sp = b('Spine', hips, 0, 0.1, 0), sp1 = b('Spine1', sp, 0, 0.12, 0), sp2 = b('Spine2', sp1, 0, 0.12, 0);
  b('Head', b('Neck', sp2, 0, 0.15, 0), 0, 0.1, 0);
  for (const [S, v] of [['Left', 1], ['Right', -1]]) {
    b(S + 'HandMiddle1', b(S + 'Hand', b(S + 'ForeArm', b(S + 'Arm', b(S + 'Shoulder', sp2, 0.05 * v, 0.1, 0), 0.12 * v, 0, 0), 0.28 * v, 0, 0), 0.25 * v, 0, 0), 0.08 * v, 0, 0);
    b(S + 'ToeBase', b(S + 'Foot', b(S + 'Leg', b(S + 'UpLeg', hips, 0.1 * v, -0.05, 0), 0, -0.43, 0), 0, -0.42, 0), 0, -0.07, 0.13);
  }
  szene.updateMatrixWorld(true); return szene;
}
// liegt bei (0, 0) mit Blick w und steht auf; rueck > 0: der Server rückt den Standort mit Beginn des Aufstehens um rueck zurück (wie aufstehenRuecken)
function aufstehen(rueck, w = 0.7) {
  const szene = skelett(), koerper = skelett(), gruppe = new THREE.Group(); gruppe.add(koerper);
  const kn = {}; koerper.traverse(o => { if (o.isBone) kn[o.name] = o; });
  const ruhe = Object.fromEntries(Object.entries(kn).map(([n, o]) => [n, { q: o.quaternion.clone(), p: o.position.clone() }]));
  const fig = { mixer: {}, daten: { szene }, koerper, gruppe }, lw = { k: 0, l: 0 }, dt = 1 / 60, spur = [];
  if (rueck) fig.aufstehRueck = rueck;
  LW.lageWechsel(fig, lw, 2, dt);
  for (const [soll, s] of [[2, 0.3], [0, AUFSTEHEN_S + 0.4]]) for (let t = 0; t < s - 1e-9; t += dt) {
    for (const [n, r] of Object.entries(ruhe)) { kn[n].quaternion.copy(r.q); kn[n].position.copy(r.p); }
    LW.lageWechsel(fig, lw, soll, dt);
    const ort = soll === 0 && rueck ? [-Math.sin(w) * rueck, -Math.cos(w) * rueck] : [0, 0];
    gruppe.position.set(ort[0], 0, ort[1]); gruppe.rotation.set(0, w, 0);   // wie gegnerklient: Gruppe am (zurückgerückten) Standort
    LW.lageWechselAnwenden(fig, ort[0], 0, ort[1], w, lw.l); gruppe.updateMatrixWorld(true);
    const p = n => kn[n].getWorldPosition(new THREE.Vector3());
    spur.push({ art: fig.lwx?.art, t: fig.lwx?.t ?? 0, hips: p('Hips'), hipLokal: kn.Hips.position.clone(), ziel: LW.lageBewegungFuer(szene) });
  }
  return spur;
}
const waag = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Weg der Hüfte gegenüber dem Clip (Bewegungsaufnahme mit fester Wurzel = Füße am Platz) im voll eingeblendeten Teil: das ist das Gleiten
test('Client: mit Zurückrücken folgt die Hüfte der Aufnahme (kein Gleiten) und springt nicht; ohne gleitet sie wie bisher', () => {
  const r = AUFSTEH_VERSATZ * 0.98;   // Testskelett: Hüfthöhe 0,98 m
  for (const [rueck, name] of [[r, 'mit'], [0, 'ohne']]) {
    const s = aufstehen(rueck), c = s[0].ziel.clips.aufstehen;
    const voll = s.filter(q => q.art === 'auf' && q.t >= 0.25 && q.t <= AUFSTEHEN_S - 0.45);
    const gleit = Math.max(...voll.map(q => { const f = Math.min(c.n - 1, q.t * c.fps), i = Math.floor(f), a = f - i, j = Math.min(c.n - 1, i + 1);
      return Math.hypot(q.hipLokal.x - (c.p[i * 3] * (1 - a) + c.p[j * 3] * a), q.hipLokal.z - (c.p[i * 3 + 2] * (1 - a) + c.p[j * 3 + 2] * a)); }));
    const sprung = Math.max(...s.slice(1).map((q, i) => q.hips.distanceTo(s[i].hips))), ende = waag(s.at(-1).hips, { x: 0, z: 0 });
    console.log(name, 'Hüfte gleitet gegenüber der Aufnahme bis', gleit.toFixed(3), 'm, größter Hüftsprung je Bild', sprung.toFixed(3), 'm, Hüfte am Ende', ende.toFixed(2), 'm vom Liegeort');
    if (rueck) { assert.ok(gleit < 0.03, 'kein Gleiten: ' + gleit); assert.ok(sprung < 0.06, 'Hüftsprung ' + sprung); assert.ok(Math.abs(ende - r) < 0.05, 'steht hinter dem Liegeort: ' + ende); }
    else { assert.ok(gleit > 0.3, 'ohne Zurückrücken gleitet es wie bisher: ' + gleit); assert.ok(ende < 0.05, 'am Liegeort: ' + ende); }
  }
});

// ---- 0.99.150 Gregor 11.12.: Spielfiguren (gemeinsam/bewegung.mjs): Hinlegen und Aufstehen verschieben den Standort, die gezeichnete Figur gleitet nicht mehr ----
const SCHRITT = 0.05, eingaben = (z, kol, s, sek, dx = 0) => { for (let t = 0; t < sek - 1e-9; t += SCHRITT) bewegeSpieler(z, { dx, dz: 0, s, b: z.blick, d: SCHRITT }, kol); };
const weltVek = ([gx, gz], w, f) => [(gx * Math.cos(w) + gz * Math.sin(w)) * f, (-gx * Math.sin(w) + gz * Math.cos(w)) * f];
test('Spieler: Hinlegen verschiebt ~0,66 m nach vorn, Aufstehen ~0,5 m zurück (Blickrichtung), Server und Vorhersage gleich', () => {
  const kol = new Kollision([], 250, []), w = 0.7, z = { x: 0, z: 0, blick: w, ebene: 0, anim: 'stehen' };
  eingaben(z, kol, 0, 0.3); assert.deepEqual([z.x, z.z], [0, 0]);
  eingaben(z, kol, 2, HINLEGEN_S + 0.3); const ab = weltVek(LAGE_GLEIT.ab, w, SPIELER_HUEFTE);
  assert.ok(Math.hypot(z.x - ab[0], z.z - ab[1]) < 1e-6, 'hingelegt: ' + [z.x, z.z]); assert.ok(Math.hypot(...ab) > 0.6 && Math.hypot(...ab) < 0.7);
  eingaben(z, kol, 2, 1); assert.ok(Math.hypot(z.x - ab[0], z.z - ab[1]) < 1e-6, 'liegt still');
  eingaben(z, kol, 0, AUFSTEHEN_S + 0.3); const auf = weltVek(LAGE_GLEIT.auf, w, SPIELER_HUEFTE);
  assert.ok(Math.hypot(z.x - ab[0] - auf[0], z.z - ab[1] - auf[1]) < 1e-6, 'aufgestanden: ' + [z.x, z.z]); assert.ok(!z.lgw);
  // in großen Stücken (Abgleich mit zusammengefassten Eingaben) dasselbe
  const g = { x: 0, z: 0, blick: w, ebene: 0, anim: 'stehen' }; bewegeSpieler(g, { dx: 0, dz: 0, s: 0, b: w, d: 0.1 }, kol);
  for (let i = 0; i < 20; i++) bewegeSpieler(g, { dx: 0, dz: 0, s: 2, b: w, d: 0.1 }, kol);   // EINGABE_MAX_D
  assert.ok(Math.hypot(g.x - ab[0], g.z - ab[1]) < 1e-6, 'in Stücken: ' + [g.x, g.z]);
});
test('Spieler: losrennen aus dem Liegen verschiebt nicht, umentscheiden spiegelt, nie durch Wände, nicht nach dem Fahrzeug', () => {
  const kol = new Kollision([], 250, []);
  const r = { x: 0, z: 0, blick: 0, ebene: 0, anim: 'liegen', hingelegt: true }, steh = { x: 0, z: 0, blick: 0, ebene: 0, anim: 'stehen', hingelegt: false };
  for (const q of [r, steh]) { bewegeSpieler(q, { dx: 0, dz: 1, s: 1, b: 0, d: 0.05 }, kol); eingaben(q, kol, 1, 0.5, 1); }
  assert.ok(!r.lgw && r.x === steh.x && r.z === steh.z, 'losgelaufen ohne Zurückschieben: ' + [r.x, r.z, steh.x, steh.z]);
  const u = { x: 0, z: 0, blick: 0, ebene: 0, anim: 'stehen' }; eingaben(u, kol, 0, 0.1); eingaben(u, kol, 2, SPIELER_LAGE_S.ab / 2); const mitte = u.z;   // 20.12. Spieler legen sich schnell hin
  eingaben(u, kol, 0, AUFSTEHEN_S); assert.ok(Math.abs(u.z - (mitte + LAGE_GLEIT.auf[1] * SPIELER_HUEFTE * 0.5)) < 1e-6, 'umentschieden: zurück um die Hälfte ' + u.z);
  const wand = new Kollision([[[-5, 0.3], [5, 0.3], [5, 3], [-5, 3]]], 250, []), m = { x: 0, z: -0.2, blick: 0, ebene: 0, anim: 'stehen' };
  eingaben(m, wand, 0, 0.1); eingaben(m, wand, 2, HINLEGEN_S + 0.2); assert.ok(m.z < 0.3, 'vor der Wand: ' + m.z);
  const f = { x: 0, z: 0, blick: 0, ebene: 0, anim: 'stehen', hingelegt: true }; eingaben(f, kol, 0, AUFSTEHEN_S); assert.deepEqual([f.x, f.z], [0, 0], 'Fahrzeug verlassen (Anim stehen, hingelegt alt): keine Verschiebung');
});
// gezeichnete Figur (client/lagewechsel.mjs) mit dem Standort aus bewegeSpieler: die Hüfte folgt der Aufnahme mit fester Wurzel (Füße am Platz) – ohne Standortverschiebung gleitet sie
function spielerLage(verschieben, w = 0.7) {
  const szene = skelett(), koerper = skelett(), gruppe = new THREE.Group(); gruppe.add(koerper); gruppe.scale.setScalar(SPIELER_HUEFTE / 0.98);   // Testskelett auf Spielerhüfthöhe
  const kn = {}; koerper.traverse(o => { if (o.isBone) kn[o.name] = o; });
  const ruhe = Object.fromEntries(Object.entries(kn).map(([n, o]) => [n, { q: o.quaternion.clone(), p: o.position.clone() }]));
  const fig = { mixer: {}, daten: { szene }, koerper, gruppe, lageTempo: SPIELER_LAGE_TEMPO }, lw = { k: 0, l: 0 }, kol = new Kollision([], 250, []), st = { x: 0, z: 0, blick: w, ebene: 0, anim: 'stehen' }, spur = [];
  eingaben(st, kol, 0, 0.1); LW.lageWechsel(fig, lw, 0, 1 / 60);
  for (const [soll, sek] of [[2, HINLEGEN_S + 0.5], [0, AUFSTEHEN_S + 0.5]]) for (let t = 0; t < sek - 1e-9; t += 1 / 60) {
    for (const [n, r] of Object.entries(ruhe)) { kn[n].quaternion.copy(r.q); kn[n].position.copy(r.p); }
    if (verschieben) bewegeSpieler(st, { dx: 0, dz: 0, s: soll, b: w, d: 1 / 60 }, kol);
    LW.lageWechsel(fig, lw, soll, 1 / 60);
    gruppe.position.set(st.x, 0, st.z); gruppe.rotation.set(0, w, 0);
    LW.lageWechselAnwenden(fig, st.x, 0, st.z, w, lw.l); gruppe.updateMatrixWorld(true);
    const ziel = LW.lageBewegungFuer(szene), c = fig.lwx?.art ? ziel.clips[fig.lwx.art === 'auf' ? 'aufstehen' : 'hinlegen'] : null;
    spur.push({ art: fig.lwx?.art, t: fig.lwx?.t ?? 0, hips: kn.Hips.getWorldPosition(new THREE.Vector3()), c, st: { x: st.x, z: st.z } });
  }
  return spur;
}
test('Spielerfigur: Hinlegen und Aufstehen ohne Gleiten (Hüfte = feste Wurzel der Aufnahme), ohne Standortverschiebung wie bisher', () => {
  const w = 0.7, H = SPIELER_HUEFTE, sb = Math.sin(w), cb = Math.cos(w);
  for (const [verschieben, name] of [[true, 'mit'], [false, 'ohne']]) {
    const s = spielerLage(verschieben, w), aus = {};
    for (const art of ['ab', 'auf']) {
      const teil = s.filter(q => q.art === art && q.t >= 0.35 && q.t <= (art === 'auf' ? AUFSTEHEN_S - 0.5 : HINLEGEN_S - 0.45)), anker = art === 'ab' ? s.find(q => q.art === 'ab').st : s.findLast(q => q.art === 'auf').st;
      // Anker der festen Wurzel: Hinlegen = Standort am Anfang, Aufstehen = Standort am Ende; erwartete Hüfte = Anker + Clip-Hüfte (h ohne g) gedreht
      aus[art] = Math.max(...teil.map(q => { const c = q.c, f = Math.min(c.n - 1, q.t * c.fps), i = Math.floor(f), a = f - i, j = Math.min(c.n - 1, i + 1);
        const hx = (c.p[i * 3] * (1 - a) + c.p[j * 3] * a) * gruppeSkala(), hz = (c.p[i * 3 + 2] * (1 - a) + c.p[j * 3 + 2] * a) * gruppeSkala();
        return Math.hypot(q.hips.x - (anker.x + hx * cb + hz * sb), q.hips.z - (anker.z - hx * sb + hz * cb)); }));
    }
    const sprung = Math.max(...s.slice(1).map((q, i) => q.hips.distanceTo(s[i].hips)));
    console.log(name, 'Hüfte neben der festen Wurzel: hinlegen', aus.ab.toFixed(3), 'm, aufstehen', aus.auf.toFixed(3), 'm; größter Hüftsprung je Bild', sprung.toFixed(3));
    if (verschieben) { assert.ok(aus.ab < 0.05 && aus.auf < 0.05, 'Rest am Rand des Messfensters (Überblenden): ' + JSON.stringify(aus)); assert.ok(sprung < 0.2, 'Sprung ' + sprung); }   // 20.12. dreifach schneller: größere Schritte je Bild (Bewegung, kein Sprung: ohne Verschiebung gleich groß)
    else assert.ok(aus.ab > 0.3 && aus.auf > 0.3, 'ohne Verschiebung gleitet es: ' + JSON.stringify(aus));
  }
  function gruppeSkala() { return SPIELER_HUEFTE / 0.98; }
});

// ---- 0.99.150 (Nachtrag) Soldaten beim Hinlegen: Server rückt nach vorn (hinlegenVor), Client zeichnet den Clip mit fester Wurzel am alten Standort ----
test('Server: Soldat rückt beim Hinlegen in Blickrichtung vor, nicht durch Wände; Versatz wie die Aufnahme', () => {
  assert.ok(Math.abs(HINLEG_VERSATZ - LAGE_GLEIT.ab[1]) < 1e-3);
  const k = new Kollision([[[-5, 3.2], [5, 3.2], [5, 10], [-5, 10]]], 250, []), z = { id: 3, typ: 0, x: 0, z: 0, blick: 0, ebene: 0 }, r = hinlegVor(zombieHoehe(3, 0));
  assert.ok(r > 0.55 && r < 0.75, 'etwa 0,66 m: ' + r); hinlegenVor(z, { kollision: k }); assert.ok(Math.abs(z.z - r) < 1e-6 && Math.abs(z.x) < 1e-6, 'vor: ' + z.z);
  const w = { id: 3, typ: 0, x: 0, z: 2.8, blick: 0, ebene: 0 }; hinlegenVor(w, { kollision: k }); assert.ok(w.z < 3.2 - 0.3, 'vor der Wand: ' + w.z);
});
function soldatHinlegen(vor, w = 0.7) {
  const szene = skelett(), koerper = skelett(), gruppe = new THREE.Group(); gruppe.add(koerper);
  const kn = {}; koerper.traverse(o => { if (o.isBone) kn[o.name] = o; });
  const ruhe = Object.fromEntries(Object.entries(kn).map(([n, o]) => [n, { q: o.quaternion.clone(), p: o.position.clone() }]));
  const fig = { mixer: {}, daten: { szene }, koerper, gruppe }, lw = { k: 0, l: 0 }, spur = []; if (vor) fig.hinlegVor = vor;
  LW.lageWechsel(fig, lw, 0, 1 / 60);
  for (const [soll, sek] of [[0, 0.3], [2, HINLEGEN_S + 0.5]]) for (let t = 0; t < sek - 1e-9; t += 1 / 60) {
    for (const [n, r] of Object.entries(ruhe)) { kn[n].quaternion.copy(r.q); kn[n].position.copy(r.p); }
    LW.lageWechsel(fig, lw, soll, 1 / 60);
    const ort = soll === 2 && vor ? [Math.sin(w) * vor, Math.cos(w) * vor] : [0, 0];   // Server: mit Beginn des Hinlegens vorgerückt
    gruppe.position.set(ort[0], 0, ort[1]); gruppe.rotation.set(0, w, 0);
    LW.lageWechselAnwenden(fig, ort[0], 0, ort[1], w, lw.l); gruppe.updateMatrixWorld(true);
    spur.push({ art: fig.lwx?.art, t: fig.lwx?.t ?? 0, hips: kn.Hips.getWorldPosition(new THREE.Vector3()), c: LW.lageBewegungFuer(szene).clips.hinlegen });
  }
  return spur;
}
test('Client: Soldat legt sich ohne Gleiten hin (Hüfte = feste Wurzel am alten Standort), ohne Vorrücken wie bisher', () => {
  const w = 0.7, sb = Math.sin(w), cb = Math.cos(w), r = HINLEG_VERSATZ * 0.98;   // Testskelett: Hüfthöhe 0,98 m
  for (const [vor, name] of [[r, 'mit'], [0, 'ohne']]) {
    const s = soldatHinlegen(vor, w), teil = s.filter(q => q.art === 'ab' && q.t >= 0.35 && q.t <= HINLEGEN_S - 0.45);
    const gleit = Math.max(...teil.map(q => { const c = q.c, f = Math.min(c.n - 1, q.t * c.fps), i = Math.floor(f), a = f - i, j = Math.min(c.n - 1, i + 1);
      const hx = c.p[i * 3] * (1 - a) + c.p[j * 3] * a, hz = c.p[i * 3 + 2] * (1 - a) + c.p[j * 3 + 2] * a; return Math.hypot(q.hips.x - (hx * cb + hz * sb), q.hips.z - (-hx * sb + hz * cb)); }));
    const sprung = Math.max(...s.slice(1).map((q, i) => q.hips.distanceTo(s[i].hips))), ende = Math.hypot(s.at(-1).hips.x, s.at(-1).hips.z);
    console.log(name, 'Soldat hinlegen: Hüfte neben der festen Wurzel', gleit.toFixed(3), 'm, größter Hüftsprung', sprung.toFixed(3), 'm, Hüfte am Ende', ende.toFixed(2), 'm vor dem Standort');
    if (vor) { assert.ok(gleit < 0.03, 'kein Gleiten: ' + gleit); assert.ok(sprung < 0.06, 'Sprung ' + sprung); assert.ok(Math.abs(ende - r) < 0.08, 'liegt vorn: ' + ende); }
    else { assert.ok(gleit > 0.3, 'ohne Vorrücken gleitet es wie bisher: ' + gleit); assert.ok(ende < 0.08); }
  }
});
