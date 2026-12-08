// Sichtprüfung Etappe S1b „Realistisch“ (Helden, Waffen, Zombies, Ego). Server Port 2599, eigener Chrome (Port 9599). Bilder nach S1B_DIR.
// Aufruf: node tools/pruefen_s1b.mjs griff <held> [waffen,…]   (pistole,gewehr,schrot,messer,schlaeger: stehend/zielend, seitlich + von vorn + schräg)
//         node tools/pruefen_s1b.mjs zombies                 (alle Typen gehend/angreifend/rennend/tot, Held neben Zombies)
//         node tools/pruefen_s1b.mjs ego <held>              (Ego-Ansicht mit Pistole/Gewehr/Schrot/Messer)
//         node tools/pruefen_s1b.mjs start                   (Startseite mit Heldenauswahl)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.S1B_DIR || path.join(hier, '..', 'bilder_s1b'); fs.mkdirSync(DIR, { recursive: true });
const [modus, held = 'soldat', waffenArg] = process.argv.slice(2), PORT = 2599, CDP = 9599, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
try {
  if (modus === 'start') {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html`);
    await A.warteBis('window.__bereit === true', 240000); await sleep(3000); await A.shot(path.join(DIR, 'start.png')); console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
  } else {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Anna&figur=${held}`);
    await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
    const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
    const { offenerPlatz } = await import('../zombi3d/tests/hilfe.mjs'); const o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 99999; la.lp = 100; la.x = o.x; la.z = o.z; la.blick = Math.PI;
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await A.warteBis('__z3d.fps > 1', 120000);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    const kam = (yaw, pitch, abstand = 4.5, zielen = false) => A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${yaw}; s.pitch = ${pitch}; s.abstand = ${abstand}; s.zielen = ${zielen}; })()`);
    const frei = async (w, h, d, fov = 40, ziel = null, hy = 1.1) => { await A.ev(`(() => { const T = __z3d, f = ${ziel ? JSON.stringify(ziel) : 'T.eigene.gruppe.position'}, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const b = ${ziel ? 0 : 'T.blick'} + ${w};
      c.position.set(f.x - Math.sin(b) * ${d}, f.y + ${h}, f.z - Math.cos(b) * ${d}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(f.x, f.y + ${hy}, f.z); })()`); await sleep(1500); await frames(3); };
    const normal = () => A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
    const shot = n => A.shot(path.join(DIR, n + '.png'));
    const waffeSetzen = w => A.ev(w === 'messer' || w === 'schlaeger' ? `(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 0, p: [null, null], nk: '${w}' }; T.wk.waehlen?.(0); T.wk.ego.setzen('${w}'); })()` : `(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, nk: null, a: 1, p: [['${w}', 10], null] }; T.wk.ego.setzen('${w}'); })()`);
    if (modus === 'tuer') {   // Haustür dreier Häuser: Kamera vor der Tür, Blick auf Türblatt und Wandöffnung (waffenArg = Haus-Ids, z. B. h120,h5,h40)
      for (const id of waffenArg.split(',')) {
        const d = await A.ev(`(() => { const h = __z3d.innenH.tuerDh.find(h => h.plan.id === '${id}'); return h ? { x: h.haustuer.x, z: h.haustuer.z, nx: h.haustuer.nx, nz: h.haustuer.nz, y: h.plan.yf, bx: h.tuerBaked.x, bz: h.tuerBaked.z } : null; })()`); if (!d) continue;
        la.x = d.x + d.nx * 4; la.z = d.z + d.nz * 4; await sleep(2500);
        await frei(Math.atan2(-d.nx, -d.nz), 1.3, 3.2, 45, { x: d.x, y: d.y, z: d.z }, 1.0); await shot(`tuer_${id}`); console.log(id, 'Abstand Türblatt-Plan', Math.hypot(d.bx - d.x, d.bz - d.z).toFixed(3));
      }
      await normal();
    } else if (modus === 'nah') { await waffeSetzen(waffenArg); await kam(0, 0.22, 4.5, process.argv[5] === 'zielen'); await sleep(2500); await frames(); for (const [w, h, d] of [[Math.PI / 2, 0.2, 1.4], [Math.PI, 0.3, 1.5], [0.8, 0.3, 1.5]]) { await frei(w, h, d, 35, null, 0.75); await shot(`nah_${held}_${waffenArg}_${Math.round(w * 10)}`); } }
    else if (modus === 'debug') { await waffeSetzen(waffenArg); await sleep(3000); await frames(); console.log(JSON.stringify(await A.ev(process.argv[5]))); await sleep(2500); await frames(); await shot('debug_' + held); console.log(JSON.stringify(A.logs.slice(-8))); }
    else if (modus === 'griff') {
      for (const w of (waffenArg || 'pistole,gewehr,schrot,messer,schlaeger').split(',')) {
        await waffeSetzen(w); await sleep(1200); await kam(0, 0.22, 4.5, false); await sleep(2500); await frames();
        for (const [zielen, name] of [[false, 'steht'], [true, 'zielt']]) {
          await kam(0, 0.22, 4.5, zielen); await sleep(1500); await frames();
          if (process.env.S1B_KURZ) { if (!zielen) continue; await normal(); await kam(0, 0.22, 4.5, true); await sleep(1200); await frames(); await shot(`${held}_${w}_spielkamera`); }   // Kurz: nur Zielen, Schulterkamera wie im Spiel + Seite + hinten
          await frei(Math.PI / 2, 0.7, 2.4, 40, null, 1.15); await shot(`${held}_${w}_${name}_seite`);
          if (process.env.S1B_KURZ) { await frei(0.8, 1.0, 2.4, 40, null, 1.15); await shot(`${held}_${w}_${name}_hinten`); continue; }
          await frei(Math.PI, 0.9, 2.4, 40, null, 1.15); await shot(`${held}_${w}_${name}_vorn`);
          await frei(0.8, 1.0, 2.4, 40, null, 1.15); await shot(`${held}_${w}_${name}_hinten`);
        }
        await normal();
      }
    } else if (modus === 'ego') {
      await A.ev('__z3d.kameraUmschalten()'); 
      for (const w of ['pistole', 'gewehr', 'schrot']) { await waffeSetzen(w); await A.ev('__z3d.steuerung.zielen = false'); await sleep(1500); await frames(); await shot(`ego_${held}_${w}`); await A.ev('__z3d.steuerung.zielen = true'); await sleep(1200); await frames(); await shot(`ego_${held}_${w}_zielen`); }
      await A.ev('__z3d.kameraUmschalten()');
    } else if (modus === 'stil') {   // Held mit Waffe in der Hand und die Zombie-Arten vor ihm (Blick von hinten wie im Spiel, danach von der Seite)
      const p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
      const typen = await A.ev('(async () => (await import("/gemeinsam/regeln.mjs")).ZOMBIE_TYPEN.length)()');
      await waffeSetzen(waffenArg || 'pistole'); await kam(0, 0.22, 4.5, true); await sleep(1500);
      const gr = Array.from({ length: typen }, (_, i) => ({ id: 'c' + i, typ: i, x: p.x + (i - (typen - 1) / 2) * 1.4, z: p.z - 4 - (i % 2) * 1.6, blick: 0, anim: [1, 3, 1, 2, 1, 3, 0][i % 7], lp: 20 }));
      await A.ev(`__z3d.probeSetzen(${JSON.stringify(gr)})`); await A.ev('__z3d.steuerung.egoModus = false'); await A.ev('__z3d.vorspulen(0.8)'); await sleep(800);
      await frei(0, 1.9, 4.2, 55, null, 1.0); await shot(`stil_${held}_hinten`);
      await frei(Math.PI / 2, 1.2, 9, 40, { x: p.x, y: p.y, z: p.z - 2 }, 1.0); await shot(`stil_${held}_seite`);
      await A.ev('__z3d.probeSetzen(0)'); await normal();
    } else if (modus === 'zombies') {
      let p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
      const typen = await A.ev('(async () => (await import("/gemeinsam/regeln.mjs")).ZOMBIE_TYPEN.length)()');
      const setze = async (liste, ziel, d, h, fov = 40, w = 0, hy = 1.0) => { await A.ev(`__z3d.probeSetzen(${JSON.stringify(liste)})`); await A.ev('__z3d.steuerung.egoModus = false'); await frei(w, h, d, fov, ziel, hy); await A.ev('__z3d.vorspulen(0.7)'); await sleep(900); await frames(2); };
      const reihe = anim => Array.from({ length: typen }, (_, i) => ({ id: 'p' + i, typ: i, x: p.x + (i - (typen - 1) / 2) * 1.5, z: p.z + 8, blick: Math.PI, anim, lp: 20 }));
      for (const [n, a] of [['gehen', 1], ['angreifen', 3], ['rennen', 2], ['stehen', 0], ['tot', 4]]) { await setze(reihe(a), { x: p.x, y: p.y, z: p.z + 8 }, 8.5, 1.0, 42); await shot('z_' + n + '_vorn'); }
      await A.ev('__z3d.vorspulen(0.3)'); await setze(reihe(1), { x: p.x, y: p.y, z: p.z + 8 }, 8.5, 1.0, 42, Math.PI / 2); await shot('z_gehen_seite');
      await normal(); await sleep(1500);
      // Stilvergleich: Held (Spielkamera von hinten) und davor 3 Zombies (Blick zum Helden)
      const gr = [0, 1, 2, 3, 4, 5, 6].slice(0, typen).map((t, i) => ({ id: 'c' + i, typ: t, x: p.x + (i - 3) * 1.5, z: p.z - 4.5 - (i % 2) * 1.5, blick: 0, anim: [1, 3, 1, 2, 1, 3, 0][i], lp: 20 }));
      await A.ev(`__z3d.probeSetzen(${JSON.stringify(gr)})`); await normal(); await A.ev('__z3d.steuerung.egoModus = false'); await kam(0, 0.25, 5.5, false); await sleep(1500); await A.ev('__z3d.vorspulen(0.8)'); await frames(3); await shot(`held_neben_zombies_${held}`);
      await frei(Math.PI, 1.2, 5, 50, null, 1.0); await shot(`held_vorn_zombies_${held}`);
      await A.ev('__z3d.probeSetzen(0)'); await normal();
    }
    console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
  }
} finally { chrome.beenden(); server.close?.(); process.exit(0); }
