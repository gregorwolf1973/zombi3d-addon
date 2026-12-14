// 13.12. Gregor: „Beim Auftrag ‚Abholpunkt erreichen‘ soll uns der NH90 oder Unimog abholen“ – Abholpunkt erreichen → Transport-Unimog kommt (server/lkwtransport.mjs abholen)
// → aufsitzen → zurück vor den Haupteingang → absitzen → Auftrag erfüllt (server/auftraege.mjs abholen)
import { DACH_EB } from '../gemeinsam/safedach.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { heckPunkt } from '../gemeinsam/lkwtransport.mjs';
import { AUFTRAEGE, ABHOLEN_R } from '../server/auftraege.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Abholpunkt: Lkw holt ab und bringt zum Safehouse, erst dann erfüllt', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), funk = [];
    a.onMessage('*', (typ, m) => { if (JSON.stringify(m ?? '').includes('Kranich') || JSON.stringify(m ?? '').includes('Abholpunkt')) funk.push(JSON.stringify(m)); });
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), T = raum.lkw, A = raum.lauf.get(a.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0 });
    const Au = raum.aufgaben; let auf = null;
    for (let i = 0; i < 6 && !auf; i++) { Au.platzMachen('abholen'); auf = Au.ziehen('abholen'); }
    assert.ok(auf, 'Auftrag gezogen'); const d = auf.d; d.mittel = 'lkw'; if (d.hinterhalt) for (const z of raum.gegner.soldaten?.(1) ?? []) z.lp = 0;
    const schritt = (sek, bed = () => false) => { for (let t = 0; t < sek && !bed(); t += 0.1) { Au.dt = 0.1; AUFTRAEGE.abholen.schritt(d, Au, auf); if (T.f && T.t) T.fahre(T.f); T.schritt(0.1); } };
    schritt(1); assert.equal(d.n, 0, 'noch nicht da'); assert.equal(T.t, null);
    A.x = d.ort.x; A.z = d.ort.z; A.ebene = 0; schritt(0.2);
    assert.ok(d.ruf && T.t?.abhol && T.t.phase === 'anfahrt', 'Lkw gerufen'); assert.equal(d.n, 0, 'Ankommen allein genügt nicht mehr');
    schritt(300, () => T.t?.phase === 'warten'); assert.equal(T.t.phase, 'warten', 'am Abholpunkt');
    const f = T.f; assert.ok(Math.hypot(f.x - d.ort.x, f.z - d.ort.z) < 130, 'nahe am Abholpunkt: ' + Math.hypot(f.x - d.ort.x, f.z - d.ort.z).toFixed(0));
    const h = heckPunkt(f, f.l, 0.6); A.x = h.x; A.z = h.z; assert.ok(T.taste(a.sessionId), 'Aufsitzen'); A.aktion = null; T.einsteigen(a.sessionId);
    schritt(0.3); assert.equal(T.t.phase, 'fahrt', 'alle drauf: Abfahrt');
    schritt(400, () => T.t?.phase !== 'fahrt'); assert.equal(T.t.phase, 'absitzen', 'angekommen');
    const tuer = T.tuer(); assert.ok(Math.hypot(A.x - tuer.x, A.z - tuer.z) < 80 && !A.anBord, 'am Safehouse abgesessen: ' + Math.hypot(A.x - tuer.x, A.z - tuer.z).toFixed(0));
    schritt(0.2); assert.equal(d.n, 1, 'Auftrag erfüllt');
    await bis(() => funk.some(f => f.includes('Wir sind am Safehouse')), 3000);
    console.log('Abholung: Funk', funk.length, 'Abholpunkt-Radius', ABHOLEN_R);
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});

test('Abholpunkt: NH90 landet nahe, nimmt auf und fliegt zum Safehouse, erst dann erfüllt', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), funk = [];
    a.onMessage('*', (typ, m) => { if (JSON.stringify(m ?? '').includes('Adler')) funk.push(JSON.stringify(m)); });
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), H = raum.heli, A = raum.lauf.get(a.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0 });
    const Au = raum.aufgaben; let auf = null;
    for (let i = 0; i < 6 && !auf; i++) { Au.platzMachen('abholen'); auf = Au.ziehen('abholen'); }
    assert.ok(auf, 'Auftrag gezogen'); const d = auf.d; d.mittel = 'heli'; if (d.hinterhalt) for (const z of raum.gegner.soldaten?.(1) ?? []) z.lp = 0;
    const schritt = (sek, bed = () => false) => { for (let t = 0; t < sek && !bed(); t += 0.1) { Au.dt = 0.1; AUFTRAEGE.abholen.schritt(d, Au, auf); H.schritt(0.1); } };
    A.x = d.ort.x; A.z = d.ort.z; A.ebene = 0; schritt(0.2);
    assert.ok(d.ruf?.mit === 'heli' && H.h?.abhol && H.h.phase === 'anflug', 'NH90 gerufen'); assert.equal(d.n, 0);
    const land = H.h.land; assert.ok(Math.hypot(land.x - d.ort.x, land.z - d.ort.z) <= 82, 'Landezone nahe: ' + Math.hypot(land.x - d.ort.x, land.z - d.ort.z).toFixed(0));
    schritt(200, () => H.h?.phase === 'dach'); assert.equal(H.h.phase, 'dach', 'gelandet am Abholpunkt');
    assert.ok(Math.abs(H.h.y - land.y) < 0.5, 'steht am Boden');
    A.x = H.h.x + 3; A.z = H.h.z; assert.ok(H.taste(a.sessionId), 'E an der Maschine'); A.aktion = null; H.einsteigen(a.sessionId);
    assert.ok(A.anBord && H.h.insassen.has(a.sessionId));
    schritt(0.3); assert.ok(['start', 'flug'].includes(H.h.phase), 'alle drin: Abflug');
    schritt(400, () => H.h?.phase === 'landen'); assert.equal(H.h.phase, 'landen', 'am Safehouse gelandet');
    const L = H.lage(); assert.ok(!A.anBord && A.ebene === DACH_EB && Math.hypot(A.x - L.dach.x, A.z - L.dach.z) < 8, 'auf dem Dach ausgestiegen (14.12.)');
    schritt(0.2); assert.equal(d.n, 1, 'Auftrag erfüllt');
    await bis(() => funk.some(f => f.includes('Am Safehouse gelandet')), 3000);
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
