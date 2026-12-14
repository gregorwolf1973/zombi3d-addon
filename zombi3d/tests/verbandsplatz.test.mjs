// 13.12. Auftrag „Verbandsplatz in der Tiefgarage sichern“ (server/auftraege.mjs verbandsplatz): Sanitätsstelle zieht nach UG, Kollision und Heilung nur unten,
// Fahrzeuge fahren durch Feldbetten, Stoßtrupp marschiert über eine Rampe hinunter, nach der Haltezeit holt der Lkw die Verwundeten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { AUFTRAEGE, VERBAND } from '../server/auftraege.mjs';
import { sanTeile, sanTiefgarage, sanMitte } from '../gemeinsam/sanitaet.mjs';
import { UG } from '../gemeinsam/tiefgarage.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Verbandsplatz: Umzug in die Tiefgarage, Stoßtrupp, Lkw holt ab', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), san = [], funk = [];
    a.onMessage('*', (typ, m) => { if (typ === 'san') san.push(m); else if (JSON.stringify(m ?? '').includes('Funk')) funk.push(JSON.stringify(m)); });
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), A = raum.lauf.get(a.sessionId), K = raum.welt.kollision, S = raum.sanitaet;
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, auftraege: false });
    S.schritt(0.1); assert.ok(S.platz && !S.platz.eb, 'Sanitätsstelle an der Straße');
    const alt = sanTeile(S.platz.x, S.platz.z, S.platz.w), bett = alt.betten[2];
    assert.ok(K.blockiert(bett.x, bett.z, 0.4), 'Feldbett hält Fußgänger auf (ohne Steigen)');
    assert.ok(!K.blockiert(bett.x, bett.z, 1.2, 0, { fahrzeug: true, ohne: -1 }), 'Fahrzeug fährt durch das Feldbett');
    assert.ok(K.blockiert(alt.unimog.x, alt.unimog.z, 1.2, 0, { fahrzeug: true, ohne: -1 }), 'der Sanitäts-Unimog sperrt weiter');
    // Spielerin in die Garage an den neuen Platz
    const p = sanTiefgarage(), m = sanMitte(p); Object.assign(A, { x: m.x + 4, z: m.z, ebene: UG, lp: 40 });
    const Au = raum.aufgaben; Au.platzMachen('verbandsplatz'); const auf = Au.ziehen('verbandsplatz');
    assert.ok(auf, 'Auftrag gezogen'); const d = auf.d;
    assert.equal(S.platz.eb, UG, 'Sanitätsstelle in der Tiefgarage'); assert.equal(K.sanEb, UG);
    await bis(() => san.some(q => q[3] === UG)); assert.equal(san.at(-1).length, 4);
    const neu = sanTeile(p.x, p.z, p.w);
    assert.ok(K.blockiert(neu.unimog.x, neu.unimog.z, 0.4, UG), 'Unimog unten im Weg');
    assert.ok(funk.some(f => f.includes('Drohnen')), 'Funk: Drohnen trafen die Sanitätsstelle');
    // Heilung nur unten
    S.schritt(2); assert.ok(A.lp > 40, 'unten versorgt: ' + A.lp); A.ebene = 0; const lp = A.lp; S.schritt(2); assert.equal(A.lp, lp, 'oben darüber nicht'); A.ebene = UG;
    // Stoßtrupp: Ziel mit Geschoss UG; über die Rampe hinunter
    const schritt = n => { for (let i = 0; i < n; i++) { Au.dt = 0.1; AUFTRAEGE.verbandsplatz.schritt(d, Au, auf); raum.gegner.schritt?.(0.1); if (d.fehl) break; } };
    schritt(Math.ceil(VERBAND.ersteWelle / 0.1) + 5);
    assert.ok(d.trupps.length >= 1, 'Stoßtrupp losgeschickt'); assert.equal(d.trupps[0].punkt.e, UG, 'Marschziel in der Garage');
    const z0 = raum.gegner.soldaten(SEITE.N).find(z => z.trupp === d.trupps[0]), weg = K.tg.lenken(z0.x, z0.z, z0.ebene ?? 0, d.ort.x, d.ort.z, UG);
    assert.ok(weg, 'Weg von oben in die Garage (über Rampe/Treppe)');
    // Haltezeit abkürzen → Lkw zur Rampe
    for (const t of d.trupps) for (const z of raum.gegner.soldaten(SEITE.N)) if (z.trupp === t) z.lp = 0;
    d.t = d.soll - 0.2; schritt(5);
    assert.ok(!d.fehl, 'nicht gescheitert: ' + d.fehl); assert.equal(d.phase, 'lkw');
    for (let i = 0; i < 2000 && !d.entladen; i++) { schritt(1); if (d.lkw) { d.lkw.K.s += 9 * 0.1; } }
    assert.ok(d.entladen, 'Lkw hat die Verwundeten abgeholt'); await bis(() => funk.some(f => f.includes('verladen')), 3000); assert.ok(funk.some(f => f.includes('verladen')), 'Funk: verladen');
    console.log('Verbandsplatz', JSON.stringify({ rampe: d.rampe, lkw: !!d.lkw, trupps: d.trupps.length }));
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
