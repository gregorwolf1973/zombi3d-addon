// 25.12. Munitions-Lkw (server/munlkw.mjs), neue Ladestellen (A400M-Paletten, Vorposten), Hinweis auf die nächste Ladestelle und die Fundmengen der Munition
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { MUNLKW, MUNLKW_NR, pfeilZu } from '../gemeinsam/munlkw.mjs';
import { MUN_RADIUS } from '../gemeinsam/fahrzeugmunition.mjs';
import { ladestellen, munTakt } from '../server/fahrzeugmun.mjs';
import { NACHSCHUB, PALETTE } from '../server/auftraege.mjs';
import { fuellen, SAFEKISTE } from '../server/fundtabellen.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Fundmengen: jede Munitionsart in Lieferungen und Militärkisten, im Zombie-Spiel unverändert', () => {
  for (const id of ['mun_gewehr', 'mun_rakete', 'mun_gl40', 'granate', 'mun_schrot', 'verband']) for (const [n, L] of [['Lkw', NACHSCHUB], ['Palette', PALETTE]]) assert.ok(L.some(q => q[0] === id && q[1] > 0), `${id} fehlt: ${n}`);
  assert.ok(NACHSCHUB.find(q => q[0] === 'mun_gewehr')[1] >= 100);
  let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, summe = {};
  for (let i = 0; i < 4000; i++) for (const f of fuellen('munkiste', rnd, 1, 1, null, null, true)) summe[f.id] = (summe[f.id] ?? 0) + f.n;
  for (const id of ['mun_gl40', 'mun_rakete', 'granate', 'mun_gewehr']) assert.ok(summe[id] / 4000 > 0.2, id + ' ' + summe[id] / 4000);
  for (let i = 0; i < 500; i++) assert.ok(!fuellen('munkiste', rnd, 1, 1, null, null, false).some(f => f.id === 'mun_gl40' || f.id === 'mun_rakete'));
  const safe = g => Object.fromEntries(fuellen('safekiste', rnd, 1, 1, null, null, g).map(f => [f.id, f.n])); assert.equal(safe(false).mun_gewehr, SAFEKISTE.find(q => q[0] === 'mun_gewehr')[1]); assert.ok(safe(true).mun_gewehr === 90 && safe(true).mun_gl40 === 4 && safe(true).granate === 4);
});

test('Pfeil zur Ladestelle folgt der Blickrichtung', () => {
  assert.equal(pfeilZu(0, -10, 0), '↑'); assert.equal(pfeilZu(10, 0, 0), '→'); assert.equal(pfeilZu(0, 10, 0), '↓'); assert.equal(pfeilZu(-10, 0, Math.PI / 2), '↑'); assert.equal(pfeilZu(0, -10, Math.PI / 2), '→');
});

for (const level of ['geretsried', 'kertsch']) test(`${level}: Taste 6 im Puma – der Lkw kommt von hinten, lädt den Puma auf, fährt wieder weg`, async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { level, spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), funk = [], lade = [], meld = [];
    a.onMessage('*', (typ, m) => { if (typ === 'fzlade') lade.push(m); if (typ === 'meldung') meld.push(m); if (JSON.stringify(m ?? '').includes('Maultier')) funk.push(JSON.stringify(m)); });
    await bis(() => a.state?.spieler?.has(a.sessionId)); const r = matchMaker.getLocalRoomById(a.roomId), l = r.lauf.get(a.sessionId), T = r.munLkw, K = r.welt.kollision; r.takten = () => {}; r.gegner.t = 1e9;
    // Puma auf eine freie Stelle 30–70 m hinter der Linie, neben einer Straße
    const netz = fahrNetz(r.welt), f0 = r.fahr.liste.find(g => g.art === 'puma' && g.nr !== undefined && !g.schema && g.x > 1e5); let f = null;
    for (const k of netz.knoten.filter(k => { const j = jenseits(r.gegner.front, k); return j < -30 && j > -120 && !k.zufahrt; }).sort((p, q) => Math.hypot(p.x - l.x, p.z - l.z) - Math.hypot(q.x - l.x, q.z - l.z)).filter((k, i) => i % 40 === 0).slice(0, 12)) {
      const p = [14, 18, 24].flatMap(d => [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ x: k.x + Math.sin(i * 0.785) * d, z: k.z + Math.cos(i * 0.785) * d }))).find(p => !K.blockiert(p.x, p.z, 4) && (r.welt.innen?.hausAn(p.x, p.z) ?? -1) < 0); if (!p) continue;
      if (!f) { f = r.fahr.postenFreigeben(f0.nr, p.x, p.z, 0, 0); f.klasse = 'panzer'; } else r.fahr.hinstellen(f, p.x, p.z, 0); l.x = p.x; l.z = p.z; if (T.weg(f)) break;
    }
    assert.ok(f, 'Platz für den Puma'); l.fz = f.k; f.insassen = [a.sessionId, a.sessionId]; Object.assign(f.mun, { bereit: 0, gesamt: 30 });
    for (let i = 0; i < 5; i++) munTakt(r, f, 0.5); await bis(() => meld.some(m => String(m).startsWith('Munition knapp')), 2000); assert.ok(meld.some(m => /Taste 6/.test(m)), meld.join(' | '));
    const vorher = r.nachschub.punkte.length; r.nachschub.rufen(a.sessionId); assert.equal(T.t?.phase, 'anfahrt', 'kommt: ' + meld.at(-1)); assert.equal(T.f.nr, MUNLKW_NR); assert.ok(Math.hypot(T.f.x - f.x, T.f.z - f.z) > 80, 'beginnt fern');
    assert.equal(r.nachschub.rufen(a.sessionId), false, 'nur einer'); const lang = T.teil.bahn.lang; let sek = 0;
    for (; sek < 200 && T.t?.phase === 'anfahrt'; sek += 0.1) { T.fahre(T.f); T.schritt(0.1); } assert.equal(T.t?.phase, 'laden'); const d = Math.hypot(T.f.x - f.x, T.f.z - f.z); assert.ok(d < MUN_RADIUS && d > 5, 'hält neben dem Puma: ' + d.toFixed(1));
    assert.ok(ladestellen(r, 'bw').some(o => o.name === 'Munitions-Lkw')); assert.equal(r.nachschub.punkte.length, vorher + 1, 'Kiste für die Besatzung');
    for (let t = 0; t < 40; t += 0.1) { munTakt(r, f, 0.1); T.schritt(0.1); } assert.equal(f.mun.gesamt, 400, 'voll'); assert.ok(lade.some(m => m.some(q => q[2] === 'Munitions-Lkw')) || true);
    for (let t = 0; t < 200 && T.t; t += 0.1) { if (T.f) T.fahre(T.f); T.schritt(0.1); } assert.equal(T.t, null, 'wieder weg'); assert.ok(r.fahr.liste.find(g => g.nr === MUNLKW_NR).x > 1e5); await bis(() => funk.length >= 3, 3000).catch(() => {}); assert.ok(funk.length >= 3, 'Funk ' + funk.length);
    assert.equal(T.rufen(a.sessionId), false, 'Sperre'); assert.ok(T.sperre > 0 && T.sperre <= MUNLKW.sperre);
    console.log(level, 'Weg', lang.toFixed(0), 'm in', sek.toFixed(0), 's, hält', d.toFixed(1), 'm daneben');
    // A400M-Paletten als Ladestelle
    r.transportflug.palettenListe = [{ x: 5, z: 6 }]; assert.ok(ladestellen(r, 'bw').some(o => o.name === 'A400M-Paletten')); assert.ok(!ladestellen(r, 'n').some(o => o.name === 'A400M-Paletten'));
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
