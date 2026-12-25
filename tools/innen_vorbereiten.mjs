// Erzeugt zombi3d/client/welt/innen/ (seit 0.37.0 je Weltkachel eine Datei k<Nr>.json mit den Plänen der Häuser, deren Mitte in der Kachel liegt, dazu index.json): Grundriss, Wände, Türen, Räume, Möbel und Behälter des begehbaren Erdgeschosses (M4a) für alle Wohnhäuser, die in
// behaelter.json eine Haustür-Behälter `h<i>` haben (142). Deterministisch (Zufall aus der Haus-Id). Eingaben: client/welt/haeuser_info.json, haeuser_grund.json,
// haeuser_inst.bin (Fenster, Türen), behaelter.json. Aufruf:  node tools/innen_vorbereiten.mjs   (der Server liest alle Kachel-Dateien, der Client nur die der Umgebung)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { bauePlan } from '../zombi3d/gemeinsam/innenplan.mjs';
import { treppenProbe, ogProbe } from './innen_treppen.mjs';
import { binLesen } from '../zombi3d/gemeinsam/binaer.mjs';
import { kachelNr } from '../zombi3d/gemeinsam/kacheln.mjs';

// Die Häuser sind voneinander unabhängig (Zufall aus der Haus-Id): sie werden auf mehrere Arbeiter verteilt, die Reihenfolge bleibt
if (!isMainThread) parentPort.on('message', ([k, auftrag]) => parentPort.postMessage([k, bauePlan(auftrag)]));
else await haupt();

function verteilt(auftraege) {
  const zahl = Math.max(1, Math.min(Number(process.env.ARBEITER) || 8, os.availableParallelism() - 1, auftraege.length)), aus = new Array(auftraege.length);
  let naechster = 0, fertig = 0;
  return new Promise((ok, fehl) => {
    const arbeiter = Array.from({ length: zahl }, () => new Worker(new URL(import.meta.url)));
    const geben = w => { if (naechster < auftraege.length) { const k = naechster++; w.postMessage([k, auftraege[k]]); } };
    for (const w of arbeiter) {
      w.on('error', fehl); w.on('message', ([k, plan]) => { aus[k] = plan; if (++fertig === auftraege.length) { Promise.all(arbeiter.map(a => a.terminate())).then(() => ok(aus)); } else geben(w); });
      geben(w);
    }
    if (!auftraege.length) ok(aus);
  });
}

async function haupt() {
const welt = process.env.ZOMBI3D_WELT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d', 'client', 'welt');
const json = n => JSON.parse(fs.readFileSync(path.join(welt, n), 'utf8'));
const info = json('haeuser_info.json'), ringe = json('haeuser_grund.json'), bh = json('behaelter.json');
const buf = fs.readFileSync(path.join(welt, 'haeuser_inst.bin')), bin = binLesen(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const inst = name => { const a = bin.feld(name), st = bin.schritt(name), aus = []; for (let k = 0; k < a.length; k += st) aus.push(Array.from(a.subarray(k, k + st))); return aus; };
const fenster = inst('i_fenster'), tueren = inst('i_tuer');

// Häuser, die in den nicht betretbaren Kartenrand (3 m) ragen, bleiben zu (ihr Haus-Behälter `haus` bleibt dann bestehen)
const meta = json('meta.json'), xw = meta.xw ?? -meta.groesse / 2, zn = meta.zn ?? -meta.groesse / 2, xe = xw + meta.groesse, zs = zn + meta.groesse;   // Rahmen der Karte
const amRand = i => ringe[i].some(p => p[0] < xw + 3.5 || p[0] > xe - 3.5 || p[1] < zn + 3.5 || p[1] > zs - 3.5);
// Hallen (ein Raum, Lager statt Zimmer): die Kirche ist das Safehouse (Etappe S1, 0.7.0); sie hat keinen Haustür-Behälter `haus`
// LVL2: ZOMBI3D_HALLEN = Gebäude-Ids (Komma) des Safehouse anderer Level; ZOMBI3D_HANGAR=1: plain Halle ohne Kirche (plan.hangar, z. B. Hangar Königsdorf)
const HALLEN = process.env.ZOMBI3D_HALLEN ? process.env.ZOMBI3D_HALLEN.split(',') : ['DEBY_LOD2_4533522'], nrVon = ids => ids.map(id => info.haeuser.findIndex(h => h.id === id)).filter(i => i >= 0 && !amRand(i)), hallenNr = nrVon(HALLEN);
// P7: Lagerhallen im Gewerbegebiet (offene Halle mit Deckung) – mittelgroße Gewerbebauten mit höchstens 40 Eckpunkten (innerhalb der Grenze des Aufschnitts)
const lagerNr = nrVon(['DEBY_LOD2_4534458', 'DEBY_LOD2_4534348', 'DEBY_LOD2_4534346', 'DEBY_LOD2_4534393']);
// 0.99.47 Paket D: Großhallen mit Galerie, Büro und Kran (gemeinsam/grosshalle.mjs) – je Seite eine zum Testen: BW-Seite nahe dem Start, N-Seite im Süden; Art fest
// 0.99.48 (Gregor 8.12.: „viel größer und höher, keine Fenster“): die größte Halle der BW-Seite (6016 m², Pkt 0707) als Montagehalle, innen 20 m hoch (außen 11,8 m),
// die N-Halle innen 18 m; beide ohne Fenster, Galerie auf 6 m. Die Halle am Start bleibt ein Lager mit Fenstern.
const GROSSHALLEN = new Map([['DEBY_LOD2_8997080', { art: 'lager' }], ['DEBY_LOD2_42929243', { art: 'waffen', raumH: 18, ebH: 6, ohneFenster: true, werkstatt: 'n' }], ['DEBY_LOD2_4534261', { art: 'werkstatt', raumH: 20, ebH: 6, ohneFenster: true, werkstatt: 'bw' }]]);
const grossNr = new Map(nrVon([...GROSSHALLEN.keys()]).map(i => [i, GROSSHALLEN.get(info.haeuser[i].id)]));
lagerNr.push(...grossNr.keys());
// 0.37.0: Läden, Märkte, Tankstellen, Apotheken … aus den Orten (strassen.json, tools/boden_vorbereiten.py): das Gewerbegebäude am Ort wird eine begehbare Halle mit Thema
// (Regalreihen, Theke, Kühlschränke; Warenregale `laden`). Nur mittelgroße Gebäude mit Tür, höchstens 40 Eckpunkten.
const LADEN_ARTEN = new Set(['markt', 'getraenke', 'baustoffe', 'tankstelle', 'laden', 'apotheke', 'reifen', 'sanitaet']);
const themaVon = new Map();
{
  let orte = []; try { orte = json('strassen.json').orte ?? []; } catch { /* ohne Orte keine Läden */ }
  const flaeche = r => Math.abs(r.reduce((a, p, k) => a + p[0] * r[(k + 1) % r.length][1] - r[(k + 1) % r.length][0] * p[1], 0)) / 2;
  const imRing = (r, x, z) => { let d = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > z) !== (r[b][1] > z) && x < (r[b][0] - r[a][0]) * (z - r[a][1]) / (r[b][1] - r[a][1]) + r[a][0]) d = !d; return d; };
  for (const o of orte) {
    if (!LADEN_ARTEN.has(o.art)) continue;
    let best = -1, bd = 35;
    info.haeuser.forEach((h, i) => {
      if (h.kl !== 'gewerbe' || !h.tuer || amRand(i) || hallenNr.includes(i) || lagerNr.includes(i) || themaVon.has(i) || ringe[i].length > 40) return;
      const f = flaeche(ringe[i]); if (f < 80 || f > 5000) return;
      const d = imRing(ringe[i], o.x, o.z) ? 0 : Math.hypot(h.x - o.x, h.z - o.z) - 8;
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) themaVon.set(best, o.art);
  }
}
const ladenNr = [...themaVon.keys()].filter(i => !amRand(i));
// 25.12. Kertsch: ZOMBI3D_ZU = JSON-Liste von Haus-Ids, die zu bleiben (Privathausviertel: rund 40 begehbar, der Rest verrammelt)
const zu = new Set(process.env.ZOMBI3D_ZU ? JSON.parse(fs.readFileSync(process.env.ZOMBI3D_ZU, 'utf8')) : []);
const nummern = [...new Set([...bh.behaelter.filter(b => b.art === 'haus').map(b => Number(b.id.slice(1))).filter(i => !amRand(i) && !zu.has(info.haeuser[i].id)), ...hallenNr, ...lagerNr, ...ladenNr])].sort((a, b) => a - b);
const BLOCK_AB = Number(process.env.ZOMBI3D_WOHNBLOCK) || 0;   // 25.12. LVL3 Kertsch: Wohnhäuser ab so vielen Geschossen bekommen ein Treppenhaus mit Wohnungen (gemeinsam/wohnblock.mjs)
const FENSTER_AB = Number(process.env.ZOMBI3D_FENSTER_AB) || 0;   // 25.12. Kertsch: auch tiefer sitzende Fensterreihen im Obergeschoss (gemeinsam/innenplan.mjs FENSTER_AB)
const auftraege = [], t0 = Date.now();
for (const i of nummern) {
  const h = info.haeuser[i], ring = ringe[i], t = h.tuer;
  const inst1 = tueren.reduce((best, a) => (Math.hypot(a[0] - t[0], a[2] - t[2]) < Math.hypot(best[0] - t[0], best[2] - t[2]) ? a : best));
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, z0 = Math.min(...zs) - 1, z1 = Math.max(...zs) + 1;
  const fen = fenster.filter(f => f[0] >= x0 && f[0] <= x1 && f[2] >= z0 && f[2] <= z1).map(f => ({ x: f[0], y: f[1], z: f[2], yaw: f[3], b: f[4], h: f[5] }));
  auftraege.push({ id: 'h' + i, nr: i, ring, tuer: { x: t[0], z: t[2], nx: t[3], nz: t[4] }, yf: inst1[1] + 0.01, fenster: fen, etagen: h.etagen, ...(FENSTER_AB ? { fensterAb: FENSTER_AB } : {}), ...(BLOCK_AB && h.etagen >= BLOCK_AB && !hallenNr.includes(i) && !lagerNr.includes(i) && !themaVon.has(i) ? { block: true } : {}), halle: hallenNr.includes(i) ? true : lagerNr.includes(i) || themaVon.has(i) ? 'gewerbe' : false, ...(grossNr.has(i) ? { ...grossNr.get(i), gross: grossNr.get(i).art, art: undefined, hoehe: h.hf } : {}), ...(themaVon.has(i) ? { thema: themaVon.get(i) } : {}) });
}
const alle = await verteilt(auftraege);
if (process.env.ZOMBI3D_HANGAR === '1') for (const p of alle) if (p.halle === true) p.hangar = true;   // client/kirche.mjs und kirchenHindernisse lassen den Hangar aus
// Häuser, in denen trotz acht Versuchen ein Raum oder eine Türseite unerreichbar bleibt (sehr verwinkelte Umrisse) oder die gar keinen Möbelbehälter haben, bleiben zu: Sie bekommen keinen Plan, ihr Haus-Behälter `haus` bleibt an der Tür
const treppenSchlecht = new Set([...treppenProbe(alle), ...ogProbe(alle)]), unerreichbar = alle.filter(p => treppenSchlecht.has(p.id) || [...p.warnungen, ...(p.og?.warnungen ?? [])].some(w => w.startsWith('UNERREICHBAR')) || (!p.halle && !p.behaelter.length && !p.og?.behaelter.length)), plaene = alle.filter(p => !unerreichbar.includes(p));
if (unerreichbar.length) console.log('bleiben zu (unerreichbar):', unerreichbar.map(p => p.id).join(' '));
const stat = { laeden: ladenNr.map(i => themaVon.get(i)), hallen: plaene.filter(p => p.halle).map(p => ({ id: p.id, moebel: p.moebel.length, warnungen: p.warnungen })), haeuser: plaene.length, raeume: plaene.reduce((s, p) => s + p.raeume.length + (p.og?.raeume.length ?? 0), 0), mitOg: plaene.filter(p => p.og).length, raeumeOg: plaene.reduce((s, p) => s + (p.og?.raeume.length ?? 0), 0), moebelOg: plaene.reduce((s, p) => s + (p.og?.moebel.length ?? 0), 0), behaelterOg: plaene.reduce((s, p) => s + (p.og?.behaelter.length ?? 0), 0), moebel: plaene.reduce((s, p) => s + p.moebel.length, 0), behaelter: plaene.reduce((s, p) => s + p.behaelter.length, 0), tueren: plaene.reduce((s, p) => s + p.tueren.length, 0), warnungen: plaene.flatMap(p => [...p.warnungen, ...(p.og?.warnungen ?? [])].filter(w => w.startsWith('UNERREICHBAR')).map(w => p.id + ': ' + w)), ohneTreppe: plaene.filter(p => p.etagen >= 2 && !p.treppe).map(p => p.id) };
// Aufteilen: je Weltkachel eine Datei (Haus gehört zur Kachel seiner Mitte), index.json = kleine Übersicht für den Client (Haus-Nummer, Kachel, Haustür x/z, Safehouse 1/0, Zustand, Art 'halle' (Lagerhalle) oder Thema des Ladens:
// für die Bodenmaske, die Türloch-Auslassung der Fassaden, das Fensterlicht, die Orte der Karte und die Auswahl der Kachel, die zuerst geladen wird: Safehouse)
fs.rmSync(path.join(welt, 'innen.json'), { force: true }); fs.rmSync(path.join(welt, 'innen'), { recursive: true, force: true }); fs.mkdirSync(path.join(welt, 'innen'));
const je = new Map(), index = { version: 1, hinweis: 'Erzeugt von tools/innen_vorbereiten.mjs', kachel: meta.kachel, haeuser: [] };
for (const p of plaene) {
  const [x0, z0, x1, z1] = p.bbox, k = kachelNr(meta, (x0 + x1) / 2, (z0 + z1) / 2);
  if (!je.has(k)) je.set(k, []); je.get(k).push(p);
  const t = p.tueren.find(q => q.haus); index.haeuser.push([p.nr, k, t ? t.x : null, t ? t.z : null, p.lager ? 1 : 0, p.zustand ?? null, p.halle === 'gewerbe' && !p.thema ? 'halle' : (p.thema ?? null), Math.round(p.yf * 1000) / 1000, p.raumH ? 0 : p.og ? 2 : 1]);   // dazu Höhe des Hausbodens und Zahl der Zwischendecken (Dachschutt liegt auf der obersten: client/dachschaden.mjs)
}
let gesamt = 0;
for (const [k, l] of je) { const text = JSON.stringify({ version: 1, kachel: k, haeuser: l }); gesamt += text.length; fs.writeFileSync(path.join(welt, 'innen', `k${k}.json`), text); }
fs.writeFileSync(path.join(welt, 'innen', 'index.json'), JSON.stringify(index));
console.log(JSON.stringify(stat, null, 1).slice(0, 4000), `\n${Date.now() - t0} ms, ${je.size} Kachel-Dateien, ${(gesamt / 1024).toFixed(0)} KB (größte ${Math.max(...[...je.values()].map(l => JSON.stringify(l).length)) / 1024 | 0} KB)`);
}
