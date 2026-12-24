// 0.99.50 6a: Außenwände ragen an vorspringenden Hausecken nicht mehr durch die Fassade (Tapetenstreifen außen); Laibungen der Außenwände verputzt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WELT_ORDNER } from './hilfe.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const three = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'lib', 'three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`));
const { wandGeometrie, endenImUmriss } = await import('../client/innengeometrie.mjs');

test('Außenwand-Enden bleiben im Hausumriss, die Ecke innen bleibt zu', () => {
  const daten = ladeInnenDaten(WELT_ORDNER);
  let n = 0, vorher = 0, gekuerzt = 0, rest = 0;
  for (const p of daten.haeuser) for (const g of [p, ...(p.og ? [p.og] : [])]) for (const w of g.waende.filter(w => w.aus)) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L < 0.05) continue;
    const ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L, nx = -uz, nz = ux, h = w.d / 2;
    const ecke = u => [h, -h].map(q => [w.a[0] + ux * u + nx * q, w.a[1] + uz * u + nz * q]);
    const [a, b] = endenImUmriss(w, p.ring, ux, uz, nx, nz, L); n++;
    if (![...ecke(0), ...ecke(L)].every(([x, z]) => imPolygon(p.ring, x, z))) vorher++;
    if (a > 0 || b < L) gekuerzt++;
    assert.ok(a <= 1.5 && b >= L - 1.5 && b > a, `${p.id}: Ende zu weit gekürzt (${a}, ${L - b})`);
    if (![...ecke(a), ...ecke(b)].every(([x, z]) => imPolygon(p.ring, x, z))) rest++;
  }
  assert.ok(vorher > 1000 && gekuerzt >= vorher * 0.97 && rest < n * 0.03, `Außenwände ${n}, vorher hinausragend ${vorher}, gekürzt ${gekuerzt}, ragen noch hinaus (schmale Vorsprünge) ${rest}`);
});

test('Laibungen der Außenwand verputzt, Innenwände unverändert', () => {
  const ring = [[0, 0], [10, 0], [10, 8], [0, 8]], plan = { yf: 0, waende: [{ a: [-0.15, 0.17], b: [10.15, 0.17], d: 0.3, aus: true, oe: [[4, 5.2, 0.9, 2.2, 'fenster']] }] };
  const farbe = { raum: () => 0, weiss: () => false, von: () => [0.2, 0.3, 0.9] };
  const geo = wandGeometrie(plan, farbe, null, ring), pos = geo.attributes.position.array, col = geo.attributes.color.array;
  let laib = 0, ausserhalb = 0;
  for (let i = 0; i < pos.length / 3; i++) {
    if (pos[i * 3] < -0.001 || pos[i * 3] > 10.001) ausserhalb++;
    if ((Math.abs(pos[i * 3] - 3.85) < 1e-4 || Math.abs(pos[i * 3] - 5.05) < 1e-4) && pos[i * 3 + 1] > 1 && pos[i * 3 + 1] < 2 && Math.abs(col[i * 3] - 0.8) < 1e-3) laib++;
  }
  assert.equal(ausserhalb, 0, 'nichts außerhalb des Umrisses'); assert.ok(laib >= 4, 'Laibungen in Putzfarbe: ' + laib);
  assert.ok(Math.min(...pos.filter((_, i) => i % 3 === 0)) > -0.001, 'Wandende hinter der Fassade');
});

test('6b: Spieler klettert durch ein Erdgeschossfenster ins Haus und wieder hinaus; nur in Reichweite, nur mit gültiger Id', async () => {
  const { Client } = await import('@colyseus/sdk'), { matchMaker } = await import('@colyseus/core'), { starte } = await import('../server/index.mjs');
  const { begrenzungZuruecksetzen } = await import('../server/superuser.mjs'), { freierPort, bis } = await import('./hilfe.mjs');
  const { fensterSeite, fensterZiel, KF } = await import('../gemeinsam/kletterfenster.mjs');
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const r = matchMaker.getLocalRoomById(a.roomId), K = r.fensterKlettern, inn = r.welt.innen, l = r.lauf.get(a.sessionId); l.schutzT = 9999;
    assert.ok(K.liste.size > 300, 'Häuser mit Kletterfenstern: ' + K.liste.size);
    assert.ok([...K.liste.keys()].every(k => !inn.haeuser[k].zugaenge && !inn.haeuser[k].plan.gross), 'kein Safehouse, keine Großhalle');
    // ein Fenster, vor dem draußen und hinter dem drinnen Platz ist
    let f = null, vor = null;
    for (const fl of K.liste.values()) { for (const q of fl) { const p = { x: q.x - q.nx * 0.6, z: q.z - q.nz * 0.6 }; const dort = K.freiFuer(q)(p.x, p.z, false) && fensterZiel(q, p.x, p.z, K.freiFuer(q));
      // 9.12.: steht innen etwas vor dem Fenster, landet man bis 2 m tief (außer Reichweite) – für den Rückweg ein Fenster, an dem man gleich wieder steht
      if (dort && fensterSeite(q, dort.x, dort.z) < KF.reich - 0.1) { f = q; vor = p; break; } } if (f) break; }
    assert.ok(f, 'Fenster gefunden');
    l.x = vor.x - f.nx * 3; l.z = vor.z - f.nz * 3; l.queue.length = 0;
    a.send('fklettern', f.id); await new Promise(q => setTimeout(q, 400)); assert.ok(!l.aktion, 'zu weit weg: nichts');
    l.x = vor.x; l.z = vor.z; a.send('fklettern', 'h0/999'); await new Promise(q => setTimeout(q, 300)); assert.ok(!l.aktion, 'falsche Id: nichts');
    a.send('fklettern', f.id); await bis(() => l.aktion?.kf === f.id, 3000);
    await bis(() => !l.aktion, 4000);
    assert.ok(fensterSeite(f, l.x, l.z) > 0.5 && inn.hausAn(l.x, l.z) === f.hk, 'drinnen');
    a.send('fklettern', f.id); await bis(() => l.aktion?.kf === f.id, 3000); await bis(() => !l.aktion, 4000);
    assert.ok(fensterSeite(f, l.x, l.z) < -0.5 && inn.hausAn(l.x, l.z) === -1, 'wieder draußen');
    // Client: Scheibe heil → kein Angebot, zerschossen → Angebot
    const { FensterKletternKlient } = await import('../client/fensterklettern.mjs');
    const sb = { haus: { fenster: [{ x: f.x, y: f.yf + (f.y0 + f.y1) / 2, z: f.z }], kaputt: [0] }, kaputt: new Set(), *naehe() { yield 0; } };
    const kl = new FensterKletternKlient({ innen: inn, scheiben: sb }), v = { x: vor.x, z: vor.z, ebene: 0 };
    assert.equal(kl.angebot(v), null, 'Scheibe heil'); sb.kaputt.add(0);
    assert.deepEqual(kl.angebot(v)?.e, { art: 'fklettern', id: f.id }); assert.match(kl.angebot(v).hinweis, /einsteigen/);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('0.99.52: Seitentüren des Safehouse haben wieder ein Türblatt (die Schleife stand seit 0.99.49 im Kommentar)', async () => {
  const fs = await import('node:fs'), src = fs.readFileSync(new URL('../client/innenhaus.mjs', import.meta.url), 'utf8');
  // 0.99.247: die Schleife steht wieder in einer eigenen Zeile nach dem Filter – geprüft wird der Code ohne die Kommentare
  const z = src.split('\n'), i = z.findIndex(l => l.includes('const dh = haeuser.filter')), code = z.slice(i, i + 3).map(l => l.split('//')[0]).join('\n');
  assert.ok(i >= 0); assert.match(code, /for \(const d of h\.zugaenge \?\? \[\]\) if \(!d\.fenster\) dh\.push/);
});

test('0.99.53: Testmenü „Zeit und Orte“ versetzt in jede Großhalle, jede Gewerbehalle und ins Safehouse (drinnen, Erdgeschoss)', async () => {
  const { Client } = await import('@colyseus/sdk'), { matchMaker } = await import('@colyseus/core'), { starte } = await import('../server/index.mjs');
  const { begrenzungZuruecksetzen, befehl, orte } = await import('../server/superuser.mjs'), { freierPort, bis } = await import('./hilfe.mjs');
  const fs = await import('node:fs'), html = fs.readFileSync(new URL('../client/index.html', import.meta.url), 'utf8');
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const r = matchMaker.getLocalRoomById(a.roomId), l = r.lauf.get(a.sessionId), inn = r.welt.innen, O = orte(inn); l.su = true;
    assert.equal(O.gross.length, 3); assert.ok(O.gewerbe.length >= 10 && O.safehouse.length === 1, `${O.gewerbe.length} Gewerbehallen`);
    for (const [art, liste] of Object.entries(O)) liste.forEach((h, i) => {
      assert.ok(html.includes(`value="ort:${art}:${i}"`), `Menüeintrag ${art} ${i}`);
      const t = befehl(r, { sessionId: a.sessionId }, { befehl: 'ort', art, ziel: i });
      assert.ok(inn.hausAn(l.x, l.z) === h.k && l.ebene === 0 && !r.welt.kollision.blockiert(l.x, l.z, 0.5, 0), `${art} ${i}: ${t}`); assert.match(t, /Pkt/);
    });
    assert.equal(befehl(r, { sessionId: a.sessionId }, { befehl: 'ort', art: 'gewerbe', ziel: 99 }), 'Diesen Ort gibt es nicht');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
