// Serverzeit je Tick der Zombie-Logik (ohne Netz) mit 60/100 Zombies um drei Spieler am Safehouse, fester Zufall.
// Aufruf: node tools/messen_ki.mjs [Wurzel des zu messenden Pakets (Standard ../zombi3d)] [aus]  – alle Gegner-Verhalten (P6) an, mit „aus“ abgeschaltet;
// ein älterer Stand ohne diese Verhalten ignoriert die Angabe. Alle 3 s verlieren ein paar Zombies ihr Ziel (Suchen) und einige werden getroffen (Umfallen, Kriechen).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const wurzel = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d'));
const lade = p => import(pathToFileURL(path.join(wurzel, p)).href);
const { ladeWelt } = await lade('server/welt.mjs'), { ZombieSystem } = await lade('server/zombies.mjs'), { ausOptionen } = await lade('server/einstellungen.mjs');
const welt = ladeWelt(path.join(wurzel, 'client', 'welt'));
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const aus = process.argv[3] === 'aus';
const gegner = Object.fromEntries(['einkreisen', 'haken', 'sprung', 'trefferfolgen', 'rollen', 'suchen', 'regie'].map(k => [k, !aus]));
function messen(n, seed) {
  const rnd = mulberry(seed), s = new ZombieSystem({ welt, einst: ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, gegner: aus ? gegner : { ...gegner, schleicher: 10, kreischer: 5, brecher: 6, lauerer: 6 } }), rnd });
  s.nachschubAn = false;
  const st = welt.start[0];
  const sp = new Map([0, 1, 2].map(i => ['s' + i, { x: welt.start[i].x, z: welt.start[i].z, ebene: 0, anim: 'gehen', blick: 0, lp: 100, zielt: 0 }]));
  const spawnen = () => { while (s.lebend < n) { const w = rnd() * Math.PI * 2, d = 8 + rnd() * 35, x = st.x + Math.sin(w) * d, z = st.z + Math.cos(w) * d; if (welt.kollision.blockiert(x, z, 0.5) || welt.innen?.hausAn(x, z) >= 0) continue; const o = s.spawn(x, z); if (rnd() < 0.7) { o.ziel = 's' + Math.floor(rnd() * 3); o.reakT = 0; } } };
  spawnen();
  const zeiten = [];
  for (let t = 0; t < 1400; t++) {
    let i = 0;
    for (const p of sp.values()) {   // die Spieler gehen kleine Runden und schauen sich um (zielen abwechselnd)
      const w = t * 0.05 * 0.4 + i * 2, nx = p.x + Math.sin(w) * 0.06, nz = p.z + Math.cos(w) * 0.06;
      [p.x, p.z] = welt.kollision.bewege(p.x, p.z, nx, nz, 0.3, 0); p.blick = w * 2; p.zielt = (t + i * 40) % 120 < 60 ? 1 : 0; i++;
    }
    if (t % 60 === 59) {
      const l = [...s.liste.values()].filter(z => !z.tot);
      for (let k = 0; k < 5; k++) { const o = l[Math.floor(rnd() * l.length)]; o.ziel = null; o.punkt = { x: o.x + 1, z: o.z, e: o.ebene ?? 0 }; o.punktSuche = true; }
      for (let k = 0; k < 4; k++) { const o = l[Math.floor(rnd() * l.length)]; s.treffer(o, 30, st.x, st.z, 's0', { bein: k % 2 ? 30 : 0 }); }
      spawnen();
    }
    const a = performance.now(); s.schritt(0.05, sp, () => {}); const b = performance.now();
    if (t >= 200) zeiten.push(b - a);
  }
  zeiten.sort((a, b) => a - b);
  return { mittel: zeiten.reduce((a, b) => a + b, 0) / zeiten.length, p95: zeiten[Math.floor(zeiten.length * 0.95)], max: zeiten.at(-1) };
}
messen(60, 1);   // warmlaufen
for (const n of [60, 100]) {
  const r = [1, 2, 3].map(seed => messen(n, seed)), m = k => (r.reduce((a, b) => a + b[k], 0) / r.length).toFixed(2);
  console.log(`${n} Zombies: Mittel ${m('mittel')} ms, p95 ${m('p95')} ms, Höchstwert ${m('max')} ms je Tick`);
}
