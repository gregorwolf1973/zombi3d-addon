// 26.12. Funde aus dem Prüflauf aller Aufträge (tools/auftraege_probe.mjs): Zeit für den Weg beim Halten, Konvoi weit weg von der Straße, Artillerie neben Auftragsfahrzeugen,
// Befreite gehen mit, Angriffswellen nie hinter dem Abschnitt, Ankuppeln bleibt nicht hängen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { AUFTRAEGE, KONVOI, HALTEN_LEER_S, HALTEN_HIN_S, BEFREIT_LP, abschnittLage, angriffsTrupp, heimweg } from '../server/auftraege.mjs';
import { ART } from '../server/aufklaerung.mjs';
import { MITGEHEN } from '../server/gegner_ki.mjs';
import { SEITE, jenseits } from '../gemeinsam/front.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { freierPort, bis } from './hilfe.mjs';

// Server mit einem Spieler am Start; takt(s) lässt das Spiel laufen, neu(art) zieht genau diesen Auftrag
async function spiel(level, f, mehr = {}) {
  begrenzungZuruecksetzen();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auftrag-')), datei = path.join(dir, 'e.json');
  fs.writeFileSync(datei, JSON.stringify({ level, spielart: { art: 'gefecht' } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, ...mehr, einstellungsDatei: datei, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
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

test('Halten: die kurze Frist gilt erst ab der Ankunft', () => spiel('geretsried', async ({ A, setze, neu, fern }) => {
  const q = neu('halten'), d = q.d, schritt = sek => { for (let t = 0; t < sek && !d.fehl; t += 0.5) { A.dt = 0.5; AUFTRAEGE.halten.schritt(d, A, q); } };
  setze(fern); schritt(HALTEN_LEER_S + 60); assert.ok(!d.fehl, 'noch auf dem Weg'); assert.ok(AUFTRAEGE.halten.text(d, q.ziel, A).length > 5);
  setze(d.ort); schritt(5); assert.ok(d.t > 4); setze(fern); schritt(10); assert.match(AUFTRAEGE.halten.text(d, q.ziel, A), /^Zurück nach .* verloren$/); schritt(HALTEN_LEER_S - 5); assert.equal(d.fehl, 'Niemand hält den Punkt mehr');
  const p = neu('halten').d; setze(fern); for (let t = 0; t < HALTEN_HIN_S + 5 && !p.fehl; t += 0.5) { A.dt = 0.5; AUFTRAEGE.halten.schritt(p, A, q); } assert.equal(p.fehl, 'Niemand hat den Punkt besetzt');
}));

test('Artillerie schlägt neben Auftragsfahrzeugen ein; Befreite gehen mit; Wellen vor dem Abschnitt; Ankuppeln', () => spiel('geretsried', async ({ raum, l, A, setze, takt, neu, weg }) => {
  let q = neu('konvoi'); const K = q.d.K, F = A.schutzFahrzeuge(); assert.equal(F.length, K.glieder.length); assert.ok(q.d.geduld >= KONVOI.warte);
  const treffer = [], alt = raum.einschlaege.ausloesen; raum.einschlaege.ausloesen = (x, y, z) => { treffer.push([x, z]); };
  for (let i = 0; i < 60; i++) raum.aufklaerung.knall(F[0].x + (i % 7) - 3, F[0].z + (i % 5) - 2, 2, SEITE.N, true);
  raum.einschlaege.ausloesen = alt; assert.ok(treffer.length > 30, 'der Beschuss bleibt'); assert.ok(treffer.every(([x, z]) => F.every(g => Math.hypot(g.x - x, g.z - z) >= ART.auftragM - 0.1)), 'nie auf den Konvoi'); assert.ok(F.every(g => !g.platt));
  // Schonzeit: solange kein Spieler dort war, schadet der Feind den Auftragsfahrzeugen nicht
  { const g = F[0], W = raum.kriegswaffen, e = W.fahrzeuge().find(x => x.g === g) ?? { g, f: g }; delete q.d.besucht; W.panzerTreffer(e, 9, [0, -1, 0], null); assert.ok(!g.platt, 'Schonzeit'); q.d.besucht = new WeakSet([F[1] ?? {}]); W.panzerTreffer(e, 9, [0, -1, 0], null); assert.ok(!g.platt, 'nur das besuchte Fahrzeug zählt'); q.d.besucht = new WeakSet([g]); W.panzerTreffer(e, 9, [0, -1, 0], null); assert.ok(g.platt, 'danach nicht mehr'); }
  // Befreiter Kamerad: läuft dem Spieler nach, auch mit Feind in Sicht
  q = neu('gefangene'); const z = q.d.gef[0], sid = [...raum.lauf.keys()][0]; assert.equal(z.lp, 100 * BEFREIT_LP);
  for (const s of [...raum.zombies.liste.values()]) if (s.soldat && s.seite === SEITE.N) raum.zombies.liste.delete(s.id);
  setze({ x: z.x + 1.5, z: z.z }); assert.ok(A.befreit(sid, z.id) !== false); if (!q.d.befreite.includes(z)) AUFTRAEGE.gefangene.befreit(q.d, A, sid, z.id); const ruhe = () => { z.lp = z.lpMax; z.taumelT = 0; for (const q of [...raum.zombies.liste.values()]) if (q.soldat && q.seite === SEITE.N) raum.zombies.liste.delete(q.id); };   // ohne Feinde und Treffer: hier zählt nur das Mitgehen
  takt(7, ruhe); assert.ok(!z.waffeHolen, 'bewaffnet');
  const ort = raum.welt.start[0]; let w = null; const kol = raum.welt.kollision; for (let i = 0; i < 64 && !w; i++) { const a = i * 0.39, p = { x: z.x + Math.sin(a) * 32, z: z.z + Math.cos(a) * 32 }; let frei = true; for (let k = 1; k <= 64; k++) if (kol.blockiert(z.x + (p.x - z.x) * k / 64, z.z + (p.z - z.z) * k / 64, 0.6)) frei = false; if (frei) w = p; }
  void ort; if (w) { setze(w); takt(14, ruhe); const nah = Math.hypot(z.x - l.x, z.z - l.z); assert.ok(nah < MITGEHEN.ab + 1, 'folgt: noch ' + Math.round(nah) + ' m ' + JSON.stringify({ tot: !!z.tot, lp: z.lp, mit: z.s?.mit, anim: z.anim, klemmt: z.haengtN, taumel: z.taumelT, panzer: !!z.s?.panzer, baut: !!z.baut, puppe: !!z.puppe, trupp: z.trupp?.art, begleit: z.trupp?.begleit === sid, da: raum.zombies.liste.has(z.id), art: !!raum.aufklaerung?.feuer?.length })); }
  // Abschnitt: Aufstellung nur davor
  q = neu('abschnitt'); const d = q.d; let n = 0; for (let i = 0; i < 12; i++) { const t = angriffsTrupp(A, d.ort, 4, 0, [100, 160], o => abschnittLage(d, o).v > 40); if (!t) continue; n++; for (const s of raum.gegner.soldaten(SEITE.N)) if (s.trupp === t) assert.ok(abschnittLage(d, s).v > 25, 'vor der Linie'); }
  assert.ok(n > 3, 'Trupps: ' + n);
  // Bergen: der Büffel hat noch etwas am Haken und steht zu weit weg – nach 100 % kuppelt er trotzdem an
  q = neu('bergen'); const b = q.d, g = b.g, leo = b.leo; Object.assign(g, { x: b.halt.x, z: b.halt.z, w: b.halt.w, v: 0, kolonne: null }); b.K = null; Object.assign(b, { phase: 'kuppeln', t: 59.9, wellen: 2 }); g.x += Math.sin(g.w) * 9; g.z += Math.cos(g.w) * 9;
  setze({ x: g.x + 6, z: g.z }); for (let i = 0; i < 40 && b.phase === 'kuppeln'; i++) { A.dt = 0.1; g.w = b.halt.w; AUFTRAEGE.bergen.schritt(b, A, q); } assert.equal(b.phase, 'rueck'); assert.equal(g.schlepp, leo); weg();
}));

test('Soldaten eines laufenden Auftrags verschwinden nicht, wenn die Spieler weit weg sind', () => spiel('geretsried', async ({ raum, A, setze, takt, neu, fern }) => {
  const q = neu('raeumen'), n = () => q.d.stellungen.map(t => raum.gegner.soldaten(SEITE.N).filter(z => z.trupp === t.t).length).join(); const vorher = n(); setze({ x: q.d.ort.x - 900, z: q.d.ort.z }); void fern; takt(45); assert.equal(n(), vorher); assert.ok(!q.ok);
}));

test('Wetrowsk: Konvoi kommt zustande, obwohl die nächste Straße weit weg ist', () => spiel('wetrowsk', async ({ neu }) => {
  const d = neu('konvoi').d; assert.ok(d.K.glieder.length >= 1); assert.ok(d.K.bahn.lang > 200); assert.ok(d.geduld > KONVOI.warte, 'mehr Zeit für den Weg: ' + d.geduld);
}, { feldzug: true }));

// Befreite: Der Rückkehrpunkt lag 50 m hinter der Linie, auch mitten in einem Hindernis (190, −201) – niemand kam hin
test('Rückkehrpunkt der Befreiten: immer frei, auf einer Straße und hinter der eigenen Linie', () => spiel('wetrowsk', async ({ raum, A }) => {
  const f = raum.gegner.front, kol = raum.welt.kollision, K = fahrNetz(raum.welt).knoten, vorn = K.filter(k => jenseits(f, k) > 150); assert.ok(vorn.length > 20); let n = 0;
  for (const o of [{ x: 190, z: -716 }, ...vorn.filter((_, i) => i % Math.ceil(vorn.length / 40) === 0)]) { const h = heimweg(A, o), haus = Math.hypot(h.x - raum.kiste.x, h.z - raum.kiste.z) < 0.1; if (haus) continue; /* Safehouse: dort zählt der Umkreis von 30 m */ n++; assert.ok(!kol.blockiert(h.x, h.z, 1), 'frei: ' + [h.x, h.z]); assert.ok(jenseits(f, h) < -30, 'hinter der Linie'); assert.ok(K.some(k => Math.hypot(k.x - h.x, k.z - h.z) < 0.1), 'auf einer Straße'); } assert.ok(n > 0, 'mindestens ein Weg zur Straße');
}));
