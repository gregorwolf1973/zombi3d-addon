// Messen, wie gut Server und Client mit einer Welt zurechtkommen (0.36.0, Kacheln): Serverstart, Speicher, Tickzeit bzw. Ladezeit, Speicher, Bildzeit im Stand und in
// schneller Fahrt quer über die Karte, wahlweise mit gebremstem Prozessor.
// Aufruf:  node --expose-gc tools/messen_welt.mjs server|client [Ordner zombi3d]
//   Ordner = App-Verzeichnis (Vorgabe ../zombi3d). Andere Welt messen: Kopie des Ordners anlegen, deren client/welt auf die Weltdaten zeigt.
//   Umgebung: DROSSEL=4 (Client zusätzlich mit 4-fach gebremstem Prozessor), STUFE=mittel, BILDER=<Ordner> (Bildschirmfotos), FAHRT_S=40, PORT, CDP
// Immer mit Speicherdeckel laufen lassen (systemd-run … -p MemoryMax=4G -p MemorySwapMax=0).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const art = process.argv[2] ?? 'server', APP = path.resolve(process.argv[3] ?? path.join(hier, '..', 'zombi3d'));
const modul = p => import(pathToFileURL(path.join(APP, p)).href);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = Number(process.env.PORT) || 2641, CDP = Number(process.env.CDP) || 9641, STUFE = process.env.STUFE || 'mittel', FAHRT_S = Number(process.env.FAHRT_S) || 40;
const MB = b => +(b / 1048576).toFixed(1);
const verteilung = l => { const d = [...l].sort((a, b) => a - b), q = p => +(d[Math.min(d.length - 1, Math.floor(d.length * p))] ?? 0).toFixed(2); return { n: d.length, median: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), mittel: +(d.reduce((a, b) => a + b, 0) / (d.length || 1)).toFixed(2) }; };
const speicher = () => { globalThis.gc?.(); globalThis.gc?.(); const m = process.memoryUsage(); return { rss: MB(m.rss), heap: MB(m.heapUsed), puffer: MB(m.arrayBuffers) }; };
// Fahrstrecke: Rundkurs quer über die Karte (Anteile der halben Kartenbreite)
const RUNDE = [[-0.7, -0.7], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]];
// ROUTE=rand (mit GRENZE=<grenze.json>): die Fahrt führt 9 m innerhalb der Grenze am Rand entlang, ab der Südostecke nach Westen (Sperren, Zäune, Kulisse im Bild); gilt für alte und neue App-Stände gleich
let randWeg = null;
if (process.env.ROUTE === 'rand') {
  const g = JSON.parse((await import('node:fs')).readFileSync(process.env.GRENZE, 'utf8')), n = g.ring.length;
  const innen = g.ring.map((p, i) => { const a = g.ring[(i + n - 1) % n], b = g.ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * 9, p[1] + (b[0] - a[0]) / l * 9]; });
  let s0 = 0; g.ring.forEach((p, i) => { if (p[0] + p[1] > g.ring[s0][0] + g.ring[s0][1]) s0 = i; });
  randWeg = Array.from({ length: n + 1 }, (_, i) => innen[(s0 + i) % n]);
}
function ort(R, s) {
  if (randWeg) { let rest = s; for (let i = 0; i + 1 < randWeg.length; i++) { const [ax, az] = randWeg[i], [bx, bz] = randWeg[i + 1], l = Math.hypot(bx - ax, bz - az); if (rest <= l) return { x: ax + (bx - ax) * rest / l, z: az + (bz - az) * rest / l, w: Math.atan2(bx - ax, bz - az) }; rest -= l; } const e = randWeg.at(-1); return { x: e[0], z: e[1], w: 0 }; }
  return ortRunde(R, s);
}
function ortRunde(R, s) {   // Ort nach s Metern auf der Runde (R = Rahmen der Karte, gemeinsam/karte.mjs: die Runde liegt um die Mitte der Karte, nicht um den Ursprung)
  const halb = R.halb, p = RUNDE.map(([x, z]) => [R.cx + x * halb, R.cz + z * halb]); let rest = s;
  for (;;) for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], l = Math.hypot(bx - ax, bz - az); if (rest <= l) return { x: ax + (bx - ax) * rest / l, z: az + (bz - az) * rest / l, w: Math.atan2(bx - ax, bz - az) }; rest -= l; }
}
// Rahmen der Karte (ältere App-Stände ohne gemeinsam/karte.mjs: symmetrisch um den Ursprung)
const rahmenVon = async meta => { try { return (await modul('gemeinsam/karte.mjs')).rahmen(meta); } catch { return { halb: meta.groesse / 2, cx: 0, cz: 0 }; } };
const freiNahe = (welt, x, z) => { for (let r = 0; r < 60; r += 2) for (let a = 0; a < 16; a++) { const u = x + Math.sin(a * Math.PI / 8) * r, v = z + Math.cos(a * Math.PI / 8) * r; if (!welt.kollision.blockiert(u, v, 0.6) && !((welt.innen?.hausAn(u, v) ?? -1) >= 0)) return { x: u, z: v }; } return { x, z }; };

async function messenServer() {
  const { ladeWelt } = await modul('server/welt.mjs');
  const vor = speicher();
  const zeiten = []; let welt = null;
  for (let i = 0; i < 3; i++) { welt = null; globalThis.gc?.(); const t = performance.now(); welt = ladeWelt(path.join(APP, 'client', 'welt')); zeiten.push(+(performance.now() - t).toFixed(0)); }
  const mitWelt = speicher();
  const aus = { art, groesse: welt.meta.groesse, ladeWeltMs: zeiten, speicherVor: vor, speicherWelt: mitWelt };
  welt = null;
  const { starte } = await modul('server/index.mjs'), { SpielRaum } = await modul('server/raum.mjs');
  const { Client } = await import(pathToFileURL(createRequire(path.join(APP, 'package.json')).resolve('@colyseus/sdk')).href);
  let t = performance.now(); const server = await starte({ port: PORT, leise: true, optionen: {} }); aus.serverStartMs = +(performance.now() - t).toFixed(0);
  const dauer = [], urspr = SpielRaum.prototype.schritt; SpielRaum.prototype.schritt = function (...a) { const t0 = performance.now(); urspr.apply(this, a); dauer.push(performance.now() - t0); };
  const klienten = [];
  t = performance.now();
  for (let i = 0; i < 4; i++) { const c = new Client(`http://127.0.0.1:${PORT}`); klienten.push(i ? await c.joinById(klienten[0].roomId, { name: 'M' + i }) : await c.create('zombi3d', { name: 'M0' })); klienten[i].onMessage('*', () => {}); }
  aus.raumMs = +(performance.now() - t).toFixed(0);
  const r = [...SpielRaum.alle][0], RF = await rahmenVon((r.welt ?? SpielRaum.welt).meta), halb = RF.halb;
  await sleep(500);
  const abst = process.env.PLATZ_M ? Number(process.env.PLATZ_M) : 0.5 * halb;   // PLATZ_M=125: Spieler immer ±125 m von der Mitte (unabhängig von der Kartengröße)
  const plaetze = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => freiNahe(SpielRaum.welt, RF.cx + x * abst, RF.cz + z * abst));
  klienten.forEach((k, i) => { const l = r.lauf.get(k.sessionId); l.x = plaetze[i].x; l.z = plaetze[i].z; });
  let n = 0; const lauf = setInterval(() => { n++; klienten.forEach((k, i) => { const w = n / 40 + i * 1.7; k.send('e', [n, Math.sin(w), Math.cos(w), 1, 0.05, w]); const l = r.lauf.get(k.sessionId); if (l) { l.schutzT = 999; l.lp = 100; } }); if (n % 100 === 0) r.zombies.horde(r.lebende?.() ?? r.lauf, 20, true); }, 50);
  await sleep(8000); dauer.length = 0;
  let profil = null; if (process.env.PROFIL) { const { Session } = await import('node:inspector'); profil = new Session(); profil.connect(); await new Promise(ok => profil.post('Profiler.enable', () => profil.post('Profiler.start', ok))); }
  await sleep(30000);
  if (profil) {   // PROFIL=1: Eigenzeit je Funktion während des Spiels (ohne Start)
    const p = await new Promise(ok => profil.post('Profiler.stop', (_, r) => ok(r.profile))), byId = new Map(p.nodes.map(n => [n.id, n])), selbst = new Map(); let ges = 0;
    p.samples.forEach((id, i) => { const f = byId.get(id).callFrame, k = (f.functionName || '(anonym)') + ' ' + f.url.split('/').pop() + ':' + f.lineNumber; selbst.set(k, (selbst.get(k) ?? 0) + p.timeDeltas[i]); ges += p.timeDeltas[i]; });
    aus.profil = [...selbst].filter(([k]) => !k.startsWith('(idle)')).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => (v / 1000 / 30).toFixed(1) + ' ms/s ' + k);
  }
  clearInterval(lauf);
  aus.tickMs = verteilung(dauer); aus.zombies = r.zombies.liste.size; aus.menschen = r.menschen?.liste.size ?? 0; aus.speicherLaufend = speicher();
  for (const k of klienten) await k.leave().catch(() => {});
  console.log(JSON.stringify(aus));
  await server.gracefullyShutdown(false).catch(() => {});
}

// Im Browser: Speicher der Grafikkarte schätzen (Geometrien und Texturen der Szene), Zahlen des Renderers
const GRAFIK = `(() => { const T = __z3d, r = T.szene.renderer, geo = new Set(), tex = new Set(), puffer = new Set(); let gb = 0, tb = 0;
  const attr = a => { if (!a) return; const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!arr || puffer.has(arr)) return; puffer.add(arr); gb += arr.byteLength; };
  const textur = t => { if (!t?.isTexture || tex.has(t)) return; tex.add(t); const i = t.image; if (!i) return; const w = i.width || 0, h = i.height || 0, d = i.depth || 1; tb += w * h * d * 4 * (t.generateMipmaps ? 1.333 : 1); };
  T.szene.scene.traverse(o => { const g = o.geometry; if (g && !geo.has(g)) { geo.add(g); for (const a of Object.values(g.attributes)) attr(a); attr(g.index); }
    if (o.isInstancedMesh) { attr(o.instanceMatrix); attr(o.instanceColor); }
    for (const m of [].concat(o.material ?? [])) { for (const v of Object.values(m)) if (v?.isTexture) textur(v); for (const u of Object.values(m.uniforms ?? {})) textur(u.value); } });
  for (const m of T.bodenWahl?.texturen?.() ?? []) textur(m);
  return { geometrien: r.info.memory.geometries, texturen: r.info.memory.textures, geometrieMB: +(gb / 1048576).toFixed(1), texturMB: +(tb / 1048576).toFixed(1), kacheln: T.kachelWelt?.stand?.() ?? null }; })()`;

async function messenClient() {
  const { starte } = await modul('server/index.mjs'), { SpielRaum } = await modul('server/raum.mjs');
  const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: CDP, flags: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const aus = { art, gpu: chrome.gpu, stufe: STUFE, groesse: SpielRaum.welt.meta.groesse };
  try {
    const durch = async (drossel) => {
      const erg = { drossel };
      const A = await tabOeffnen(chrome.port, 'about:blank');
      await A.rufe('Network.enable'); await A.rufe('Network.setCacheDisabled', { cacheDisabled: true });
      if (drossel > 1) await A.rufe('Emulation.setCPUThrottlingRate', { rate: drossel });
      const t0 = Date.now(); await A.rufe('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?auto=1&name=Messung&qualitaet=${STUFE}` });
      if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && __z3d.fps > 0', 600000)) throw new Error('lädt nicht: ' + A.fehler.slice(0, 5).join('\n'));
      erg.ladenS = +((Date.now() - t0) / 1000).toFixed(1);
      erg.geladen = await A.ev(`(() => { const l = performance.getEntriesByType('resource'); const w = l.filter(e => /\\/welt\\//.test(e.name)); return { dateien: l.length, weltDateien: w.length, weltMB: +(w.reduce((s, e) => s + e.decodedBodySize, 0) / 1048576).toFixed(1), uebertragenWeltMB: +(w.reduce((s, e) => s + e.encodedBodySize, 0) / 1048576).toFixed(1) }; })()`);
      const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')); r.zombies.nachschubAn = false; r.zombies.liste.clear();
      const halb = await rahmenVon(SpielRaum.welt.meta), halten = o => { la.x = o.x; la.z = o.z; la.schutzT = 999; };
      const heap = async () => { await A.rufe('HeapProfiler.enable'); await A.rufe('HeapProfiler.collectGarbage'); const h = (await A.rufe('Runtime.getHeapUsage')).result; return { jsMB: MB(h.usedSize), pufferMB: MB(h.backingStorageSize ?? 0) }; };
      const bilder = sek => A.ev(`(async () => { const d = [], i = __z3d.szene.renderer.info; let t = performance.now(), calls = 0, tris = 0, n = 0; const ende = t + ${sek} * 1000;
        const lang = [], W = __z3d.kachelWelt; let ereignisse = []; if (W) W.plan.melden = (...e) => ereignisse.push(e.join(' '));
        await new Promise(ok => { const h = () => { const j = performance.now(); d.push(j - t); if (j - t > ${process.env.LANG_MS || 80}) lang.push([Math.round(j - t), Math.round(__z3d.netz.vor.x), Math.round(__z3d.netz.vor.z), ereignisse.slice(0, 6).join(', ')]); ereignisse = []; t = j; calls += i.render.calls; tris += i.render.triangles; n++; if (j > ende) ok(); else requestAnimationFrame(h); }; requestAnimationFrame(h); });
        d.shift(); return { d, aufrufe: Math.round(calls / n), dreiecke: Math.round(tris / n), lang: lang.sort((a, b) => b[0] - a[0]).slice(0, ${Number(process.env.LANG_N) || 8}) }; })()`);
      const messen = async sek => { const m = await bilder(sek); return { ...verteilung(m.d), ueber50: m.d.filter(v => v > 50).length, ueber100: m.d.filter(v => v > 100).length, aufrufe: m.aufrufe, dreiecke: m.dreiecke, ...(process.env.LANG_MS ? { lang: m.lang } : {}) }; };
      await sleep(6000);
      erg.start = { ...await heap(), ...await A.ev(GRAFIK) };
      erg.stand = await messen(8);
      if (process.env.BILDER) await A.shot(path.join(process.env.BILDER, `start_${drossel}.png`));
      // Sprung an den Anfang der Runde (wie ein Teleport): Zeit, bis in der Nähe wieder alles steht
      const anfang = ort(halb, 0), ts = Date.now(); halten(anfang); await sleep(150);
      await A.warteBis(`Math.hypot(__z3d.netz.vor.x - (${anfang.x}), __z3d.netz.vor.z - (${anfang.z})) < 3 && !(__z3d.kachelWelt?.fehlt?.())`, 30000);
      erg.sprungS = +((Date.now() - ts) / 1000).toFixed(1); await sleep(4000);
      // Fahrt: der Server versetzt die Figur 20-mal je Sekunde (20 m/s), die Kamera blickt voraus
      const tf = Date.now(); let fehlt = 0, proben = 0;
      const fahrt = setInterval(() => { const o = ort(halb, (Date.now() - tf) / 1000 * 20); halten(o); A.ev(`__z3d.steuerung.yaw = ${o.w + Math.PI}; __z3d.kachelWelt?.fehlt?.() ? 1 : 0`).then(v => { proben++; fehlt += v || 0; }).catch(() => {}); }, 50);
      await A.ev('__z3d.kachelWelt && (__z3d.kachelWelt.plan.zeiten = {})'); erg.fahrt = await messen(FAHRT_S); erg.fahrt.bauzeiten = await A.ev('__z3d.kachelWelt?.plan.zeiten ?? null');
      clearInterval(fahrt); erg.fahrt.luecken = `${fehlt}/${proben}`;
      await sleep(3000);
      erg.ende = { ...await heap(), ...await A.ev(GRAFIK) };
      if (process.env.BILDER) await A.shot(path.join(process.env.BILDER, `ende_${drossel}.png`));
      erg.fehler = A.fehler.slice(0, 6);
      await A.schliessen(); await sleep(1500);
      return erg;
    };
    aus.normal = await durch(1);
    if (process.env.DROSSEL) aus.gedrosselt = await durch(Number(process.env.DROSSEL));
    console.log(JSON.stringify(aus));
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
}
await (art === 'client' ? messenClient() : messenServer());
process.exit(0);
