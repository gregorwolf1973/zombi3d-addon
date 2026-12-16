// 16.12. Verdeckung je Grafikstufe: Wie viel eines Menschen ist hinter Haselstrauch, Busch oder im Gras zu sehen? Eine leuchtende Tafel (0,6 × 1,8 m) steht hinter der Pflanze,
// gezählt werden ihre sichtbaren Bildpunkte je Höhenstreifen gegen dieselbe Tafel ohne Verdeckung. Aufruf: node tools/grafik_durchblick.mjs   STUFE=hoch|ultra ZAHL=12 BILD=<png>
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = +(process.env.PORT || 2881), ST = process.env.STUFE || 'hoch', ZAHL = +(process.env.ZAHL || 12);
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } }), chrome = await chromeStarten({ port: PORT + 1000, groesse: '1280,720' });
const schlaf = ms => new Promise(r => setTimeout(r, ms));
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=aus&qualitaet=${ST}`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), la = [...SpielRaum.alle].find(q => q.lauf.has(id)).lauf.get(id); la.schutzT = 9999; la.x = 100; la.z = 40;
  await A.ev(`(async () => { const T = await import('three'), z = __z3d, w = window; z.kameraFrei = true; z.tagNacht.festsetzen(12); w.T3 = T;
    w.STREIFEN = [[0, 0.4], [0.4, 0.8], [0.8, 1.2], [1.2, 1.8]]; w.tafeln = STREIFEN.map(([u, o]) => { const m = new T.Mesh(new T.PlaneGeometry(0.6, o - u), new T.MeshBasicMaterial({ color: 0xff00ff, side: T.DoubleSide, fog: false })); z.szene.scene.add(m); m.visible = false; return m; }); })()`);
  // Standorte: Haselsträucher, große Büsche und freie Wiese rund um den Johannisplatz
  const kol = SpielRaum.welt.kollision, hasel = [...kol.baeume.keys()].filter(k => kol.baumHasel[k]).map(k => kol.baeume[k]).filter(b => Math.hypot(b[0] - 100, b[1] - 40) < 160 && kol.baeumeBei(b[0], b[1], 5).length === 1).sort((a, b) => Math.hypot(a[0] - 100, a[1] - 40) - Math.hypot(b[0] - 100, b[1] - 40));
  const messen = async (x, z, weit, hinter, n, name, auge = 1.7) => {
    const summe = [0, 0, 0, 0], voll = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + 0.3;
      const r = await A.ev(`(async () => { const zz = __z3d, k = zz.szene.kamera, H = (x, z) => zz.gelaende.hoeheAn(x, z, 0), s = Math.sin(${a}), c = Math.cos(${a}), kx = ${x} - s * ${weit}, kz = ${z} - c * ${weit}, tx = ${x} + s * ${hinter}, tz = ${z} + c * ${hinter}, ty = H(tx, tz);
        k.position.set(kx, H(kx, kz) + ${auge}, kz); k.fov = 20; k.updateProjectionMatrix(); k.lookAt(tx, ty + 0.9, tz);
        tafeln.forEach((t, i) => { const [u, o] = STREIFEN[i]; t.position.set(tx, ty + (u + o) / 2, tz); t.rotation.y = ${a}; });
        const warte = n => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), cv = zz.szene.renderer.domElement, hilf = window.hilf ??= new OffscreenCanvas(cv.width, cv.height), g = hilf.getContext('2d', { willReadFrequently: true });
        const zaehl = async () => { await new Promise(r => requestAnimationFrame(() => { zz.szene.zeichnen(); g.drawImage(cv, 0, 0); r(); })); const d = g.getImageData(0, 0, hilf.width, hilf.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 110 && d[i + 2] > 110 && d[i + 1] < Math.min(d[i], d[i + 2]) * 0.55) n++; return n; };
        await warte(${i ? 12 : 60}); const aus = [], voll = []; for (const t of tafeln) { t.visible = true; t.material.depthTest = true; t.renderOrder = 0; t.material.transparent = false; aus.push(await zaehl()); t.material.depthTest = false; t.material.transparent = true; t.renderOrder = 9999; voll.push(await zaehl()); t.visible = false; } return [aus, voll]; })()`);
      r[0].forEach((v, j) => { summe[j] += v; voll[j] += r[1][j]; });
      if (process.env.BILD && i === 0) { await A.ev('tafeln.forEach(t => { t.visible = true; t.material.depthTest = true; t.material.transparent = false; t.renderOrder = 0; })'); await schlaf(400); await A.shot(process.env.BILD.replace('.png', '_' + name + '.png')); await A.ev('tafeln.forEach(t => { t.visible = false; })'); }
    }
    return summe.map((v, j) => (voll[j] ? Math.round(v / voll[j] * 100) : -1));
  };
  const zeile = (n, l) => console.log(ST.padEnd(8), n.padEnd(26), 'sichtbar in %: 0–0,4 m', l[0], '· 0,4–0,8', l[1], '· 0,8–1,2', l[2], '· 1,2–1,8', l[3]);
  const mittel = l => l[0].map((_, j) => Math.round(l.reduce((s, q) => s + q[j], 0) / l.length));
  const h = []; for (const b of hasel.slice(0, ZAHL)) { la.x = b[0] + 3; la.z = b[1]; await schlaf(1200); h.push(await messen(b[0], b[1], 14, 1.6, 4, 'hasel')); } zeile('Hasel (' + h.length + ')', mittel(h));
  for (const [x, z] of [[80, 20], [172, -46]]) { la.x = x; la.z = z; await schlaf(2500); for (const w of [12, 25, 35]) zeile(`Wiese ${x}/${z} ${w} m`, await messen(x, z, w, 0, 4, 'wiese' + w)); }
  for (const f of [...new Set(A.fehler ?? [])].slice(0, 5)) console.log('SEITE', String(f).slice(0, 600));
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }
