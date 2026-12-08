// Verwaltungsregler „Nachtdunkelheit“: wirkt live beim Spieler – Licht, Nebel, Blutflecken; Taschenlampe und Laternen bleiben davon unberührt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

test('Browser: Regler in der Verwaltung macht die Nacht sofort heller bzw. dunkler', { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, verwaltungLokal: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 0, zeit_anhalten: true } });
  const chrome = await chromeStarten({ port: await freierPort() });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Eule&touch=0&sprache=aus`, { breite: 900, hoehe: 600 });
    const stand = () => A.ev(`(() => { const T = __z3d, s = T.szene; return { st: s.nachtStaerke, hemi: s.hemi.intensity, mond: s.sonne.intensity, nebel: s.scene.fog.far / s.stufe.sicht, blut: T.blut.mesh.material.uniforms.hell.value }; })()`);
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d?.netz.id && __z3d.szene.dunkel === 1 && __z3d.blut.mesh.material.uniforms.hell.value < 0.3', 120000), 'im Spiel bei Nacht ' + JSON.stringify(A.fehler.slice(0, 3)));
    const neu = await stand();
    assert.ok(neu.st === 1 && neu.mond < 0.21 && neu.hemi <= 0.25 + 1e-9 && Math.abs(neu.nebel - 0.4) < 0.01, JSON.stringify(neu));
    const V = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`, { breite: 1100, hoehe: 800 });
    assert.ok(await V.warteBis(`document.getElementById('g-zeit-nachtDunkel')?.type === 'range' && document.getElementById('g-zeit-nachtDunkel').value === '100'`, 30000), 'Schieber da ' + JSON.stringify(V.fehler));
    assert.equal(await V.ev(`(() => { const e = document.getElementById('g-zeit-nachtDunkel'); e.value = 0; e.dispatchEvent(new Event('input')); const t = e.nextElementSibling.textContent; e.dispatchEvent(new Event('change')); return t; })()`), '0 %');
    assert.ok(await bis(() => s.einstellungen.werte.zeit.nachtDunkel === 0), 'gespeichert');
    await A.rufe('Page.bringToFront');
    assert.ok(await A.warteBis('__z3d.szene.nachtStaerke === 0 && __z3d.blut.mesh.material.uniforms.hell.value === 1', 20000), 'live beim Spieler');
    const alt = await stand();
    assert.ok(Math.abs(alt.mond / neu.mond - 0.75 / 0.2) < 0.01 && Math.abs(alt.hemi / neu.hemi - 0.55 / 0.25) < 0.01 && Math.abs(alt.nebel - 0.55) < 0.01, JSON.stringify([neu, alt]));   // im Haus beide gedämpft: Verhältnisse
    assert.deepEqual([...A.fehler, ...V.fehler], []);
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});
