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
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d?.netz.id && __z3d.szene.dunkel === 1 && __z3d.blut.mesh.material.uniforms.hell.value < 0.6', 120000), 'im Spiel bei Nacht ' + JSON.stringify(A.fehler.slice(0, 3)));
    const neu = await stand();
    // 18.12. (0.99.290) nicht jede Nacht ist ganz finster (gemeinsam/tageszeit.mjs nachtTiefe 0,62–1)
    assert.ok(neu.st > 0.6 && neu.st <= 1 && neu.mond < 0.35 && neu.hemi < 0.36 && neu.nebel > 0.39 && neu.nebel < 0.47, JSON.stringify(neu));
    const V = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`, { breite: 1100, hoehe: 800 });
    assert.ok(await V.warteBis(`document.getElementById('g-zeit-nachtDunkel')?.type === 'range' && document.getElementById('g-zeit-nachtDunkel').value === '100'`, 30000), 'Schieber da ' + JSON.stringify(V.fehler));
    assert.equal(await V.ev(`(() => { const e = document.getElementById('g-zeit-nachtDunkel'); e.value = 0; e.dispatchEvent(new Event('input')); const t = e.nextElementSibling.textContent; e.dispatchEvent(new Event('change')); return t; })()`), '0 %');
    assert.ok(await bis(() => s.einstellungen.werte.zeit.nachtDunkel === 0), 'gespeichert');
    await A.rufe('Page.bringToFront');
    // 0.99.26x: Wolken machen die Nacht auch bei 0 % etwas dunkler (gemeinsam/tageszeit.mjs wolkenNacht, höchstens 0,45)
    assert.ok(await A.warteBis(`__z3d.szene.nachtStaerke <= Math.min(0.46, ${neu.st} - 0.4) && __z3d.blut.mesh.material.uniforms.hell.value > 0.6`, 20000), 'live beim Spieler ' + JSON.stringify(await stand()));
    const alt = await stand();
    assert.ok(alt.mond > neu.mond && alt.hemi > neu.hemi * 1.2 && alt.nebel > neu.nebel, JSON.stringify([neu, alt]));   // im Haus beide gedämpft: Verhältnisse
    assert.deepEqual([...A.fehler, ...V.fehler], []);
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});
