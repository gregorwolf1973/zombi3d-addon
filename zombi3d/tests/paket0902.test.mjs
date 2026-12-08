// 0.90.2 Lage (wer ist online, Truppstärke) und Regler für die Regenlautstärke – Server und echter Chrome (ohne google-chrome übersprungen)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { lageBauen } from '../server/lage.mjs';
import { fensterHtml, kurz } from '../client/lageklient.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Lagefenster: Text je Seite, ohne Krieg nur die Spielerliste', () => {
  const m = { krieg: true, sp: [['Anna', 0, 'bw', 0], ['Bot <b> 🤖', 1, 'bw', 2], ['Iwan', 0, 'n', 1]], s: { bw: { m: [4, 1, 0, 0], fz: { Leopard: 2 } }, n: { m: [6, 2, 1, 1], fz: { 'T-72': 1, BTR: 2 } } }, ga: { stellen: 2, jetzt: 9, start: 14, gegen: true } };
  assert.equal(kurz(m, 'bw'), '2 Spieler · 5 Mann · 2 Fz');
  assert.equal(kurz(m, 'n'), '1 Spieler · 10 Mann · 3 Fz');
  const h = fensterHtml(m, 'Anna');
  for (const t of ['Bundeswehr', 'Seite N', '<li class="ich">👤 Anna', '🤖 Bot &lt;b&gt; – im Fahrzeug', '<b>5 Mann</b>: 4 Schützen', 'Iwan – am Boden', '6 Schützen, 2 MG, 1 Panzerabwehr, 1 Scharfschützen', '2 × BTR', 'noch 9 von 14', 'Gegenstoß läuft']) assert.ok(h.includes(t), t);
  assert.ok(fensterHtml({ krieg: false, sp: [['Anna', 0, 'bw', 0]] }).startsWith('<h3>Online (1)</h3>'));
});

test('Browser: Lagezeile im Krieg, Fenster mit U, Regenregler im Menü', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, bots: 1 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Anna&touch=0&sprache=aus&zeit=14:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d?.netz?.id', 150000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; raum.gegner.t = 1e9; const o = offenerPlatz(22); l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0;
    // ein Trupp N: die Zahl der Mann steigt
    const vor = lageBauen(raum).s.n.m.reduce((x, y) => x + y, 0);
    raum.gegner.trupp(raum.gegner.spieler('n'), 4, 0, false, false, 'n', { x: o.x + 120, z: o.z });
    const nach = lageBauen(raum); assert.ok(nach.s.n.m.reduce((x, y) => x + y, 0) >= vor + 4, 'Trupp gezählt ' + JSON.stringify(nach.s.n));
    assert.ok(nach.sp.some(p => p[0] === 'Anna' && p[1] === 0 && p[2] === 'bw') && nach.sp.some(p => p[1] === 1), 'Anna und ein Bot ' + JSON.stringify(nach.sp));
    assert.ok(await A.warteBis(`(() => { const z = document.getElementById('lage-zeile'); return z && !z.hidden && /^BW: 2 Spieler · \\d+ Mann · \\d+ Fz │ N: 0 Spieler · ([4-9]|\\d\\d+) Mann/.test(z.textContent); })()`, 15000),
      'Zeile ' + await A.ev("document.getElementById('lage-zeile')?.textContent"));
    await A.ev("dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', key: 'u' }))");
    const f = await A.ev("(() => { const f = document.getElementById('lage'); return { offen: !f.hidden, text: f.textContent, ich: f.querySelector('li.ich')?.textContent }; })()");
    assert.ok(f.offen && f.text.includes('Bundeswehr') && f.text.includes('Seite N') && /\d+ Schützen/.test(f.text) && f.ich?.includes('Anna'), JSON.stringify(f));
    if (BILDER) await A.shot(path.join(BILDER, 'lage.png'));
    await A.ev("dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU', key: 'u' }))");
    assert.equal(await A.ev("document.getElementById('lage').hidden"), true, 'U schließt');
    // Regenregler: Wert landet in den Einstellungen und regelt das Rauschen
    const r = await A.ev(`(() => { const el = document.getElementById('menu-laut-regen'); el.value = '0.25'; el.dispatchEvent(new Event('input')); return { da: !!el, w: __z3d.wirkungen.lautRegen() }; })()`);
    assert.deepEqual(r, { da: true, w: 0.25 });
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
