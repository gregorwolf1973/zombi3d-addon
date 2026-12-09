// 0.99.59 (Punkt 6b, Soldaten): Soldaten beider Seiten steigen wie Zombies durch zerschossene Erdgeschossfenster (server/gegner_ki.mjs soldatDenken →
// server/ki_klettern.mjs), wenn ihr Weg ins Haus dort kürzer ist (Innen.lenken). Heile Fenster nie; der Häuserkampf stürmt weiter über die Haustür.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { kletterFenster, fensterZiel } from '../gemeinsam/kletterfenster.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { welt, freierPort, bis } from './hilfe.mjs';

const I = welt.innen, K = welt.kollision;
// Fenster mit Landeplatz beidseits, Haustür > 12 m entfernt, davor 4 m frei; Geräusch 4–6 m tief im Haus
function testFenster() {
  for (const l of kletterFenster(I).values()) for (const f of l) {
    const h = I.haeuser[f.hk]; if (!h.haustuer || Math.hypot(h.haustuer.x - f.x, h.haustuer.z - f.z) < 12) continue;
    const frei = (x, z, rein) => !K.blockiert(x, z, 0.45, 0) && I.hausAn(x, z) === (rein ? f.hk : -1);
    if (!fensterZiel(f, f.x - f.nx, f.z - f.nz, frei) || !fensterZiel(f, f.x + f.nx, f.z + f.nz, frei)) continue;
    let ok = true; for (let d = 0.8; d <= 4 && ok; d += 0.4) for (const q of [-0.5, 0, 0.5]) { const x = f.x - f.nx * d - f.nz * q, z = f.z - f.nz * d + f.nx * q; if (K.blockiert(x, z, 0.45, 0) || I.hausAn(x, z) >= 0) ok = false; }
    if (!ok) continue;
    for (const t of [5, 4, 6]) { const x = f.x + f.nx * t, z = f.z + f.nz * t; if (!K.blockiert(x, z, 0.45, 0) && I.hausAn(x, z) === f.hk) return { f, aussen: { x: f.x - f.nx * 3.5, z: f.z - f.nz * 3.5 }, tief: { x, z, e: 0 } }; }
  }
  return null;
}

test('Soldat geht einem Geräusch ins Haus nach: heiles Fenster nicht, zerschossenes durchsteigen', async () => {
  const T = testFenster(); assert.ok(T, 'kein Testfenster');
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), S = raum.welt.innen;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false });
    l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 9999; l.x = T.aussen.x - T.f.nx * 60; l.z = T.aussen.z - T.f.nz * 60;
    S.fensterAlleZu(); raum.fensterKlettern.offen.clear();
    const neu = () => { const z = raum.zombies.spawn(T.aussen.x, T.aussen.z, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0); Object.assign(z, { seite: 'n', lp: 1e6, lpMax: 1e6 }); return z; };
    const lauf = (z, sek, pruef) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); z.lp = 1e6; if (!z.punkt && S.hausAn(z.x, z.z) < 0) z.punkt = { ...T.tief }; if (pruef?.(z)) return true; } return false; };

    let z = neu(); z.punkt = { ...T.tief };
    assert.equal(lauf(z, 10, q => q.kletter || S.hausAn(q.x, q.z) === T.f.hk && Math.hypot(q.x - T.f.x, q.z - T.f.z) < 6), false, 'heiles Fenster: weder klettern noch durch die Wand');
    raum.zombies.liste.delete(z.id);

    raum.fensterKlettern.melden([T.f.id]);
    z = neu(); z.punkt = { ...T.tief };
    let kletterte = false;
    const drin = lauf(z, 20, q => { if (q.kletter?.id === 'K' + T.f.id) kletterte = true; return kletterte && !q.kletter && S.hausAn(q.x, q.z) === T.f.hk; });
    assert.ok(kletterte, 'klettert durchs Fenster'); assert.ok(drin, `danach drinnen (${z.x.toFixed(1)}, ${z.z.toFixed(1)})`);
    S.fensterAlleZu();
    a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
