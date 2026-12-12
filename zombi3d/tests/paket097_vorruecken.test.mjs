// 0.97.0 Infanterie rückt mit Panzern vor (server/vorruecken.mjs): BW Panzer vorn, Infanterie im Gänsemarsch dahinter, langsam, wartet, hält bei Kontakt;
// N: Infanterie sitzt auf, sitzt bei Kontakt/Ziel/Zerstörung ab, oft ohne Infanterie; Begleitinfanterie bevorzugt Panzerabwehrschützen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { KOLONNE } from '../server/kolonne.mjs';
import { VOR } from '../server/vorruecken.mjs';
import { ZOMBIE_TYPEN, zombieMerkmal, MERKMAL_SITZT } from '../gemeinsam/regeln.mjs';
import { sitzplaetze, deckHoehe } from '../gemeinsam/vorruecken.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Einstellung: Vorrücken an im Krieg, Sitzplätze und Deckhöhen', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.vorruecken, true);
  assert.ok(sitzplaetze('t80').length >= 5); assert.ok(deckHoehe('t80') > 1.2 && deckHoehe('leopard') > 1.4);
  assert.equal(zombieMerkmal({ reiter: {} }) & MERKMAL_SITZT, MERKMAL_SITZT);
});

test('Vorstoß: BW Panzer vorn + Gänsemarsch, N aufgesessen/ohne, Absitzen, Zerstörung, PzAbw-Vorrang', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), vs = []; a.onMessage('vs', m => vs.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), id = a.sessionId, l = raum.lauf.get(id), f = raum.gegner.front, k = raum.welt.kollision, V = raum.vorruecken;
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, vorruecken: false }); l.suUnsterblich = true;
    const netz = fahrNetz(raum.welt), platz = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -60 && jenseits(f, q) > -160 && !k.blockiert(q.x + 6, q.z, 1.5)) ?? netz.knoten[0];
    const o = { x: platz.x + 6, z: platz.z }, stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; };
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(); if (bisDa?.()) return true; } return false; };
    const neu = () => { V.neuStart(); raum.kolonnen.neuStart(); for (const z of [...raum.zombies.liste.values()]) raum.zombies.liste.delete(z.id); };
    stellen(); takt(0.5);

    // 1. BW: Panzer vorn, Infanterie dahinter in Reihe, langsam
    const vB = V.starten('bw', l); assert.ok(vB, 'BW-Vorstoß'); assert.ok(['leopard', 'marder', 'puma'].includes(vB.fz.art), vB.fz.art);
    vB.bebautT = 1e9; vB.voraus = false;
    for (const z of V.mitglieder(vB)) z.lp = z.lpMax = 1e6;   // die Welt hat Feuer von Posten: nicht sterben
    assert.equal(vB.trupps.length, 1); assert.ok(V.mitglieder(vB).length >= 5, 'Infanterie: ' + V.mitglieder(vB).length);
    let vmax = 0, dicht = 0, hinten = 0, n = 0;
    takt(30, () => { const K = vB.K; vmax = Math.max(vmax, K.v); if (K.phase !== 'fahrt') return true; return false; });
    assert.ok(vB.K.phase === 'fahrt' || vB.kontakt !== null, 'Phase ' + vB.K.phase);
    assert.ok(vmax <= Math.max(VOR.tempo, VOR.tempoFern) + 0.05, `Tempo begrenzt: ${vmax.toFixed(2)} ≤ ${VOR.tempoFern}`);
    assert.ok(VOR.tempo < KOLONNE.tempo / 3, 'viel langsamer als eine Kolonne');
    if (vB.K.phase === 'fahrt') {
      for (let i = 0; i < 20 * 20 && vB.K.phase === 'fahrt'; i++) {
        vB.bebautT = 1e9; vB.voraus = false;   // 0.99.153 Paket G: hier das offene Gelände (Infanterie hinter dem Panzer); bebaut = vorn prüft paket099153_g_haeuserkampf
        takt(0.05); const fz = vB.fz, g = vB.trupps[0].glieder ?? []; if (vB.kontakt !== null || g.length < 5 || vB.K.v < 0.3) continue; n++;
        const ux = Math.sin(fz.w), uz = Math.cos(fz.w);
        if (g.every(z => (z.x - fz.x) * ux + (z.z - fz.z) * uz < 0)) hinten++;
        if (g.every(z => Math.hypot(z.x - fz.x, z.z - fz.z) < (fz.l ?? 7) / 2 + 9)) dicht++;   // 9.12. Haufen im Wannenschatten statt Einzelfile: alle dicht am Heck
      }
      if (n > 20) { assert.ok(hinten / n > 0.9, `alle hinter dem Panzer ${hinten}/${n}`); assert.ok(dicht / n > 0.6, `Haufen dicht am Panzer ${dicht}/${n}`); }
    }
    // 0.99.37 Gregor: der Panzer wartet nicht mehr, wenn die Infanterie zurückfällt (keine Wartezeit an Kreuzungen), er fährt langsam weiter
    vB.kontakt = null; vB.K.phase = 'fahrt'; vB.reihe = true;
    const zuruck = () => { for (const z of V.mitglieder(vB)) { const ux = Math.sin(vB.fz.w), uz = Math.cos(vB.fz.w); z.x = vB.fz.x - ux * 40; z.z = vB.fz.z - uz * 40; } };
    takt(6, () => { zuruck(); vB.kontakt = null; return false; }); assert.ok(vB.K.tempo > 0 && vB.K.v > 0.3, 'fährt weiter: ' + vB.K.v.toFixed(2) + ' tempo ' + vB.K.tempo + ' phase ' + vB.K.phase + ' lebend ' + V.mitglieder(vB).length + ' kontakt ' + vB.kontakt);

    // 2. Kontakt: ein Feindsoldat nahe → Halt, Infanterie geht in Deckung
    neu(); const vK = V.starten('bw', l); assert.ok(vK); for (const z of V.mitglieder(vK)) z.lp = z.lpMax = 1e6; takt(1);
    const t = vK.trupps[0], fz = vK.fz;
    raum.gegner.trupp(raum.gegner.spieler('n'), 3, 0, false, false, 'n', { x: fz.x + Math.sin(fz.w) * 60, z: fz.z + Math.cos(fz.w) * 60 });
    for (const z of raum.gegner.soldaten('n')) z.lp = z.lpMax = 1e6;   // 0.99.153 Paket G: geht die Infanterie voraus, fiele der Feind sonst, ehe jemand in Deckung ist
    t.gesehen = { id: id, x: fz.x + Math.sin(fz.w) * 60, z: fz.z + Math.cos(fz.w) * 60, e: 0, t: raum.zombies.zeit };
    takt(25, () => vK.kontakt !== null && V.mitglieder(vK).some(z => z.s.deckung));
    assert.ok(vK.kontakt !== null, 'Kontakt erkannt'); assert.equal(vK.K.tempo, 0, 'Panzer hält'); assert.equal(vK.reihe, false, 'Reihe aufgelöst');
    assert.ok(V.mitglieder(vK).some(z => z.s.deckung || z.s.absitzen || z.ziel), 'Infanterie in Deckung/Gefecht');
    assert.ok(t.vorrueck === vK);

    // 3. N: aufgesessen, sitzen auf dem Fahrzeug, fahren mit, Absitzen bei Kontakt
    neu(); const vN = V.starten('n', l, { mit: true }); assert.ok(vN, 'N-Vorstoß'); assert.equal(vN.fz.art, 't80');
    assert.ok(vN.reiter.length >= 3 && vN.reiter.length <= 5, 'Aufgesessene: ' + vN.reiter.length);
    const naheAmFz = () => vN.reiter.every(z => Math.hypot(z.x - vN.fz.x, z.z - vN.fz.z) < 6 && z.reiter && z.deck > 1);
    assert.ok(naheAmFz(), 'sitzen auf dem Fahrzeug'); assert.ok(vN.reiter.every(z => zombieMerkmal(z) & MERKMAL_SITZT));
    const x0 = vN.fz.x, z0 = vN.fz.z; takt(3, () => { for (const z of vN.reiter) { z.s.druck = 0; z.lp = z.lpMax; } return false; }); assert.ok(Math.hypot(vN.fz.x - x0, vN.fz.z - z0) > 2, 'fährt');
    assert.ok(vN.reiter.length === 0 || naheAmFz(), 'Aufgesessene bewegen sich mit'); assert.ok(vN.K.v <= VOR.tempoReiter + 0.05, 'Tempo ' + vN.K.v + ' ' + vN.K.phase + ' reiter ' + vN.reiter.length + ' kontakt ' + vN.kontakt);
    await bis(() => vs.some(m => m.length), 1500); assert.ok(vs.some(m => m.length >= 3 && m[0].length === 6), 'Sitzdaten im Netz');
    if (vN.reiter.length) {
      const reiter = [...vN.reiter];
      if (Math.hypot(l.x - vN.fz.x, l.z - vN.fz.z) > VOR.haltNah) { vN.K.phase = 'halt'; takt(0.1, () => { for (const z of vN.reiter) z.s.druck = 0; return false; }); assert.ok(vN.reiter.length > 0, '0.99.22 Halt ohne Feind in der Nähe: bleiben sitzen'); }
      vN.K.phase = 'halt'; reiter[0].s.druck = 1; takt(0.1); takt(1);   // 0.99.22 Beschuss: absitzen
      assert.equal(vN.reiter.length, 0, 'abgesessen bei Kontakt'); assert.ok(reiter.every(z => !z.reiter && !z.deck), 'nicht mehr am Fahrzeug');
      takt(2); assert.ok(reiter.every(z => z.s.deckung || z.s.absitzen || z.ziel || z.s.suchPause > 0), 'beziehen Stellung (Deckungssuche läuft)'); takt(13); assert.ok(reiter.some(z => z.s.deckung || z.ziel || Math.hypot(z.x - vN.fz.x, z.z - vN.fz.z) > 4), 'gehen in Stellung'); assert.ok(reiter.every(z => !zombieMerkmal(z) || !(zombieMerkmal(z) & MERKMAL_SITZT)));
      await bis(() => vs.at(-1)?.length === 0, 1500); assert.equal(vs.at(-1).length, 0, 'Sitzdaten leer');
    }

    // 4. am Ziel absitzen
    neu(); const vZ = V.starten('n', l, { mit: true }); assert.ok(vZ && vZ.reiter.length); vZ.K.s = vZ.K.bahn.lang - VOR.ziel + 3; takt(0.5);
    assert.equal(vZ.reiter.length, 0, 'am Ziel abgesessen');

    // 5. Zerstörung: Aufgesessene fallen ab, Sturzschaden
    neu(); const vX = V.starten('n', l, { mit: true }); assert.ok(vX && vX.reiter.length); const rs = [...vX.reiter]; takt(0.5);
    raum.kriegswaffen.panzerTreffer({ g: vX.fz, f: vX.fz }, 1e4, [1, 0, 0], null); takt(0.5);
    assert.ok(vX.fz.platt, 'Panzer zerstört'); assert.ok(rs.every(z => !z.reiter), 'abgesprungen');
    assert.ok(rs.every(z => z.tot || z.lp < z.lpMax), 'Sturzschaden'); assert.ok(rs.some(z => !z.tot), 'nicht alle tot (Sturz ≠ Explosion)');

    // 6. N ohne Infanterie: kommt trotzdem vor, mit Kolonnentempo; Anteil über rnd
    neu(); V.rnd = () => 0.1; const vO = V.starten('n', l); assert.ok(vO, 'ohne'); assert.equal(vO.ohne, true); assert.equal(V.mitglieder(vO).length, 0); assert.equal(vO.K.tempo, undefined);
    const s0 = vO.K.s; takt(10); assert.ok(vO.K.s > s0 + 10 || vO.K.phase !== 'fahrt', 'fährt ohne Infanterie vor'); assert.ok(vO.K.v <= KOLONNE.tempo + 0.01);
    neu(); V.rnd = () => 0.9; const vM = V.starten('n', l); assert.equal(vM.ohne, false); V.rnd = Math.random; neu();

    // 7. Begleitinfanterie (BW) nimmt zuerst den Panzerabwehrschützen aufs Korn
    const p = offenerPlatz(40), spawn = (art, x, zz, seite) => Object.assign(raum.zombies.spawn(x, zz, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0), { seite });
    l.x = p.x + 100; l.z = p.z; const halten = () => { l.x = p.x + 100; l.z = p.z; l.ebene = 0; l.queue.length = 0; };
    const tr = { ziel: null, art: 'angriff', seite: 'bw', staerke: 1, vorrueck: {} };
    const bw = spawn('b_s1', p.x, p.z, 'bw'); bw.trupp = tr; raum.gegner.trupps.push(tr);
    const ak = spawn('g_s1', p.x + 18, p.z, 'n'), rpg = spawn('g_s6', p.x + 30, p.z + 4, 'n'), fest = () => { for (const q of [ak, rpg]) { q.lp = 1e6; q.s.reak = 1e6; } };
    let wahl = null;
    for (let i = 0; i < 60 && !wahl; i++) { fest(); halten(); raum.schritt(0.05); if (bw.ziel) wahl = bw.ziel; }
    if (wahl) assert.equal(wahl, '~s' + rpg.id, 'RPG-Schütze zuerst (' + wahl + ')');
    else assert.fail('kein Ziel gewählt');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
