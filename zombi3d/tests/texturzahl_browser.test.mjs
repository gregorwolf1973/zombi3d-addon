// 26.12. Gregor: „[Ein Mitspieler] hatte am Tag keinen Boden, nur nachts“. Windows (Direct3D) erlaubt je Bildpunkt-Shader genau 16 Texturen, auf Linux sind es mehr – dort fällt es nicht auf, wenn ein Shader
// zu viele braucht, unter Windows bleibt die Fläche unsichtbar. Der Test zählt in jedem übersetzten Shader die benutzten Texturen (ohne google-chrome übersprungen).
// Vorgabe: die drei schwersten Fälle; GEBIETE=geretsried:hoch,wetrowsk:ultra:22:00 prüft andere (Gebiet:Stufe:Uhrzeit).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const GRENZE = 16, FAELLE = (process.env.GEBIETE ?? 'geretsried:ultra,geretsried:hoch,kertsch:ultra').split(',').map(s => { const [gebiet, stufe, h, m] = s.split(':'); return { gebiet, stufe, zeit: h ? `${h}:${m ?? '00'}` : '13:00' }; });
// je Programm die Texturen des Bildpunkt-Shaders (WebGL meldet nur benutzte; Texturen allein im Eckpunkt-Shader zählen getrennt)
const ZAEHLEN = `(() => { const R = __z3d.szene.renderer, gl = R.getContext(), T = new Set([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_2D]), aus = [];
  for (const p of R.info.programs) { const fs = gl.getAttachedShaders(p.program).find(s => gl.getShaderParameter(s, gl.SHADER_TYPE) === gl.FRAGMENT_SHADER), q = fs ? gl.getShaderSource(fs) : ''; const l = []; let n = 0;
    for (let i = 0, k = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS); i < k; i++) { const u = gl.getActiveUniform(p.program, i), name = u.name.replace('[0]', ''); if (!T.has(u.type) || !new RegExp('\\\\b' + name.split('.').pop() + '\\\\b').test(q)) continue; n += u.size; l.push(name + (u.size > 1 ? '×' + u.size : '')); }
    aus.push({ n, name: p.name, boden: q.includes('bSchichten'), l: l.join(' ') }); }
  return JSON.stringify(aus.sort((a, b) => b.n - a.n)); })()`;

for (const { gebiet, stufe, zeit } of FAELLE) test(`Shader mit höchstens ${GRENZE} Texturen: ${gebiet}, ${stufe}, ${zeit}`, { skip: !chromeDa, timeout: 300000 }, async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'texturzahl-')), datei = path.join(d, 'einstellungen.json');
  fs.writeFileSync(datei, JSON.stringify({ level: gebiet, spielart: { art: 'gefecht' }, schiessstand: { an: false }, anfangsmusik: { an: false }, bots: { afk: 0, vertretung: 0 } }));
  const port = await freierPort(), server = await starte({ port, leise: true, vorrat: false, einstellungsDatei: datei }), chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&wetter=aus&zeit=${zeit}&qualitaet=${stufe}`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.szene && !!__z3d.netz?.id && __z3d.szene.renderer.info.render.frame > 60', 200000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    await new Promise(r => setTimeout(r, 6000));
    const p = JSON.parse(await A.ev(ZAEHLEN)), boden = p.filter(q => q.boden);
    assert.ok(p.length > 50, `nur ${p.length} Shader`); assert.ok(boden.length > 0, 'gezeichneter Boden fehlt');
    console.log(`${gebiet} ${stufe} ${zeit}: ${p.length} Shader, höchstens ${p[0].n} Texturen, Boden ${boden[0].n}`);
    const zuViel = p.filter(q => q.n > GRENZE); assert.deepEqual(zuViel, [], 'zu viele Texturen (unter Windows unsichtbar)');
    assert.deepEqual(A.fehler.filter(f => /shader|program/i.test(String(f?.text ?? f))), [], 'Shaderfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(d, { recursive: true, force: true }); }
});
