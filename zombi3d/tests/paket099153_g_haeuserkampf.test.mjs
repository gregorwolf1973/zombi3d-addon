// 0.99.153 Paket G (Gregor 11.12.): Häuserkampf.
// 1. „Ein Trupp tritt auf der Stelle bzw. bleibt an engen Treppen hängen“ – drei Ursachen:
//    a) hohe Hecken und Mauern fehlten im Wegfeld (server/wegfeld.mjs nahMaske): Wege führten hindurch, der Trupp lief davor auf der Stelle;
//    b) Gänsemarsch (server/gegner_ki.mjs reiheFolgen): der Platz lag hinter dem BLICK des Vordermanns – stand der und sah sich um, lief die Reihe im Kreis auf der Stelle;
//    c) Fensterposten der Hausbesatzung über der Treppenöffnung (server/gegner_stellung.mjs): der Mann rutschte auf die Treppe und stand dort für immer im Weg.
// 2. In bebautem Gebiet geht die Infanterie der Bundeswehr 10–20 m VOR dem Panzer (server/vorruecken.mjs), im offenen Gelände wie bisher dahinter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { FAHRZEUGE, weltZuLokal } from '../gemeinsam/fahrzeuge.mjs';
import { ZA, ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { VOR, vorausPlatz, gebaeudeNah, haufenPlatz } from '../server/vorruecken.mjs';
import { reiheFolgen, REIHE } from '../server/gegner_ki.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { wegeVon } from '../server/ki_weg.mjs';
import { welt, freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Wegfeld kennt hohe Hecken und Mauern: keine freie Zelle mehr, deren Mitte in einer Hecke steckt; der Weg führt um die Hecke herum', () => {
  const k = welt.kollision, wf = welt.wegfeld, hoch = k.zaeune.seg.filter((s, i) => !s.kletter && !k.zaeune.weg[i]);
  assert.ok(hoch.length > 100, 'hohe Hecken/Mauern in der Welt: ' + hoch.length);
  let geprueft = 0, falsch = 0;
  for (const s of hoch) for (const f of [0.1, 0.5, 0.9]) {
    const c = wf.zelle(s.x0 + s.dx * f, s.z0 + s.dz * f); if (c < 0) continue;
    const i = c % wf.n, j = (c - i) / wf.n, x = i - wf.ox + 0.5, z = j - wf.oz + 0.5;
    if (!k.blockiert(x, z, ZOMBIE_RADIUS + 0.05, 0, UEBER_STAEMME)) continue;   // die Zellmitte selbst ist frei (dann sperrt die Kante)
    geprueft++; if (!wf.zu(c)) falsch++;
  }
  assert.ok(geprueft > 100, 'geprüfte Zellen: ' + geprueft);
  assert.equal(falsch, 0, `Zellen in hohen Hecken/Mauern, die das Wegfeld für frei hielt: ${falsch} von ${geprueft}`);
  // die Stelle aus dem Spiel (Hecke nordöstlich von (−617, 143)): der eigene Weg von Süden nach Norden geht nicht mehr durch die Hecke
  const wege = wegeVon(wf); wege.neuerTick();
  const r = wege.suche(-618.5, 145.5, -617.5, 136.5); assert.ok(r, 'Weg gefunden');
  for (const p of r.punkte) assert.ok(!k.blockiert(p.x, p.z, ZOMBIE_RADIUS, 0, UEBER_STAEMME), `Wegpunkt (${p.x}, ${p.z}) ist frei`);
});

test('Hausbesatzung: kein Fensterposten auf der Treppe oder über der Treppenöffnung', () => {
  const innen = welt.innen, k = welt.kollision; let posten = 0, haeuser = 0;
  for (const h of innen.haeuser) {
    const T = h.treppe; if (!T || !h.plan) continue; haeuser++;
    for (const eb of [0, 1]) for (const seite of ['n', 'bw']) for (const p of stellungsPosten(innen, h, eb, k, seite)) {
      posten++;
      for (const [dx, dz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) assert.equal(innen.fortschritt(T, p.x + dx, p.z + dz), null, `Haus ${h.nr} Geschoss ${eb}: Posten (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) liegt auf der Treppe`);
    }
  }
  assert.ok(haeuser > 50 && posten > 500, `${haeuser} Häuser mit Treppe, ${posten} Posten`);
});

// ---- Gänsemarsch ----
const ctxVon = () => ({ zeit: 1, dt: 0.05, rnd: Math.random, einst: { spielart: 'gefecht', truppen: {} }, kollision: welt.kollision, gelaende: welt.gelaende, innen: welt.innen, wegfeld: welt.wegfeld, wege: wegeVon(welt.wegfeld), spieler: new Map(), alle: () => [] });
const soldat = (id, x, z, blick = 0) => ({ id: String(id), x, z, ebene: 0, blick, anim: ZA.stehen, soldat: 'b_s1', seite: 'bw', tickNr: 0, s: { druck: 0 } });

test('Gänsemarsch: steht der Vordermann und sieht sich um, bleibt der Hintermann stehen (lief vorher im Kreis auf der Stelle)', () => {
  const o = offenerPlatz(12), ctx = ctxVon(), vorn = soldat(1, o.x, o.z, 0), z = soldat(2, o.x, o.z - 3, 0);
  // aufschließen: der Hintermann kommt an den Platz hinter dem Vordermann
  for (let i = 0; i < 200; i++) { ctx.zeit += 0.05; z.tickNr++; reiheFolgen(z, vorn, ctx, 0.05); }
  assert.ok(Math.hypot(z.x - vorn.x, z.z - vorn.z) < REIHE.abstand + 0.2, 'aufgeschlossen: ' + Math.hypot(z.x - vorn.x, z.z - vorn.z).toFixed(2));
  assert.equal(z.anim, ZA.stehen, 'steht am Platz');
  // der Vordermann steht und dreht sich alle 2 s in eine andere Richtung (wie am Marschziel): der Hintermann rührt sich nicht
  const x0 = z.x, z0 = z.z; let weg = 0, geht = 0;
  for (let i = 0; i < 400; i++) { if (i % 40 === 0) vorn.blick = (i / 40) * 2.3; ctx.zeit += 0.05; z.tickNr++; const ax = z.x, az = z.z; reiheFolgen(z, vorn, ctx, 0.05); weg += Math.hypot(z.x - ax, z.z - az); if (z.anim === ZA.gehen) geht++; }
  assert.ok(weg < 0.3, `Hintermann lief ${weg.toFixed(2)} m um den stehenden Vordermann herum`);
  assert.equal(geht, 0, 'kein Gehen auf der Stelle');
  assert.ok(Math.hypot(z.x - x0, z.z - z0) < 0.2);
});

test('Gänsemarsch: geht der Vordermann, folgt der Hintermann auf dessen Spur im Abstand; vor einem Hindernis steht er, statt auf der Stelle zu gehen', () => {
  const o = offenerPlatz(12), ctx = ctxVon(), vorn = soldat(1, o.x - 8, o.z, Math.PI / 2), z = soldat(2, o.x - 8.75, o.z, Math.PI / 2);
  let dmax = 0, dmin = 9;
  for (let i = 0; i < 240; i++) {   // 12 s mit 1,3 m/s nach Osten, dann nach Norden abbiegen
    const w = i < 120 ? Math.PI / 2 : 0; vorn.blick = w; vorn.x += Math.sin(w) * 1.3 * 0.05; vorn.z += Math.cos(w) * 1.3 * 0.05; vorn.anim = ZA.gehen;
    ctx.zeit += 0.05; z.tickNr++; reiheFolgen(z, vorn, ctx, 0.05);
    const d = Math.hypot(z.x - vorn.x, z.z - vorn.z); if (i > 20) { dmax = Math.max(dmax, d); dmin = Math.min(dmin, d); }
  }
  assert.ok(dmax < REIHE.abstand + 0.5 && dmin > 0.3, `Abstand ${dmin.toFixed(2)}…${dmax.toFixed(2)} m`);
  // Hintermann hinter einer hohen Hecke eingesperrt (alle Wege blockiert): er steht, die Animation ist nicht „gehen“
  const zu = { ...welt.kollision, blockiert: () => true, bewege: (x, zz) => [x, zz], sichtfrei: () => false, ebeneNach: () => 0, zaunKlettern: () => false, stammTrifft: () => false, staemme: [], steigAuf: () => false };
  const c2 = { ...ctxVon(), kollision: zu, innen: null, wege: null, wegfeld: null }, a = soldat(3, 0, 0, 0), b = soldat(4, 0, -2.5, 0); a.spur = { x: 0, z: -0.75, e: 0 };
  let geht = 0; for (let i = 0; i < 200; i++) { c2.zeit += 0.05; b.tickNr++; reiheFolgen(b, a, c2, 0.05); if (i > 60 && b.anim === ZA.gehen) geht++; }
  assert.equal(geht, 0, 'eingesperrt: steht statt auf der Stelle zu gehen');
});

// ---- Infanterie vor dem Panzer ----
test('Plätze vor dem Panzer: 10–20 m vor dem Bug, zwei Reihen an den Straßenrändern; bebaut = genug Gebäude im Umkreis', () => {
  const b = FAHRZEUGE.leopard.b;
  for (const n of [1, 2, 5, 6, 8]) {
    const P = Array.from({ length: n }, (_, i) => vorausPlatz(i, n, b));
    for (const [lang, quer, seite] of P) { assert.ok(lang >= VOR.vorn[0] - 1e-9 && lang <= VOR.vorn[1] + 1e-9, `n=${n}: ${lang.toFixed(1)} m vor dem Bug`); assert.ok(Math.abs(quer) >= b / 2 + 0.8, 'neben der Wanne'); assert.equal(Math.sign(quer), seite); }
    if (n >= 2) assert.ok(P.some(p => p[1] > 0) && P.some(p => p[1] < 0), 'beide Straßenseiten');
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]) > 1.5, 'Plätze nicht aufeinander');
  }
  assert.deepEqual(VOR.vorn, [10, 20]);
  assert.ok(haufenPlatz(0, b)[0] <= 0, 'offenes Gelände: Haufen hinter dem Heck wie bisher');
  const k = welt.kollision; let max = 0, min = 99;
  for (let x = -900; x <= 500; x += 50) for (let z = -800; z <= 620; z += 50) { const n = gebaeudeNah(k, x, z, VOR.bebautR); max = Math.max(max, n); min = Math.min(min, n); }
  assert.ok(max >= VOR.bebautN * 2, 'im Ort: ' + max + ' Gebäude im Umkreis'); assert.ok(min < VOR.bebautAus, 'im Freien: ' + min);
});

test('Vorstoß der Bundeswehr: in bebautem Gebiet geht die Infanterie 10–20 m vor dem Panzer, im offenen Gelände dahinter; der Panzer überholt sie nicht', { timeout: 300000 }, async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front, k = raum.welt.kollision, V = raum.vorruecken;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, vorruecken: false, haeuserkampf: false }); l.suUnsterblich = true; l.suUnsichtbar = true;
    const netz = fahrNetz(raum.welt), platz = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -60 && jenseits(f, q) > -160 && !k.blockiert(q.x + 6, q.z, 1.5)) ?? netz.knoten[0];
    const o = { x: platz.x + 6, z: platz.z }, stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; l.lp = 100; l.unten = false; };
    stellen(); for (let i = 0; i < 10; i++) raum.schritt(0.05);
    const v = V.starten('bw', l); assert.ok(v, 'BW-Vorstoß');
    const F = FAHRZEUGE[v.fz.art], bug = (F.kv ?? 0) + (F.kl ?? F.l) / 2, heck = (F.kv ?? 0) - (F.kl ?? F.l) / 2;
    const messen = (bebaut, sek) => {
      let n = 0, vorn = 0, hinten = 0, vmax = 0, ueberholt = 0;
      for (let i = 0; i < sek * 20; i++) {
        v.bebautT = 1e9; v.voraus = bebaut;   // Gelände festhalten (die Erkennung prüft der Test oben)
        raum.schritt(0.05); stellen(); for (const z of V.mitglieder(v)) { z.lp = z.lpMax = 1e6; z.s.druck = 0; }
        if (!V.liste.includes(v) || v.kontakt !== null || v.K.phase !== 'fahrt' || i < sek * 20 * 0.6) continue;   // erst das letzte Stück werten: bis dahin haben sie ihre Plätze eingenommen
        const g = V.mitglieder(v), lang = g.map(z => weltZuLokal(v.fz, z.x, z.z)[0]); n++; vmax = Math.max(vmax, v.K.v);
        if (lang.filter(q => q > bug + 4 && q < bug + VOR.vorn[1] + 8).length >= g.length * 0.7) vorn++;
        if (lang.filter(q => q < heck + 1).length >= g.length * 0.7) hinten++;
        if (bebaut && lang.filter(q => q < bug).length > g.length / 2) ueberholt++;
      }
      return { n, vorn, hinten, vmax, ueberholt };
    };
    const B = messen(true, 60);
    assert.ok(B.n > 100, 'Fahrt ohne Kontakt gewertet: ' + JSON.stringify(B));
    assert.ok(B.vorn / B.n > 0.8, `bebaut: Infanterie vor dem Panzer ${B.vorn}/${B.n}`);
    assert.ok(B.ueberholt / B.n < 0.1, `der Panzer überholt die Infanterie nicht (${B.ueberholt}/${B.n})`);
    assert.ok(B.vmax <= VOR.tempo + 0.05, `bebaut: Schritttempo ${B.vmax.toFixed(2)} ≤ ${VOR.tempo}`);
    const O = messen(false, 45);
    if (O.n > 100) assert.ok(O.hinten / O.n > 0.8, `offenes Gelände: Infanterie hinter dem Panzer ${O.hinten}/${O.n}`);
    console.log('bebaut', JSON.stringify(B), 'offen', JSON.stringify(O));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
