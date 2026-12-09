// 0.99.0 Streifen (server/streifen.mjs): je Seite drei Zwei-Mann-Streifen auf Rundwegen 150–700 m hinter der Linie, gehen im Schritt hintereinander, halten an
// 4–6 Punkten, kämpfen bei Feindkontakt (Funk an die eigene Seite) und gehen danach weiter; Ersatz nach dem Tod; ohne Spieler in der Nähe ruhen sie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, SU_BEFEHLE } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { ST } from '../server/streifen.mjs';
import { jenseits, NORDOST } from '../gemeinsam/front.mjs';
import { ZA } from '../gemeinsam/regeln.mjs';
import { freierPort, bis } from './hilfe.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Einstellung und Testmenü: Streifen', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.streifen, true);
  assert.ok(SU_BEFEHLE.includes('streife'));
});

async function aufbau() {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
  raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9;
  Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false, fahrzeugwache: false, streifen: true });
  l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 9999;
  return { s, c, a, raum, l, S: raum.streifen };
}
const laufen = (raum, l, sek, jeTakt) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; if (jeTakt?.(i)) return true; } return false; };
const figuren = (raum, s) => [...raum.zombies.liste.values()].filter(z => z.streife === s && !z.tot);
const stelle = (l, p) => { l.x = p.x; l.z = p.z; };
// Punkt d m von p entfernt Richtung eigene Linien der Seite `seite` (BW: Südwesten)
const weg = (p, d, sg = -1) => ({ x: p.x + sg * NORDOST.x * d, z: p.z + sg * NORDOST.z * d });

test('Streifen: je Seite drei hinter der Linie auf Rundwegen; ruhen ohne Spieler, gehen hintereinander im Schritt, halten und schauen', { timeout: 600000 }, async () => {
  const { s, raum, l, S } = await aufbau();
  try {
    laufen(raum, l, 2);
    assert.equal(S.zahl('bw'), ST.jeSeite); assert.equal(S.zahl('n'), ST.jeSeite);
    const f = raum.gegner.front, innen = raum.welt.innen;
    for (const st of S.liste) {
      const sg = st.seite === 'bw' ? -1 : 1, w = st.weg, halte = w.filter(p => p.halt).length;
      assert.ok(halte >= ST.punkte[0] && halte <= ST.punkte[1], 'Haltepunkte ' + halte);
      let lang = 0; w.forEach((p, i) => { lang += abst(p, w[(i + 1) % w.length]); });
      assert.ok(lang >= ST.laenge[0] && lang <= ST.laenge[1], 'Länge ' + lang);
      assert.ok(abst(w.at(-1), w[0]) < 30, 'Rundweg geschlossen ' + abst(w.at(-1), w[0]).toFixed(1));
      for (const p of w) {
        const t = sg * jenseits(f, p); assert.ok(t >= ST.tiefe[0] - 40 && t <= ST.tiefe[1] + 40, `${st.seite}: ${t.toFixed(0)} m hinter der Linie`);
        assert.ok((innen.hausAn(p.x, p.z) ?? -1) < 0, 'nicht im Haus');
      }
      // aktiv nur mit Spieler in der Nähe
      if (st.zustand === 'aktiv') assert.ok(abst(st.pos, l) < ST.ruhe); else { assert.equal(st.zustand, 'ruht'); assert.ok(abst(st.pos, l) >= ST.aktiv); assert.equal(figuren(raum, st).length, 0); }
    }
    // Spieler zu einer Streife der Seite N (350 m davor, außer Sicht): sie wird aufgestellt; alles andere weit weg ruht
    const sN = S.liste.find(q => q.seite === 'n'); stelle(l, weg(sN.pos, 350));
    laufen(raum, l, 2);
    assert.equal(sN.zustand, 'aktiv'); const zs = figuren(raum, sN); assert.equal(zs.length, 2, 'zwei Mann');
    for (const z of zs) { assert.equal(z.seite, 'n'); z.lp = z.lpMax = 1e7; }
    for (const q of S.liste) if (abst(q.pos, l) > ST.ruhe + 50) { assert.equal(q.zustand, 'ruht', 'fern: ruht'); assert.equal(figuren(raum, q).length, 0); }
    // gehen: hintereinander im Schritt, aufrecht (Waffe gesenkt), halten an Punkten und schauen sich um
    const ziele = new Set([sN.i]); let gehen = 0, abstandGut = 0, halt = 0, blicke = new Set(), aufrecht = 0, imHaus = 0, gehN = 0;
    laufen(raum, l, 150, i => {
      if (i % 10) return false;
      ziele.add(sN.i); const [a, b] = sN.mann;
      for (const z of sN.mann) if ((innen.hausAn(z.x, z.z) ?? -1) >= 0) imHaus++;
      if (a.anim === ZA.gehen) { gehN++; if (!a.geduckt) aufrecht++; }
      if (a.anim === ZA.gehen && b.anim === ZA.gehen) { gehen++; const d = abst(a, b); if (d > 2.5 && d < 7.5) abstandGut++; }
      if (sN.haltT > 0) { halt++; assert.equal(a.anim, ZA.stehen); blicke.add(Math.round(a.blick * 4)); }
      return false;
    });
    assert.ok(ziele.size >= 6, 'kommt voran: ' + ziele.size + ' Punkte');
    assert.ok(gehN > 50 && aufrecht / gehN > 0.95, `im Schritt, aufrecht: ${aufrecht}/${gehN}`);
    assert.ok(gehen > 30 && abstandGut / gehen > 0.75, `Abstand hintereinander: ${abstandGut}/${gehen}`);
    assert.ok(halt >= 8, 'hält an Punkten ' + halt); assert.ok(blicke.size >= 3, 'schaut sich um ' + blicke.size);
    assert.equal(imHaus, 0, 'nie im Haus');
    assert.equal(sN.gefunkt ?? 0, 0, 'kein Feindkontakt');
    // Spieler weit weg: ruhen (Figuren weg, Ort bleibt); zurück: wieder da
    const ort = { x: sN.mann[0].x, z: sN.mann[0].z }; stelle(l, weg(ort, 2000));
    laufen(raum, l, 2); assert.equal(sN.zustand, 'ruht'); assert.equal(figuren(raum, sN).length, 0); assert.ok(abst(sN.pos, ort) < 3, 'Ort gemerkt');
    stelle(l, weg(ort, 350)); laufen(raum, l, 2);
    assert.equal(sN.zustand, 'aktiv'); assert.equal(figuren(raum, sN).length, 2); assert.ok(abst(sN.mann[0], ort) < 40, 'weiter, wo sie war: ' + abst(sN.mann[0], ort).toFixed(0));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Streifen: Feindkontakt (Kampf, Funk an die eigene Seite, danach weiter), Ersatz nach dem Tod außer Sicht, Testmenü', { timeout: 600000 }, async () => {
  const { s, c, a, raum, l, S } = await aufbau();
  try {
    const nils = await c.joinById(a.roomId, { name: 'Nils', seite: 'n' }), funkN = [], funkA = [];
    nils.onMessage('*', (t, m) => { if (t === 'meldung') funkN.push(m); if (t === 'funk') funkN.push(m[0]); }); a.onMessage('meldung', m => funkA.push(m)); a.onMessage('funk', m => funkA.push(m[0]));   // 0.99.23 Funk mit Ort
    await bis(() => raum.lauf.size === 2); const n = raum.lauf.get(nils.sessionId); n.suUnsterblich = true; n.schutzT = 9999;
    laufen(raum, l, 2);
    const sN = S.liste.find(q => q.seite === 'n'); stelle(l, weg(sN.pos, 350)); stelle(n, weg(sN.pos, 250, 1));   // Funk entzerren: Spieler N hört den Spruch nur im Umkreis von 300 m (früher 450 m)
    laufen(raum, l, 2); assert.equal(sN.zustand, 'aktiv'); for (const z of sN.mann) z.lp = z.lpMax = 1e7;
    laufen(raum, l, 10);
    // Anna (Bundeswehr) sichtbar 25 m vor dem Ersten: Kampf
    const [z0] = sN.mann, k = raum.welt.kollision; let p = null;
    for (let v = 0; v < 64 && !p; v++) { const w = v * 0.4, q = { x: z0.x + Math.sin(w) * 25, z: z0.z + Math.cos(w) * 25 }; if (!k.blockiert(q.x, q.z, 0.6) && k.sichtfrei(z0.x, z0.z, q.x, q.z)) p = q; }
    assert.ok(p, 'freie Sicht'); l.suUnsichtbar = false; stelle(l, p);
    let feuer = 0; laufen(raum, l, 8, () => { if (sN.mann.some(z => z.anim === ZA.angreifen)) feuer++; return false; });
    assert.ok(sN.kampf, 'Feindkontakt'); assert.ok(feuer > 5, 'feuern ' + feuer);
    await bis(() => funkN.some(m => /Streife \d+: Feindkontakt/.test(m)), 3000);
    assert.ok(funkN.some(m => /Streife \d+: Feindkontakt/.test(m)), 'Funk an Seite N'); assert.ok(!funkA.some(m => /Feindkontakt/.test(m)), 'nicht an die Bundeswehr');
    // Anna weg (unsichtbar, 350 m): nach dem Gefecht gehen sie weiter
    l.suUnsichtbar = true; stelle(l, weg(z0, 350));
    assert.ok(laufen(raum, l, 60, () => !sN.kampf && sN.mann.some(z => z.anim === ZA.gehen && z.sturm)), 'wieder auf Streife');
    // Tod beider: Ersatz nach 3–5 min, außer Sicht der Bundeswehr
    for (const z of sN.mann) z.tot = true;
    laufen(raum, l, 2); assert.equal(sN.zustand, 'ersatz'); assert.ok(sN.ersatzT >= ST.ersatz[0] - 3 && sN.ersatzT <= ST.ersatz[1]);
    const nr = sN.nr; sN.ersatzT = 2; stelle(l, { x: 5000, z: 5000 }); stelle(n, { x: 5000, z: 5000 });
    laufen(raum, l, 4); assert.notEqual(sN.nr, nr, 'neue Streife'); assert.equal(sN.zustand, 'ruht');
    stelle(l, weg(sN.pos, 40)); l.suUnsichtbar = false;   // Anna mitten am Rundweg: aufgestellt wird nur außer Sicht und nicht näher als ST.nah
    let geprueft = false;
    laufen(raum, l, 5, () => { if (sN.zustand !== 'aktiv') return false; for (const z of sN.mann) assert.ok(abst(z, l) >= ST.nah - 1 && (abst(z, l) > ST.sicht || !k.sichtfrei(l.x, l.z, z.x, z.z)), 'entsteht außer Sicht'); geprueft = true; return true; });
    assert.ok(geprueft || sN.zustand === 'ruht', 'aufgestellt oder wartet');
    // Testmenü: Streife um den Rufenden, sofort da
    const vorher = S.liste.length; stelle(l, raum.welt.start[0]);
    assert.match(S.vonSpieler(l), /Streife \d+ \(Bundeswehr\): 2 Mann, Rundweg \d+ m/); assert.equal(S.liste.length, vorher + 1);
    const ex = S.liste.at(-1); assert.ok(ex.extra); assert.equal(figuren(raum, ex).length, 2);
    // Schalter aus: die normalen Streifen lösen sich auf
    raum.einst.truppen.streifen = false; laufen(raum, l, 2); assert.ok(S.liste.every(q => q.extra));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
