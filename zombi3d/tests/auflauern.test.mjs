// 24.12. (Gregor: „Feinde hinter Hecken, Nischen, Fenstern … auflauern, zur Vorsicht zwingen, nicht zu schwer“): server/auflauern.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { jenseits, SEITE } from '../gemeinsam/front.mjs';
import { AUFLAUERN, SCHUSS, STUFEN, ZEICHEN, gangart } from '../server/auflauern.mjs';
import { siehtZiel } from '../server/gegner_ki.mjs';
import { fahrNetz, route, bahnVon, bahnPunkt } from '../server/strassennetz.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Gangart: leise geht vor, Bots zählen eigen', () => {
  assert.equal(gangart({ anim: 'rennen' }), 'rennen'); assert.equal(gangart({ anim: 'gehen', schleicht: true }), 'leise'); assert.equal(gangart({ anim: 'rennen', bot: {} }), 'bot'); assert.equal(gangart({ anim: 'stehen' }), 'steht');
  assert.ok(SCHUSS.rennen > SCHUSS.gehen && SCHUSS.gehen > SCHUSS.leise && ZEICHEN.weit > SCHUSS.gehen, 'das Zeichen kommt vor dem Schuss');
});

test('Auflauern: Posten außer Sicht voraus, Zeichen, erste Schüsse daneben, Ruhe danach, Höchstzahl', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, zeit_start: 11, zeit_anhalten: true } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.auflauern, T = raum.einst.truppen, zs = raum.zombies; raum.takten = () => {}; raum.gegner.t = 1e9;
    assert.equal(A.an, false, 'in Tests aus, solange sie es nicht nennen'); T.auflauern = 'mittel'; T.hoechstens = 40; assert.ok(A.an);
    const gesendet = [], senden = raum.clientSenden.bind(raum); raum.clientSenden = (sid, art, d) => { gesendet.push([art, d]); return senden(sid, art, d); };
    // Weg auf Straßen im Feindgebiet
    const f = raum.gegner.front, netz = fahrNetz(raum.welt), kn = netz.knoten.filter(q => jenseits(f, q) > 20 && raum.welt.kollision.grenze.innen(q.x, q.z)); let bahn = null;
    const setzen = (x, z, anim = 'gehen') => { Object.assign(l, { x, z, ebene: 0, lp: 100, unten: false, schutzT: 0, anim, schleicht: false }); l.queue.length = 0; };
    const neuerWeg = () => { for (let v = 0; v < 300; v++) { const k = kn[Math.floor(Math.random() * kn.length)], p = route(netz, k, { heim: k, weit: 260 }); if (p && p.every(([x, z]) => jenseits(f, { x, z }) > 10) && bahnVon(p).lang > 90) { bahn = bahnVon(p); return; } } };
    const gestellt = []; const auf = A.aufstellen.bind(A); A.aufstellen = o => { const n = A.posten.length, ok = auf(o); if (ok) gestellt.push({ o, t: A.posten.at(-1), l: { x: l.x, z: l.z, ebene: 0 }, n }); return ok; };
    for (let w = 0; w < 14 && gestellt.length < 5; w++) { neuerWeg(); A.wege.clear(); for (let q = 0; q < bahn.lang - 5; q += 0.12) { setzen(...bahnPunkt(bahn, q)); A.schritt(0.05); zs.zeit += 0.05; } }
    assert.ok(gestellt.length >= 3, 'aufgestellt: ' + gestellt.length); assert.ok(gesendet.some(([art, d]) => art === 'meldung' && /Feindgebiet/.test(d)), 'Hinweis beim Betreten');
    for (const { o, t, l: q, n } of gestellt) {
      assert.ok(n < AUFLAUERN.max, 'höchstens drei zugleich'); assert.ok(jenseits(f, o.p) >= AUFLAUERN.tief - 6, 'im Feindgebiet');
      assert.ok(Math.hypot(o.p.x - q.x, o.p.z - q.z) >= AUFLAUERN.abstand, 'nicht vor der Nase'); assert.ok(!siehtZiel(q, { ...o.p, ebene: o.p.e ?? 0, geduckt: true }, A.ctx()), 'außer Sicht aufgestellt: ' + o.art); assert.ok(t.start >= 1 && t.start <= 2);
    }
    for (let i = 0; i < gestellt.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(gestellt[i].o.p.x - gestellt[j].o.p.x, gestellt[i].o.p.z - gestellt[j].o.p.z) >= AUFLAUERN.alt - 0.01, 'nie am selben Platz');
    for (const t of [...A.posten]) A.abziehen(t); assert.equal([...zs.liste.values()].filter(z => z.trupp?.lauerposten).length, 0, 'abgezogen');
    // ein Posten hinter Deckung: warten, Zeichen, losschlagen, daneben
    const fall = gestellt.find(g => g.o.art !== 'fenster') ?? gestellt[0], { p, g } = fall.o; A.wege.clear(); setzen(l.x, l.z); T.stufe = 'normal'; raum.lauf.get(a.sessionId).lp = 100;
    const ziel = { x: g.x, z: g.z }; setzen(p.x + 200, p.z); assert.ok(auf({ ...fall.o })); const t = A.posten.at(-1), mann = () => [...zs.liste.values()].filter(z => z.trupp === t && !z.tot);
    for (let i = 0; i < 20; i++) { setzen(p.x + 200 < 520 ? p.x + 200 : p.x - 200, p.z); A.pflegen = () => {}; raum.schritt(0.05); }
    assert.ok(mann().length && t.art === 'auflauern' && mann().every(z => !z.ziel), 'wartet still');
    gesendet.length = 0; let treffer = 0; raum.spielerGetroffen = () => { treffer++; };
    let erster = null, los = null; for (let i = 0; i < 20 * 20 && (!los || zs.zeit < los + 0.9); i++) { const w = Math.min(0.6, i / 400), k = [ziel.x + (p.x - ziel.x) * w, ziel.z + (p.z - ziel.z) * w]; setzen(...k); raum.schritt(0.05); if (!erster && gesendet.some(([art]) => art === 'lz')) erster = zs.zeit; if (!los && t.art !== 'auflauern') los = zs.zeit; if (los && t.warn) assert.equal(treffer, 0, 'die ersten Schüsse gehen daneben'); }
    assert.ok(erster !== null, 'er verrät sich'); assert.ok(los !== null, 'schlägt los'); assert.ok(erster <= los); assert.equal(A.posten.includes(t), false);
    const M = A.wege.get(a.sessionId); assert.ok(M && M.pauseBis >= A.zeit + STUFEN.mittel.pause[0] - 2, 'danach Ruhe');
    // Plätze frei halten: im Feindgebiet weniger normale Trupps, beschossen schlägt er sofort los
    A.imFeindgebiet = true; assert.equal(A.platzhalter(), AUFLAUERN.max); A.imFeindgebiet = false; assert.equal(A.platzhalter(), 0);
    setzen(p.x + 200 < 520 ? p.x + 200 : p.x - 200, p.z); assert.ok(auf({ ...fall.o })); const u = A.posten.at(-1), z = [...zs.liste.values()].find(q => q.trupp === u); z.s.feuerT = 5; raum.schritt(0.05); assert.notEqual(u.art, 'auflauern', 'beschossen'); assert.equal(z.seite, SEITE.N);
    T.auflauern = 'aus'; raum.schritt(0.05); assert.equal(A.posten.length, 0);
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
