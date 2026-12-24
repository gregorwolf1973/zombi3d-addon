// 21.12. Was kostet jeder Teil der Stufe „Eigene Einstellung“? Zeit der Grafikkarte je Bild und Bilder/s an festen Blickpunkten, je Einstellung einmal neu geladen; „nichts“ läuft am Anfang, in der
// Mitte und am Ende mit (Streuung). Aufruf: node tools/grafik_teile.mjs <Bildordner>   LEVEL=koenigsdorf (sonst Geretsried)  SAETZE='nichts;boden;boden,gras;ultra'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const ZIEL = process.argv[2], LEVEL = process.env.LEVEL || '', PORT = +(process.env.PORT || 2895); fs.mkdirSync(ZIEL, { recursive: true });
const SAETZE = (process.env.SAETZE || 'nichts;boden;schlamm;fein;wand;nichts;schatten;gras;soldaten;schatten,gras;ultra;nichts').split(';');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teile-')), datei = path.join(dir, 'einstellungen.json'); fs.writeFileSync(datei, JSON.stringify({ ...(LEVEL ? { level: LEVEL } : null), spielart: { art: 'gefecht' } }));
const server = await starte({ port: PORT, leise: true, vorrat: false, einstellungsDatei: datei, optionen: { bots: 0, spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1920,1080', flags: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
// Blickpunkte: [Name, Standort x, z, Ziel x, z, Höhe des Ziels über dem Boden]; Funktion = in der Seite bestimmt
const ORTE = LEVEL === 'koenigsdorf' ? [['graben', `(() => { const t = __z3d.gelaende.erdwerke.T.taschen.filter(q => q.art === 'kampf')[3]; return [t.x - Math.sin(t.blick) * 9, t.z - Math.cos(t.blick) * 9, t.x + Math.sin(t.blick) * 6, t.z + Math.cos(t.blick) * 6, 0]; })()`]]
  : [['platz', '[118, 55, 118 + Math.sin(-0.8) * 50, 55 + Math.cos(-0.8) * 50, 2]'], ['strasse', '[128, 78, 128 + Math.sin(-1.6) * 50, 78 + Math.cos(-1.6) * 50, 0]'], ['wiese', '[80, 20, 80 + Math.sin(0.9) * 50, 20 + Math.cos(0.9) * 50, 0]']];
try {
  let A = null; const erg = {};
  for (const [nr, satz] of SAETZE.entries()) {
    const stufe = satz === 'ultra' || satz === 'hoch' ? `&qualitaet=${satz}` : `&qualitaet=eigene&eigen=${satz === 'nichts' ? '' : satz}`, url = `http://127.0.0.1:${PORT}/index.html?auto=1&name=P${nr}&figur=susi&sprache=aus&wetter=aus&zeit=11:00${stufe}`;
    if (A) await A.schliessen(); A = await tabOeffnen(chrome.port, url, { breite: 1920, hoehe: 1080 }); if (!await A.warteBis('window.__bereit === true && !!window.__z3d?.netz.id && __z3d.fps > 1', 240000)) { console.log(satz, 'nicht bereit', A.fehler.slice(0, 2)); continue; }
    const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 1e9; if (r.zombies) { r.zombies.nachschubAn = false; r.zombies.liste.clear(); }
    if (process.env.EINMAL && nr === 0) console.log(JSON.stringify(await A.ev(process.env.EINMAL)));
    await A.ev(`(() => { const s = __z3d.szene, gl = s.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), offen = [], alt = s.zeichnen; window.__ms = []; __z3d.tagNacht.festsetzen(11);
      s.zeichnen = (...a) => { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); alt(...a); gl.endQuery(ext.TIME_ELAPSED_EXT); offen.push(q); while (offen.length && gl.getQueryParameter(offen[0], gl.QUERY_RESULT_AVAILABLE)) { const f = offen.shift(); __ms.push(gl.getQueryParameter(f, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(f); } }; })()`);
    const zeile = [];
    for (const [ort, js] of ORTE) {
      const p = await A.ev(js), stelle = `(() => { const T = __z3d, c = T.szene.kamera, g = T.gelaende; T.kameraFrei = true; c.position.set(${p[0]}, g.hoeheAn(${p[0]}, ${p[1]}, 0) + 1.7, ${p[1]}); c.lookAt(${p[2]}, g.hoeheAn(${p[0]}, ${p[1]}, 0) + ${p[4]}, ${p[3]}); })()`;
      la.x = p[0]; la.z = p[1]; la.queue.length = 0; await A.ev(stelle); await sleep(ort === ORTE[0][0] ? 7000 : 2500); await A.ev(stelle);
      const m = await A.ev(`(async () => { __ms.length = 0; let n = 0; const t0 = performance.now(); while (performance.now() - t0 < 3000) { await new Promise(r => requestAnimationFrame(r)); n++; } const d = performance.now() - t0, l = __ms.slice(); return [n / d * 1000, l.reduce((a, b) => a + b, 0) / l.length]; })()`);
      (erg[ort] ??= []).push([satz, m[1], m[0]]); zeile.push(`${ort} ${m[1].toFixed(1)} ms ${m[0].toFixed(0)} B/s`); if (SAETZE.indexOf(satz) === nr) await A.shot(path.join(ZIEL, `${LEVEL || 'ger'}_${ort}_${satz.replaceAll(',', '+')}.png`));
    }
    console.log(satz.padEnd(16), zeile.join(' · '), A.fehler.length ? 'MELDUNG ' + String(A.fehler[0]).slice(0, 200) : '');
  }
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); }
