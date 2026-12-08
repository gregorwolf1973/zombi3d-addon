// Sichtprüfung der Ränder (0.39.0): startet den Server (Zombies aus), öffnet das Spiel in Headless-Chrome und fotografiert mit freier Kamera
//   sperre_nord_tag/nacht, sperre_sued_tag/nacht, b11, hang (Blick auf die Isar), alpen (Blick nach Süden), karte (Übersichtskarte M), sowie – mit AUSWAHL – weitere.
// Aufruf:  node tools/pruefen_raender.mjs [Ordner zombi3d] [Bildordner]    Umgebung: PORT, CDP, STUFE, AUSWAHL=sperre_nord,hang  (Voreinstellung: alles)
// Mit Speicherdeckel laufen lassen (systemd-run --user --scope -p MemoryMax=4G -p MemorySwapMax=0 …); beendet nur den eigenen Chrome und Server.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(process.argv[2] ?? path.join(hier, '..', 'zombi3d')), BILDER = path.resolve(process.argv[3] ?? path.join(hier, '..', 'bilder_raender'));
const PORT = Number(process.env.PORT) || 2671, CDP = Number(process.env.CDP) || 9671, STUFE = process.env.STUFE || 'mittel', AUSWAHL = process.env.AUSWAHL?.split(',');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const modul = p => import(pathToFileURL(path.join(APP, p)).href);
fs.mkdirSync(BILDER, { recursive: true });
const g = JSON.parse(fs.readFileSync(path.join(APP, 'client', 'welt', 'grenze.json'), 'utf8'));
const { starte } = await modul('server/index.mjs'), { SpielRaum } = await modul('server/raum.mjs');
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP, flags: ['--disable-gpu-vsync'] });
const nach = (liste, f) => liste.reduce((a, b) => (f(b) < f(a) ? b : a));
const sperrStr = g.sperren.filter(s => s.art === 'strasse');
const nord = nach(sperrStr.filter(s => s.z < -700), s => -s.b * 100 + Math.abs(s.x + 60)), sued = nach(sperrStr.filter(s => s.z > 560), s => -s.b * 100 + Math.abs(s.x - 40));
const aufnahmen = [];
// Blick auf eine Sperre: Kamera 15 m innen, 3,2 m hoch, schaut auf die Mitte; v = nach innen
const sperre = (name, s, zeit) => { const t = Math.sin(s.w), u = Math.cos(s.w), vx = -u, vz = t, innen = Math.hypot(vx, vz) ? [vx, vz] : [0, 1], kx = s.x + innen[0] * 15, kz = s.z + innen[1] * 15; aufnahmen.push({ name, zeit, kamera: [kx, 3.4, kz], ziel: [s.x, 1.2, s.z], steht: [kx, kz] }); };
// Orientierung: n = Tangente (sin w, cos w); nach außen = (cos w, −sin w) im Uhrzeigersinn – die Richtung zum Inneren prüft die Kollision (Grenze.zu) unten
for (const [n, s] of [['nord', nord], ['sued', sued]]) for (const zeit of ['12:00', '23:30']) sperre(`sperre_${n}_${zeit === '12:00' ? 'tag' : 'nacht'}`, s, zeit);
// Kante mit Mitte und Außenrichtung: Kamera d m innen (Höhe hk über Boden), Blick nach außen (n) mit Neigung
const kantenBlick = (name, e, d, hk, ziel, zeit = '12:00', dy = 0) => {
  const a = g.ring[e], b = g.ring[(e + 1) % g.ring.length], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, nx = tz, nz = -tx;
  aufnahmen.push({ name, zeit, kamera: [mx - nx * d, hk, mz - nz * d], ziel: [mx + nx * ziel, dy, mz + nz * ziel], steht: [mx - nx * d, mz - nz * d] });
};
const lang = (art, f) => g.kante.map((k, i) => [k, i]).filter(([k, i]) => k === art && Math.hypot(g.ring[(i + 1) % g.ring.length][0] - g.ring[i][0], g.ring[(i + 1) % g.ring.length][1] - g.ring[i][1]) > 14 && f(g.ring[i])).map(([, i]) => i)[0];
{ const e = lang('laerm', p => p[1] > -80 && p[1] < 300); if (e !== undefined) kantenBlick('b11', e, 5.5, 2.4, 40, '12:00', 3); }
{ const e = lang('gelaender', p => p[1] > -480 && p[1] < -330); if (e !== undefined) { kantenBlick('hang', e, 3.2, 2.2, 120, '12:00', -14); kantenBlick('hang_hoch', e, 9, 9, 160, '12:00', -20); } }
{ const e = lang('hecke', p => p[1] > 400) ?? lang('zaun', p => p[1] > 400); if (e !== undefined) kantenBlick('rand_sued', e, 4.5, 2.2, 40, '12:00', 2); }
// Alpen: an der Südsperre (freie Straße), Blick nach außen/Süden, leicht nach oben
{ const t = Math.sin(sued.w), u = Math.cos(sued.w), ox = u, oz = -t, kx = sued.x - ox * 22, kz = sued.z - oz * 22;
  aufnahmen.push({ name: 'alpen', zeit: '12:00', kamera: [kx, 3.2, kz], ziel: [kx + ox * 3000, 130, kz + oz * 3000], steht: [kx, kz] });
  aufnahmen.push({ name: 'alpen_hoch', zeit: '12:00', kamera: [kx, 38, kz], ziel: [kx + ox * 3000, 120, kz + oz * 3000], steht: [kx, kz] });
  aufnahmen.push({ name: 'alpen_abend', zeit: '19:20', kamera: [kx, 3.2, kz], ziel: [kx + ox * 3000, 130, kz + oz * 3000], steht: [kx, kz] });
  aufnahmen.push({ name: 'alpen_nacht', zeit: '23:30', kamera: [kx, 3.2, kz], ziel: [kx + ox * 3000, 130, kz + oz * 3000], steht: [kx, kz] }); }
try {
  const A = await tabOeffnen(chrome.port, 'about:blank');
  await A.rufe('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?auto=1&name=Sicht&qualitaet=${STUFE}&zeit=12:00` });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && __z3d.fps > 0', 600000)) throw new Error('lädt nicht: ' + A.fehler.slice(0, 5).join('\n'));
  const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')); r.zombies.nachschubAn = false; r.zombies.liste.clear();
  const halten = (x, z) => { la.x = x; la.z = z; la.schutzT = 999; la.lp = 100; };
  const ergebnis = [];
  for (const a of aufnahmen) {
    if (AUSWAHL && !AUSWAHL.some(w => a.name.startsWith(w))) continue;
    await A.ev(`__z3d.tagNacht.festsetzen(${Number(a.zeit.split(':')[0]) + Number(a.zeit.split(':')[1]) / 60})`);
    halten(a.steht[0], a.steht[1]); await A.ev(`__z3d.kameraFrei = true`);
    const kam = `(() => { const k = __z3d.szene.kamera, gy = __z3d.gelaende.hoeheAn(${a.kamera[0]}, ${a.kamera[2]}); k.position.set(${a.kamera[0]}, gy + ${a.kamera[1]}, ${a.kamera[2]}); k.lookAt(${a.ziel[0]}, gy + ${a.ziel[1]}, ${a.ziel[2]}); })()`;
    for (let i = 0; i < 40; i++) { await A.ev(kam); await sleep(150); halten(a.steht[0], a.steht[1]); if (i > 6 && !await A.ev('!!__z3d.kachelWelt.fehlt()')) break; }
    for (let i = 0; i < 12; i++) { await A.ev(kam); await sleep(350); }
    await A.shot(path.join(BILDER, a.name + '.png')); ergebnis.push(a.name);
    if (a.name === 'sperre_nord_tag') { const z = await A.ev(`({ aufrufe: __z3d.szene.renderer.info.render.calls, dreiecke: __z3d.szene.renderer.info.render.triangles, raender: __z3d.raender?.zaehler, kacheln: __z3d.kachelWelt.stand() })`); console.error(JSON.stringify(z)); }
  }
  if (!AUSWAHL || AUSWAHL.includes('karte')) {
    await A.ev(`__z3d.kameraFrei = false`); halten(0, 0); await sleep(1500);
    await A.ev(`(() => { const m = __z3d.minikarte; m.umschalten(true); m.uebersicht?.(true); })()`); await sleep(2500); await A.shot(path.join(BILDER, 'karte_uebersicht.png')); ergebnis.push('karte_uebersicht');
    await A.ev(`__z3d.minikarte.uebersicht?.(false)`); await sleep(1200); await A.ev(`__z3d.minikarte.umschalten(false)`);
  }
  console.log(JSON.stringify({ bilder: ergebnis, fehler: A.fehler.slice(0, 8), logs: A.logs.filter(l => /raender|kulisse|alpen/i.test(l)).slice(0, 5) }));
  await A.schliessen();
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
process.exit(0);
