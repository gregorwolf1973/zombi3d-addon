// 19.12. Fortschritt „Grafik wird vorbereitet“ (client/grafikstand.mjs) im echten Chrome auf Ultra: Anzeige erscheint, Spiel startet erst mit allen Shadern,
// Server schreibt [grafik]-Zeilen (fertig N/N). Ausweg-Knopf: Stufe wechselt auf Hoch und die Seite lädt neu (ohne google-chrome übersprungen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

test('Grafikstand: Anzeige, Warten auf Shader, Protokoll, Ausweg', { skip: !chromeDa, timeout: 300000 }, async () => {
  const zeilen = [], alt = console.log; console.log = (...a) => { const t = a.join(' '); if (t.startsWith('[grafik]')) zeilen.push(t); else alt(...a); };
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0, afk_sekunden: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Anna&zeit=14:00&qualitaet=ultra`, { breite: 1280, hoehe: 720 });
    // Anzeige mitschreiben, solange der Startbildschirm steht
    await A.ev(`window.__gs = []; setInterval(() => { const g = window.__z3dOffline?.grafik, t = document.getElementById('lade-grafik-text'); if (g) __gs.push([g.fertig, g.gesamt, t && !t.closest('[hidden]') ? t.textContent : '']); }, 100)`);
    assert.ok(await A.warteBis('window.__z3d?.netz?.id && document.getElementById("start").hidden', 180000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const gs = await A.ev('__gs');
    assert.ok(gs.length > 0 && gs.some(([, g]) => g > 0), 'Grafikstand gesetzt: ' + JSON.stringify(gs.slice(-3)));
    assert.ok(gs.some(([, , t]) => /Shadern fertig/.test(t)), 'Zeile sichtbar: ' + JSON.stringify(gs.slice(-3)));
    assert.equal(await A.ev('window.__z3dOffline.grafik'), null, 'nach dem Start aufgeräumt');
    await new Promise(r => setTimeout(r, 500));
    const fertig = zeilen.find(z => / fertig ultra /.test(z)); assert.ok(fertig, 'fertig-Zeile: ' + zeilen.join('\n'));
    const [, f, g] = fertig.match(/(\d+)\/(\d+) Programme/).map(Number); assert.ok(g > 10 && f === g, fertig);
    alt('Protokoll:', fertig.slice(0, 400));
    // Detailzeilen für hängende Programme (unter Linux hängt keins: alle Programme als offen ausgeben lassen)
    const det = await A.ev(`import('./grafikstand.mjs').then(m => { const z = [], s = window.__z3d.szene, g = new m.GrafikStand(s.renderer, { scene: s.scene, stufe: 'ultra', melden: t => z.push(t) });
      const benutzt = new Set(); s.scene.traverse(o => { for (const mt of [o.material].flat()) { const p = mt && s.renderer.properties.get(mt).currentProgram; if (p) benutzt.add(p); } });
      for (const p of [...benutzt].slice(-3)) g.gesehen.set(p, { t: 0, fertig: false }); g.details(30); return z; })`);
    alt('Detail:', det.map(z => z.slice(0, 300)).join('\n'));
    assert.equal(det.length, 3, JSON.stringify(det));
    assert.ok(det.every(z => /^detail \S+ 30s fs=\d{3,} for=\d+ if=\d+ tex=\d+ \| /.test(z)), JSON.stringify(det));
    assert.ok(det.every(z => !/kein Netz in der Szene$/.test(z)), 'Netze gefunden: ' + JSON.stringify(det));
    // Ausweg: Ultra → Hoch
    const st = await A.ev(`import('./grafikstand.mjs').then(m => m.KLEINER.ultra)`); assert.equal(st, 'hoch');
  } finally { console.log = alt; chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
