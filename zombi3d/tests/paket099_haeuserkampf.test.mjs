// 0.99.0 Häuserkampf (server/haeuserkampf.mjs): Annähern an die Wand mit Feuerschutz, Anstellen an der Tür (Reihe), Tür eintreten, Handgranate in den ersten Raum,
// Räumen Raum für Raum (Erdgeschoss → Treppe → Obergeschoss), Verteidiger halten Treppe/Eingang, keine Granate bei eigenen Leuten, beide Seiten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, SU_BEFEHLE } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { postenWahl, stellungsPosten } from '../server/gegner_stellung.mjs';
import { HK } from '../server/haeuserkampf.mjs';
import { ZA } from '../gemeinsam/regeln.mjs';
import { vordermann } from '../client/soldatlogik.mjs';
import { freierPort, bis } from './hilfe.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Einstellung und Testmenü: Häuserkampf', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.haeuserkampf, true);
  assert.ok(SU_BEFEHLE.includes('haeuserkampf'));
});

// Server mit Spieler Anna (Bundeswehr); die Welt ruhig: keine Spawns, Anna unsterblich und unsichtbar
async function aufbau() {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), meldungen = [], gs = []; a.onMessage('meldung', m => meldungen.push(m)); a.onMessage('funk', m => meldungen.push(m[0])); /* 0.99.23 Funk mit Ort */ a.onMessage('gs', m => gs.push(...m)); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), H = raum.haeuserkampf, innen = raum.welt.innen, k = raum.welt.kollision;
  raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false });
  l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 9999;
  return { s, a, raum, l, H, innen, k, meldungen, gs };
}
// ein Haus mit Eingang, Obergeschoss, Treppe und zwei Fensterreihen (je Geschoss mindestens zwei Posten); Tür geschlossen
function hausSuchen(raum, H, nicht = []) {
  for (const h of raum.welt.innen.haeuser) {
    if (nicht.includes(h.nr) || !H.eingang(h) || !h.plan.og || !h.treppe || h.plan.raeume.length < 3 || h.plan.og.raeume.length < 2) continue;
    const eg = stellungsPosten(raum.welt.innen, h, 0, raum.welt.kollision, 'n'), og = stellungsPosten(raum.welt.innen, h, 1, raum.welt.kollision, 'n');
    if (eg.length < 2 || og.length < 2) continue;
    if (!H.punktWahl(h.haustuer, [14], [0]) || !H.punktWahl(h.haustuer, [55, 45, 65], [0, 0.6, -0.6])) continue;
    raum.welt.innen.setzeTuer(h.haustuer.id, 0); h.haustuer.hp = 100;
    return { h, eg, og };
  }
  return null;
}
// Besatzung: je zwei Mann im Obergeschoss und im Erdgeschoss
function besetzen(raum, w, seite) {
  const G = raum.gegner, sp = G.spieler(seite);
  const o = G.besatzung(sp, seite, { h: w.h, posten: w.og, eb: 1 }), e = G.besatzung(sp, seite, { h: w.h, posten: w.eg, eb: 0 });
  return [...raum.zombies.liste.values()].filter(z => z.stellung && z.trupp?.haus === w.h.nr && z.seite === seite).length + 0 * (o + e);
}

test('Häuserkampf: Bundeswehr stürmt ein von N besetztes Haus (Wand, Feuerschutz, Reihe, Tür, Granate, Räumen des Erdgeschosses)', { timeout: 600000 }, async () => {
  const { s, a, raum, l, H, innen, k, meldungen, gs } = await aufbau();
  try {
    const w = hausSuchen(raum, H); assert.ok(w, 'Haus gefunden'); const { h } = w, D = h.haustuer;
    assert.ok(besetzen(raum, w, 'n') >= 4, 'Besatzung N');
    const verteidiger = () => [...raum.zombies.liste.values()].filter(z => z.stellung && z.trupp?.haus === h.nr && !z.tot);
    const og = verteidiger().filter(z => z.ebene === 1), eg = verteidiger().filter(z => z.ebene === 0); assert.ok(og.length && eg.length, `beide Geschosse besetzt (${og.length}/${eg.length})`);
    for (const z of verteidiger()) z.lp = z.lpMax = 60;   // hält etwas aus
    const stehen = () => { const p = H.punktWahl(D, [90], [0, 0.6, -0.6, 1.2]) ?? { x: D.x + D.nx * 90, z: D.z + D.nz * 90 }; l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; };
    stehen();
    // Explosionen und Granaten merken
    const knalle = []; const alt = raum.granaten.explodieren.bind(raum.granaten); raum.granaten.explodieren = g => { knalle.push({ x: g.x, z: g.z, ebene: g.ebene, feind: g.feind, seite: g.seite ?? '?', st: typeof g.seite + ':' + String(g.seite) + ':' + g.id, von: g.von, haus: innen.hausAn(g.x, g.z), t: raum.zombies.zeit }); return alt(g); };
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stehen(); if (bisDa?.()) return true; } return false; };
    takt(0.5);
    const S = H.starten('bw', h); assert.ok(S, 'Sturm gestartet'); assert.equal(S.seite, 'bw'); assert.equal(S.def, 'n');
    const t = S.trupp, mit = () => H.mitglieder(S); for (const z of mit()) z.lp = z.lpMax = 1e7;
    const phasen = [S.phase]; let reihe = null, griffMax = 0, abstandOk = false, feuerschutz = 0, drin = false, alarmOg = null, wechsel = 0;
    const merke = () => {
      for (const z of mit()) z.lp = z.lpMax = 1e7;
      if (S.phase !== phasen.at(-1)) phasen.push(S.phase);
      if (S.phase === 'tritt' && !reihe && S.stack.every(z => z.s.hk?.dort)) reihe = S.stack.map(z => ({ x: z.x, z: z.z, blick: z.blick, anim: z.anim, z: z.z, ebene: z.ebene, id: z.id }));
      if (['wand', 'tritt'].includes(S.phase) && S.stack.length >= 3) {
        const geher = S.stack.filter(z => z.anim === ZA.gehen), griffe = S.stack.filter(z => vordermann(z, geher)).length; griffMax = Math.max(griffMax, griffe);
        if (S.stack.every((z, i) => !i || (abst(z, S.stack[i - 1]) > 0.55 && abst(z, S.stack[i - 1]) < 1.7))) abstandOk = true;
      }
      if (['wand', 'tritt'].includes(S.phase)) feuerschutz = Math.max(feuerschutz, S.feuer.filter(z => z.anim === ZA.angreifen).length);
      if (S.alarmAn) for (const z of verteidiger()) if (z.ebene === 1 && z.stellung.halt) { const e = Math.hypot(z.x - z.stellung.halt.x, z.z - z.stellung.halt.z); alarmOg = Math.min(alarmOg ?? 99, e); }
      return S.phase === 'ende' || !H.liste.includes(S);
    };
    // 1. Annähern, Anstellen, Tür
    assert.ok(takt(400, () => { merke(); return ['tritt', 'granate', 'ende'].includes(S.phase) || !H.liste.includes(S); }), 'bis zur Tür: ' + phasen.join('>'));
    assert.ok(phasen.includes('wand') && (S.phase === 'tritt' || (S.phase === 'granate' && (D.offen || D.kaputt))), 'Phasen ' + phasen.join('>'));   // 24.12. ist die Tür schon zerschossen, wird nicht mehr getreten
    assert.ok(S.stack.length >= 2 && S.stack.length <= HK.stack, 'Stack ' + S.stack.length);
    assert.ok(S.feuer.length >= 1, 'Feuerschutz-Gruppe da');
    for (const z of S.stack) assert.ok(abst(z, D) < 5 && innen.hausAn(z.x, z.z) < 0, 'Stack an der Hauswand: ' + abst(z, D).toFixed(1));
    // Feuerschutz auf Fenster: Leuchtspur von Soldaten der Feuergruppe
    assert.ok((S.feuerN ?? 0) >= 1, 'Feuerschutz schießt: ' + S.feuerN);
    await bis(() => gs.some(g => S.feuer.concat(S.stack).some(z => String(g[0]) === z.id)), 3000);
    // 2. Tür geht auf, Granate, Sturm
    assert.ok(takt(60, () => { merke(); return S.phase !== 'tritt'; }), 'Tür tritt auf');
    // Reihe: im Lauf von Wand und Tür gab es Augenblicke, in denen mindestens zwei Soldaten einen Vordermann für die Hand auf der Schulter haben (Logik des Clients)
    const tritt = phasen.includes('tritt');   // 24.12. trat schon beim Anmarsch einer die Tür ein, stürmen sie ohne Reihe
    assert.ok(!tritt || griffMax >= 1, 'Hand auf der Schulter: ' + griffMax);   // 9.12. Gregor: Schulter-Haltung nur 2–3 Mann vor Tür/Hausecke (HK.stack 3)
    assert.ok(!tritt || abstandOk, 'Abstand in der Reihe 0,55–1,7 m');
    assert.ok(D.offen || D.kaputt, 'Tür offen/kaputt');
    assert.ok(takt(40, () => { merke(); return S.phase === 'knall' || S.phase === 'sturm'; }), 'Granate: ' + phasen.join('>'));
    const imHaus = () => knalle.find(q => q.haus === h.k && q.ebene === 0 && q.seite === 'bw');
    assert.ok(takt(8, () => { merke(); return !!imHaus(); }), 'Granate explodiert im Haus: ' + JSON.stringify(knalle));
    const k1 = imHaus(); assert.ok(k1.feind && k1.seite === 'bw' && abst(k1, D) < 5, 'Granate im ersten Raum: ' + JSON.stringify(k1));
    assert.ok(verteidiger().some(z => z.stellung.alarm), 'Verteidiger alarmiert');
    const i0 = verteidiger().map(z => z.stellung.i);
    // 3. Räumen EG
    assert.ok(takt(300, () => { merke(); return S.phase === 'treppe' || S.phase === 'ende'; }), 'EG geräumt: ' + phasen.join('>') + ' Raum ' + S.raum?.idx);
    await bis(() => meldungen.some(m => /Raum frei/.test(m)), 3000); const frei = meldungen.filter(m => /Raum frei/.test(m)).length; assert.ok(frei >= 1, 'Raum frei gemeldet: ' + frei);
    assert.ok(S.stack.some(z => innen.hausAn(z.x, z.z) === h.k), 'im Haus');
    takt(200, merke);
    assert.ok(!H.liste.includes(S), 'Sturm beendet: ' + S.phase + ' ' + phasen.join('>'));
    await bis(() => meldungen.filter(m => /Raum frei/.test(m)).length >= 2, 3000); assert.ok(meldungen.filter(m => /Raum frei/.test(m)).length >= 2, 'mehrere Räume gemeldet');
    void i0; void wechsel; void drin; void t;
    assert.ok(['anmarsch', 'wand', 'granate', 'knall', 'sturm'].every(p => phasen.includes(p)), phasen.join('>'));
    console.log('Phasen:', phasen.join('>'), '| Räume frei:', meldungen.filter(m => /Raum frei/.test(m)).length, '| Knalle:', knalle.length);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Häuserkampf: Treppe, Granate ins Obergeschoss, Räumen oben; Verteidiger oben halten das Treppenende und wechseln nicht mehr', { timeout: 600000 }, async () => {
  const { s, raum, l, H, innen, meldungen } = await aufbau();
  try {
    const w = hausSuchen(raum, H, [0]); assert.ok(w, 'Haus gefunden'); const { h } = w, D = h.haustuer;   // Haus 0 (Engstelle vor der Treppe) prüft seit Paket 3a tests/paket3a_haeuserkampf.test.mjs
    raum.gegner.besatzung(raum.gegner.spieler('n'), 'n', { h, posten: w.og, eb: 1 });
    const oben = () => [...raum.zombies.liste.values()].filter(z => z.stellung && z.trupp?.haus === h.nr && !z.tot); assert.ok(oben().length >= 2 && oben().every(z => z.ebene === 1), 'Besatzung oben');
    const fest = () => { for (const z of oben()) z.lp = z.lpMax = 1e7; }; fest();
    const posten0 = oben().map(z => z.stellung.i);
    const stehen = () => { const p = H.punktWahl(D, [90], [0, 0.6, -0.6, 1.2]) ?? { x: D.x + D.nx * 90, z: D.z + D.nz * 90 }; l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; };
    const knalle = []; const alt = raum.granaten.explodieren.bind(raum.granaten); raum.granaten.explodieren = g => { knalle.push({ ebene: g.ebene, haus: innen.hausAn(g.x, g.z), seite: g.seite }); return alt(g); };
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stehen(); if (bisDa?.()) return true; } return false; };
    stehen(); takt(0.5);
    const S = H.starten('bw', h); assert.ok(S);
    const phasen = [S.phase]; let halt = 99, gewechselt = false, obenAngekommen = false;
    const merke = () => {
      for (const z of H.mitglieder(S)) z.lp = z.lpMax = 1e7; fest();
      if (S.phase !== phasen.at(-1)) phasen.push(S.phase);
      if (S.alarmAn) { oben().forEach((z, n) => { if (z.stellung.halt) halt = Math.min(halt, abst(z, z.stellung.halt)); if (z.stellung.i !== posten0[n] && !z.stellung.halt) gewechselt = true; }); }
      if (S.phase === 'og' && S.stack.some(z => z.ebene === 1)) obenAngekommen = true;
      return !H.liste.includes(S);
    };
    assert.ok(takt(900, merke), 'Sturm zu Ende: ' + phasen.join('>'));
    assert.ok(['treppe', 'tgranate', 'tknall', 'rauf'].every(p => phasen.includes(p)), 'Treppenphasen: ' + phasen.join('>'));
    assert.ok(knalle.some(q => q.ebene === 1 && q.haus === h.k && q.seite === 'bw'), 'Granate im Obergeschoss: ' + JSON.stringify(knalle));
    assert.ok(knalle.some(q => q.ebene === 0 && q.haus === h.k && q.seite === 'bw'), 'Granate im ersten Raum unten');
    assert.ok(halt < 1.5, 'Verteidiger oben am Halteplatz vor dem Treppenende: ' + halt);
    assert.ok(!gewechselt, 'kein Fensterwechsel mehr');
    if (phasen.includes('og')) assert.ok(obenAngekommen, 'Sturmtrupp oben');
    await bis(() => meldungen.filter(m => /Raum frei/.test(m)).length >= 2, 3000);
    console.log('Phasen oben:', phasen.join('>'), '| Halt:', halt.toFixed(2), '| Räume frei:', meldungen.filter(m => /Raum frei/.test(m)).length);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Häuserkampf: keine Granate, wenn eigene Leute im Raum sind', async () => {
  const { s, raum, l, H, innen } = await aufbau();
  try {
    const w = hausSuchen(raum, H); const { h } = w, D = h.haustuer;
    raum.gegner.besatzung(raum.gegner.spieler('n'), 'n', { h, posten: w.eg, eb: 0 });
    const S = H.starten('bw', h); assert.ok(S); S.phase = 'granate';
    const z = H.mitglieder(S)[0]; z.x = D.x + D.nx * 2; z.z = D.z + D.nz * 2;
    const orte = H.tuerOrte(S); assert.ok(orte.length, 'Wurfziele hinter der Tür');
    // eigener Soldat im Raum (im Haus, gleiche Ebene, im Wirkungskreis): keine Granate
    const eigener = H.mitglieder(S).find(q => q !== z); eigener.x = orte[0].x; eigener.z = orte[0].z; eigener.ebene = 0;
    const vorher = raum.granaten.liste.length;
    assert.equal(H.gefaehrdet(S, orte[0], 0), true);
    assert.equal(H.tuerWurf(S, z), 'unsicher'); assert.equal(raum.granaten.liste.length, vorher, 'nichts geworfen');
    // ein eigener Spieler/Bot im Wirkungskreis zählt ebenso
    eigener.x = D.x + D.nx * 40; eigener.z = D.z + D.nz * 40; assert.equal(H.gefaehrdet(S, orte[0], 0), false);
    l.x = orte[0].x; l.z = orte[0].z; l.ebene = 0; assert.equal(H.gefaehrdet(S, orte[0], 0), true, 'eigener Spieler im Raum');
    // nur wenn der Raum frei ist, wird geworfen (andere Geschosse zählen nicht)
    l.x = D.x + D.nx * 60; l.z = D.z + D.nz * 60; assert.equal(H.gefaehrdet(S, orte[0], 1), false);
    const r = H.tuerWurf(S, z); assert.ok(['ja', 'nochmal', 'keiner'].includes(r), r);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Häuserkampf: Seite N stürmt ein von der Bundeswehr besetztes Haus; Testmenü: nächstes besetztes Haus in Sichtweite', { timeout: 600000 }, async () => {
  const { s, raum, l, H, innen } = await aufbau();
  try {
    const w = hausSuchen(raum, H); const { h } = w, D = h.haustuer;
    raum.gegner.besatzung(raum.gegner.spieler('bw'), 'bw', { h, posten: w.eg, eb: 0 });
    const bw = () => [...raum.zombies.liste.values()].filter(z => z.stellung && z.seite === 'bw' && z.trupp?.haus === h.nr && !z.tot); assert.ok(bw().length >= 2, 'Besatzung der Bundeswehr');
    // der Rufende (Bundeswehr) steht in Sichtweite: der Sturm kommt von N
    const nah = H.punktWahl(D, [60], [0, 0.6, -0.6, 1.2]); l.x = nah.x; l.z = nah.z; l.ebene = 0; l.queue.length = 0;
    assert.equal(H.vonSpieler(l), null); const S = H.liste[0]; assert.ok(S, 'Sturm da'); assert.equal(S.seite, 'n'); assert.equal(S.def, 'bw'); assert.equal(S.h, h);
    assert.equal(H.vonSpieler(l) !== null, true, 'das Haus wird schon gestürmt');
    for (const z of H.mitglieder(S)) { assert.equal(z.seite, 'n'); }
    for (const z of bw()) z.lp = z.lpMax = 1e7;
    const phasen = [S.phase]; const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; l.x = nah.x; l.z = nah.z; l.queue.length = 0; for (const z of H.mitglieder(S)) z.lp = z.lpMax = 1e7; if (S.phase !== phasen.at(-1)) phasen.push(S.phase); if (bisDa?.()) return true; } return false; };
    assert.ok(takt(300, () => ['granate', 'knall', 'sturm'].includes(S.phase) || !H.liste.includes(S)), 'bis zur Tür: ' + phasen.join('>'));
    assert.ok(phasen.includes('tritt') || phasen.includes('granate'), phasen.join('>'));
    assert.ok(D.offen || D.kaputt, 'Tür auf');
    assert.ok(bw().every(z => z.stellung.alarm) || bw().length === 0, 'Verteidiger der Bundeswehr alarmiert');
    // Gegenseite: kein besetztes Haus in Sichtweite → Meldung
    H.neuStart(); const fern = H.vonSpieler({ x: 99999, z: 99999, ebene: 0 }); assert.match(fern, /Kein besetztes Haus/);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Häuserkampf: von selbst – Spieler in einem Haus werden von N gestürmt (Einstellung truppen.haeuserkampf)', async () => {
  const { s, raum, l, H, innen } = await aufbau();
  try {
    const w = hausSuchen(raum, H); const { h } = w;
    const ort = h.plan.raeume.find(r => innen.hausAn(r.x, r.z) === h.k); l.x = ort.x; l.z = ort.z; l.ebene = 0; l.queue.length = 0;
    assert.equal(H.insassen(h, 'n').length, 0, 'Testmenü „Unsichtbar“: sein Haus zählt nicht'); l.suUnsichtbar = false;
    assert.ok(H.insassen(h, 'n').length >= 1 && H.besetzer(h) === 'bw', 'Spieler im Haus (Bundeswehr)');
    // aus: nichts
    for (let i = 0; i < 40; i++) { raum.schritt(0.05); l.x = ort.x; l.z = ort.z; l.queue.length = 0; l.lp = 100; l.unten = false; } assert.equal(H.liste.length, 0, 'aus: kein Sturm');
    // an: nach dem Zeitgeber stürmt als Erstes N das Haus mit dem Spieler (er ist 40–220 m vom Haus entfernt, darum steht er nur im Haus, der Abstand zählt nicht zum eigenen Haus)
    raum.einst.truppen.haeuserkampf = true; H.t = 0.01; H.seiteN = 0;
    l.x = ort.x; l.z = ort.z; const nahe = H.punktWahl(h.haustuer, [90], [0, 0.6, -0.6, 1.2]);
    const mitSpieler = [...raum.lauf.values()]; void mitSpieler;
    // zweiter Spieler-Ersatz: ein Bot-Läufer weit vor dem Haus sorgt für den Abstand (Mindestabstand 40 m)
    const fern = { x: nahe.x, z: nahe.z, ebene: 0, unten: false, anBord: false, seite: 'bw', fz: null }; raum.lauf.set('fern', fern);
    H.selbst(); raum.lauf.delete('fern');
    assert.equal(H.liste.length, 1, 'ein Sturm von selbst'); assert.equal(H.liste[0].seite, 'n'); assert.equal(H.liste[0].h, h); assert.equal(H.liste[0].def, 'bw');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
