// Messung Zombie-Wege auf der echten Karte: Ankunft, Hänger, seitliches Pendeln, Rechenzeit je Server-Tick.
// Aufruf: node tools/messen_wege.mjs [Ordner mit server/ und gemeinsam/] [--nur=wege|last]   (Vorgabe: zombi3d; so lässt sich auch ein alter Stand messen)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
const basis = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) ?? path.join(hier, '..', 'zombi3d'));
const nur = process.argv.find(a => a.startsWith('--nur='))?.slice(6);
const lade = p => import(pathToFileURL(path.join(basis, p)).href);
const { ladeWelt } = await lade('server/welt.mjs');
const { ZombieSystem } = await lade('server/zombies.mjs');
const { ausOptionen } = await lade('server/einstellungen.mjs');
const { laermHoeren } = await lade('server/zombie_ki.mjs');
const welt = ladeWelt(path.join(hier, '..', 'zombi3d', 'client', 'welt'));
const k = welt.kollision, inn = welt.innen;
for (const t of inn.tueren.values()) if (t.haus && !t.fenster) inn.setzeTuer(t.id, 1);   // Haustüren offen: gemessen wird das Laufen, nicht das Aufbrechen

const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const draussen = (x, z, r = 0.5) => !k.blockiert(x, z, r) && inn.hausAn(x, z) < 0;

// Vergleichsweg (0,5-m-Raster, Körperradius 0,35, bis 70 m um das Ziel): Länge in m je Zelle – nur Starts, von denen das Ziel wirklich erreichbar ist
function referenz(ziel) {
  const staemme = k.staemme; k.staemme = [];   // liegende Stämme zählen im Vergleichsweg als übersteigbar
  const ST = 0.5, R = 70, n = 2 * R / ST + 1, f = new Float32Array(n * n).fill(-1), frei = new Int8Array(n * n);
  const geht = c => { if (!frei[c]) frei[c] = k.blockiert(ziel.x - R + (c % n) * ST, ziel.z - R + Math.floor(c / n) * ST, 0.35) ? 2 : 1; return frei[c] === 1; };
  const eimer = [[(R / ST) * n + R / ST]]; f[eimer[0][0]] = 0;
  for (let w = 0; w < eimer.length; w++) for (const c of eimer[w] ?? []) {
    if (Math.floor(f[c] / 5) < w) continue;
    const i = c % n, j = Math.floor(c / n);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj, m = b * n + a; if ((!di && !dj) || a < 0 || b < 0 || a >= n || b >= n || !geht(m)) continue;
      if (di && dj && (!geht(j * n + a) || !geht(b * n + i))) continue;
      const v = f[c] + (di && dj ? 7 : 5); if (v > 1500 || (f[m] >= 0 && f[m] <= v)) continue;
      f[m] = v; (eimer[Math.floor(v / 5)] ??= []).push(m);
    }
  }
  k.staemme = staemme;
  return (x, z) => { const i = Math.round((x - ziel.x + R) / ST), j = Math.round((z - ziel.z + R) / ST); const v = i >= 0 && j >= 0 && i < n && j < n ? f[j * n + i] : -1; return v < 0 ? -1 : v / 10; };
}

function ziele(rnd) {
  const aus = { offen: [], hinter: [], haus: [], wald: [], fallholz: [] };
  const wahl = (l, n) => { const a = l.slice(); const r = []; while (r.length < n && a.length) r.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return r; };
  const zufall = () => ({ x: (rnd() - 0.5) * 420, z: (rnd() - 0.5) * 420 });
  while (aus.offen.length < 10) { const p = zufall(); if (draussen(p.x, p.z, 3)) aus.offen.push(p); }
  const haeuser = [...k.polys.filter(p => !p.tot), ...inn.haeuser.map(h => ({ x0: h.bbox[0], x1: h.bbox[2], z0: h.bbox[1], z1: h.bbox[3] }))].filter(p => p.x1 - p.x0 > 6 && p.x1 - p.x0 < 25 && Math.abs(p.x0) < 200 && Math.abs(p.z0) < 200);
  for (const p of wahl(haeuser, 60)) { if (aus.hinter.length >= 12) break; const z = { x: p.x1 + 2, z: (p.z0 + p.z1) / 2, von: { x: p.x0 - 14, z: (p.z0 + p.z1) / 2 } }; if (draussen(z.x, z.z)) aus.hinter.push(z); }
  for (const p of wahl(inn.zombiePlaetze().filter(q => !q.ebene && !k.blockiert(q.x, q.z, 0.4) && Math.abs(q.x) < 220 && Math.abs(q.z) < 220), 12)) aus.haus.push({ x: p.x, z: p.z, drin: true });
  for (let v = 0; v < 20000 && aus.wald.length < 12; v++) { const p = zufall(); if (draussen(p.x, p.z, 0.8) && k.baeume.filter(b => Math.hypot(b[0] - p.x, b[1] - p.z) < 7).length >= 5 && aus.wald.every(q => Math.hypot(q.x - p.x, q.z - p.z) > 15)) aus.wald.push(p); }
  // Fallholz: wie wald, vorher werden dort alle Bäume im Umkreis von 16 m umgelegt (kreuz und quer)
  for (let v = 0; v < 20000 && aus.fallholz.length < 6; v++) { const p = zufall(), nah = k.baeume.filter(b => Math.hypot(b[0] - p.x, b[1] - p.z) < 10).length; if (draussen(p.x, p.z, 0.8) && nah >= 6 && [...aus.wald, ...aus.fallholz].every(q => Math.hypot(q.x - p.x, q.z - p.z) > 45)) aus.fallholz.push({ ...p, faellen: true }); }
  return aus;
}
// Bäume um p umlegen und das Wegfeld dort nachziehen (wie server/zerstoerung.mjs)
function umlegen(p, rnd) {
  k.baeume.forEach((b, i) => { if (Math.hypot(b[0] - p.x, b[1] - p.z) < 16 && k.baumFaellen(i, rnd() * Math.PI * 2)) welt.wegfeld.neuBerechnen(b[0], b[1], 8); });
}

const KI_NUR_WEG = { einkreisen: false, haken: false, sprung: false, trefferfolgen: false, rollen: false, suchen: false, regie: false };
function einzel(ziel, start, soll, art, lockvogel, nr) {
  const s = new ZombieSystem({ welt, einst: ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, gegner: KI_NUR_WEG }), rnd: mulberry(100 + nr) }); s.nachschubAn = false;
  const z = s.spawn(start.x, start.z, s.arten()[nr % s.arten().length]); z.blick = Math.atan2(ziel.x - start.x, ziel.z - start.z); z.tempoF = 1; z.steht = true; z.wechsel = 999;
  const p = art === 'jagd' ? ziel : lockvogel, sp = new Map(p ? [['s0', { x: p.x, z: p.z, anim: 'stehen', ebene: 0, blick: 0, zielt: 0, lp: 100 }]] : []);
  if (art === 'jagd') { z.ziel = 's0'; z.reakT = 0; } else z.punkt = { x: ziel.x, z: ziel.z, e: 0 };
  const grenze = soll / 3 * 2 + 25, DT = 0.05;
  const r = { ok: false, haenger: 0, wende: 0, drehung: 0, strecke: 0, zeit: 0, soll, zumSpieler: false };
  let mx = z.x, mz = z.z, mt = 0, hw = null, hd = 0, haemmert = false;
  for (let t = 0; t < grenze; t += DT) {
    const x = z.x, y = z.z; s.schritt(DT, sp, () => {});
    const dx = z.x - x, dz = z.z - y, l = Math.hypot(dx, dz); r.strecke += l; r.zeit = t;
    if (l > 0.02) { const w = Math.atan2(dx, dz); if (hw !== null) { const d = Math.atan2(Math.sin(w - hw), Math.cos(w - hw)); r.drehung += Math.abs(d); if (Math.abs(d) > 0.08) { if (hd && Math.sign(d) !== hd) r.wende++; hd = Math.sign(d); } } hw = w; }
    const d = Math.hypot(z.x - ziel.x, z.z - ziel.z);
    if (d <= (art === 'jagd' ? 1.7 : 2.5) && (z.ebene ?? 0) === 0 && k.sichtfrei(z.x, z.z, ziel.x, ziel.z)) { r.ok = true; break; }
    if (z.haemmertT > 0) haemmert = true;
    mt += DT; if (mt >= 1) { if (Math.hypot(z.x - mx, z.z - mz) < 0.3 && !haemmert && d > 2.5) r.haenger++; mx = z.x; mz = z.z; mt = 0; haemmert = false; }
  }
  if (!r.ok && lockvogel && art !== 'jagd') r.zumSpieler = Math.hypot(z.x - lockvogel.x, z.z - lockvogel.z) < Math.hypot(z.x - ziel.x, z.z - ziel.z) && Math.hypot(z.x - lockvogel.x, z.z - lockvogel.z) < 25;
  return r;
}

if (nur !== 'last') {
  const rnd = mulberry(11), alle = ziele(rnd), faelle = [];
  const wirr = mulberry(23);
  for (const ziel of alle.fallholz) { while (k.blockiert(ziel.x, ziel.z, 0.5)) ziel.x += 0.7; }
  for (const [gruppe, liste] of Object.entries(alle)) for (const ziel of liste) {
    if (ziel.faellen) { umlegen(ziel, wirr); for (let i = 0; i < 40 && k.blockiert(ziel.x, ziel.z, 0.5); i++) ziel.x += 0.5; }
    const ref = referenz(ziel), starts = [];
    const nimm = (x, z) => { const s = ref(x, z); if (draussen(x, z) && s > 12) starts.push({ x, z, soll: s }); };
    if (ziel.von) for (const dz of [-2, 0, 2]) nimm(ziel.von.x, ziel.von.z + dz);
    for (let v = 0; v < 400 && starts.length < 8; v++) { const w = rnd() * Math.PI * 2, d = 18 + rnd() * 32; nimm(ziel.x + Math.sin(w) * d, ziel.z + Math.cos(w) * d); }
    let lock = null; for (let v = 0; v < 200 && !lock; v++) { const w = rnd() * Math.PI * 2, x = ziel.x + Math.sin(w) * 75, z = ziel.z + Math.cos(w) * 75; if (draussen(x, z, 1) && Math.abs(x) < 230 && Math.abs(z) < 230) lock = { x, z }; }
    for (const s of starts) faelle.push({ gruppe, ziel, start: s, lock });
  }
  console.log(`Basis ${basis}: ${faelle.length} Läufe je Art`);
  console.log('Art       Ziel    Läufe  Ankunft  zumSpieler  Hänger/Lauf  ≥3 s Hänger  Wenden/10 m  Drehung rad/m  Weg/Soll');
  for (const art of ['jagd', 'geraeusch']) {
    const je = {};
    faelle.forEach((f, nr) => (je[f.gruppe] ??= []).push(einzel(f.ziel, f.start, f.start.soll, art, f.lock, nr)));
    je.alle = Object.values(je).flat();
    for (const [g, l] of Object.entries(je)) {
      const sum = f => l.reduce((a, r) => a + f(r), 0), ok = l.filter(r => r.ok), pz = v => (100 * v / l.length).toFixed(1).padStart(5) + ' %';
      console.log(`${art.padEnd(9)} ${g.padEnd(7)} ${String(l.length).padStart(5)}  ${pz(ok.length)}  ${pz(l.filter(r => r.zumSpieler).length)}  ${(sum(r => r.haenger) / l.length).toFixed(2).padStart(11)}  ${pz(l.filter(r => r.haenger >= 3).length).padStart(11)}  ${(sum(r => r.wende) / sum(r => r.strecke) * 10).toFixed(2).padStart(11)}  ${(sum(r => r.drehung) / sum(r => r.strecke)).toFixed(3).padStart(13)}  ${(ok.reduce((a, r) => a + r.strecke / r.soll, 0) / (ok.length || 1)).toFixed(2).padStart(8)}`);
    }
  }
  k.baeumeStellen(); for (const p of alle.fallholz) welt.wegfeld.neuBerechnen(p.x, p.z, 28);
}

// Last: 3 Spieler in Bewegung, 80 Zombies mit allen Verhalten, Horden und Lärm; Zeit je Server-Tick (20 Hz)
if (nur !== 'wege') for (const seed of [5, 6, 7]) {
  const rnd = mulberry(seed), e = ausOptionen({});
  Object.assign(e, { zombiesGrund: 80, zombiesJeSpieler: 0, hordeJeSpieler: 8, hordeStartS: 20, hordeAbstandS: 60 });
  const s = new ZombieSystem({ welt, einst: e, rnd });
  const frei = () => { for (;;) { const x = (rnd() - 0.5) * 200, z = (rnd() - 0.5) * 200; if (draussen(x, z, 1)) return { x, z }; } };
  const m = frei(), sp = new Map([0, 1, 2].map(i => ['s' + i, { x: m.x + i, z: m.z, anim: 'gehen', ebene: 0, blick: 0, zielt: 0, lp: 100, richt: 0 }]));
  const zeiten = []; let jaeger = 0;
  for (let t = 0; t < 3600; t++) {
    for (const p of sp.values()) { if (t % 100 === 0) { p.richt = rnd() * Math.PI * 2; p.anim = rnd() < 0.3 ? 'rennen' : 'gehen'; } const v = p.anim === 'rennen' ? 5 : 1.8, [x, z] = k.bewege(p.x, p.z, p.x + Math.sin(p.richt) * v * 0.05, p.z + Math.cos(p.richt) * v * 0.05); if (x === p.x && z === p.z) p.richt = rnd() * Math.PI * 2; p.x = x; p.z = z; p.ebene = k.ebeneNach(x, z, 0); }
    if (t % 60 === 0) { const p = sp.get('s' + (t / 60) % 3); laermHoeren([...s.liste.values()], p.x, p.z, 55, rnd, null, false, 0, s); }
    const a = performance.now(); s.schritt(0.05, sp, () => {}); zeiten.push(performance.now() - a);
    if (t % 100 === 0) for (const z of s.liste.values()) if (!z.tot && z.ziel) jaeger++;
  }
  zeiten.splice(0, 100); zeiten.sort((a, b) => a - b);
  const q = f => zeiten[Math.floor(f * (zeiten.length - 1))].toFixed(2);
  console.log(`Last (Saat ${seed}): ${s.lebend} Zombies, im Mittel ${(jaeger / 36).toFixed(0)} Jäger · ms je Tick: Mittel ${(zeiten.reduce((a, b) => a + b, 0) / zeiten.length).toFixed(2)}, Median ${q(0.5)}, 95 % ${q(0.95)}, 99 % ${q(0.99)}, max ${q(1)}`);
}
