// 0.96.0 Welt: Bruchfläche am Baumstumpf, Bots (Ziele nur erreichbar, Hängen erkennen, Beute vom Boden)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { erreichbar } from '../server/botvor.mjs';
import { geheZu } from '../server/botweg.mjs';

// Client-Module importieren 'three' über die Import-Map des Browsers: hier auf die mitgelieferte Datei lenken
const THREE_URL = pathToFileURL(new URL('../client/lib/three.module.js', import.meta.url).pathname).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(THREE_URL)}, shortCircuit: true } : n(s, c); }`));
const THREE = await import(THREE_URL), { fussRing, bruchGeometrie } = await import('../client/baumbruch.mjs');

test('Baumbruch: Stammfuß gefunden, Deckfläche und Spreißel entstehen', () => {
  const g = new THREE.CylinderGeometry(0.02, 0.02, 0.4, 12, 1, true); g.translate(0.1, 0.2, -0.05);   // offene Röhre, Fuß bei y = 0
  const ring = fussRing([{ geo: g, m: new THREE.Matrix4() }]);
  assert.ok(ring && Math.abs(ring.r - 0.02) < 0.004 && Math.abs(ring.x - 0.1) < 0.005 && Math.abs(ring.z + 0.05) < 0.005, JSON.stringify(ring));
  const laub = new THREE.PlaneGeometry(0.4, 0.4); laub.rotateX(-Math.PI / 2);   // Zweig am Boden (17.12.)
  assert.deepEqual(fussRing([{ geo: g, m: new THREE.Matrix4(), mat: { name: 'Bark_pine' } }, { geo: laub, m: new THREE.Matrix4(), mat: { name: 'Leaves_pine' } }]), ring, 'Laub zählt nicht zum Stammfuß');
  const b = bruchGeometrie(ring), p = b.attributes.position;
  assert.ok(p.count >= 16 * 3 + 9 * 9, 'Fächer plus Spreißel: ' + p.count);
  b.computeBoundingBox(); assert.ok(b.boundingBox.min.y < -ring.r * 0.5 && b.boundingBox.min.y > -ring.r, 'Spreißel ragen nach unten, aber kurz (8.12.)');
  assert.ok(b.attributes.color.count === p.count);
  assert.equal(fussRing([]), null);
});

test('erreichbar: Ziel hinter einer Wand ohne Weg wird verworfen, freie Strecke und Umweg gelten', () => {
  const l = { x: 0, z: 0 };
  assert.equal(erreichbar({ bots: { weg: { frei: () => true } } }, l, { x: 10, z: 0 }), true);
  assert.equal(erreichbar({ bots: { weg: { frei: () => false, pfad: () => null } } }, l, { x: 10, z: 0 }), false);
  assert.equal(erreichbar({ bots: { weg: { frei: () => false, pfad: () => ({ rest: 0.5, punkte: [{ x: 5, z: 8 }, { x: 10, z: 0 }] }) } } }, l, { x: 10, z: 0 }), true);
  assert.equal(erreichbar({ bots: { weg: { frei: () => false, pfad: () => ({ rest: 0.5, punkte: [{ x: 5, z: 80 }, { x: 10, z: 0 }] }) } } }, l, { x: 10, z: 0 }), false, 'riesiger Umweg');
});

test('liegende Stämme (auch dicke) lassen sich übersteigen, dickere heben höher', async () => {
  const { Kollision } = await import('../gemeinsam/kollision.mjs'), { bewegeSpieler } = await import('../gemeinsam/bewegung.mjs');
  for (const rad of [0.3, 0.5, 0.65]) {
    const k = new Kollision([], 250, [[0, 20, 14, rad + 0.05]]); k.stammLegen(0, Math.PI / 2);
    assert.equal(k.staemme.length, 1);
    const z = { x: 3, z: 15, blick: 0, ebene: 0 }; let hub = 0;
    for (let i = 0; i < 20 * 14; i++) { bewegeSpieler(z, { dx: 0, dz: 1, s: 0, b: 0, d: 0.05 }, k); hub = Math.max(hub, k.stammHub(z.x, z.z)); }
    assert.ok(z.z > 24, 'Stamm r=' + k.staemme[0].r + ' überstiegen, z=' + z.z.toFixed(1)); assert.ok(hub > 0.4, 'Figur hebt sich: ' + hub.toFixed(2));
  }
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 1 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
async function eintreten(name) {
  const c = new Client(url), r = await c.create('zombi3d', { name }); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false; return [r, raum];
}
const sim = (raum, sek, f = null) => { for (let i = 0; i < Math.round(sek / 0.05); i++) { f?.(i); raum.schritt(0.05); } };
// freier Platz draußen: erster Punkt im Raster ab (x0, z0), der nicht blockiert und nicht in einem Haus liegt
function frei(raum, x0, z0) {
  const k = raum.welt.kollision, innen = raum.welt.innen;
  for (let r = 0; r < 60; r += 2) for (let a = 0; a < 12; a++) { const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r; if (!k.blockiert(x, z, 0.6, 0) && (innen?.hausAn(x, z) ?? -1) < 0) return { x, z }; }
  return null;
}

test('Bot geht um ein Haus herum zum Ziel und hängt dabei nicht länger als 3 s', async () => {
  const [, raum] = await eintreten('Anna');
  const [sid, l] = raum.bots.botListe()[0], b = raum.bots.botListe()[0][2], innen = raum.welt.innen;
  const h = innen.haeuser.find(q => (q.bbox[2] - q.bbox[0]) > 8 && (q.bbox[2] - q.bbox[0]) < 25 && (q.bbox[3] - q.bbox[1]) > 6);
  assert.ok(h, 'ein mittelgroßes Haus');
  const mz = (h.bbox[1] + h.bbox[3]) / 2, a = frei(raum, h.bbox[0] - 5, mz), z = frei(raum, h.bbox[2] + 5, mz);
  assert.ok(a && z, 'Start und Ziel frei');
  l.x = a.x; l.z = a.z; l.ebene = 0; b.befehl = null; b.afk = false;
  let letzt = { x: l.x, z: l.z, t: 0 }, maxStill = 0, ankunft = null;
  sim(raum, 40, i => {
    const t = i * 0.05; b.tun = { key: 'test', ziel: { x: z.x, z: z.z, ebene: 0 }, halt: 1.5, rennen: true }; b.feuer = null;
    if (Math.hypot(l.x - letzt.x, l.z - letzt.z) > 0.5) letzt = { x: l.x, z: l.z, t };
    else if (Math.hypot(l.x - z.x, l.z - z.z) > 2) maxStill = Math.max(maxStill, t - letzt.t);
    if (ankunft == null && Math.hypot(l.x - z.x, l.z - z.z) <= 2.5) ankunft = t;
  });
  assert.ok(ankunft != null, 'angekommen (Rest ' + Math.round(Math.hypot(l.x - z.x, l.z - z.z)) + ' m)');
  assert.ok(maxStill <= 3.2, 'nie länger als 3 s ohne Fortschritt: ' + maxStill.toFixed(1));
});

test('Beute: Bot nimmt Weste, Helm, Granaten und AK samt Munition vom Boden und rüstet sich aus', async () => {
  const [, raum] = await eintreten('Berta');
  const [sid, l] = raum.bots.botListe()[0], b = raum.bots.botListe()[0][2];
  const p = frei(raum, l.x + 6, l.z + 6); l.x = p.x - 5; l.z = p.z; b.befehl = null;
  const q = frei(raum, p.x, p.z);
  const meine = [];
  for (const [id, n] of [['splitterweste', 1], ['helm', 1], ['granate', 2], ['ak', 1], ['mun_gewehr', 60]]) meine.push(raum.boden.legeHin({ id, n, ...(id === 'ak' ? { mag: 30 } : {}) }, q.x + 0.4 * Math.random(), q.z + 0.4 * Math.random(), 0).id);
  l.w.weste = null; l.w.helm = null;
  sim(raum, 40, () => { b.versorgtBis = 0; });
  assert.ok(l.w.weste?.id === 'splitterweste', 'Weste an: ' + JSON.stringify(l.w.weste));
  assert.ok(l.w.helm?.id === 'helm', 'Helm auf');
  assert.ok(l.inv.zaehle('granate') >= 2, 'Granaten mitgenommen');
  assert.ok(l.w.plaetze[1]?.art === 'ak' || l.inv.zaehle('ak') > 0, 'AK aufgenommen/angelegt: ' + JSON.stringify(l.w.plaetze));
  assert.ok((l.w.munition.gewehr ?? 0) + l.inv.zaehle('mun_gewehr') > 0, 'Munition dabei');
  assert.equal(meine.filter(id => raum.boden.liste.has(id)).length, 0, 'alles aufgenommen');
});
