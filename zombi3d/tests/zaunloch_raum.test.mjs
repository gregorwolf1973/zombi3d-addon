// 25.12. Löcher in Zäunen im laufenden Spiel (Kertsch): Handgranate, Granatpistole, Panzerfaust, Bordkanone am Betonzaun; Stand für Nachzügler und Speicherdatei
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { LOCH, ZK } from '../gemeinsam/zaeune.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { abwurf } from '../gemeinsam/granaten.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Betonzaun in Kertsch: jede Sprengwaffe des Spielers öffnet ihn, Kugeln nicht; der Stand bleibt', { timeout: 60000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zaunloch-')), ed = path.join(dir, 'einstellungen.json'); fs.writeFileSync(ed, JSON.stringify({ level: 'kertsch', spielart: { art: 'gefecht' }, schiessstand: { an: false }, bots: { anzahl: 0, afk: 0, vertretung: 0 } }));
  const port = await freierPort(), s = await starte({ port, leise: true, einstellungsDatei: ed, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), id = a.sessionId, w = raum.welt, zn = w.kollision.zaeune; raum.takten = () => {}; assert.equal(raum.einst.level, 'kertsch'); raum.zombies.liste.clear();
    const post = []; const alt = raum.broadcast.bind(raum); raum.broadcast = (t, m, ...r) => { post.push([t, m]); return alt(t, m, ...r); };
    // Betonstücke, vor denen 32 m freies, ebenes Feld liegt
    const boden = (x, z) => w.gelaende.hoeheAn(x, z), plaetze = [];
    zn.seg.forEach((q, k) => { if (q.sub !== ZK.BETON || zn.weg[k] || plaetze.length >= 6) return; const L = Math.sqrt(q.l2), mx = (q.x0 + q.x1) / 2, mz = (q.z0 + q.z1) / 2; if (plaetze.some(p => Math.hypot(p.mx - mx, p.mz - mz) < 30)) return;
      for (const v of [1, -1]) { const nx = -q.dz / L * v, nz = q.dx / L * v, x = mx + nx * 32, z = mz + nz * 32, y = boden(mx, mz) + 1.2, d = [-nx, 0, -nz]; if (w.kollision.blockiert(x, z, 0.4) || Math.abs(boden(x, z) + 1.5 - y - 0.3) > 0.8) continue;
        const m = [x, boden(x, z) + 1.5, z], r = [mx - x, y - m[1], mz - z], n = Math.hypot(...r); let frei = true; for (let t = 0.02; t < 0.96 && frei; t += 0.02) { const px = x + r[0] * t, pz = z + r[2] * t; frei = m[1] + r[1] * t > boden(px, pz) + 0.35 && !w.kollision.blockiert(px, pz, 0.35) && !(w.kollision.baeumeBei(px, pz, 0.6).length); } if (frei) { plaetze.push({ k, mx, mz, nx, nz, x, z, m, d: r.map(e => e / n) }); break; } } });
    assert.ok(plaetze.length >= 6, `nur ${plaetze.length} Plätze`); const [P, G, F, B, K1, K2] = plaetze, offen = p => zn.weg[p.k] === LOCH && !w.kollision.blockiert(p.mx, p.mz, 0.35);
    const lauf = t => { for (let q = 0; q < t; q += 0.05) { raum.kriegswaffen.schritt?.(0.05); raum.granaten?.schritt?.(0.05); } };
    // Handgranate, einen Meter vor dem Zaun
    const gr = abwurf('granate', P.mx + P.nx, P.mz + P.nz, boden(P.mx + P.nx, P.mz + P.nz), [0, 0, 0]); Object.assign(gr, { id: 1, von: id, y: boden(gr.x, gr.z) + 0.05 }); assert.ok(w.kollision.blockiert(P.mx, P.mz, 0.35)); raum.granaten.explodieren(gr); assert.ok(offen(P), 'Handgranate'); assert.ok(post.some(([t, m]) => t === 'wz' && m.zl?.includes(P.k)));
    // echte Schüsse aus 32 m
    for (const [p, waffe] of [[G, 'gl40'], [F, 'panzerfaust']]) { Object.assign(l, { x: p.x, z: p.z, ebene: 0 }); const g = raum.kriegswaffen.feuern(id, p.m, p.m, p.d, WAFFEN[waffe]); assert.ok(!g.blind && !g.luft, waffe); const D = Math.hypot(g.b.punkt[0] - p.mx, g.b.punkt[2] - p.mz); assert.ok(g.b.zaun !== undefined || D < 1.5, `${waffe}: Einschlag ${D.toFixed(1)} m neben dem Zaun, ${g.b.art}`); assert.ok(!offen(p)); raum.kriegswaffen.einschlag(g); assert.ok(zn.weg[g.b.zaun ?? p.k] === LOCH, waffe); }
    // Bordkanone: erst der fünfte Treffer
    const bahn = { art: 'boden', zaun: B.k, punkt: [B.mx, boden(B.mx, B.mz) + 1.2, B.mz] }; for (let i = 0; i < 4; i++) raum.zerst.einschlag(bahn, 'mk', B.d); assert.ok(!offen(B)); raum.zerst.einschlag(bahn, 'mk', B.d); assert.ok(offen(B), 'Bordkanone');
    // Panzerkanone trifft die Platte, Artillerie schlägt 2 m daneben ein; durch einen weichen Zaun fliegt die Panzergranate hindurch und lässt eine Lücke
    raum.zerst.einschlag({ ...bahn, zaun: K1.k, punkt: [K1.mx, boden(K1.mx, K1.mz) + 1.2, K1.mz] }, 'kanone', K1.d, K1.m); assert.ok(offen(K1), 'Kanone'); raum.einschlaege.ausloesen(K2.mx + K2.nx * 2, boden(K2.mx + K2.nx * 2, K2.mz + K2.nz * 2), K2.mz + K2.nz * 2, 2); assert.ok(offen(K2), 'Artillerie');
    const wk = zn.seg.findIndex((q, k) => q.sub === ZK.BLECH && !zn.weg[k] && q.l2 > 4), q = zn.seg[wk], L = Math.sqrt(q.l2), mx = (q.x0 + q.x1) / 2, mz = (q.z0 + q.z1) / 2, y = boden(mx, mz) + 1, r2 = [-q.dz / L, q.dx / L]; raum.zerst.einschlag({ art: 'luft', punkt: [mx + r2[0] * 1.2, y, mz + r2[1] * 1.2] }, 'kanone', [r2[0], 0, r2[1]], [mx - r2[0] * 1.2, y, mz - r2[1] * 1.2]); assert.equal(zn.weg[wk], LOCH, 'Blechzaun durchschlagen');
    const st = raum.zerst.stand(), n = [P, F, G, B].filter(p => st.zl.includes(p.k)).length; assert.ok(n >= 3); assert.ok(st.zl.every(k => st.z.includes(k)));
    zn.stellen(); const K = { ...st }; for (const k of K.z) zn.fallen(k, K.zl.includes(k) ? LOCH : 1); assert.deepEqual(raum.zerst.stand().zl, st.zl);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});
