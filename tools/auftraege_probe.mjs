// 26.12. Prüflauf der Aufträge: Ein gedachter Spieler (geht ohne Wände, stirbt nicht, trifft, was er sieht) spielt jeden Auftrag mehrmals an verschiedenen Orten bis zum Ende.
// Findet Aufträge, die nicht zustande kommen, hängen bleiben oder nicht gezählt werden. Ausgabe: eine JSON-Zeile je Lauf.
// Aufruf (im Ordner zombi3d): node ../tools/auftraege_probe.mjs <level> <runde 1–3> <art,art|alle> <Läufe je Art> [Ordner mit ha_truppen.json und welt*.json] [Bots]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const Z = process.cwd(), lade = p => import(pathToFileURL(path.join(Z, p))), braucht = createRequire(path.join(Z, 'package.json'));
const { Client } = await import(pathToFileURL(braucht.resolve('@colyseus/sdk'))), { matchMaker } = await import(pathToFileURL(braucht.resolve('@colyseus/core')));
const { starte } = await lade('server/index.mjs'), { AUFTRAEGE, AUFTRAG_ARTEN } = await lade('server/auftraege.mjs'), { SEITE, jenseits } = await lade('gemeinsam/front.mjs'), { heckPunkt } = await lade('gemeinsam/lkwtransport.mjs'), { freierPort, bis } = await lade('tests/hilfe.mjs');
const { kupplungsAbstand } = await lade('gemeinsam/schleppen.mjs');
const { mulberry } = { mulberry: a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; } };
const [level, runde = '1', arten = 'alle', laeufe = '3', ha = '', bots = '0'] = process.argv.slice(2), R = Number(runde), N = Number(laeufe);
const aus = o => process.stdout.write('PROBE ' + JSON.stringify({ level, runde: R, ...o }) + '\n'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
const H = ha ? JSON.parse(fs.readFileSync(path.join(ha, 'ha_truppen.json'))) : {}, T = H.truppen ?? {}, proRunde = T.rundeAuftraege ?? 5;
if (ha) { const f = level === 'geretsried' ? 'welt.json' : `welt_${level}.json`; if (fs.existsSync(path.join(ha, f))) fs.copyFileSync(path.join(ha, f), path.join(dir, f)); }
fs.writeFileSync(path.join(dir, 'e.json'), JSON.stringify({ level, spielart: { art: 'gefecht' }, ...(H.levelFolge ? { levelFolge: H.levelFolge } : {}), truppen: T, bots: { anzahl: Number(bots), afk: 0, vertretung: 0 } }));
fs.writeFileSync(path.join(dir, 'feldzug.json'), JSON.stringify({ level, erfuellt: (R - 1) * proRunde }));
const log = console.log; console.log = () => {};
const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, feldzug: true, einstellungsDatei: path.join(dir, 'e.json'), optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: Number(bots) } });
try {
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId), 20000);
  const raum = matchMaker.getLocalRoomById(a.roomId), sid = a.sessionId, l = raum.lauf.get(sid), A = raum.aufgaben, kol = raum.welt.kollision, zs = raum.zombies; raum.takten = () => {};
  Object.assign(raum.einst.truppen, { auftragPause: 1e6, auftragAnzahl: 1 });
  let auftragFz = () => [], taeter = [];
  { const alt = raum.fahr.plattmachen.bind(raum.fahr); raum.fahr.plattmachen = (g, art, einzeln) => { const vor = g?.platt, e = alt(g, art, einzeln); if (g && !vor && g.platt && auftragFz().includes(g)) taeter.push([g.art, art, !!einzeln, Math.round(g.x), Math.round(g.z), new Error().stack.split('\n').slice(2, 7).map(x => x.replace(/^.*?(\w+\.mjs:\d+).*$/, '$1')).join('<')]); return e; }; }
  const D = 0.1, d2 = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), P = { x: l.x, z: l.z, ebene: 0 };
  const N_ = () => raum.gegner.soldaten(SEITE.N).filter(z => !z.tot && z.lp > 0 && !z.gefangen);
  // gedachter Spieler: geht mit v m/s in Luftlinie zum Ziel (bis `nah` m), schießt alle 1,2 s auf den nächsten sichtbaren Feind bis 70 m (bis 6 m auch ohne Sicht: er geht hinein)
  const geh = (o, nah = 0, v = 4.5) => { const e = d2(P, o); if (e > nah) { const w = Math.min(v * D, e - nah) / e; P.x += (o.x - P.x) * w; P.z += (o.z - P.z) * w; } };
  let schuss = 0;
  const WEIT = Number(process.env.SICHT) || 70;   // m, auf die er trifft
  const feuer = (nurNah = false) => {
    if ((schuss -= D) > 0) return; let b = null, bd = WEIT;
    for (const z of N_()) { const e = d2(P, z); if (e < bd && (e < 6 || (!nurNah && (z.ebene ?? 0) === P.ebene && kol.sichtfrei(P.x, P.z, z.x, z.z, P.ebene)))) { b = z; bd = e; } }
    if (b) { schuss = 1.2; zs.treffer(b, 1000, P.x, P.z, sid); }
  };
  const takt = () => { l.x = P.x; l.z = P.z; l.ebene = P.ebene; l.queue.length = 0; l.lp = 100; l.unten = false; raum.schritt(D); if (!l.anBord) { l.x = P.x; l.z = P.z; } else { P.x = l.x; P.z = l.z; } l.lp = 100; l.unten = false; };
  const kaputt = f => { if (!f.platt) raum.fahr.plattmachen(f, 2, true); };
  // Umstände beim Stillstand (für die Ursachensuche)
  const lage = d => {
    const o = {}; if (d.g && d.leo) Object.assign(o, { abst: Math.round(kupplungsAbstand(d.g, d.leo) * 100) / 100, leo: [d.leo.art, !!d.leo.liegt, !!d.leo.platt, !!d.leo.gezogenVon, !!d.leo.schlepp, d.leo.insassen?.length], bue: [!!d.g.platt, !!d.g.schlepp, !!d.g.gezogenVon, d.g.insassen?.length], halt: d.halt && [Math.round(d.halt.x - d.g.x), Math.round(d.halt.z - d.g.z)], w: d.halt && Math.round((d.halt.w - d.g.w) * 100) / 100, feind: !!d.feind });
    if (d.K) { const e = d.K.eng ?? d.K.hin; Object.assign(o, { v: d.K.v, ist: d.K.ist, durch: d.K.durch, schieb: !!d.K.schieb, warte: d.K.warte, engT: d.K.engT, weg: e && [e.o?.art, e.o?.nr, e.o?.k, !!e.o?.platt, e.i, Math.round(e.gap ?? -1)] }); }
    if (d.ruf) { const M = raum[d.ruf.mit], t = d.ruf.mit === 'lkw' ? M.t : M.h; Object.assign(o, { mit: d.ruf.mit, ph: t?.phase, anBord: !!l.anBord, akt: l.aktion?.art ?? null, uhr: t?.uhr, tt: t?.t && Math.round(t.t), weit: t && Math.round(d2(P, d.ruf.mit === 'lkw' ? M.f : t)) }); }
    return o;
  };
  // was der Spieler je Auftrag tut (je Takt)
  const SPIEL = {
    zerstoeren: (d, m) => { geh(d.ort, 40); if (d2(P, d.ort) < 45 && (m.t2 = (m.t2 ?? 0) + D) > 25) kaputt(d.fz); feuer(); },
    halten: d => { geh(d.ort, 4); feuer(); },
    verbandsplatz: d => { geh(d.ort, 3); P.ebene = d2(P, d.ort) < 25 ? d.ort.e : 0; feuer(); },
    abholen: (d, m) => {
      const Tt = d.ruf && raum[d.ruf.mit], st = d.ruf && (d.ruf.mit === 'lkw' ? Tt.t : Tt.h);
      if (l.anBord) return; if (!st || st.phase !== (d.ruf.mit === 'lkw' ? 'warten' : 'dach')) { geh(d.ort, 6); feuer(); return; }
      const p = d.ruf.mit === 'lkw' ? heckPunkt(Tt.f, Tt.f.l, 0.6) : { x: st.x + 3, z: st.z }; geh(p, 0.1); feuer();
      if (d2(P, p) < 0.5 && !l.aktion) { l.x = P.x; l.z = P.z; m.taste = Tt.taste(sid); if (m.taste !== false) m.e = (m.e ?? 0) + 1; }
    },
    gefangene: (d, m) => {
      const g = d.gef.find(z => z.gefangen && !z.tot && z.lp > 0);
      if (g) { const nah = N_().filter(z => d2(z, g) < 60).sort((x, y) => d2(P, x) - d2(P, y))[0]; if (nah) geh(nah, 5); else { geh(g, 1.5); if (d2(P, g) < 2 && (m.b = (m.b ?? 0) + D) > 3) { m.b = 0; A.befreit(sid, g.id); } } feuer(); return; }
      const B = (d.befreite ?? []).filter(z => !z.tot && z.lp > 0 && zs.liste.has(z.id)), n = B.length ? Math.min(...B.map(z => d2(z, P))) : 0; m.leben = B.length; m.fern = Math.round(Math.max(0, ...B.map(z => d2(z, P))));
      if (n < 25 || kol.blockiert(P.x, P.z, 0.4)) geh(d.ort, 2, 3); feuer();   // nie in einer Wand warten: dorthin kann ihm keiner folgen
        // geht nur weiter, solange einer dabei ist
    },
    halle: (d, m) => {
      const G = raum.grosshallen, L = G.lebende(d.H).filter(z => !z.tot && z.lp > 0);
      if (d.phase === 'einnehmen' && L.length) { const z = L.sort((x, y) => d2(P, x) - d2(P, y))[0]; geh(z, 3); if (d2(P, z) < 6) P.ebene = z.ebene ?? 0; feuer(); }
      else { P.ebene = 0; const b = d.H.bbox ?? raum.welt.innen.haeuser[d.H.k]?.bbox, o = b ? { x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2 } : d.ort; geh(o, 1); feuer(); }
    },
    beschuetzen: d => { geh(d.ort, 8); feuer(); },
    drohnen: (d, m) => { geh(d.ort, 8); feuer(); if ((m.dr = (m.dr ?? 0) + D) > 5 && d.drohnen.length) { const q = d.drohnen.find(x => raum.drohnen.ki.liste.includes(x) && !x.getroffen && (x.warte ?? 0) <= 0); if (q) { m.dr = 0; raum.drohnen.ki.weg(q.sid); } } },
    konvoi: d => { geh(d.ort, 10); feuer(); },
    raeumen: (d, m) => { const L = N_().filter(z => d.stellungen.some(q => !q.leer && q.t === z.trupp)).sort((x, y) => d2(P, x) - d2(P, y))[0]; if (L) geh(L, 5); else geh(d.ort, 5); feuer(); },
    abschnitt: (d, m) => {   // steht in der Mitte; Feinden an oder hinter der Linie geht er entgegen
      const lage = z => ({ u: ((z.x - d.a.x) * (d.b.x - d.a.x) + (z.z - d.a.z) * (d.b.z - d.a.z)) / d.L }), H = [...(d.hinten?.keys() ?? [])].filter(z => !z.tot && z.lp > 0).sort((x, y) => d2(P, x) - d2(P, y));
      m.durch = [...(d.hinten ?? [])].map(([z, t]) => [d.trupps.includes(z.trupp) ? 'Welle' : z.trupp?.art ?? (z.streife ? 'Streife' : z.stellung ? 'Haus' : '?'), Math.round(t), Math.round(lage(z).u), !!z.stellung, z.anim]); m.L = Math.round(d.L); m.dt = Math.round(d.t); m.ph = d.phase;
      if (H.length) geh(H[0], 5); else geh(d.ort, 3); feuer();
    },
    bergen: d => { geh(d.phase === 'ersatz' ? d.leo : d.g, 10); feuer(); },
  };
  const MAX = { zerstoeren: 400, halten: 800, verbandsplatz: 900, abholen: 900, gefangene: 900, halle: 700, beschuetzen: 600, drohnen: 700, konvoi: 1300, raeumen: 900, abschnitt: 800, bergen: 1300 };
  const start = { x: l.x, z: l.z };
  // Ausgangslage: Safehouse bzw. eine Stelle nahe der Front
  for (let t = 0; t < 30; t += D) takt();
  const liste = arten === 'alle' ? AUFTRAG_ARTEN : arten.split(',');
  for (const art of liste) for (let i = 0; i < N; i++) {
    A.rnd = mulberry(1000 * R + i * 17 + art.length * 7 + (level.length << 5)); for (const q of A.liste) AUFTRAEGE[q.art]?.aufraeumen?.(q.d, A); A.liste = []; A.pausen = [1e6];
    for (const z of [...zs.liste.values()]) if (z.soldat && z.seite === SEITE.N && !raum.grosshallen.liste?.some(q => q.mann.includes(z)) && !(z.trupp?.haus)) zs.liste.delete(z.id);
    Object.assign(P, start, { ebene: 0 }); l.fz = null; if (l.anBord) l.anBord = null; takt();
    const q = A.ziehen(art); if (!q) { aus({ art, i, erg: 'KEIN AUFTRAG' }); continue; }
    const d = q.d; taeter = []; const alleFz = new Set(); auftragFz = () => { for (const g of [d.leo, d.g, d.fz, d.lkw?.f, ...(d.K?.glieder ?? [])]) if (g) alleFz.add(g); return [...alleFz]; }; const m = {}, ort0 = d.ort ? { ...d.ort } : null; let t = 0, f = -1, still = 0, stillMax = 0, stillBei = null; const w0 = Date.now(), jen = ort0 ? Math.round(jenseits(raum.gegner.front, ort0)) : null;
    let fehler = null; const spur = [], funk = []; for (const cl of raum.clients) if (!cl.probe) { cl.probe = cl.send; cl.send = (...a) => { if (cl.funk && a[0] === 'meldung' && /Funk|⚠|💥/.test(a[1])) cl.funk.push(Math.round(cl.funk.t) + ': ' + a[1].slice(10, 110)); return cl.probe.apply(cl, a); }; } for (const cl of raum.clients) { cl.funk = funk; } funk.t = 0;
    try {
      while (t < MAX[art] && A.liste.includes(q) && !q.ok) {
        SPIEL[art](d, m); takt(); t += D; funk.t = t;
        if (d.K?.s !== undefined ? Math.abs(d.K.s - (m.ks ?? -9)) > 0.4 : q.f !== f) { f = q.f; if (d.K) m.ks = d.K.s; still = 0; } else if ((still += D) > stillMax) { stillMax = still; stillBei = [q.f, d.phase ?? '', d.K ? Math.round(d.K.s) + '/' + Math.round(d.K.bahn.lang) : '', d.K?.eng ? 'eng' : '', q.text.slice(0, 90)]; if (still > 30 && still <= 30 + D) m.lage30 = lage(d); if (still > 100 && still <= 100 + D) m.lage100 = lage(d); }
        if (Math.round(t * 10) % 1500 === 0) spur.push(q.f);
      }
    } catch (e) { fehler = e.stack.split('\n').slice(0, 3).join(' | '); }
    const erg = fehler ? 'FEHLER' : q.ok ? 'erfüllt' : d.fehl ? 'gescheitert' : A.liste.includes(q) ? 'ZEIT UM' : 'weg';
    aus({ art, i, erg, s: Math.round(t), f: q.f + '/' + q.ziel, ...(d.fehl ? { grund: d.fehl } : {}), ...(fehler ? { fehler } : {}), still: Math.round(stillMax), bei: stillBei, ort: ort0 && [Math.round(ort0.x), Math.round(ort0.z)], jen, m: { ...m, ks: undefined }, spur, ...(erg === 'erfüllt' ? {} : { funk: funk.slice(-14), taeter }), rest: N_().length, echt: Math.round((Date.now() - w0) / 100) / 10 });
  }
} catch (e) { aus({ erg: 'ABBRUCH', fehler: e.stack.slice(0, 500) }); }
finally { console.log = log; await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
