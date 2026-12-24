// Schuss in Third-Person (0.28.x): Die Kamera sitzt hinter der Figur. Früher ging ihr Ursprung an den Server, der alles über 4,5 m Abstand durch den Augenpunkt
// ersetzte → derselbe Strahl parallel versetzt (rund 0,6 m seitlich) → mittig anvisierte Zombies wurden verfehlt. Jetzt wandert der Ursprung auf dem Strahl bis
// zum Schützen (gemeinsam/schuss.mjs schussUrsprung). Geprüft ohne Netz (Geometrie, Wandfall) und im echten Chrome (5/15/30 m, Standard-, Höchstabstand, Zoom).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { schiesse, schussUrsprung } from '../gemeinsam/schuss.mjs';
import { SCHUSS_URSPRUNG_MAX } from '../gemeinsam/waffen.mjs';
import { freierPort, welt } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
const gelaende = { hoeheAn: () => 0 }, frei = { strahl: () => 1, sichtfrei: () => true, baeume: [] };

test('Ursprung wandert auf dem Strahl bis zum Schützen: gleicher Treffer wie vom Kamerapunkt, nah genug für den Server', () => {
  const auge = [0, 1.5, 0], ziele = [{ id: 1, x: 0.6, z: -15, typ: 0 }];
  for (const abstand of [2.3, 7, 40]) {
    const o = [0.6, 2.2, abstand], d = norm([0.6 - o[0], 1.15 - o[1], -15 - o[2]]), s = schussUrsprung({ o, d, auge, reichweite: 40, ziele, kollision: frei, gelaende });
    assert.deepEqual(s.d, d);
    assert.ok(Math.hypot(s.o[0] - auge[0], s.o[2] - auge[2]) < SCHUSS_URSPRUNG_MAX && Math.abs(s.o[1] - auge[1]) < 4, 'beim Schützen: ' + s.o);
    const vorher = schiesse({ o, d, auge, reichweite: 40, ziele, kollision: frei, gelaende }), nachher = schiesse({ o: s.o, d: s.d, auge, reichweite: 40, ziele, kollision: frei, gelaende });
    assert.equal(nachher.art, 'zombie'); assert.ok(Math.hypot(...nachher.punkt.map((c, i) => c - vorher.punkt[i])) < 1e-6);
    // Gegenprobe: derselbe Strahl vom Augenpunkt (früher, sobald die Kamera zu weit weg war) geht daneben
    assert.notEqual(schiesse({ o: auge, d, auge, reichweite: 40, ziele, kollision: frei, gelaende }).art, 'zombie');
  }
  // Kamera vor dem Schützen (Ego, ganz nah): nichts wird zurückgeschoben
  const o = [0, 1.65, 0], d = [0, 0, -1];
  assert.deepEqual(schussUrsprung({ o, d, auge, reichweite: 40, kollision: frei, gelaende }).o, o);
});

test('Wand zwischen Augenpunkt und Strahl: Schuss vom Augenpunkt auf den Fadenkreuzpunkt, nie durch die Wand', () => {
  const auge = [0, 1.5, 0], ziele = [{ id: 1, x: 0.6, z: -15, typ: 0 }], o = [0.6, 2.2, 7], d = norm([0, 1.15 - o[1], -22]);
  const schulterInWand = { ...frei, sichtfrei: () => false };
  const s = schussUrsprung({ o, d, auge, reichweite: 40, ziele, kollision: schulterInWand, gelaende });
  assert.deepEqual(s.o, auge);
  const r = schiesse({ o: s.o, d: s.d, auge, reichweite: 40, ziele, kollision: frei, gelaende });
  assert.equal(r.art, 'zombie', 'trifft, was das Fadenkreuz zeigt');
  // Wand quer vor dem Schützen (z = −5): der Fadenkreuzpunkt liegt auf ihr, der Zombie dahinter bleibt unversehrt
  const wand = { ...schulterInWand, strahl: (ax, az, bx, bz) => ((az - -5) * (bz - -5) < 0 ? (az - -5) / (az - bz) : 1) };
  const w = schussUrsprung({ o, d, auge, reichweite: 40, ziele, kollision: wand, gelaende });
  assert.equal(schiesse({ o: w.o, d: w.d, auge, reichweite: 40, ziele, kollision: wand, gelaende }).art, 'wand');
});

// Freie Bahn: 45 m hinter dem Schützen (Kamera) und 32 m davor ohne Haus, Baum, Fahrzeug; Gelände verdeckt die Sicht nicht
function freieBahn() {
  const k = welt.kollision, g = welt.gelaende;
  for (let x = -150; x <= 150; x += 4) for (let z = -150; z <= 150; z += 4) for (let n = 0; n < 16; n++) {
    const w = n / 16 * Math.PI * 2, dx = Math.sin(w), dz = Math.cos(w);
    if ([x - dx * 45, x + dx * 33, z - dz * 45, z + dz * 33].some(v => Math.abs(v) > 225) || k.blockiert(x, z, 2)) continue;
    let ok = true;
    for (const quer of [-1.5, 0, 1.5]) { const qx = -dz * quer, qz = dx * quer, a = [x - dx * 45 + qx, z - dz * 45 + qz], b = [x + dx * 33 + qx, z + dz * 33 + qz];
      ok &&= k.sichtfrei(...a, ...b) && !(k.baumStrahl(...a, ...b, () => true) < 1) && !(k.hind && k.hind.strahl(...a, ...b, () => true) < 1); }
    if (!ok) continue;
    const y0 = g.hoeheAn(x, z);
    for (let s = -45; ok && s <= 30; s++) { const h = g.hoeheAn(x + dx * s, z + dz * s) - y0; ok = Math.abs(h) < (s < 0 ? 0.6 : 0.35); }
    if (ok) return { x, z, dx, dz };
  }
  throw new Error('keine freie Bahn');
}

test('Browser: aus der Hüfte in Third-Person trifft das Fadenkreuz bei 5/15/30 m, auch bei Höchstabstand und beim Zielen', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort() });
  let halten;
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=schuetze&figur=susi&touch=0`);
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d?.netz.id && __z3d.fps > 1', 150000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), b = freieBahn();
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: b.x, z: b.z });
    la.w.plaetze[0] = { art: 'gewehr', mag: 30 }; la.w.aktiv = 1; la.w.aenderung = true;
    assert.ok(await A.warteBis(`__z3d.wk.art === 'gewehr' && Math.hypot(__z3d.netz.vor.x - ${b.x}, __z3d.netz.vor.z - ${b.z}) < 0.1`, 30000), 'am Platz mit Gewehr');
    await A.ev(`__z3d.steuerung.egoModus = false; __z3d.steuerung.yaw = ${Math.atan2(-b.dx, -b.dz)}; __z3d.steuerung.pitch = 0.05`);   // 0.99.133: neue Spieler starten in der Ego-Sicht
    // Blick drehen, bis der Kamerastrahl durch den Punkt p geht; liefert den restlichen Winkelfehler
    await A.ev(`window.__richten = async (p) => { const T = __z3d, st = T.steuerung, bild = () => new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); let rest = 9;
      for (let i = 0; i < 60 && rest > 0.001; i++) { st.kick = 0; await bild(); const k = T.wk.kameraStrahl(T.netz.vor), v = p.map((c, n) => c - k.o[n]), l = Math.hypot(...v), w = v.map(c => c / l);
        const dy = Math.atan2(-w[0], -w[2]) - Math.atan2(-k.d[0], -k.d[2]), dp = Math.asin(k.d[1]) - Math.asin(w[1]); rest = Math.hypot(dy, dp); st.yaw += Math.atan2(Math.sin(dy), Math.cos(dy)); st.pitch += dp; }
      return rest; }`);
    let z = null, ort = null;
    halten = setInterval(() => { if (z) Object.assign(z, { x: ort[0], z: ort[1], tempo: 0, steht: true, wechsel: 999, reakT: 99, taumelT: 0, ziel: null }); }, 10);
    const schuss = async () => {   // ein Schuss aus dem laufenden Spiel; true = der Server hat dem Zombie geschadet
      z.lp = z.lpMax = 1e7; la.w.plaetze[0].mag = 30; la.w.feuerT = 0; la.w.aenderung = true;
      assert.ok(await A.warteBis('__z3d.wk.magazin === 30 && __z3d.wk.feuerT <= 0', 20000));
      assert.equal(await A.ev(`(() => { const T = __z3d, v = T.netz.vor; return T.wk.schiessen({ x: v.x, y: T.gelaende.hoeheAn(v.x, v.z, v.ebene), z: v.z }); })()`), true);
      for (let i = 0; i < 200 && la.w.plaetze[0].mag === 30; i++) await sleep(20);
      assert.equal(la.w.plaetze[0].mag, 29, 'der Server hat den Schuss angenommen');
      return z.lp < 1e7;
    };
    const bericht = [];
    for (const [name, abstand, zielen] of [['Hüfte 7 m', 7, false], ['Hüfte 40 m (Höchstabstand)', 40, false], ['Zielen', 7, true]]) {
      for (const weit of [5, 15, 30]) {
        r.zombies.liste.clear(); ort = [b.x + b.dx * weit, b.z + b.dz * weit]; z = r.zombies.spawn(ort[0], ort[1], 0, 0, {}, 0);
        await A.ev(`(() => { const st = __z3d.steuerung; st.abstand = ${abstand}; st.zielen = ${zielen}; })()`);
        assert.ok(await A.warteBis(`__z3d.netz.zombies().some(q => String(q.id) === '${z.id}' && Math.hypot(q.x - ${ort[0]}, q.z - ${ort[1]}) < 0.05) && ${zielen ? '__z3d.wk.zielF > 0.995' : '__z3d.wk.zielF < 0.005'}`, 30000), 'Zombie sichtbar, Kamera ruhig');
        await sleep(400);
        const p = [ort[0], welt.gelaende.hoeheAn(...ort) + 1.15, ort[1]];
        assert.ok(await A.ev(`__richten(${JSON.stringify(p)})`) < 0.002, `${name}, ${weit} m: Fadenkreuz auf dem Zombie`);
        const neu = await schuss();
        // Gegenprobe wie früher: Kamerapunkt an den Server
        await A.ev('__z3d.wk.schussStrahl = pos => __z3d.wk.kameraStrahl(pos)'); await A.ev(`__richten(${JSON.stringify(p)})`);
        const alt = await schuss();
        await A.ev('delete __z3d.wk.schussStrahl');
        bericht.push(`${name}, ${weit} m: vorher ${alt ? 'Treffer' : 'daneben'}, jetzt ${neu ? 'Treffer' : 'daneben'}`);
        assert.ok(neu, `${name}, ${weit} m trifft\n${bericht.join('\n')}`);
        if (!zielen) assert.ok(!alt, `${name}, ${weit} m: früher daneben\n${bericht.join('\n')}`);
      }
    }
    console.log(bericht.join('\n'));
    assert.deepEqual(A.fehler, [], JSON.stringify(A.fehler));
  } finally { clearInterval(halten); chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
