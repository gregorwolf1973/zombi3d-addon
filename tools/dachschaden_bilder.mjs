// 16.12.2026 Bilder zerschossener Dächer aus der Spielansicht (Gefecht): die nächsten Wohnhäuser mit Loch bzw. eingestürztem Dach, je eins von der Längsseite und vom Giebel. Aufruf: BILD=<Vorsilbe> node tools/dachschaden_bilder.mjs [stufe]   ANZAHL=2 HOCH=<m: Kamera so hoch zusätzlich>
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const PORT = +(process.env.PORT || 2897), st = process.argv[2] || 'hoch', B = process.env.BILD || '/tmp/dach', ANZ = +(process.env.ANZAHL || 2);
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, spielart: 'gefecht' } }), chrome = await chromeStarten({ port: PORT + 1000, groesse: '1600,900' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=aus`, { breite: 1600, hoehe: 900 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 1e6; la.su = true; la.suUnsterblich = true; r.einst.truppen.grund = 0;
  await A.ev('__z3d.tagNacht.festsetzen(14)'); await A.ev(`__z3d.szene.qualitaetSetzen('${st}')`); await A.ev('__z3d.steuerung.egoModus = true');
  const liste = JSON.parse(await A.ev(`JSON.stringify((__z3d.kriegsschaden.dachHaeuser ?? []).map(e => ({ nr: e.nr, dach: e.dach, ring: e.ring, kl: __z3d.kriegsschaden.daten.hausInfo?.[e.nr]?.kl, hf: __z3d.kriegsschaden.daten.hausInfo?.[e.nr]?.hf, zg: __z3d.kriegsschaden.daten.hausInfo?.[e.nr]?.zg, area: __z3d.kriegsschaden.daten.hausInfo?.[e.nr]?.area, et: __z3d.kriegsschaden.daten.hausInfo?.[e.nr]?.etagen })))`));
  console.log('Häuser mit Dachschaden', liste.length, 'eingestürzt', liste.filter(e => e.dach > 0.85).length);
  const gut = liste.filter(e => e.kl === 'wohn' && e.hf > e.et * 2.6 + 2 && e.area > 70 && e.area < 220), wahl = process.env.NR ? process.env.NR.split(',').map(n => liste.find(e => e.nr === +n)) : [...gut.filter(e => e.dach < 0.85).slice(0, ANZ), ...gut.filter(e => e.dach > 0.85).slice(0, ANZ)];
  for (const e of wahl) {
    let cx = 0, cz = 0; for (const p of e.ring) { cx += p[0] / e.ring.length; cz += p[1] / e.ring.length; }
    let l = 0, w = 0; e.ring.forEach((a, i) => { const b = e.ring[(i + 1) % e.ring.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > l) { l = d; w = Math.atan2(b[1] - a[1], b[0] - a[0]); } });
    let n = 0;
    for (const [dw, name] of [[0.9, 'a'], [0.9 + Math.PI, 'b'], [-0.6, 'c'], [2.4, 'd']]) {
      let ort = null; for (let d = 21; d > 12 && !ort; d -= 1) { const P = t => [cx + Math.cos(w + dw) * d * t, cz + Math.sin(w + dw) * d * t], [x, z] = P(1); let frei = true; for (let t = 1; t * d > l / 2 + 3; t -= 0.04) if (r.welt.kollision.blockiert(...P(t), 0.6)) frei = false; if (frei) ort = [x, z]; } if (!ort || n >= 2) continue; n++;
      la.x = ort[0]; la.z = ort[1]; la.hp = 1e6; la.queue.length = 0; await sleep(500); await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${Math.atan2(ort[0] - cx, ort[1] - cz)}; s.pitch = -0.18; })()`); await sleep(6000);
      await A.shot(`${B}_${e.dach > 0.85 ? 'weg' : 'loch'}_${e.nr}_${name}.png`);
      if (process.env.HOCH && n === 1) { await A.ev(`(() => { const k = __z3d.szene.kamera, u = k.updateMatrixWorld; window.__u = u; k.updateMatrixWorld = function (f) { this.position.set(${ort[0]}, ${e.zg + +process.env.HOCH}, ${ort[1]}); this.lookAt(${cx}, ${e.zg + 5}, ${cz}); u.call(this, f); }; })()`); await sleep(1500); await A.shot(`${B}_${e.dach > 0.85 ? 'weg' : 'loch'}_${e.nr}_oben.png`); await A.ev('void (__z3d.szene.kamera.updateMatrixWorld = window.__u)'); }
    }
    console.log('Haus', e.nr, e.dach, Math.round(cx), Math.round(cz), 'Bilder', n);
  }
  console.log(await A.ev(`(() => { let d = 0, a = 0, s = 0; __z3d.szene.scene.traverse(o => { if (o.name?.startsWith('dachschaden_')) { a++; d += o.geometry.attributes.position.count / 3; if (o.visible) s += o.geometry.attributes.position.count / 3; } }); return 'Dachteile: ' + a + ' Netze, ' + d + ' Dreiecke, nah ' + s + ', Häuser ' + __z3d.welt?.haus?.dachschaden?.zahl; })()`));
  for (const q of [...new Set(A.fehler ?? [])].slice(0, 6)) console.log('SEITE', String(q).slice(0, 700));
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }
