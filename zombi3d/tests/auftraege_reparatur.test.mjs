// 22.12. Reparatur der Aufträge im Gefecht (server/auftraege.mjs): PzH nur für Aufträge, Zerstören im Gelände, Konvoi abseits der Front, Abholen ohne Dach
// (Königsdorf), zweiter Lkw, verlassene PzH, Frist, Rückweg der Gefangenen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { AUFTRAEGE, SCHUTZ, FRIST, SCHWARM, KONVOI, HALTEN_LEER_S } from '../server/auftraege.mjs';
import { heckPunkt } from '../gemeinsam/lkwtransport.mjs';
import { jenseits, frontPunkt, frontQuer, linieAn } from '../gemeinsam/front.mjs';
import { MUNLKW_NR } from '../gemeinsam/munlkw.mjs';
import { safeTuer } from '../gemeinsam/hubschrauber.mjs';
import { freierPort, bis } from './hilfe.mjs';

// Server mit einem Spieler am Start; takt(s) lässt das Spiel laufen, neu(art) zieht genau diesen Auftrag
async function spiel(level, f) {
  begrenzungZuruecksetzen();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auftrag-')), datei = path.join(dir, 'e.json');
  fs.writeFileSync(datei, JSON.stringify({ level, spielart: { art: 'gefecht' } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: datei, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben; raum.takten = () => {}; raum.gegner.t = 1e9; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 1, auftragPause: 1e6, auftragHalten: 1, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, gegenwehr: 0 });
    const o = raum.welt.start[0];
    const setze = p => { Object.assign(l, { x: p.x, z: p.z, ebene: 0 }); l.queue.length = 0; };
    const takt = (sek, g) => { for (let i = 0; i < sek * 10; i++) { g?.(); raum.schritt(0.1); l.lp = 100; l.unten = false; } };
    const weg = () => { for (const q of A.liste) A.arten()[q.art]?.aufraeumen?.(q.d, A); A.liste = []; A.pausen = [1e6]; for (const z of [...raum.zombies.liste.values()]) if (z.soldat) raum.zombies.liste.delete(z.id); raum.gegner.trupps.length = 0; };
    const neu = art => { weg(); setze(o); const q = A.ziehen(art); assert.ok(q, art + ' gestartet'); return q; };
    setze(o); takt(1.5);
    await f({ raum, l, A, o, setze, takt, weg, neu, fern: { x: o.x + 5000, z: o.z + 5000 } });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
}
const lauf = (q, A, takt, sek, g) => { A.t = 1; takt(sek, g); };

test('Königsdorf: Zerstören im Gelände, PzH-Aufträge und Abholung ohne Dach', () => spiel('koenigsdorf', async ({ raum, l, A, o, setze, takt, neu }) => {
  const fr = raum.gegner.front, kol = raum.welt.kollision;
  let q = neu('zerstoeren'); const g = q.d.fz, j = jenseits(fr, g);
  assert.ok(j >= 40 && j <= 250, 'jenseits der Linie: ' + j); assert.ok((raum.welt.innen?.hausAn(g.x, g.z) ?? -1) < 0 && (!kol.grenze || kol.grenze.innen(g.x, g.z)), 'frei');
  const h0 = raum.welt.gelaende.terrainAn(g.x, g.z); for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) assert.ok(Math.abs(raum.welt.gelaende.terrainAn(g.x + dx, g.z + dz) - h0) < 1.2, 'eben');
  for (const art of ['beschuetzen', 'drohnen']) assert.equal(neu(art).d.fz.auftragPool, true, art);
  // Abholen: beide Verkehrsmittel holen ab und setzen am Safehouse ab
  const tuer = safeTuer(raum.welt.hausInfo, raum.welt.hausStart), sid = [...raum.lauf.keys()][0];
  for (const mit of ['lkw', 'heli']) {
    q = neu('abholen'); const d = q.d, T = raum[mit]; d.mittel = mit; const vorher = T.abgeholt ?? 0;
    raum.gegner.trupps.length = 0; for (const z of [...raum.zombies.liste.values()]) if (z.soldat) raum.zombies.liste.delete(z.id);
    const schritt = (sek, bed = () => false) => { for (let t = 0; t < sek && !bed(); t += 0.1) { A.dt = 0.1; AUFTRAEGE.abholen.schritt(d, A, q); if (mit === 'lkw' && T.f && T.t) T.fahre(T.f); T.schritt(0.1); } };
    setze(d.ort); schritt(0.2); assert.equal(d.ruf?.mit, mit, mit + ' kommt'); assert.equal(d.n, 0);
    const st = () => (mit === 'lkw' ? T.t : T.h), wartet = mit === 'lkw' ? 'warten' : 'dach';
    schritt(300, () => st()?.phase === wartet); assert.equal(st()?.phase, wartet, mit + ' am Abholpunkt');
    if (mit === 'lkw') { const p = heckPunkt(T.f, T.f.l, 0.6); l.x = p.x; l.z = p.z; } else { l.x = T.h.x + 3; l.z = T.h.z; }
    assert.ok(T.taste(sid), mit + ': E'); l.aktion = null; T.einsteigen(sid);
    schritt(500, () => (T.abgeholt ?? 0) > vorher); assert.equal(T.abgeholt, vorher + 1, mit + ' angekommen'); assert.ok(!l.anBord);
    const weit = Math.hypot(l.x - tuer.x, l.z - tuer.z); assert.ok(weit < 100, mit + ': am Safehouse abgesetzt, ' + Math.round(weit) + ' m');
    schritt(0.2); assert.equal(d.n, 1); schritt(20, () => !st()); (mit === 'lkw' ? T.neuStart() : T.neuStart()); setze(o);
  }
}));

test('Geretsried: PzH nur für Aufträge, verlassen, Drohnen-Abschüsse, Konvoi, zweiter Lkw, Frist, Gefangene', () => spiel('geretsried', async ({ raum, l, A, o, setze, takt, weg, neu, fern }) => {
  const fr = raum.gegner.front, liste = raum.fahr.liste, pool = liste.filter(g => g.auftragPool);
  assert.equal(pool.length, 2); const dahinter = liste.slice(pool[1].k + 1); assert.equal(pool[1].k, pool[0].k + 1);
  assert.ok(dahinter.every(g => g.art === 'bueffel' || g.nr >= MUNLKW_NR), 'hinten angehängt, danach nur noch Büffel und Munitions-Lkw: ' + dahinter.map(g => g.art + g.nr));
  assert.ok(pool.every(g => !g.stuetz && !g.schema), 'Stützpunkt und Hinterland lassen sie stehen');
  // zerstört → nach Auftragsende wieder verwendbar (mehrmals hintereinander)
  for (let i = 0; i < 4; i++) {
    const q = neu('beschuetzen'); raum.fahr.plattmachen(q.d.fz, 2, true); lauf(q, A, takt, 0.6); assert.ok(!A.liste.includes(q), 'gescheitert');
  }
  // verlassen: erst nach SCHUTZ.weg s
  let q = neu('beschuetzen'); q.d.phase = 'schutz'; lauf(q, A, takt, SCHUTZ.weg - 5, () => setze(o));
  const nah = Math.hypot(o.x - q.d.ort.x, o.z - q.d.ort.z) <= SCHUTZ.nah;
  if (nah) assert.ok(A.liste.includes(q)); else { lauf(q, A, takt, 7, () => setze(o)); assert.ok(!A.liste.includes(q), 'niemand da: gescheitert'); }
  q = neu('beschuetzen'); q.d.phase = 'schutz'; lauf(q, A, takt, SCHUTZ.weg - 5, () => setze(fern)); assert.ok(A.liste.includes(q), 'kurz weg ist erlaubt');
  lauf(q, A, takt, 7, () => setze(fern)); assert.ok(!A.liste.includes(q), 'niemand da: gescheitert');
  // Drohnen: Treffer zählen nicht, Abschüsse zählen; nach der letzten Welle mit stehender PzH erfüllt
  q = neu('drohnen'); const d = q.d, ki = raum.drohnen.ki; d.phase = 'schutz'; d.pause = 0; raum.drohnen.abwehr = () => null;
  const bei = () => setze({ x: d.ort.x + 8, z: d.ort.z });
  lauf(q, A, takt, 0.6, bei); assert.equal(d.drohnen.length, SCHWARM.wellen[0]);
  d.drohnen[0].getroffen = true; ki.weg(d.drohnen[0].sid); ki.weg(d.drohnen[1].sid); lauf(q, A, takt, 0.6, bei);
  assert.equal(d.abschuss, 1, 'ein Abschuss, ein Treffer'); assert.equal(q.f, 1);
  d.welle = SCHWARM.wellen.length; ki.liste.length = 0; lauf(q, A, takt, 1.2, bei); assert.ok(q.ok, 'PzH steht: erfüllt');
  // Konvoi vom Start aus, ganz diesseits
  for (let i = 0; i < 5; i++) { q = neu('konvoi'); const [...p] = q.d.K.bahn.p; assert.ok(p.every(([x, z]) => jenseits(fr, { x, z }) <= -14), 'Weg meidet die Front'); assert.ok(q.d.K.bahn.lang >= KONVOI.strecke[0] * 0.8); }
  // Halten: zerschossener Lkw liefert nichts, einmal kommt ein zweiter; Punkt verlassen zählt auch in der Lkw-Phase
  const lkwPhase = () => { const q = neu('halten'); setze(q.d.ort); q.d.t = q.d.soll - 0.1; lauf(q, A, takt, 1, () => setze(q.d.ort)); assert.equal(q.d.phase, 'lkw'); assert.ok(q.d.lkw, 'Lkw fährt'); return q; };
  q = lkwPhase(); const boden = raum.boden.liste.size, erster = q.d.lkw.f; raum.fahr.plattmachen(erster, 2);
  lauf(q, A, takt, 3, () => setze(q.d.ort)); assert.ok(A.liste.includes(q) && q.d.lkw && q.d.lkw.f !== erster, 'zweiter Lkw'); assert.equal(raum.boden.liste.size, boden, 'kein Nachschub');
  raum.fahr.plattmachen(q.d.lkw.f, 2); lauf(q, A, takt, 1, () => setze(q.d.ort)); assert.ok(!A.liste.includes(q), 'auch der zweite zerstört: gescheitert'); assert.equal(raum.boden.liste.size, boden);
  q = lkwPhase(); const t = q.d.t; lauf(q, A, takt, HALTEN_LEER_S + 5, () => setze(fern)); assert.ok(!A.liste.includes(q), 'Punkt verlassen'); assert.equal(q.d.t, t);
  // Frist
  raum.einst.truppen.auftragFrist = 1; q = neu('zerstoeren'); lauf(q, A, takt, 1, () => setze(fern)); assert.match(q.text, / – noch 0:5\d$/);
  lauf(q, A, takt, 65, () => setze({ x: q.d.ort.x + FRIST.nah - 20, z: q.d.ort.z })); assert.ok(A.liste.includes(q), 'am Ziel läuft sie nicht ab');
  lauf(q, A, takt, 1, () => setze(fern)); assert.ok(!A.liste.includes(q), 'abgelaufen');
  raum.einst.truppen.auftragFrist = 0; q = neu('zerstoeren'); lauf(q, A, takt, 70, () => setze(fern)); assert.ok(A.liste.includes(q)); assert.doesNotMatch(q.text, /noch/);
  raum.einst.truppen.auftragFrist = 15;
  // Gefangene: erst erfüllt, wenn die Hälfte zurück ist
  const befreien = () => { const q = neu('gefangene'); setze(q.d.ort); for (const g of [...q.d.gef]) AUFTRAEGE.gefangene.befreit(q.d, A, [...raum.lauf.keys()][0], g.id); A.t = 1; takt(0.6); return q; };
  q = befreien(); const hinten = frontPunkt(fr, linieAn(fr, frontQuer(fr, o)) - 80, frontQuer(fr, o));
  assert.ok(A.liste.includes(q) && !q.ok, 'noch nicht zurück'); assert.match(q.text, /zurück hinter die eigene Linie/); assert.ok(jenseits(fr, q.ort) < -20 || Math.hypot(q.ort.x - raum.kiste.x, q.ort.z - raum.kiste.z) < 1, 'Marke zeigt den Rückweg');
  q.d.befreite.slice(0, Math.ceil(q.d.befreite.length / 2)).forEach(z => Object.assign(z, hinten)); AUFTRAEGE.gefangene.schritt(q.d, A, q); assert.ok(AUFTRAEGE.gefangene.bereit(q.d, A)); A.t = 1; takt(0.6); assert.ok(q.ok, 'erfüllt');
  q = befreien(); for (const z of q.d.befreite) z.lp = 0; lauf(q, A, takt, 0.6); assert.ok(!A.liste.includes(q), 'alle tot: gescheitert');
}));
