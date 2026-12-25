// Paket 3a (9.12.): Häuserkampf-Fehler aus 0.98.0 (server/haeuserkampf.mjs) – Spieler-Bots im Stack, Granate ins Obergeschoss von der Treppe aus geworfen,
// kein Schritt auf der Stelle (Client) und kein endloses Warten an der Wand, Treppe hinauf auch in Haus 0 (Engstelle), Feind auf dem anderen Geschoss hält den Raum nicht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { HK } from '../server/haeuserkampf.mjs';
import { animDarstellung } from '../client/soldatlogik.mjs';
import { freierPort, bis } from './hilfe.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function aufbau(bots = 0) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), meldungen = []; a.onMessage('meldung', m => meldungen.push(m)); a.onMessage('funk', m => meldungen.push(m[0])); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), H = raum.haeuserkampf, innen = raum.welt.innen;
  raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false });
  l.suUnsterblich = true; l.suUnsichtbar = !bots; l.schutzT = 9999;   // mit Bots sichtbar: die Bots folgen nur sichtbaren Menschen
  return { s, raum, l, H, innen, meldungen };
}
// Haus 0: hinter der Tür zum Wohnzimmer das hohe Treppenende, Treppenfuß nur über die Küche (dort kreiste der Weg und das Hinaufgehen brach nach 45 s ab)
function haus0(raum, H) {
  const innen = raum.welt.innen, h = innen.haeuser.find(q => q.nr === 0), k = raum.welt.kollision;
  assert.ok(h && H.eingang(h) && h.plan.og && h.treppe, 'Haus 0 stürmbar');
  innen.setzeTuer(h.haustuer.id, 0); h.haustuer.hp = 100;
  return { h, eg: stellungsPosten(innen, h, 0, k, 'n'), og: stellungsPosten(innen, h, 1, k, 'n') };
}
function lauf(raum, H, l, S, D, sek, bisDa, jeTakt) {
  const stehen = () => { const p = H.punktWahl(D, [25], [0.6, -0.6, 1.2, 0]); l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; };
  for (let i = 0; i < sek * 20; i++) {
    raum.schritt(0.05); l.lp = 100; l.unten = false; stehen(); for (const z of H.mitglieder(S)) z.lp = z.lpMax = 1e7;
    jeTakt?.(); if (bisDa?.()) return true;
  }
  return false;
}

test('Darstellung: „geht“/„rennt“ ohne Bewegung zeigt den Stand (kein Schritt auf der Stelle)', () => {
  assert.equal(animDarstellung('gehen', 0), 'stehen');
  assert.equal(animDarstellung('rennen', 0.1), 'stehen');
  assert.equal(animDarstellung('gehen', 1.2), 'gehen');
  assert.equal(animDarstellung('rennen', 3), 'rennen');
  assert.equal(animDarstellung('gehen', undefined), 'gehen');
  assert.equal(animDarstellung('stehen', 0), 'stehen');
});

test('Haus 0: Treppe hinauf trotz Engstelle, Granate fliegt aus der Hand des Werfers auf der Treppe ins Obergeschoss', { timeout: 600000 }, async () => {
  const { s, raum, l, H, innen } = await aufbau();
  try {
    const w = haus0(raum, H), { h } = w, D = h.haustuer, T = h.treppe;
    raum.gegner.besatzung(raum.gegner.spieler('n'), 'n', { h, posten: w.og, eb: 1 });
    const wuerfe = [], alt = raum.granaten.wurfVon.bind(raum.granaten);
    raum.granaten.wurfVon = (z, st, ort, art, sk) => { const r = alt(z, st, ort, art, sk); if (r) wuerfe.push({ werfer: { x: z.x, z: z.z, ebene: z.ebene ?? 0 }, start: { ...st }, ort }); return r; };
    const knalle = [], altE = raum.granaten.explodieren.bind(raum.granaten); raum.granaten.explodieren = g => { knalle.push({ ebene: g.ebene, haus: innen.hausAn(g.x, g.z) }); return altE(g); };
    for (let i = 0; i < 10; i++) raum.schritt(0.05);
    const S = H.starten('bw', h); assert.ok(S, 'Sturm');
    const phasen = [S.phase], dauer = {}; let t = 0, t0 = 0;
    lauf(raum, H, l, S, D, 600, () => !H.liste.includes(S), () => { t += 0.05; if (S.phase !== phasen.at(-1)) { dauer[phasen.at(-1)] = t - t0; t0 = t; phasen.push(S.phase); } });
    assert.ok(phasen.includes('rauf') && phasen.includes('og'), 'oben angekommen: ' + phasen.join('>'));
    assert.ok(dauer.rauf < HK.rauf, 'Treppe hinauf ohne Abbruch: ' + dauer.rauf);
    const oben = wuerfe.find(q => q.start.eb === 1); assert.ok(oben, 'Granate ins Obergeschoss: ' + JSON.stringify(wuerfe));
    assert.ok(abst(oben.start, oben.werfer) < 0.01, 'Abwurf aus der Hand des Werfers, nicht am Treppenkopf: ' + JSON.stringify(oben));
    const p = innen.fortschritt(T, oben.werfer.x, oben.werfer.z); assert.ok(p !== null && p > 0.2 && p < 0.7 && oben.werfer.ebene === 0, 'Werfer steht auf der Treppe (noch Erdgeschoss): ' + p);
    assert.ok(knalle.some(q => q.ebene === 1 && q.haus === h.k), 'Knall im Obergeschoss: ' + JSON.stringify(knalle));
    console.log('Haus 0:', phasen.join('>'), '| rauf', dauer.rauf?.toFixed(1), 's | Wurf von Treppe p =', p.toFixed(2));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Spieler-Bots reihen sich in den Stack ein (andere Türseite), die Granate fällt trotzdem, sie gehen mit hinein', { timeout: 600000 }, async () => {
  const { s, raum, l, H, innen } = await aufbau(2);
  try {
    const w = haus0(raum, H), { h } = w, D = h.haustuer, G = raum.gegner;
    G.besatzung(G.spieler('n'), 'n', { h, posten: w.og, eb: 1 }); G.besatzung(G.spieler('n'), 'n', { h, posten: w.eg, eb: 0 });
    const bots = [...raum.lauf].filter(([, q]) => q.bot); assert.equal(bots.length, 2, 'zwei Bots');
    for (const [, q] of bots) { const p = H.punktWahl(D, [22], [0.8, -0.8]); Object.assign(q, { x: p.x, z: p.z, ebene: 0, lp: 100, suUnsterblich: true }); q.w.plaetze = [{ art: 'pistole', mag: 9 }, { art: 'gewehr', mag: 20 }]; q.w.aktiv = 2; q.inv.hinzu('mun_gewehr', 300); q.w.aenderung = true; }
    const knalle = [], altE = raum.granaten.explodieren.bind(raum.granaten); raum.granaten.explodieren = g => { knalle.push({ ebene: g.ebene, haus: innen.hausAn(g.x, g.z), seite: g.seite }); return altE(g); };
    for (let i = 0; i < 10; i++) raum.schritt(0.05);
    const S = H.starten('bw', h); assert.ok(S);
    let anDerWand = 0, drin = 0, botImWeg = false; const phasen = [S.phase];
    lauf(raum, H, l, S, D, 600, () => !H.liste.includes(S), () => {
      if (S.phase !== phasen.at(-1)) phasen.push(S.phase);
      for (const [sid, q] of bots) {
        q.lp = 100; const n = S.bots?.indexOf(sid) ?? -1; if (n < 0) continue;
        if (['tritt', 'granate'].includes(S.phase)) { const p = H.botPlatz(S, n); if (abst(q, p) < 1) anDerWand |= 1 << n; if (innen.hausAn(q.x, q.z) === h.k) botImWeg = true; }
        if (['sturm', 'og'].includes(S.phase) && innen.hausAn(q.x, q.z) === h.k) drin |= 1 << n;
      }
    });
    assert.ok(anDerWand, 'Bot steht an der Wand im Stack: ' + phasen.join('>'));
    assert.ok(!botImWeg, 'vor dem Knall kein Bot im Haus');
    assert.ok(knalle.some(q => q.ebene === 0 && q.haus === h.k && q.seite === 'bw'), 'Granate in den ersten Raum trotz Bots an der Wand: ' + JSON.stringify(knalle));
    assert.ok(drin, 'Bot geht mit ins Haus');
    assert.ok(phasen.includes('og'), 'Sturm bis ins Obergeschoss: ' + phasen.join('>'));
    console.log('Bots:', phasen.join('>'), '| an der Wand', anDerWand.toString(2), '| drin', drin.toString(2));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Stack an der Wand: wer hängt, gibt Feuerschutz – kein Warten bis zum Ende der Wandphase; Feind im anderen Geschoss hält den Raum nicht', { timeout: 600000 }, async () => {
  const { s, raum, l, H, innen } = await aufbau();
  try {
    const w = haus0(raum, H), { h } = w, D = h.haustuer, G = raum.gegner;
    G.besatzung(G.spieler('n'), 'n', { h, posten: w.og, eb: 1 });
    const oben = [...raum.zombies.liste.values()].filter(z => z.stellung && z.trupp?.haus === h.nr); for (const z of oben) z.lp = z.lpMax = 1e7;
    const S = H.starten('bw', h); assert.ok(S);
    assert.ok(lauf(raum, H, l, S, D, 200, () => S.phase === 'wand'), 'an der Wand');
    // einer des Stacks kommt nicht vom Fleck (weit hinten festgehalten): die anderen warten nicht HK.wand s
    const z = S.stack.at(-1), fest = { x: z.x, z: z.z };
    let t = 0, da = null; const amPlatz = q => { const p = S.q[q.s.hk.i] ?? S.q.at(-1); return Math.hypot(q.x - p.x, q.z - p.z) < 0.7; };
    lauf(raum, H, l, S, D, HK.wand * 2, () => S.phase !== 'wand', () => { t += 0.05; if (S.stack.includes(z)) { z.x = fest.x; z.z = fest.z; } if (da === null && S.stack.filter(q => q !== z && amPlatz(q)).length >= 2) da = t; });
    assert.notEqual(S.phase, 'wand', 'Wandphase vorbei');
    assert.ok(da !== null && t - da < 3, `ohne den Hängenden weiter: an der Wand nach ${da?.toFixed(1)} s, weiter nach ${t.toFixed(1)} s`);   // 24.12. gemessen wird das Warten, nicht der Weg ums Haus
    assert.ok(S.feuer.includes(z) && !S.stack.includes(z), 'der Hängende gibt Feuerschutz');
    // Räumen im Erdgeschoss: ein Soldat sieht einen (unverwundbaren) Feind oben durch die Treppenöffnung – der Raum unten gilt trotzdem als frei
    S.phase = 'sturm'; S.folge = null; S.raum = null; H.raeumen(S, 0.05); const r0 = S.raum; assert.ok(r0, 'erster Raum');
    for (const q of S.stack) { q.s.hk.da = true; }
    const q0 = S.stack[0]; q0.ziel = '~s' + oben[0].id; q0.s.sieht = true;
    assert.equal(H.zielVon(q0.ziel), oben[0], 'Ziel-Id aufgelöst');
    let n = 0; while (S.raum === r0 && n++ < 40) { q0.s.sieht = true; H.raeumen(S, 0.05); }
    assert.ok(n < 40, 'Raum frei nach ' + (n * 0.05).toFixed(2) + ' s, obwohl oben ein Feind gesehen wird');
    void innen;
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
