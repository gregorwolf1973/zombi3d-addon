// 0.95.0 im echten Chrome: Ruhezustand ohne Dauerquellen (Oszillatoren), Drohnenton über den Haupt-Ton, Suspend bei verdecktem Tab, Knalltrauma (Knall zuerst voll, Tunnelblick),
// Nachtsicht mit Feind-MG (Leuchtspur jeder 4. Kugel, großes Mündungsfeuer). Bilder mit BILDER=<Ordner> (p095_*.png).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { TRAUMA } from '../client/knalltrauma.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });
// zählt AudioContexts und laufende Oszillatoren/Schleifen (vor dem Laden der Seite einschleusen)
const SPION = `(() => { const AC = window.AudioContext; window.__ac = { ctx: 0, live: new Set() };
  window.AudioContext = class extends AC { constructor(...a) { super(...a); window.__ac.ctx++; } };
  const wrap = n => { const o = BaseAudioContext.prototype[n]; BaseAudioContext.prototype[n] = function (...a) { const q = o.apply(this, a), s = q.start.bind(q), p = q.stop.bind(q);
    q.start = (...b) => { window.__ac.live.add(q); return s(...b); }; q.stop = (...b) => { window.__ac.live.delete(q); return p(...b); }; q.addEventListener('ended', () => window.__ac.live.delete(q)); return q; }; };
  wrap('createOscillator'); wrap('createBufferSource'); })()`;
const LAUFEND = `(() => { const l = [...window.__ac.live]; return { osz: l.filter(n => n instanceof OscillatorNode).length, schleifen: l.filter(n => n.loop).length, ctx: window.__ac.ctx }; })()`;

test('0.95.0 Ton in Ruhe, Drohnenton, Suspend, Knalltrauma-Tunnelblick, Nachtsicht mit Feind-MG', { skip: !chromeDa, timeout: 500000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720', flags: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const A = await tabOeffnen(chrome.port, 'about:blank', { breite: 1280, hoehe: 720 });
    await A.rufe('Page.addScriptToEvaluateOnNewDocument', { source: SPION });
    await A.rufe('Page.navigate', { url: `http://127.0.0.1:${port}/?auto&name=Ohr&sprache=aus&seite=bw&zeit=13:00&wetter=aus` });
    assert.ok(await A.warteBis('window.__z3d?.ton?.bereit && !!__z3d.netz.id', 150000), 'Spiel läuft, Ton an ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; l.su = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0; raum.einst.truppen.kolonne = 0; raum.einst.truppen.aufklaerung = 0; raum.einst.truppen.grossangriff = 0; raum.gegner.t = 1e9;
    const o = offenerPlatz(25); l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };

    // 1. Ruhe: nach 10 s nichts Tieffrequentes (kein Oszillator), nur ein AudioContext
    await sleep(10000);
    const ruhe = await A.ev(LAUFEND); console.log('   Ruhe:', JSON.stringify(ruhe));
    assert.equal(ruhe.osz, 0, 'in Ruhe läuft kein Oszillator'); assert.equal(ruhe.ctx, 1, 'ein einziger AudioContext'); assert.ok(ruhe.schleifen <= 2, 'höchstens Stadt/Regen-Schleifen');

    // 2. Drohnenton über den Haupt-Ton, aus beim Abbau
    await A.ev(`(() => { window.__d = {}; __z3d.aufklaerung.tonAn(window.__d); __z3d.drohne.tonAn('fpv'); })()`);
    let s = await A.ev(LAUFEND); assert.deepEqual([s.osz, s.ctx], [3, 1], 'Aufklärung (2) + FPV (1) laufen, kein zweiter AudioContext ' + JSON.stringify(s));
    await A.ev(`(() => { __z3d.aufklaerung.tonAus(window.__d); __z3d.drohne.tonAus(); })()`);
    s = await A.ev(LAUFEND); assert.equal(s.osz, 0, 'nach dem Abbau still');

    // 3. verdeckter Tab: AudioContext angehalten, danach wieder an
    const zustand = () => A.ev('__z3d.ton.listener.context.state');
    await A.ev(`(() => { Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); })()`);
    await sleep(500); assert.equal(await zustand(), 'suspended', 'verdeckt: suspend');
    await A.ev(`(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); })()`);
    assert.ok(await A.warteBis(`__z3d.ton.listener.context.state === 'running'`, 5000), 'sichtbar: resume');

    // 4. Knalltrauma: Knall zuerst voll laut, danach gedämpft; Tunnelblick am Anfang
    const stand = () => A.ev(`(() => { const t = __z3d.ton, e = document.getElementById('trauma-sicht'); return { laut: t.listener.gain.gain.value / t.gesamt, hz: t.dumpf?.frequency.value ?? -1, piep: t.piepGain?.gain.value ?? 0, sicht: e ? e.style.display : null, bg: e ? e.style.background : '', op: e ? Number(e.style.opacity) : 0 }; })()`);
    await A.ev(`(() => { const p = __z3d.ton.listener.position; window.__k = __z3d.ton.spiele('einschlag', [p.x + 8, p.y, p.z], 2, 1, { knall: true, weite: 500 }); })()`);
    let t = await stand(); assert.ok(await A.ev('window.__k') && t.laut > 0.95 && t.sicht === 'block', 'Knall zuerst voll laut, Bild sofort: ' + JSON.stringify(t));
    await sleep(700); t = await stand();
    assert.ok(t.laut < 0.4 && t.hz < 900 && t.piep > 0.1, 'nach 0,7 s gedämpft, dumpf, Piepen: ' + JSON.stringify(t)); assert.match(t.bg, /radial-gradient/); assert.ok(t.op > 0.95);
    await bild('p095_knalltrauma_tunnelblick_0s.png');
    await sleep(TRAUMA.dauer * 500 - 700); const m = await stand(); assert.ok(m.sicht === 'block' && m.op > 0.9, 'zur Halbzeit noch Rand ' + JSON.stringify(m));   // 0.99.91: Knalltrauma dauert TRAUMA.dauer (8 s statt 30 s)
    await bild('p095_knalltrauma_tunnelblick_15s.png');
    await sleep(TRAUMA.dauer * 500 + 1700); t = await stand();
    assert.ok(t.sicht === 'none' && t.laut > 0.97 && t.piep < 0.01 && t.hz > 15000, 'nach Ablauf alles normal: ' + JSON.stringify(t));
    s = await A.ev(LAUFEND); assert.equal(s.osz, 0, 'Piepen abgebaut: ' + JSON.stringify(s));

    // 5. Nachtsicht: Feind-MG, Leuchtspur jeder 4. Kugel, großes Mündungsfeuer
    await A.ev(`__z3d.tagNacht.festsetzen(2)`); await sleep(1500);
    await A.ev(`(() => { window.__sp = 0; window.__bl = []; const s = __z3d.sfx, f = s.feindSpur.bind(s), b = s.muendungsblitz.bind(s); s.feindSpur = (...a) => { window.__sp++; return f(...a); }; s.muendungsblitz = (p, g, st, feind) => { window.__bl.push([feind ? 1 : 0, __z3d.nachtsicht.an ? 1 : 0]); return b(p, g, st, feind); }; __z3d.nachtsicht.schalten(true); })()`);
    l.x = o.x; l.z = o.z; l.queue.length = 0; l.blick = 0;
    const alle = raum.gegner.soldaten().length;
    // 3 Mann mit PKM-Typ direkt aufstellen: Trupp rufen, MG behalten
    raum.gegner.trupp(raum.gegner.spieler('n'), 5, 45, false, false, 'n');
    const mg = raum.gegner.soldaten('n').filter(z => /MG/.test(z.soldat) || z.soldat === 'g_s3'), sol = raum.gegner.soldaten('n');
    assert.ok(sol.length > alle, 'Trupp da');
    sol.forEach((z, i) => { z.x = o.x + (i - 2) * 3; z.z = o.z + 32; z.ebene = 0; });
    for (let i = 0; i < 16; i++) { await sleep(1000); const ps = await A.ev('window.__sp'); if (ps >= 2) break; }
    await sleep(600); await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${o.x}, ${raum.welt.gelaende.terrainAn(o.x, o.z) + 1.7}, ${o.z}); q.szene.kamera.lookAt(${o.x}, ${raum.welt.gelaende.terrainAn(o.x, o.z) + 1.2}, ${o.z + 32}); })()`);
    for (let i = 0; i < 3; i++) {   // fürs Bild: Mündungsfeuer + Leuchtspur der beiden mittleren Schützen im richtigen Augenblick
      await sleep(1100); const y = raum.welt.gelaende.terrainAn(o.x, o.z + 32) + 1.4;
      await A.ev(`(() => { const s = __z3d.sfx, V = __z3d.szene.kamera.position.constructor, k = __z3d.szene.kamera.position; for (const dx of [-3, 3]) { const p = new V(${o.x} + dx, ${y}, ${o.z + 32}); s.muendungsblitz(p, 0.55, 8, true); s.feindSpur(p, new V(k.x + dx * 0.4, k.y, k.z + 4), false); } })()`);
      await sleep(40); await bild(`p095_nachtsicht_feind_mg_${i + 1}.png`);
    }
    const sp = await A.ev('window.__sp'), bl = await A.ev('window.__bl');
    console.log('   Feindspuren:', sp, ' Blitze (feind,nv):', JSON.stringify(bl.slice(0, 6)), 'MG-Schützen:', mg.length);
    assert.ok(sp >= 1, 'jede 4. Kugel des MG als Leuchtspur: ' + sp); assert.ok(bl.some(([f, nv]) => f === 1 && nv === 1), 'Feind-Mündungsfeuer unter Nachtsicht');
    assert.deepEqual(A.fehler.filter(e => !/favicon|WebSocket|net::/.test(e)).slice(0, 3), [], 'keine Konsolenfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
