// 0.33.0: Bäume und große Büsche – man läuft nicht mehr sichtbar hindurch. Stamm je Baum aus dem Modell gemessen (Modell, Fernbild und Kollisionskreis
// liegen übereinander), tiefe Äste gestutzt, Büsche halten Körper auf (nicht Schüsse und Fahrzeuge), und auf den echten Kartendaten ist niemand eingesperrt.
import { stammSchnittWelt } from '../gemeinsam/baeume.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Kollision, UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { BAUM_ARTEN, BAUM_QUER, baumArt, baumDreh, stammMasse, mitStamm, haselMarkieren } from '../gemeinsam/baeume.mjs';
import { BAUM_PROFIL } from '../gemeinsam/baumprofil.mjs';
import { stutzen } from '../gemeinsam/baumstutzen.mjs';
import { BUSCH_NAMEN, BUSCH_RADIUS, buschKreise } from '../gemeinsam/buesche.mjs';
import { KOERPER_RADIUS, ZOMBIE_RADIUS, BAUM_RADIUS } from '../gemeinsam/regeln.mjs';
import { fahrzeugFrei, fahrSchritt } from '../gemeinsam/fahren.mjs';
import { mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { Wegfeld } from '../server/wegfeld.mjs';
import { profil, modellTeile, hoehenVon } from '../../tools/baum_messen.mjs';
import { pruefen, freiraeume } from '../../tools/hindernisse_pruefen.mjs';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { kmPflanzen } from '../gemeinsam/kaufmarkt.mjs';
import { spPflanzen } from '../gemeinsam/sportplaetze.mjs';

const MOD = path.join(WELT_ORDNER, '../modelle/pflanzen'), lies = n => JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, n)));
const modelle = await Promise.all(BAUM_ARTEN.map(async n => { const teile = await modellTeile(path.join(MOD, n + '.glb')); return { teile, ...hoehenVon(teile) }; }));

test('Stammtabelle passt zu den Modellen (sonst: node tools/baum_messen.mjs)', async () => {
  for (let a = 0; a < BAUM_ARTEN.length; a++) assert.deepEqual(BAUM_PROFIL[a], await profil(BAUM_ARTEN[a]), BAUM_ARTEN[a]);
});

test('Sichtbarer Stamm und Kollisionskreis liegen bei jedem Baum der Karte übereinander', () => {
  const baeume = lies('baeume.json'), liste = mitStamm(baeume);
  // Schwerpunkt aller Stamm-Eckkanten in der Höhe y des Modells – unabhängig von der Tabelle
  const stamm = modelle.map(m => { const r = m.teile.find(t => /^Bark/.test(t.material)); return { r, index: stutzen(i => r.punkte[i], r.index, m.unten, m.hoehe).stamm }; });
  const punkte = (a, f) => { const { r, index } = stamm[a], y = modelle[a].unten + f * modelle[a].hoehe, aus = []; for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { const p = r.punkte[index[t + k]], q = r.punkte[index[t + (k + 1) % 3]]; if ((p[1] - y) * (q[1] - y) < 0) { const u = (y - p[1]) / (q[1] - p[1]); aus.push([p[0] + (q[0] - p[0]) * u, p[2] + (q[2] - p[2]) * u]); } } return aus; };
  let dickste = 0;
  baeume.forEach(([x, z, h], i) => {
    const a = baumArt(x, z); if (!modelle[a]) return;   // 18.12. Haselsträucher (HASEL_ART, 12.12.) haben kein Baummodell
    const { mx, mz } = stammMasse(a, h), dreh = baumDreh(x, z), s = h / modelle[a].hoehe * BAUM_QUER, r = liste[i][3];
    for (const m of [0.5, 1.0, 1.5]) {
      // wie client/pflanzen.mjs: Platz · Drehung · Maßstab · (Modell − Stammmitte)
      const welt = punkte(a, m / h).map(([px, pz]) => { const u = px * s - mx * h * BAUM_QUER, v = pz * s - mz * h * BAUM_QUER; return [x + u * Math.cos(dreh) + v * Math.sin(dreh), z - u * Math.sin(dreh) + v * Math.cos(dreh)]; });
      const cx = welt.reduce((q, p) => q + p[0], 0) / welt.length, cz = welt.reduce((q, p) => q + p[1], 0) / welt.length;
      const dick = welt.reduce((q, p) => q + Math.hypot(p[0] - cx, p[1] - cz), 0) / welt.length, aussen = Math.hypot(cx - x, cz - z) + dick;
      if (baeume[i].length > 3) continue;   // gedeckelte Bäume (stehen an Eingang, Fahrzeug oder Fahrbahn)
      assert.ok(Math.hypot(cx - x, cz - z) < r * 0.7 + 0.02, `Baum ${i} (${BAUM_ARTEN[a]}, ${h} m) in ${m} m: Stammmitte ${Math.hypot(cx - x, cz - z).toFixed(2)} m neben dem Kreis ${r}`);
      assert.ok(aussen < r * 1.3 + 0.12, `Baum ${i}: Stamm ragt ${(aussen - r).toFixed(2)} m aus dem Kreis`);
      assert.ok(r < dick * 1.9 + 0.1, `Baum ${i}: Kreis ${r} viel dicker als der Stamm ${dick.toFixed(2)}`);
      dickste = Math.max(dickste, r);
    }
  });
  assert.ok(dickste > 0.5 && dickste < 2.6, 'dickster Stamm ' + dickste);   // (1,5-km-Karte: auch alte, dicke Bäume im Wald; 18.12. seit 0.99.274 schlanker, 0,65)
  assert.ok(baeume.filter(b => b.length > 3).length <= 120, 'nur wenige Bäume müssen dünner sein');   // (500 m: 10)
});

test('Keine Äste oder Laubkarten auf Körperhöhe: alles außer dem Stamm beginnt über Augenhöhe', () => {
  const baeume = lies('baeume.json');
  modelle.forEach((m, a) => {
    const kleinster = Math.min(...baeume.filter(([x, z]) => baumArt(x, z) === a).map(b => b[2]));
    let tief = Infinity;
    for (const t of m.teile) {
      const s = stutzen(i => t.punkte[i], t.index, m.unten, m.hoehe), stamm = new Set(s.stamm);
      for (const i of s.index) if (!stamm.has(i)) tief = Math.min(tief, (t.punkte[i][1] - m.unten) / m.hoehe);
    }
    assert.ok(tief * kleinster >= 1.75, `${BAUM_ARTEN[a]}: tiefstes Teil in ${(tief * kleinster).toFixed(2)} m`);
  });
});

const flach = { hoeheAn: () => 0, terrainAn: () => 0 };
test('Busch: hält Spieler und Zombies auf, nicht Schüsse, Blicke und Fahrzeuge; dicker Stamm wirkt mit seinem Radius', () => {
  const k = new Kollision([], 100, [[20, 10, 20, 1.1]]); k.setzeBuesche([{ x: 0, z: 10, r: 0.8 }]);
  for (const [r, hopt] of [[KOERPER_RADIUS, null], [ZOMBIE_RADIUS, UEBER_STAEMME]]) {
    let [x, z] = [0, 5]; for (let i = 0; i < 200; i++) { [x, z] = k.bewege(x, z, x, z + 0.05, r, 0, hopt); assert.ok(Math.hypot(x, z - 10) >= 0.8 + r - 1e-9, 'nie im Busch'); }
    [x, z] = [20, 5]; for (let i = 0; i < 200; i++) { [x, z] = k.bewege(x, z, x, z + 0.05, r, 0, hopt); assert.ok(Math.hypot(x - 20, z - 10) >= 1.1 + r - 1e-9, 'nie im Stamm'); }
  }
  assert.ok(k.sichtfrei(0, 0, 0, 20) && k.baumStrahl(0, 0, 0, 20) === 1);
  assert.equal(schiesse({ o: [0, 1, 0], d: [0, 0, 1], auge: [0, 1, 0], reichweite: 30, kollision: k, gelaende: flach }).art, 'nichts', 'durch den Busch');
  // 11.12. Schüsse treffen den sichtbaren Stamm (stammSchnittWelt), nicht den Laufkreis
  const [sx, , sr] = stammSchnittWelt([20, 10, 20], 1), am = x => schiesse({ o: [x, 1, 0], d: [0, 0, 1], auge: [x, 1, 0], reichweite: 30, kollision: k, gelaende: flach }).art;
  assert.equal(am(sx + sr * 0.5), 'baum', 'mitten in den sichtbaren Stamm');
  assert.equal(am(sx + sr + 0.1), 'nichts', 'knapp am sichtbaren Stamm vorbei');
  assert.ok(fahrzeugFrei(k, 'opel', 0, 0, 10, 0));
  const f = { art: 'opel', k: 0, x: 0, z: 0, w: 0, v: 8, lenk: 0 }; for (let i = 0; i < 60; i++) { fahrSchritt(f, { g: 1, l: 0, d: 0.05 }, k, null); assert.equal(f.anstoss, 0); } assert.ok(f.z > 15, 'ohne Halt darüber: ' + f.z);
  assert.ok(!fahrzeugFrei(k, 'opel', 0, 20.9, 10, 0), 'am Baum bleibt es hängen');
  const wf = new Wegfeld(k, 40); assert.equal(wf.gesperrt[wf.zelle(0.2, 10.2)], 1, 'im Wegfeld gesperrt'); assert.equal(wf.gesperrt[wf.zelle(20.5, 10.5)], 1);
  wf.bauen([{ x: 0.5, z: 14.5 }]); let [x, z] = [0.5, 5.5];
  for (let i = 0; i < 400 && Math.hypot(x - 0.5, z - 14.5) > 1; i++) { const w = wf.richtung(x, z, 0.5, 14.5); assert.ok(w !== null); [x, z] = k.bewege(x, z, x + Math.sin(w) * 0.08, z + Math.cos(w) * 0.08, ZOMBIE_RADIUS, 0, UEBER_STAEMME); }
  assert.ok(Math.hypot(x - 0.5, z - 14.5) <= 1, 'der Zombie geht um den Busch herum');
});

test('Wer in Busch oder Stamm steckt, kommt heraus, aber nicht tiefer hinein und in keinen zweiten', () => {
  const k = new Kollision([], 100, [[3, 0, 10, 1]]); k.setzeBuesche([{ x: 0, z: 0, r: 0.8 }, { x: -2.4, z: 0, r: 0.8 }]);
  for (const [mx, mz] of [[0, 0], [3, 0]]) {
    let [x, z] = [mx + 0.2, mz]; for (let i = 0; i < 80; i++) [x, z] = k.bewege(x, z, x, z + 0.05);
    assert.ok(z > 1.1 && !k.blockiert(x, z), `heraus bei ${x.toFixed(2)},${z.toFixed(2)}`);
    [x, z] = [mx + 0.4, mz]; for (let i = 0; i < 80; i++) [x, z] = k.bewege(x, z, x - 0.05, z);
    assert.ok(Math.hypot(x - mx, z - mz) >= 0.4 - 1e-9, 'nicht tiefer hinein');
  }
  let [x, z] = [-0.5, 0]; for (let i = 0; i < 80; i++) [x, z] = k.bewege(x, z, x - 0.05, z);
  assert.ok(Math.hypot(x + 2.4, z) >= 0.8 + KOERPER_RADIUS - 0.06, 'nicht in den Nachbarbusch: ' + x.toFixed(2));
});

test('Karte: große Büsche sind Hindernisse (Server = Daten des Clients), übrige Pflanzen nicht', () => {
  const d = lies('pflanzen.json'), hi = lies('haeuser_info.json').haeuser; kmPflanzen(d, hi); spPflanzen(d, hi); welt.kollision.torFrei.buescheOhne(d);   // 18.12. wie server/welt.mjs auch Kaufmarkt und Sportplätze   // wie server/welt.mjs und Client: Büsche in den 5-m-Streifen vor Garagentoren entfallen (torfrei.mjs)
  const l = buschKreise(d);
  assert.equal(welt.kollision.buesche.length, l.length); assert.deepEqual(welt.kollision.buesche, l);
  assert.equal(l.length, d.p.filter(e => BUSCH_NAMEN.includes(d.arten[e[2]])).length);
  assert.ok(l.length > 6000 && l.length < 12000, 'Büsche ' + l.length);   // 1,5-km-Karte (500 m: 600–742)
  assert.ok(l.every(b => b.r >= 0.7 * BUSCH_RADIUS - 1e-3 && b.r <= 1.3 * BUSCH_RADIUS + 1e-3));
  { const b = lies('baeume.json'); haselMarkieren(b, lies('haeuser_grund.json')); assert.deepEqual(welt.kollision.baeume.slice(0, b.length), mitStamm(b)); }   // 18.12. wie server/welt.mjs: Hasel; dahinter die Baumscheiben-Bäume
  assert.ok(welt.kollision.baumR.some(r => r < BAUM_RADIUS) && welt.kollision.baumR.some(r => r > 0.6));   // 18.12. seit 0.99.274 schlankere Stämme (dickster 0,70 m)
});

test('Echte Kartendaten: niemand eingesperrt, Startplätze, Eingänge, Behälter und Fahrzeuge frei, nichts mehr zu entfernen', () => {
  const e = pruefen(WELT_ORDNER);
  assert.deepEqual(e.entfernt, {}, 'tools/hindernisse_pruefen.mjs laufen lassen'); assert.deepEqual(e.baeume, lies('baeume.json'));
  assert.equal(e.offen.length, 0, 'abgeschnittene Zellen');
  const k = welt.kollision;
  { const fr = freiraeume(welt); for (const b of k.buesche) for (const f of fr.nahe(b.x, b.z)) assert.ok(f.abstand(b.x, b.z) - b.r >= f.soll - 1e-9, `Busch ${b.x},${b.z} zu nah (${f.art})`); }
  for (const s of welt.start) assert.ok(!k.blockiert(s.x, s.z, 0.6));
  mitMassen(welt.autos).forEach((a, i) => assert.ok(fahrzeugFrei(k, a.art, i, a.x, a.z, a.w), `Fahrzeug ${i} steht frei`));
  for (const b of welt.behaelter) {
    if (b.innen || b.art === 'auto') continue;
    let frei = false; for (let w = 0; w < 24 && !frei; w++) for (const d of [0.9, 1.3, 1.7]) frei ||= !k.blockiert(b.x + Math.sin(w / 24 * 6.2832) * d, b.z + Math.cos(w / 24 * 6.2832) * d, KOERPER_RADIUS);
    assert.ok(frei, 'Behälter erreichbar: ' + b.id);
  }
});
