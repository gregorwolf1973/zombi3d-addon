// 0.97 Sichtprüfung Hinlegen/Aufstehen aus Bewegungsaufnahmen (client/lagewechsel.mjs): je Figur eine Bildleiste (Seitenansicht, oben Aufstehen, unten Hinlegen, je 8 Bilder)
// und eine Folge aus der Dritte-Person-Ansicht des Spielers (Taste Y). Eigener Server und Chrome (Port per PORT, Vorgabe 2671; Chrome PORT + 1000).
// Aufruf: node tools/pruefen_aufstehen.mjs <bilderordner> [figur,figur,…]   (Vorgabe bw_m5,g_s1,soldat,jana)
import fs from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { waffeGeben } from '../zombi3d/server/superuser.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';

const DIR = process.argv[2] || 'bilder_aufstehen', FIGUREN = (process.argv[3] || 'bw_m5,g_s1,soldat,jana').split(','), PORT = +(process.env.PORT || 2671);
const NUR_SPIEL = process.env.NUR === 'spiel', OHNE_SPIEL = process.env.NUR === 'leisten' || process.env.NUR === 'nah';
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Probe&figur=${process.env.HELD || 'jana'}&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d?.netz?.id', 180000)) throw new Error('Start: ' + A.fehler.slice(0, 3));
  const r = [...SpielRaum.alle].at(-1), id = await A.ev('__z3d.netz.id'), la = r.lauf.get(id), o = offenerPlatz(20);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: 0 }); la.suUnsterblich = true;
  waffeGeben(la, 'gewehr');
  await A.ev("__z3d.szene.qualitaetSetzen?.('mittel')"); await A.warteBis('__z3d.fps > 1', 120000); await sleep(2500);
  await A.ev(`(() => { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }'; document.head.append(st); })()`);
  // Seite: Figur aufbauen und schrittweise bewegen (window.__pa); Bilder per Bildschirmfoto mit Ausschnitt, zusammengesetzt mit sharp
  await A.ev(`(async () => {
    const T = __z3d, THREE = await import('three'), { Figur, figurLaden } = await import('./figur.mjs'), LW = await import('./lagewechsel.mjs'), SP = await import('./soldatpose.mjs');
    await LW.lageBewegungLaden(); T.kameraFrei = true;
    const p = T.eigene.gruppe.position, x = p.x + 6, z = p.z + 3, y = T.gelaende.hoeheAn(x, z, 0), blick = Math.PI / 2, ziel = new THREE.Vector3();
    let fig = null, st = null;
    const schritt = dt => {
      fig.setzeAnim('stehen', { waffe: 'gewehr', zielt: st.lage === 2, richtung: 'vor' }); fig.setzePose(x, y, z, blick); fig.aktualisieren(dt);
      fig.haltungAnwenden(dt, ziel.set(x + Math.sin(blick) * 30, y + 1.4, z + Math.cos(blick) * 30), st.lage === 2);
      const soll = LW.lageWechsel(fig, st.lw, st.lage, dt), g = SP.lageGewichte(st.lw, soll, dt, false);
      SP.weicheLage(fig, g.k, g.l, y, blick); LW.lageWechselAnwenden(fig, x, y, z, blick, g.l);
    };
    window.__pa = {
      auf: LW.AUFSTEHEN_S, ab: LW.HINLEGEN_S,
      async neu(name, seite = 1) {
        fig?.gruppe.removeFromParent();
        fig = new Figur(await figurLaden(name), '', T.waffenModelle); fig.lageExtern = true; fig.waffeSetzen('gewehr'); T.szene.scene.add(fig.gruppe); st = { lw: { k: 0, l: 0 }, lage: 2 };
        const c = T.szene.kamera; this.kam = () => { c.position.set(x - 0.1, y + 0.95, z - 3.3 * seite); c.lookAt(x - 0.1, y + 0.8, z); c.updateMatrixWorld(); }; this.kam();
        const ecke = v => { const q = v.clone().project(c); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; };
        const [ax, ay] = ecke(new THREE.Vector3(x + 1.35, y + 2.0, z)), [bx, by] = ecke(new THREE.Vector3(x - 1.35, y - 0.1, z));
        return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
      },
      lage(l) { st.lage = l; },
      nah(art) {   // Nahaufnahme der Liegehaltung: 'seite' (von links), 'vorn' (schräg von vorn), 'rechts'
        const c = T.szene.kamera, v = { seite: [-1.7, 0.45, 0.35], rechts: [1.7, 0.45, 0.35], vorn: [-0.9, 0.55, 1.6], profil: [1.25, 0.35, 0.6], kopf: [-0.25, 0.5, 1.5] }[art], s = Math.sin(blick), co = Math.cos(blick);
        const dx = v[0] * co + v[2] * s, dz = -v[0] * s + v[2] * co;
        this.kam = () => { c.position.set(x + dx, y + v[1], z + dz); const n = art === 'profil' || art === 'kopf' ? 0.6 : 0.35; c.lookAt(x + s * n, y + 0.3, z + co * n); c.updateMatrixWorld(); }; this.kam();
        return { x: 340, y: 160, width: 600, height: 400 };
      },
      waffe() { const u = fig.waffenObjekt?.userData ?? {}; const w = (o) => o ? o.getWorldPosition(new THREE.Vector3()).toArray().map((v, i) => +(v - [x, y, z][i]).toFixed(3)) : null; const k = n => { let r; fig.gruppe.traverse(o => { if (o.isBone && o.name === n) r = o; }); return r; };
        return { hintenX: u.hintenX, vorneX: u.vorneX, griffP: u.griffP?.toArray(), skala: u.skala, vorder: u.vorder?.position?.toArray?.() ?? u.vorder, muendung: w(u.muendung), schulterR: w(k('RightArm')), ellR: w(k('RightForeArm')), handR: w(k('RightHand')), schulterL: w(k('LeftArm')), ellL: w(k('LeftForeArm')), handL: w(k('LeftHand')), kopf: w(k('Head')), waffe: w(fig.waffenObjekt) }; },
      hoehen() { const aus = {}; fig.gruppe.updateMatrixWorld(true); fig.gruppe.traverse(o => { if (o.isBone && /^(Hips|Spine2|Head|(Left|Right)(Leg|Foot|ToeBase|ForeArm|Hand))$/.test(o.name)) aus[o.name] = +(o.getWorldPosition(new THREE.Vector3()).y - y).toFixed(3); }); return aus; },
      lauf(s) { for (let t = 0; t < s - 1e-6; t += 1 / 60) schritt(1 / 60); return fig.lwx?.art ?? '-'; },
      rahmen() { this.kam(); return new Promise(res => requestAnimationFrame(() => { this.kam(); requestAnimationFrame(res); })); },
    };
  })()`);
  const sharp = (await import('sharp')).default, B = 300;
  const bild = async (clip, text) => {
    await A.ev('__pa.rahmen()');
    const r = await A.rufe('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
    if (process.env.EINZELN) { fs.mkdirSync(path.join(DIR, 'einzeln'), { recursive: true }); fs.writeFileSync(path.join(DIR, 'einzeln', text.replace(/[^\w.]+/g, '_') + '.png'), Buffer.from(r.result.data, 'base64')); }
    const svg = Buffer.from(`<svg width="${B}" height="${B}"><rect x="0.5" y="0.5" width="${B - 1}" height="${B - 1}" fill="none" stroke="#666"/><text x="6" y="18" font-size="15" font-family="sans-serif">${text}</text></svg>`);
    return sharp(Buffer.from(r.result.data, 'base64')).resize(B, B, { fit: 'fill' }).composite([{ input: svg }]).png().toBuffer();
  };
  if (process.env.NUR === 'nah') {   // Liegehaltung im Anschlag aus der Nähe, je Figur drei Ansichten
    const teile = []; let zeile = 0;
    for (const name of FIGUREN) {
      await A.ev(`__pa.neu(${JSON.stringify(name)}, 1)`); await A.ev('__pa.lauf(1.5)');
      if (process.env.MESSEN) console.log(name, JSON.stringify(await A.ev('__pa.hoehen()')), JSON.stringify(await A.ev('__pa.waffe()')));
      let sp = 0; for (const art of ['seite', 'vorn', 'rechts', 'profil', 'kopf']) { const clip = await A.ev(`__pa.nah('${art}')`); teile.push({ input: await bild(clip, `${name} ${art}`), left: sp++ * B, top: zeile * B }); }
      zeile++;
    }
    await sharp({ create: { width: B * 5, height: B * zeile, channels: 3, background: '#fff' } }).composite(teile).png().toFile(path.join(DIR, 'nah.png'));
  }
  if (!NUR_SPIEL && process.env.NUR !== 'nah') for (const name of FIGUREN) {
    const teile = [];
    for (const seite of [1, -1]) {   // von links und von rechts (die rechte Hand mit dem Gewehr)
      const clip = await A.ev(`__pa.neu(${JSON.stringify(name)}, ${seite})`), auf = await A.ev('__pa.auf'), ab = await A.ev('__pa.ab'), n = 8;
      await A.ev('__pa.lauf(1.5)'); if (process.env.MESSEN) console.log(name, 'liegt', JSON.stringify(await A.ev('__pa.hoehen()')), JSON.stringify(await A.ev('__pa.waffe()'))); await A.ev('__pa.lage(0)');
      let t = 0; for (let i = 0; i < n; i++) { const s2 = i / (n - 1) * (auf + 0.3); await A.ev(`__pa.lauf(${s2 - t})`); t = s2; teile.push({ input: await bild(clip, `${name} auf ${t.toFixed(2)} s${seite < 0 ? ' r' : ''}`), left: i * B, top: (seite < 0 ? 2 : 0) * B }); if (process.env.MESSEN && seite > 0) console.log(name, 'auf', t.toFixed(2), JSON.stringify(await A.ev('__pa.hoehen()'))); }
      await A.ev('__pa.lauf(1.0)'); await A.ev('__pa.lage(2)');
      t = 0; for (let i = 0; i < n; i++) { const s2 = i / (n - 1) * (ab + 0.4); await A.ev(`__pa.lauf(${s2 - t})`); t = s2; teile.push({ input: await bild(clip, `${name} ab ${t.toFixed(2)} s${seite < 0 ? ' r' : ''}`), left: i * B, top: ((seite < 0 ? 2 : 0) + 1) * B }); }
    }
    await sharp({ create: { width: B * 8, height: B * 4, channels: 3, background: '#fff' } }).composite(teile).png().toFile(path.join(DIR, `leiste_${name}.png`));
    console.log('Leiste', name);
  }
  if (!OHNE_SPIEL) {   // Dritte-Person-Ansicht: der Spieler legt sich mit Y hin und steht wieder auf
    await A.ev(`(() => { const T = __z3d; T.kameraFrei = false; T.steuerung.egoModus = false; T.steuerung.abstand = 3; T.steuerung.yaw = Math.PI * (+'${process.env.YAW || 0.75}'); T.steuerung.pitch = -0.15; })()`); await sleep(1500);
    const folge = async (vor, n, abstand) => { for (let i = 0; i < n; i++) { await A.shot(path.join(DIR, `spiel_${vor}_${i}.png`)); await sleep(abstand); } };
    await A.ev('__z3d.steuerung.liegt = true'); await folge('ab', 6, 330);
    await sleep(1200); await A.shot(path.join(DIR, 'spiel_liegt.png'));
    if (process.env.MESSEN) console.log('Spieler liegt', JSON.stringify(await A.ev(`(() => { const f = __z3d.eigene, o = f.lageOrt, aus = { anim: f.anim, anschlag: !!f.anschlag, liegt: !!f.liegt, gy: +(f.gruppe.position.y - o.y).toFixed(3), rx: +f.gruppe.rotation.x.toFixed(3), lw: f.lw, art: f.lwx?.art }; f.gruppe.updateMatrixWorld(true); const v = new f.gruppe.position.constructor(); f.gruppe.traverse(k => { if (k.isBone && /^(mixamorig:?)?(Hips|Head|LeftToeBase|RightToeBase|LeftLeg|Spine2)$/.test(k.name)) aus[k.name] = +(k.getWorldPosition(v).y - o.y).toFixed(3); }); let p = f.koerper.parent, kette = []; for (let k = f.koerper; k && k !== f.gruppe; k = k.parent) kette.push(k.name + ':' + k.position.y.toFixed(2)); aus.kette = kette.join(' < '); return aus; })()`)));
    await A.ev('__z3d.steuerung.egoModus = true'); await sleep(800); await A.shot(path.join(DIR, 'spiel_ego_liegt.png'));   // Ich-Ansicht im Liegen
    await A.ev('__z3d.steuerung.egoModus = false'); await sleep(800);
    await A.ev('__z3d.steuerung.liegt = false'); await folge('auf', 8, 330);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 5)), JSON.stringify(A.logs.filter(l => /Lagewechsel/.test(l)).slice(0, 3)));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }
