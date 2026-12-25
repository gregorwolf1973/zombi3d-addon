// 24.12.2026 LVL3 Kertsch: Hochhausdächer im laufenden Raum (server/hochdach.mjs) – Treppenhaus, Begleiter, Schützen auf dem Dach, Einschläge
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { HD_EB } from '../gemeinsam/hochdach.mjs';
import { GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { DACHPOSTEN } from '../server/hochdach.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Treppenhaus, Begleiter, Dachschützen, Einschläge', { timeout: 100000 }, async () => {
  begrenzungZuruecksetzen();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-')), ed = path.join(dir, 'einstellungen.json');
  fs.writeFileSync(ed, JSON.stringify({ level: 'kertsch', spielart: { art: 'gefecht' }, schiessstand: { an: false }, bots: { anzahl: 2, afk: 0, vertretung: 0 } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: ed });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), sid = a.sessionId, l = raum.lauf.get(sid), X = raum.hochdach, H = X.H, D = H.nachNr.get(raum.welt.hausInfo.findIndex(h => h.id === 'KRT_114283874')), T = raum.einst.truppen, zs = raum.zombies;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.schritt = () => {}; T.dachschuetzen = false; T.auflauern = 'aus'; for (const w of ['streifen', 'kolonnen', 'drohnen', 'stuetzpunkt', 'feindhaeuser', 'grossangriff', 'vorruecken']) if (raum[w]) raum[w].schritt = () => {};
    const leeren = () => { for (const [i, z] of zs.liste) if (z.soldat) zs.liste.delete(i); }, lauf = (n, was) => { for (let i = 0; i < n; i++) { was?.(); raum.schritt(0.05); } };
    const setzen = (q, x, z, eb) => { Object.assign(q, { x, z, ebene: eb, lp: 100, unten: false, schutzT: 0, regMs: 0, anim: 'stehen', fz: null, anBord: false }); q.queue.length = 0; };
    leeren(); for (const q of [...raum.transportflug.insassen]) raum.transportflug.raus(q); raum.transportflug.schritt = () => {}; lauf(2);
    // hinauf: nur an der Tür im 1. Obergeschoss
    setzen(l, D.unten.x, D.unten.z, 0); assert.equal(X.taste(sid), false, 'im Erdgeschoss gibt es die Tür nicht');
    setzen(l, D.unten.x, D.unten.z, 1); assert.equal(X.taste(sid), true); lauf(20); assert.equal(l.ebene, HD_EB); assert.ok(Math.hypot(l.x - D.oben.x, l.z - D.oben.z) < 1.5);
    // Begleiter: stehen im Haus im Obergeschoss und kommen nach
    const bots = raum.bots.botListe(); assert.equal(bots.length, 2); for (const [i, [, b]] of bots.entries()) setzen(b, D.unten.x + i * 0.7 * D.tuer.nz, D.unten.z - i * 0.7 * D.tuer.nx, 1);
    let oben = 0; for (let i = 0; i < 700 && oben < 2; i++) { leeren(); lauf(1); oben = bots.filter(([, b]) => b.ebene === HD_EB).length; } assert.equal(oben, 2, 'Begleiter auf dem Dach');
    for (const [, b] of bots) assert.equal(H.an(b.x, b.z), D);
    // hinunter
    setzen(l, D.oben.x, D.oben.z, HD_EB); assert.equal(X.taste(sid), true); lauf(20, leeren); assert.equal(l.ebene, 1); assert.ok(Math.hypot(l.x - D.unten.x, l.z - D.unten.z) < 1.6);
    let unten = 0; for (let i = 0; i < 700 && unten < 2; i++) { leeren(); lauf(1); unten = bots.filter(([, b]) => b.ebene !== HD_EB).length; } assert.equal(unten, 2, 'Begleiter wieder unten');
    // Schützen: nur im Feindgebiet, 70–190 m vom Spieler, höchstens 3 Dächer; sie sehen den Spieler, schießen, bleiben oben
    for (const [, b] of bots) setzen(b, raum.welt.start[0].x, raum.welt.start[0].z, 0);
    const f = raum.gegner.front, feind = H.liste.filter(q => jenseits(f, q.oben) > DACHPOSTEN.tief && H.posten(q).length > 3); assert.ok(feind.length > 5, `nur ${feind.length} Dächer im Feindgebiet`);
    T.hoechstens = 40; T.dachschuetzen = true; assert.ok(X.an); let P = null, ort = null;
    for (const q of feind) { const p = H.posten(q).find(o => raum.welt.innen.hausAn(o.fx + Math.sin(o.blick) * 80, o.fz + Math.cos(o.blick) * 80) < 0 && raum.welt.kollision.sichtfrei(o.x, o.z, o.fx + Math.sin(o.blick) * 80, o.fz + Math.cos(o.blick) * 80, HD_EB, 0)); if (!p) continue; ort = { x: p.fx + Math.sin(p.blick) * 80, z: p.fz + Math.cos(p.blick) * 80 }; setzen(l, ort.x, ort.z, 0); leeren(); P = X.besetzen(q, [l], 2); break; }
    assert.ok(P && P.n === 2); const mann = () => [...zs.liste.values()].filter(z => z.dachP === P && !z.tot); let schuesse = 0; const senden = raum.gegner.senden.bind(raum.gegner); raum.gegner.senden = () => { schuesse += zs.schuesse.length; senden(); };
    let gesehen = 0, getroffen = 0; for (let i = 0; i < 500; i++) { setzen(l, ort.x, ort.z, 0); X.t = 9; lauf(1); if (mann().some(z => z.ziel)) gesehen++; if (l.lp < 100) getroffen++; for (const z of mann()) { assert.equal(z.ebene, HD_EB); assert.equal(H.an(z.x, z.z), P.D, 'bleibt auf dem Dach'); } }
    assert.ok(gesehen > 100, `gesehen ${gesehen}`); assert.ok(schuesse > 5, `Schüsse ${schuesse}`); console.log(`gesehen ${gesehen}, getroffen ${getroffen}, Schüsse ${schuesse}`); assert.equal(mann().length, 2);
    // Einschlag auf dem Dach trifft oben, nicht den Mann im Erdgeschoss darunter; ein Treffer im Zimmer nicht den auf dem Dach
    const z0 = mann()[0], u = P.D.unten; setzen(l, u.x, u.z, 1); const lp = l.lp; raum.einschlaege.sprengen(z0.x, z0.z, { radius: 4, soldat: 5, spieler: 60, haus: { hk: P.D.hk, eb: 0 } }); assert.ok(mann().includes(z0), 'Treffer im Zimmer lässt das Dach heil'); setzen(l, u.x, u.z, 1);
    // Rakete vom Boden an die Brüstung: trifft den Mann dahinter, nicht den im Obergeschoss darunter
    { const z1 = mann()[1], p = H.posten(P.D).reduce((q, w) => (Math.hypot(w.x - z1.x, w.z - z1.z) < Math.hypot(q.x - z1.x, q.z - z1.z) ? w : q)); Object.assign(z1, { x: p.x, z: p.z }); const n = [Math.sin(p.blick), Math.cos(p.blick)], d = [-n[0] * 0.95, 0.3, -n[1] * 0.95], kw = raum.kriegswaffen;
      setzen(l, u.x, u.z, 1); kw.einschlag({ b: { punkt: [p.fx + n[0] * 0.05, P.D.y + 0.6, p.fz + n[1] * 0.05], art: 'haus' }, d, wd: GEGNER_WAFFEN.rpg7.rakete, von: null, seite: 'bw', start: [ort.x, ort.z] }); assert.ok(!mann().includes(z1), 'Rakete an die Brüstung'); assert.equal(l.lp, lp, 'Obergeschoss heil');
      // in ein Stockwerk dazwischen: weder das Dach noch das Obergeschoss
      const yOG = raum.welt.innen.haeuser[P.D.hk].plan.og.yf, dort = kw.hausTreffer(p.fx + n[0] * 0.05, yOG + 6, p.fz + n[1] * 0.05, d); assert.equal(dort.hk, P.D.hk); assert.ok(dort.eb !== 1 && dort.eb !== HD_EB, `Ebene ${dort.eb}`);   // der Raketentreffer kann beide erwischt haben
      assert.equal(kw.hausTreffer(p.fx + n[0] * 0.05, yOG + 1.5, p.fz + n[1] * 0.05, d).eb, 1); assert.equal(kw.hausTreffer(p.fx + n[0] * 0.05, yOG - 1.5, p.fz + n[1] * 0.05, d).eb, 0); }
    raum.einschlaege.sprengen(z0.x, z0.z, 3); assert.ok(!mann().includes(z0), 'Artillerie aufs Dach trifft'); assert.equal(l.lp, lp, 'im Haus darunter geschützt');
    for (const z of mann()) zs.treffer(z, 99, z.x + 1, z.z, null, {}); setzen(l, ort.x, ort.z, 0); X.t = 0; X.schritt(0.05); assert.ok(!X.posten.includes(P)); assert.ok((X.leer.get(P.D.nr) ?? 0) > X.zeit, 'geräumt bleibt eine Weile leer');
    // von selbst: höchstens DACHPOSTEN.max, Abstand, dann abziehen
    leeren(); X.neuStart(); for (let i = 0; i < 12; i++) { X.t = 0; X.schritt(0.05); } assert.ok(X.posten.length >= 1 && X.posten.length <= DACHPOSTEN.max, String(X.posten.length)); console.log('von selbst besetzt:', X.posten.length);
    T.dachschuetzen = false; X.schritt(0.05); assert.equal(X.posten.length, 0); assert.equal([...zs.liste.values()].filter(z => z.dachP).length, 0);
    await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});
