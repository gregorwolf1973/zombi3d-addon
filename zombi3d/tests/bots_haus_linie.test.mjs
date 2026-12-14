// 13.12. Gregor: „Generell sollen nicht so viele Bots in Räume kommen“ (server/bots.mjs HAUS_FOLGEN: höchstens 2 folgen dem Menschen ins Haus, die anderen warten draußen)
// und „Linie halten: liegt die Linie direkt vor einem Haus, sollen die Bots an Fenstern in Richtung Feind wirken“ (server/auftraege.mjs abschnittPosten: höchstens 2 je Haus)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { HAUS_FOLGEN } from '../server/bots.mjs';
import { ABSCHNITT, abschnittLage, abschnittPunkt } from '../server/auftraege.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { freierPort, bis } from './hilfe.mjs';

async function raumMit(optionen) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, ...optionen } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
  const takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { f?.(); raum.schritt(0.1); l.lp = 100; l.unten = false; } };
  return { s, a, raum, l, takt };
}

test('Bots folgen dem Menschen höchstens zu zweit ins Haus, die übrigen warten draußen', async () => {
  const { s, a, raum, l, takt } = await raumMit({});
  try {
    const innen = raum.welt.innen, k = raum.welt.kollision, o = raum.welt.start[0];
    let wahl = null;   // Wohnhaus nahe dem Start mit freiem Platz im Erdgeschoss
    for (const [hk, h] of innen.haeuser.entries()) {
      if (!h.plan || h.plan.halle || h.plan.lager || !h.bbox) continue;
      const c = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }, d = Math.hypot(c.x - o.x, c.z - o.z); if (d > 400 || (wahl && d > wahl.d)) continue;
      const p = stellungsPosten(innen, h, 0, k, 'bw')[0]; if (p) wahl = { hk, h, p, d };
    }
    assert.ok(wahl, 'Haus gefunden');
    Object.assign(l, { x: wahl.p.x, z: wahl.p.z, ebene: 0 });
    const R = 10, c = { x: (wahl.h.bbox[0] + wahl.h.bbox[2]) / 2, z: (wahl.h.bbox[1] + wahl.h.bbox[3]) / 2 }, bots = [];
    for (let i = 0; i < 5; i++) {
      const id = raum.bots.neu(), bl = raum.lauf.get(id); bots.push(bl);
      for (let v = 0; v < 40; v++) { const w = i * 1.3 + v * 0.7, r = Math.max(wahl.h.bbox[2] - wahl.h.bbox[0], wahl.h.bbox[3] - wahl.h.bbox[1]) / 2 + R + v * 0.5, x = c.x + Math.sin(w) * r, z = c.z + Math.cos(w) * r; if (!k.blockiert(x, z, 0.5, 0) && innen.hausAn(x, z) < 0) { Object.assign(bl, { x, z, ebene: 0 }); break; } }
    }
    let hoechst = 0; takt(60, () => { hoechst = Math.max(hoechst, bots.filter(b => innen.hausAn(b.x, b.z) === wahl.hk).length); });
    const drin = bots.filter(b => innen.hausAn(b.x, b.z) === wahl.hk).length, nah = bots.filter(b => Math.hypot(b.x - c.x, b.z - c.z) < 40).length;
    console.log('drin', drin, 'höchstens', hoechst, 'nah', nah);
    assert.ok(drin >= 1 && drin <= HAUS_FOLGEN.max, 'höchstens zwei drin: ' + drin);
    assert.ok(hoechst <= HAUS_FOLGEN.max + 1, 'nie mehr als kurz einer zu viel: ' + hoechst);
    assert.ok(nah >= 4, 'die anderen warten am Haus: ' + nah);
  } finally { a.leave(); await s.gracefullyShutdown?.(false).catch(() => {}); }
});

test('Linie halten: Häuser an der Linie bekommen Fensterposten zum Feind (höchstens 2 je Haus), die Bots kommen dort an', async () => {
  const { s, a, raum, l, takt } = await raumMit({ spielart: 'gefecht' });
  try {
    raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 1, auftragPause: 10, auftragAbschnitt: 4, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0 });
    raum.gegner.t = 1e9; const A = raum.aufgaben;
    let q = null, d = null;
    for (let v = 0; v < 12; v++) {   // ein Abschnitt mit Fensterposten
      A.liste = []; A.pausen = []; q = A.ziehen('abschnitt'); d = q?.d; if (!d) continue;
      const tmp = { ...d }; delete tmp.posten; if ((d.posten ?? []).length >= 2) break;
    }
    assert.ok(d, 'Abschnitt');
    const mitte = abschnittPunkt(d, d.L / 2, -15); Object.assign(l, { ...mitte, ebene: 0 });
    for (let i = 0; i < 8; i++) { const id = raum.bots.neu(), bl = raum.lauf.get(id); Object.assign(bl, abschnittPunkt(d, d.L * (i + 0.5) / 8, -20), { ebene: 0 }); }
    takt(1);
    const P = d.posten ?? [];
    console.log('Fensterposten', P.length, 'Häuser', new Set(P.map(p => p.haus)).size);
    const je = new Map(); for (const p of P) je.set(p.haus, (je.get(p.haus) ?? 0) + 1);
    assert.ok([...je.values()].every(n => n <= ABSCHNITT.jeHaus), 'höchstens 2 je Haus');
    for (const p of P) assert.ok(Math.sin(p.blick) * d.nx + Math.cos(p.blick) * d.nz > 0.4, 'Fenster schaut zum Feind');
    const amFenster = [...raum.bots.botListe()].filter(([, , b]) => b.befehl?.ort?.blick != null);
    takt(120, () => { raum.gegner.t = 1e9; });
    const da = amFenster.filter(([, bl, b]) => Math.hypot(bl.x - b.befehl?.ort?.x, bl.z - b.befehl?.ort?.z) < 1.5 && (bl.ebene ?? 0) === (b.befehl?.ort?.ebene ?? 0));
    console.log('an Fenster geschickt', amFenster.length, 'angekommen', da.length, amFenster.map(([, bl, b]) => [Math.round(Math.hypot(bl.x - b.befehl?.ort?.x, bl.z - b.befehl?.ort?.z) * 10) / 10, bl.ebene ?? 0, b.befehl?.ort?.ebene]));
    if (P.length) { assert.ok(amFenster.length >= 1, 'Bots an Fenstern'); assert.ok(da.length >= Math.ceil(amFenster.length * 0.6), 'die meisten kommen an'); }
    for (const [, bl] of da) assert.ok(abschnittLage(d, bl).v > -ABSCHNITT.hausQuer - 15);
  } finally { a.leave(); await s.gracefullyShutdown?.(false).catch(() => {}); }
});
