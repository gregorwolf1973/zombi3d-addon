// Misst die tatsächliche Bodengeschwindigkeit (m/s) der Gehen/Rennen/Sprint-Clips aller Helden und Zombies (UAL-Clips): In der Standphase läuft der Fuß mit Bodengeschwindigkeit nach hinten,
// gemessen als Median über die Bilder des tiefsten Fußes (an den Mixamo-Clips gegen deren Wurzelbewegung geprüft: 2,07 / 5,05 gemessen gegen 2,07 / 5,18). Schreibt client/daten/clip_tempo.json
// (figur.mjs nimmt diese Werte statt der Schätzung aus dem Figurenbau; sie ist bei Run um bis zu 1,6-fach zu niedrig, die Beine liefen dann zu schnell). Server Port 2599, Chrome 9599.
import fs from 'node:fs';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: +(process.env.PORT || 2612), leise: true, assetDir: (process.env.HOME + '/code/zombi3d-addon/assets'), optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: +(process.env.PORT || 2612) + 1000 });
try {
  const A = await tabOeffnen(chrome.port, 'http://127.0.0.1:' + (+(process.env.PORT || 2612)) + '/werkstatt.html', { breite: 800, hoehe: 600 });
  await A.warteBis('window.__bereit === true', 120000);
  const alle = {};
  for (const [held, clips] of [...['matt','lis','sam','shaun'].map(h => [h, ['Walk','Run','Walk_Gun','Run_Gun']]), ...['soldat','lena','mara','susi','ronny','mia','kai','finn','nora','lea','jana','kim','romy','greta','rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin', 'bw_m5','bw_m6','bw_f1','bw_f2'].map(h => [h, ['Walk','Run']]), ...['z_cop','z_prisoner','z_walking','z_farmer','z_scream','z_walker'].map(h => [h, ['Walk','Run','Run_Sprint']]), ...['zc_mann1','zc_mann2','zc_mann3','zc_anzug','zc_polizist1','zc_polizist2','zc_dicker','zc_kappe','zc_mixamo'].map(h => [h, ['Walk','Run','Run_Sprint']]), /* zc_quat: Füße sind IK-Ziele unter der Wurzel, die Messung liefert Unsinn (Run 9,8) → Werte von Hand aus der Fußspanne (tools/echt, Schätzung × ~1,3) */].filter(([h]) => !process.env.NUR || process.env.NUR.split(',').includes(h))) {   // NUR=zc_mann1,… misst nur diese Figuren (vorhandene Einträge bleiben)
    await A.ev(`(async () => { const w = __w; w.state.held='soldat'; document.getElementById('held').value='soldat'; await w.figurNeu(); w.state.pause=true; })()`);
    const r = await A.ev(`(async () => { const { figurLaden, Figur } = await import('./figur.mjs'); const d0 = await figurLaden('${held}'); if (!d0) return 'keine Figur'; const d = d0; const f = new Figur(d, ''); f.aktiv.stop(); const res = {}; const V = new f.gruppe.position.constructor();
      for (const cn of ${JSON.stringify(clips)}) { const a = f.aktionen[cn]; if (!a) continue; a.play(); a.setEffectiveWeight(1); const d = a.getClip().duration, N = 48, S = [];
        for (let i = 0; i <= N; i++) { a.time = i / N * d * 0.9999; f.mixer.update(0); f.koerper.updateMatrixWorld(true); const row = []; for (const n of (f.koerper.getObjectByName('FootL') ? ['FootL','FootR','Hips'] : ['LeftFoot','RightFoot','Hips'])) { let b; f.koerper.traverse(o => { if (o.name === n) b = o; }); b.getWorldPosition(V); row.push([V.z, V.y]); } S.push(row); }
        const est = []; for (const fuss of [0,1]) { const idx = S.map((s,i)=>i).slice(0,N).sort((p,q)=>S[p][fuss][1]-S[q][fuss][1]).slice(0,10).sort((p,q)=>p-q); for (let k=1;k<idx.length;k++) if (idx[k]-idx[k-1]===1) est.push(-(S[idx[k]][fuss][0]-S[idx[k-1]][fuss][0])/(d/N)); }
        est.sort((x,y)=>x-y); const hy = S.map(s=>s[2][1]); a.stop(); res[cn] = { v: +(est[Math.floor(est.length/2)] / d0.skala).toFixed(2), tempoMeta: d && (d3(f, cn)), bob: +(Math.max(...hy)-Math.min(...hy)).toFixed(3), dauer: +d.toFixed(2) }; }
      function d3(f, cn) { return f.tempo[cn]; }
      return JSON.stringify(res); })()`);
    const o = JSON.parse(r); alle[held] = Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'Run_Sprint').map(([k, x]) => [k, x.v]));   // Run_Sprint ist fast nur Flugphase: Messung zu unsicher, es bleibt bei der Schätzung console.log(held, r);
  }
  const datei = new URL('../zombi3d/client/daten/clip_tempo.json', import.meta.url), alt = fs.existsSync(datei) ? JSON.parse(fs.readFileSync(datei, 'utf8')) : {};   // vorhandene Einträge bleiben, gemessene werden ergänzt/ersetzt
  fs.writeFileSync(datei, JSON.stringify({ ...alt, ...alle }, null, 1) + '\n');
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); setTimeout(() => process.exit(), 500); }
