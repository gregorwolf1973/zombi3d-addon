// 0.91.2 Artillerie (Gregor): 3 Salven zu 20 Schuss, dann 5 min Nachladen; im Umkreis von 20 m überlebt niemand ohne Deckung, Autos zerstört,
// Panzer schwer beschädigt; sind Panzer im Ziel, fällt jede zweite Granate auf sie; viele Leute: über die Gruppe verteilt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { SCHLAG, ART } from '../server/aufklaerung.mjs';
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('0.91.2 Artillerie: Magazin, Wirkung, Zielwahl', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufklaerung; A.beginn = -1e9;   // 0.99.11 ohne Schonzeit
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true;
    const o = offenerPlatz(40); l.x = o.x + 300; l.z = o.z + 300;
    // Magazin (8.12. Artillerieregel: geschossen wird nur gegen Überzahl – am Ziel steht darum ein Feind der Seite N, server/artillerieregel.mjs)
    const ZS = raum.zombies; Object.assign(ZS.spawn(o.x + 500, o.z + 500, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { puppe: true, seite: 'n' });
    A.uhr ??= 0; const auftrag = () => A.auftrag({ drohne: null, seite: 'bw', x: o.x + 500, z: o.z + 500, t: -100, n: 0 });
    assert.ok(auftrag() && !auftrag(), '1. Salve, dann kurz warten');
    for (let i = 2; i <= SCHLAG.salven; i++) { A.uhr += SCHLAG.abstand + 0.1; assert.ok(auftrag(), i + '. Salve'); }
    A.uhr += SCHLAG.abstand + 0.1; const leer = auftrag(); assert.ok(!leer && A.frei('bw') > SCHLAG.nachladen - 20, 'leer: 5 min nachladen ' + JSON.stringify({ leer, frei: A.frei('bw'), uhr: A.uhr, mag: A.mag }));
    A.uhr += SCHLAG.nachladen; assert.equal(A.salvenRest('bw'), SCHLAG.salven, 'nachgeladen');
    assert.equal(A.feuer[0].walze, SCHLAG.salve); A.feuer.length = 0;
    // Wirkung: Soldat 20 m tot, 55 m (außerhalb der Splitter) lebt – 13.12. tödlich bis ART.radius 25 m, Splitter bis 50 m
    const zs = raum.zombies, neu = (art, x, z) => Object.assign(zs.spawn(x, z, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0), { puppe: true, blick: 0, anim: ZA.stehen });
    const k = raum.welt.kollision, frei = (x, z) => !k.blockiert(x, z, 0.5) && k.sichtfrei(o.x, o.z, x, z, 0);
    const nah = neu('g_s1', o.x + 20, o.z), fern = neu('g_s1', o.x + ART.splitter.radius + 5, o.z);
    assert.ok(frei(nah.x, nah.z) && frei(fern.x, fern.z), 'freies Feld');
    A.knall(o.x, o.z, ART.staerke, 'bw');
    assert.ok(nah.tot || !zs.liste.has(nah.id), 'in 20 m tot'); assert.ok(!fern.tot, 'außerhalb der Splitter lebt');
    // Fahrzeuge: Auto zerstört, Panzer schwer beschädigt
    const kw = raum.kriegswaffen, drin = (x, z) => raum.welt.kollision.grenze?.innen?.(x, z) ?? true, auto = raum.fahr.liste.find(g => !kw.istPanzer(g) && !g.platt && g.x < 1e5 && drin(g.x + 8, g.z));
    assert.ok(auto, 'Auto da'); if (auto) { const x = auto.x + 8, z = auto.z; A.knall(x, z, ART.staerke, 'n'); assert.ok(auto.platt, 'Auto zerstört ' + JSON.stringify({ art: auto.art, x: auto.x, zivil: auto.zivil, drin: kw.fahrzeuge().some(e => e.g === auto), grenze: raum.welt.kollision.grenze?.innen?.(x, z) })); }
    const pz = kw.fahrzeuge().find(e => kw.istPanzer(e.f) && !e.g?.platt && !e.f.zerstoert);
    assert.ok(pz, 'Panzer da'); if (pz) {
      const vor = kw.schaden.get(pz.g ?? pz.f) ?? 0; kw.artillerieTreffer(pz.f.x + 2, pz.f.z);
      const nach = kw.schaden.get(pz.g ?? pz.f) ?? 0; assert.ok(nach - vor >= 0.7 * ({ leopard: 100, t80: 100 }[pz.f.art] ?? 25), 'Volltreffer: schwer beschädigt ' + (nach - vor));
    }
    // Zielwahl: viele Leute → über die Gruppe verteilt
    for (const z of [...zs.liste.values()]) zs.liste.delete(z.id);
    const gruppe = [0, 1, 2, 3, 4].map(i => neu('g_s1', o.x + 30 + i * 6, o.z + (i % 2) * 6));
    const pkt = Array.from({ length: 200 }, () => A.zielpunkt({ seite: 'bw', x: o.x + 42, z: o.z + 3 }, SCHLAG.streu));
    const beiJedem = gruppe.every(g => pkt.some(([x, z]) => Math.hypot(x - g.x, z - g.z) < ART.gruppeStreu));
    assert.ok(beiJedem, 'jeder in der Gruppe bekommt Granaten in seine Nähe');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
