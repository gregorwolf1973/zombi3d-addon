// 0.98.1 Schliff: schwebendes Viereck (Garagen-Blechkante), Turm auf der Antenne, Bloom ohne NaN-Blitz, Rauch ohne Randscheiben, Bots beleben mit dem Medikit des Liegenden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';
// three.js liegt ohne Build im Client-Ordner: für die Client-Module in Node auf diese Datei verweisen
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(new URL('../client/lib/three.module.js', import.meta.url).href)}, shortCircuit: true }; return n(s, c); }`));
const THREE = await import('three'), { untersteKante } = await import('../client/turmwurf.mjs'), { daecherFaerben } = await import('../client/garagen.mjs');
import { belebenMit } from '../server/leben.mjs';

const lies = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('Garagen-Blechkante: ein höheres Nachbardach am Rand zählt nicht (kein schwebender Rahmen)', () => {
  const grund = [[0, 0], [4, 0], [4, 4], [0, 4]];
  const drin = (x, z) => x > 0 && x < 4 && z > 0 && z < 4;
  const verz = { bei: (x, z) => (drin(x, z) || (x > -0.3 && x < 4.3 && z > -0.3 && z < 4.3) ? 0 : -1), innen: (x, z, k) => k >= 0 && drin(x, z), grund: [grund] };
  const g = new THREE.BufferGeometry();
  // Garagendach auf 3 m (Mittelpunkt innen), Nachbardach auf 15 m (Mittelpunkt knapp außerhalb, aber im 0,35-m-Rand)
  const pos = [0.5, 3, 0.5, 3.5, 3, 0.5, 2, 3, 3.5,   4.1, 15, 1, 4.2, 15, 2, 4.15, 15, 3];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(18).fill(0.5), 3)); g.setIndex([0, 1, 2, 3, 4, 5]);
  const tops = new Map(); daecherFaerben(verz, g, true, tops);
  assert.equal(tops.get(0), 3, 'Kantenhöhe = Garagendach, nicht das 15-m-Nachbardach');
  // ohne Dreieck im Grundriss gilt weiter der Randtreffer
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos.slice(9), 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(new Array(9).fill(0.5), 3)); g2.setIndex([0, 1, 2]);
  const t2 = new Map(); daecherFaerben(verz, g2, true, t2); assert.equal(t2.get(0), 15);
});

test('Turm liegt nicht auf der Antenne: dünne Teile tragen ihn nicht', () => {
  const klon = new THREE.Group();
  const kasten = new THREE.Mesh(new THREE.BoxGeometry(3, 1, 3), new THREE.MeshBasicMaterial()); kasten.position.y = 0.5; klon.add(kasten);
  const antenne = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2, 0.05), new THREE.MeshBasicMaterial()); antenne.position.y = -0.5; klon.add(antenne);   // ragt bis y = -1,5 nach unten
  assert.ok(Math.abs(untersteKante(klon, new THREE.Quaternion()) - 0) < 1e-6, 'Auflage = Unterkante des Kastens, nicht der Antennenspitze');
  const nur = new THREE.Group(); nur.add(antenne.clone()); assert.ok(untersteKante(nur, new THREE.Quaternion()) < -1, 'ohne anderes Teil bleibt der Stab die Auflage');
  assert.ok(/antennen\|abzeichen/.test(lies('client/turmwurf.mjs')), 'Antenne am geworfenen Turm ausgeblendet');
});

test('Bloom: NaN/Inf aus der Szene wird abgefangen; große Rauchteilchen blenden nach ihrer Größe aus', () => {
  const hp = lies('client/lib/jsm/shaders/LuminosityHighPassShader.js'); assert.ok(/isnan\( texel\.rgb \)/.test(hp) && /isinf\( texel\.rgb \)/.test(hp) && /clamp\( texel\.rgb/.test(hp));
  const gf = lies('client/grossfeuer.mjs'); assert.ok(/smoothstep\(0\.2 \* vSz, 0\.65 \* vSz, vTiefe\)/.test(gf), 'Größenabhängiges Ausblenden');
  assert.ok(/uRund/.test(gf) && /rund: 1/.test(gf), 'Explosionsbilder ohne eckigen Rand');
  assert.ok(/maske \* maske/.test(gf), 'Rauchballen laufen weich aus (keine Randscheibe)');
});

test('Panzerhaubitze: Netze in Kindknoten (Drehpunkt bleibt am Schildzapfen), Fahrstellung nach vorn', () => {
  const t = lies('../tools/pzh_stl.mjs'); assert.ok(/rohr_netz/.test(t) && /turm_netz/.test(t));
  const s = lies('server/stuetzpunkt.mjs'); assert.ok(!/f\.w \+ Math\.PI/.test(s), 'kein Turm nach hinten mehr');
  assert.ok(/f\.turm = norm\(f\.w\); f\.rohr = 0/.test(s));
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 1, afk_sekunden: 0, vertretung: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const sim = (raum, sek) => { for (let i = 0; i < Math.round(sek / 0.05); i++) raum.schritt(0.05); };
async function eintreten(name) {
  const c = new Client(url), r = await c.create('zombi3d', { name }); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId)); const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false; return [r, raum];
}
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Bot belebt mit dem Medikit des Liegenden (zuerst seines, sonst das eigene)', async () => {
  server.einstellungenAnwenden({ bots: { anzahl: 1, afk: 0, vertretung: 0 } });
  const [a, raum] = await eintreten('Anna'), m = raum.lauf.get(a.sessionId), [[sid, l]] = raum.bots.botListe(), P = offenerPlatz(16);
  Object.assign(l, { x: P.x, z: P.z, ebene: 0 }); Object.assign(m, { x: P.x + 9, z: P.z + 2, lp: 0, unten: true, untenSek: 0, hilfe: 0 });
  l.inv.entferne('medikit', 99); m.inv.entferne('medikit', 99);
  assert.equal(belebenMit(l, m), false); sim(raum, 3); assert.ok(m.unten, 'ohne irgendein Medikit hilft niemand');
  // nur der Liegende hat eines: der Bot geht hin und nimmt es
  m.inv.hinzu('medikit', 1); assert.equal(belebenMit(l, m), true); sim(raum, 14);
  assert.equal(m.unten, false, 'Mensch steht wieder'); assert.equal(m.inv.zaehle('medikit'), 0, 'sein Medikit wurde genommen'); assert.equal(l.inv.zaehle('medikit'), 0); assert.ok(abstand(l, m) < 3);
  // beide haben eines: zuerst das des Liegenden, das des Bots bleibt
  Object.assign(l, { x: P.x, z: P.z }); Object.assign(m, { x: P.x + 8, z: P.z + 2, lp: 0, unten: true, untenSek: 0, hilfe: 0, schutzT: 0 });
  m.inv.hinzu('medikit', 1); l.inv.hinzu('medikit', 1); sim(raum, 14);
  assert.equal(m.unten, false); assert.equal(m.inv.zaehle('medikit'), 0, 'zuerst das Medikit des Liegenden'); assert.equal(l.inv.zaehle('medikit'), 1, 'das eigene des Bots bleibt');
  await a.leave();
});
