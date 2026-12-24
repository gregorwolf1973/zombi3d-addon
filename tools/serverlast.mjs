// 23.12.2026 Rechenzeit je Servertakt in einem großen Gefecht, ohne Browser: ein Spieler, Bots, SOLDATEN je Seite an der Front. Auf HA (Raspberry-Klasse) dauert dasselbe rund fünfmal so lange.
// Aufruf: [SOLDATEN=90] [SEK=40] node [--cpu-prof --cpu-prof-dir=<Ordner>] tools/serverlast.mjs [x z]   WURZEL=<Arbeitskopie> misst einen anderen Stand
import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), lade = p => import(pathToFileURL(path.join(WURZEL, 'zombi3d', p)).href), req = createRequire(path.join(WURZEL, 'zombi3d/server/index.mjs'));
const { Client } = await import(pathToFileURL(req.resolve('@colyseus/sdk')).href), { starte } = await lade('server/index.mjs'), { SpielRaum } = await lade('server/raum.mjs');
const N = +(process.env.SOLDATEN || 90), SEK = +(process.env.SEK || 40), [px, pz] = process.argv.slice(2).map(Number), PORT = +(process.env.PORT || 2990);
let saat = 7; Math.random = () => { saat |= 0; saat = saat + 0x6D2B79F5 | 0; let t = Math.imul(saat ^ saat >>> 15, 1 | saat); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };   // jeder Lauf gleich
const s = await starte({ port: PORT, leise: true, vorrat: false, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, afk_sekunden: 0, bots: 6 } });
const c = new Client(`http://127.0.0.1:${PORT}`), a = await c.create('zombi3d', { name: 'Last' }); a.onMessage('*', () => {}); while (!a.state?.spieler?.has(a.sessionId)) await new Promise(r => setTimeout(r, 20));
const raum = [...SpielRaum.alle].find(q => q.lauf.has(a.sessionId)), l = raum.lauf.get(a.sessionId), G = raum.gegner; raum.takten = () => {};
const x = Number.isFinite(px) ? px : 300, z = Number.isFinite(pz) ? pz : -75; const halten = () => { l.x = x; l.z = z; l.ebene = 0; l.queue.length = 0; l.lp = 100; l.unten = false; l.suUnsterblich = true; };
halten(); const auffuellen = () => { for (const seite of ['n', 'bw']) for (let i = 0; i < 40 && G.soldaten(seite).length < N; i++) G.trupp(G.spieler(seite), 6, 40 + (i % 8) * 25, false, true, seite); };
auffuellen(); const spitzen = [], zeiten = [], teile = new Map(), messen = raum.messer, marke = n => { const t = performance.now(); teile.set(n, (teile.get(n) ?? 0) + t - marke.t); marke.t = t; }; raum.messer = { marke, start() {}, bericht: () => '' };
for (let i = 0; i < SEK * 20; i++) { halten(); if (i % 100 === 99) auffuellen(); const h0 = process.hrtime.bigint(), t0 = marke.t = performance.now(); raum.schritt(0.05); const ms = performance.now() - t0; zeiten.push(ms); if (process.env.SPITZEN) spitzen.push([Number(h0 / 1000n), ms]); if (i % 40 === 0) await new Promise(r => setImmediate(r)); }
if (process.env.SPITZEN) (await import('node:fs')).writeFileSync(process.env.SPITZEN, JSON.stringify(spitzen));   // Beginn (µs, wie im Profil) und Dauer je Takt
const q = [...zeiten].sort((p, r) => p - r), p = f => q[Math.floor(q.length * f)].toFixed(1);
console.log(`${raum.zombies.liste.size} Soldaten am Ende · Takt Mittel ${(q.reduce((m, v) => m + v, 0) / q.length).toFixed(1)} ms, Median ${p(0.5)}, 90 % ${p(0.9)}, 99 % ${p(0.99)}, längster ${q.at(-1).toFixed(0)}`);
console.log([...teile].sort((m, n) => n[1] - m[1]).slice(0, 6).map(([n, t]) => `${n} ${(t / zeiten.length).toFixed(1)}`).join(' · ')); process.exit(0);
