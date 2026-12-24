// 23.12.2026 Automatische Proberunde: spielt eine Karte rund eine Minute im echten Browser (Laufen, Umsehen, alle Tasten, Schießen, Sprünge zu Kampforten, Fahrzeug, Bot-Modus) und sammelt,
// was dabei schiefgeht: Fehler im Client, Fehler im Server, lange Takte, Bilder über 250 ms, unmögliche Standorte.
// Aufruf: KARTE=geretsried|koenigsdorf|stand [PORT=2930] [SAAT=1] [BILD=<Ordner>] [STUFE=mittel] [WURZEL=<Arbeitskopie>] node tools/proberunde.mjs   Ende mit Code 1, wenn Fehler gefunden wurden
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const E = process.env, WURZEL = E.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), KARTE = E.KARTE || 'geretsried', PORT = +(E.PORT || 2930), stand = KARTE === 'stand', sleep = ms => new Promise(r => setTimeout(r, ms));
let saat = +(E.SAAT || 1); const zufall = () => { saat = saat + 0x6D2B79F5 | 0; let t = Math.imul(saat ^ saat >>> 15, 1 | saat); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, aus = l => l[Math.floor(zufall() * l.length)];
const daten = fs.mkdtempSync(path.join(E.TMPDIR || os.tmpdir(), 'proberunde-')), server = [], lang = [];
fs.writeFileSync(path.join(daten, 'einstellungen.json'), JSON.stringify({ level: stand ? 'geretsried' : KARTE, spielart: { art: 'gefecht' }, schiessstand: { an: stand } }));
for (const art of ['error', 'warn', 'log']) { const alt = console[art]; console[art] = (...a) => { const t = a.map(x => x?.stack ?? String(x)).join(' '); if (/^PROBE/.test(t)) alt(...a); else if (/\[server langsam\]/.test(t)) lang.push(t); else if (art !== 'log' || /fehler/i.test(t)) server.push(t.slice(0, 500)); }; }
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const srv = await starte({ port: PORT, leise: true, vorrat: false, einstellungsDatei: path.join(daten, 'einstellungen.json') }), chrome = await chromeStarten({ port: PORT + 1000, groesse: '1280,720' }), befund = [];
let A, schluss = 0; try {
  A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Probe&figur=bw_m5&sprache=aus&qualitaet=${E.STUFE || 'mittel'}${stand ? '&stand=1' : ''}`);
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d?.netz?.id', 150000)) throw new Error('Spiel nicht bereit: ' + A.fehler.slice(0, 3).join(' | '));
  await A.warteBis(`!document.getElementById('start')?.offsetParent && !document.getElementById('start-form')?.offsetParent`, 40000); await sleep(1000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle, ...(SpielRaum.staende ?? [])].find(q => q.lauf.has(id)), l = r.lauf.get(id); l.suUnsterblich = true;
  await A.ev(`(() => { const B = window.__bilder = []; let t = performance.now(); const f = n => { if (n - t > 250) B.push([Math.round(n - t), window.__wo ?? 'Start']); t = n; requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
  const vk = c => ({ Space: 32, ShiftLeft: 16, ControlLeft: 17, Tab: 9, Escape: 27 }[c] ?? (/^Key/.test(c) ? c.charCodeAt(3) : /^Digit/.test(c) ? c.charCodeAt(5) : /^F\d/.test(c) ? 111 + +c.slice(1) : 0)), taste = (type, code) => A.rufe('Input.dispatchKeyEvent', { type, code, key: code.replace(/^Key|^Digit/, '').toLowerCase(), windowsVirtualKeyCode: vk(code) });
  const druck = async (code, ms = 80) => { await taste('keyDown', code); await sleep(ms); await taste('keyUp', code); }, maus = (type, button = 'left') => A.rufe('Input.dispatchMouseEvent', { type, x: 640, y: 330, button, clickCount: 1 });
  const dreh = () => A.ev(`(() => { const s = __z3d.steuerung; s.yaw += ${(zufall() * 3 - 1.5).toFixed(2)}; s.pitch = ${(zufall() * 0.5 - 0.15).toFixed(2)}; })()`), schuss = async ms => { await maus('mousePressed'); await sleep(ms); await maus('mouseReleased'); };
  const wo = n => A.ev(`window.__wo = ${JSON.stringify(n)}`);
  const lage = async wo => {   // Standort auf dem Server gültig und im Client derselbe?
    const c = await A.ev('(() => { const v = __z3d.netz.vor, k = __z3d.szene.kamera.position; return [v.x, v.z, k.x, k.y, k.z, __z3d.gelaende.terrainAn(v.x, v.z)]; })()');
    if (![l.x, l.z, ...c].every(Number.isFinite)) befund.push(`${wo}: Standort ungültig ${[l.x, l.z, ...c]}`); else if (Math.hypot(l.x - c[0], l.z - c[1]) > 8) befund.push(`${wo}: Client ${Math.hypot(l.x - c[0], l.z - c[1]).toFixed(0)} m neben dem Server`);
  };
  const bild = async n => { if (E.BILD) { fs.mkdirSync(E.BILD, { recursive: true }); await A.shot(path.join(E.BILD, `${KARTE}_${n}.png`)); } }, hin = async (x, z) => { l.x = x; l.z = z; l.ebene = 0; l.queue.length = 0; await sleep(1500); };
  // 1. am Start: laufen, umsehen, jede Taste einmal
  await bild('1_start'); await taste('keyDown', 'KeyW');
  for (const c of ['KeyE', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyR', 'KeyF', 'KeyZ', 'KeyZ', 'KeyV', 'KeyV', 'KeyL', 'KeyL', 'KeyN', 'KeyN', 'KeyY', 'KeyY', 'KeyH', 'KeyG', 'KeyB', 'KeyM', 'KeyM', 'KeyI', 'KeyI', 'KeyP', 'KeyP', 'KeyU', 'KeyU', 'Space', 'ControlLeft', 'KeyX', 'KeyJ', 'KeyC', 'Escape', 'KeyO', 'Escape']) { await wo(c); await druck(c); await dreh(); await sleep(150); }
  await taste('keyUp', 'KeyW'); await A.ev(`document.querySelectorAll('.schliessen,[aria-label="Schließen"]').forEach(k => k.offsetParent && k.click())`); await lage('Tasten'); await bild('2_tasten');
  // 2. Kampforte: Front, eigene Fahrzeuge, zufällige Plätze; überall umsehen, schießen, Granate, Waffe wechseln
  const f = r.gegner?.front, orte = stand ? [[l.x + 6, l.z + 4], [l.x - 8, l.z + 5]] : [f && Number.isFinite(f.x) ? [f.x, f.z] : null, [300, -75], [175, 0], [-350, 220], ...[0, 1].map(() => [zufall() * 600 - 300, zufall() * 600 - 300])].filter(Boolean);
  for (const [i, [x, z]] of orte.entries()) { await wo('Ort ' + i); await hin(x, z); await taste('keyDown', aus(['KeyW', 'KeyA', 'KeyD'])); for (let k = 0; k < 4; k++) { await dreh(); await schuss(350); await druck(aus(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyR', 'KeyZ', 'Space', 'KeyE'])); } for (const c of ['KeyW', 'KeyA', 'KeyD']) await taste('keyUp', c); await lage(`Ort ${i} (${x | 0}, ${z | 0})`); if (i < 2) await bild(`3_ort${i}`); }
  // 3. Fahrzeug: einsteigen, fahren, schießen, aussteigen
  const MIL = new Set(['leopard', 'marder', 'boxer', 'puma', 'unimog', 'pzh', 'bueffel', 'skyranger']), g = !stand && (r.fahr?.liste ?? []).filter(q => q.x < 1e5 && !q.platt && !q.wrack && !(q.fahrer ?? null)).sort((a, b) => (MIL.has(b.art) - MIL.has(a.art)) || Math.hypot(a.x - l.x, a.z - l.z) - Math.hypot(b.x - l.x, b.z - l.z))[0];
  if (g) { await wo('Fahrzeug ' + g.art); await hin(g.x + Math.cos(g.w) * 2.6, g.z - Math.sin(g.w) * 2.6); await druck('KeyE'); await sleep(1200); const drin = l.fz != null; await taste('keyDown', 'KeyW'); for (let k = 0; k < 4; k++) { await dreh(); await schuss(400); await sleep(400); } await taste('keyUp', 'KeyW'); await lage('Fahrzeug ' + g.art); await bild('4_fahrzeug'); if (drin) { await sleep(800); await druck('KeyE'); await sleep(1200); } console.log(`PROBE ${KARTE}: Fahrzeug ${g.art}${drin ? '' : ' (nicht eingestiegen)'}`); }
  // 4. Bot spielt weiter
  if (!stand) { await wo('Bot'); await druck('KeyK'); await sleep(14000); await lage('Bot'); await bild('5_bot'); await druck('KeyK'); await sleep(500); }
  const bilder = await A.ev('window.__bilder'), nurNetz = t => /favicon|404 \(Not Found\)/.test(t), fehler = A.fehler.filter(t => !nurNetz(t)), fehlend = A.fehler.filter(nurNetz);
  const zaehl = L => [...L.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map())].map(([t, n]) => `   ${n}× ${t}`).join('\n');
  console.log(`PROBE ${KARTE}: ${fehler.length} Fehler im Client, ${server.length} im Server, ${befund.length} Standortfehler, ${lang.length} lange Takte, ${bilder.length} Bilder über 250 ms (${[...bilder].sort((a, b) => b[0] - a[0]).slice(0, 4).map(([ms, w]) => `${ms} ms bei ${w}`).join(', ') || 'keins'}), ${fehlend.length} fehlende Dateien`);
  for (const [n, L] of [['Client', fehler], ['Server', server], ['Standort', befund], ['Takte', lang.slice(0, 6)], ['fehlt', fehlend.slice(0, 6)]]) if (L.length) console.log(`PROBE ${n}:\n${zaehl(L)}`);
  schluss = fehler.length || server.length || befund.length ? 1 : 0;
} catch (e) { console.log('PROBE abgebrochen: ' + e.stack); if (A) console.log('PROBE Client: ' + A.fehler.slice(0, 5).join(' | ')); console.log('PROBE Server: ' + server.slice(0, 5).join(' | ')); schluss = 1; }
chrome.beenden(); fs.rmSync(daten, { recursive: true, force: true }); await Promise.race([srv.gracefullyShutdown(false).catch(() => {}), sleep(3000)]); process.exit(schluss);
