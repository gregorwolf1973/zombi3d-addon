// 26.12. Gregor: „Ich brauche vom ersten Treffer an eine Anzeige, wo der Gegner ist … außerdem ist der Ton der gegnerischen Schüsse zu leise“; dazu Schulterhebung in Grad
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { SchuetzenOrt, ORT, ORT_ART, vonSoldat, vonFahrzeug } from '../server/schuetzenort.mjs';
import { feindDaempfung, schussDaempfung, SCHUSS_WEITE } from '../client/tonlogik.mjs';

const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three');
const raumMit = lauf => { const post = []; return { lauf: new Map(Object.entries(lauf)), zombies: { zeit: 0 }, post, clientSenden: (id, art, d) => post.push([id, art, d]) }; };

test('Server: der Getroffene erfährt, wo der Schütze steht – nur Feinde, nie Bots, höchstens alle ORT.takt s je Schütze', () => {
  const r = raumMit({ ich: { x: 0, z: 0, fz: null }, bot: { x: 1, z: 0, bot: {} }, tot: { x: 0, z: 0, unten: true } }), o = new SchuetzenOrt(r), z = { id: 7, x: 12.34, z: -100, ebene: 1, seite: 'n' };
  assert.equal(o.melden('ich', vonSoldat(z)), true); assert.deepEqual(r.post, [['ich', 'so', ['7', 1234, -10000, 1, 0]]]);
  assert.equal(o.melden('ich', vonSoldat(z)), false, 'zu früh'); r.zombies.zeit += ORT.takt + 0.01; assert.equal(o.melden('ich', vonSoldat(z)), true);
  assert.equal(o.melden('ich', vonSoldat({ ...z, id: 8, seite: 'bw' })), false, 'eigene Leute'); assert.equal(o.melden('bot', vonSoldat(z)), false); assert.equal(o.melden('tot', vonSoldat(z)), false); assert.equal(o.melden('fehlt', vonSoldat(z)), false);
});

test('Server: Einschlag meldet Fußgänger im Splitterkreis und die Insassen des getroffenen Fahrzeugs', () => {
  const r = raumMit({ nah: { x: 2, z: 0, fz: null }, fern: { x: 30, z: 0, fz: null }, fahrer: { x: 25, z: 0, fz: 5 }, imNahen: { x: 1, z: 0, fz: 9 } }), o = new SchuetzenOrt(r);
  o.einschlag(0, 0, 3, vonFahrzeug({ k: 42, x: 200, z: 5 }, 'n'), new Set(['fahrer']));
  assert.deepEqual(r.post.map(p => p[0]).sort(), ['fahrer', 'nah']); assert.deepEqual(r.post[0][2], ['f42', 20000, 500, 0, ORT_ART.fahrzeug]);
});

// einfache Nachbildung der Seite: nur was client/schuetzenmarke.mjs benutzt
class El { constructor() { this.style = { setProperty(k, v) { this[k] = v; } }; this.kinder = []; this.hidden = false; this.className = ''; this.classList = { toggle() {} }; } append(...k) { this.kinder.push(...k); for (const e of k) e.vater = this; } remove() { const v = this.vater; if (v) v.kinder.splice(v.kinder.indexOf(this), 1); } get firstChild() { return this.kinder[0]; } get lastChild() { return this.kinder.at(-1); } }
const mitSeite = async fn => { const alt = { d: globalThis.document, b: globalThis.innerWidth, h: globalThis.innerHeight }; Object.assign(globalThis, { document: { createElement: () => new El(), body: new El() }, innerWidth: 1920, innerHeight: 1080 }); try { return await fn(); } finally { Object.assign(globalThis, { document: alt.d, innerWidth: alt.b, innerHeight: alt.h }); } };

test('Im Spiel: ein feindlicher Soldat trifft – der Ort des Schützen kommt vor dem Treffer beim Spieler an', async () => {
  const [{ Client }, { matchMaker }, { starte }, { begrenzungZuruecksetzen }, { freierPort, bis, offenerPlatz }, { ZOMBIE_TYPEN }] = await Promise.all([import('@colyseus/sdk'), import('@colyseus/core'), import('../server/index.mjs'), import('../server/superuser.mjs'), import('./hilfe.mjs'), import('../gemeinsam/regeln.mjs')]);
  begrenzungZuruecksetzen(); const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, zeit_start: 11, zeit_anhalten: true } });
  try {
    const a = await new Client(`http://127.0.0.1:${port}`).create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), o = offenerPlatz(16); raum.takten = () => {}; raum.gegner.t = 1e9; const post = [], senden = raum.clientSenden.bind(raum); raum.clientSenden = (id, art, d) => { if (id === a.sessionId && (art === 'so' || art === 'getroffen')) post.push([art, d]); return senden(id, art, d); };
    const z = Object.assign(raum.zombies.spawn(o.x, o.z + 12, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { seite: 'n' });
    for (let i = 0; i < 20 * 60 && !post.some(p => p[0] === 'getroffen'); i++) { Object.assign(l, { x: o.x, z: o.z, ebene: 0, lp: 100, unten: false, schutzT: 0 }); l.queue.length = 0; raum.schritt(0.05); }
    assert.equal(post[0]?.[0], 'so', 'zuerst der Ort: ' + JSON.stringify(post)); assert.equal(post[1]?.[0], 'getroffen'); assert.equal(post[0][1][0], String(z.id)); assert.ok(Math.hypot(post[0][1][1] / 100 - z.x, post[0][1][2] / 100 - z.z) < 2, 'steht dort');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});

test('Anzeige: Rahmen um den Schützen im Bild, Keil daneben und hinter mir; bis 4 Schützen, 8 s, Gefallene verschwinden', async () => {
  const { SchuetzenMarken, MARKE, rahmenGroesse, weiteText } = await import('../client/schuetzenmarke.mjs');
  assert.equal(rahmenGroesse(2.1, 300, 1.5, 1080), MARKE.klein, 'fern nie kleiner'); assert.ok(rahmenGroesse(2.1, 15, 1.5, 1080) > 100); assert.equal(rahmenGroesse(2.1, 1, 1.5, 1080), MARKE.gross); assert.equal(weiteText(12.4), '12 m'); assert.equal(weiteText(133), '135 m');
  await mitSeite(() => {
    const gefallen = new Set(), M = new SchuetzenMarken({ boden: () => 0, gefallen: nr => gefallen.has(nr) }), cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 2000); cam.position.set(0, 1.7, 0); cam.lookAt(0, 1.7, -100); cam.updateMatrixWorld(true);
    assert.equal(M.letzter(), null); M.schuss('9', 0, -50, 0); assert.equal(M.liste.size, 0, 'wer mich nie traf, wird nicht markiert');
    M.melden(['5', 0, -15000, 0, 0]); assert.deepEqual([M.letzter().x, M.letzter().z], [0, -150]); M.aktualisieren(0.016, cam);
    const vorn = M.el.get('5'); assert.equal(vorn.rahmen.hidden, false); assert.equal(vorn.bogen.hidden, false, 'kurz nach dem Treffer auch der Bogen'); assert.equal(vorn.rahmen.lastChild.textContent, 'Schütze · 150 m'); assert.match(vorn.rahmen.style.transform, /^translate\(960\.0px/);
    M.aktualisieren(MARKE.bogenS + 0.1, cam); assert.equal(vorn.bogen.hidden, true); assert.equal(vorn.rahmen.hidden, false); assert.equal(M.letzter(), null, 'nicht mehr frisch');
    M.melden(['f3', 0, 8000, 0, 1]); M.aktualisieren(0.016, cam); const hinten = M.el.get('f3'); assert.equal(hinten.rahmen.hidden, true, 'hinter mir kein Rahmen'); assert.equal(hinten.bogen.hidden, false); assert.match(hinten.bogen.style.transform, /^rotate\(-?180\.0deg\)$/);
    M.schuss('5', 40, -150, 0); assert.equal(M.liste.get('5').x, 40, 'weiterer Schuss setzt die Marke neu'); assert.equal(M.liste.get('5').t, MARKE.dauer);
    gefallen.add('5'); M.aktualisieren(0.01, cam); assert.equal(M.liste.has('5'), true, 'blendet kurz aus'); M.aktualisieren(0.3, cam); assert.equal(M.liste.has('5'), false, 'gefallen'); assert.equal(M.el.has('5'), false, 'Elemente entfernt');
    for (let i = 10; i < 20; i++) M.melden([String(i), i * 100, -5000, 0, 0]); assert.equal(M.liste.size, MARKE.zahl); assert.ok(M.liste.has('19') && !M.liste.has('f3'));
    M.aktualisieren(0.016, cam); assert.equal([...M.el.values()].filter(e => !e.rahmen.lastChild.hidden).length < MARKE.zahl, true, 'überdeckte Beschriftung entfällt');
    M.aktualisieren(MARKE.dauer, cam); assert.equal(M.liste.size, 0); M.aktualisieren(0.016, cam); assert.equal(M.el.size, 0);
  });
});

test('Ton: Schüsse der Feinde auf mich tragen deutlich weiter, fremde Gefechte nur etwas; nah gleich laut, ab der Hörweite still', () => {
  assert.equal(feindDaempfung(8), 1); assert.equal(feindDaempfung(SCHUSS_WEITE + 1), 0);
  for (const d of [50, 100, 200, 300, 400]) { const a = schussDaempfung(d), b = feindDaempfung(d, 0.5), c = feindDaempfung(d, 1); assert.ok(a < b && b < c, d + ' m'); assert.ok(c / a > 1.7 && c / a < 4, `${d} m: ${(c / a).toFixed(2)}`); }
  let v = 1; for (let d = 10; d < 610; d += 5) { const w = feindDaempfung(d); assert.ok(w <= v + 1e-9, 'fallend bei ' + d); v = w; }
});

test('Schultern: Hebung in Grad, Soldaten 4–9°, Frauen 4–6°, Zivil gar nicht; an jeder Figur derselbe Winkel', async () => {
  const { schulterHoehe, SCHULTERN, GriffHaltung } = await import('../client/griffhaltung.mjs'), w = Array.from({ length: 300 }, (_, i) => schulterHoehe('g' + i, 'bw_m5'));
  assert.ok(Math.min(...w) >= 4 && Math.max(...w) <= 9 && Math.max(...w) - Math.min(...w) > 4, 'verteilt'); assert.ok(Array.from({ length: 100 }, (_, i) => schulterHoehe(i, 'bw_f1')).every(x => x >= 4 && x <= 6)); assert.equal(schulterHoehe('a', 'susi'), 0); assert.equal(SCHULTERN.fest, null); assert.equal(schulterHoehe('x', 'g_s1'), schulterHoehe('x', 'g_s1'));
  for (const lang of [0.087, 0.143]) {
    const c = new THREE.Object3D(), a = new THREE.Object3D(), wurzel = new THREE.Object3D(); wurzel.add(c); c.add(a); a.position.set(lang * Math.cos(-0.2), lang * Math.sin(-0.2), 0); wurzel.updateMatrixWorld(true);
    GriffHaltung.prototype.schulternHeben.call({ schl: [[c, a]] }, 6 * Math.PI / 180); wurzel.updateMatrixWorld(true); const p = a.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(Math.atan2(p.y, p.x) - (-0.2 + 6 * Math.PI / 180)) < 1e-3, 'Winkel'); assert.ok(Math.abs(p.length() - lang) < 1e-6, 'Länge bleibt');
  }
});

test('Bogen: Sichel auf dem Kreis um die Bildmitte, Mitte dick, Enden spitz', async () => {
  const { bogenPfad, BOGEN } = await import('../client/schuetzenmarke.mjs'), z = bogenPfad().match(/-?\d+(\.\d+)?/g).map(Number), [x1, y1, ra, , , , , x2, y2, ri] = z;
  assert.ok(Math.abs(Math.hypot(x1, y1) - BOGEN.r) < 0.02 && Math.abs(Math.hypot(x2, y2) - BOGEN.r) < 0.02, 'Enden auf dem Kreis'); assert.equal(x1, -x2);
  const scheitel = r => -y1 + r - Math.sqrt(r * r - x1 * x1); assert.ok(Math.abs(scheitel(ra) - (-y1) - (BOGEN.r + BOGEN.dick / 2 + y1)) < 0.05); assert.ok(Math.abs(scheitel(ra) - scheitel(ri) - BOGEN.dick) < 0.05, 'in der Mitte so stark wie verlangt');
});
