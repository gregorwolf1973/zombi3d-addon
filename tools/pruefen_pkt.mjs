// Sichtprüfung einer Stelle in einem Level: PKT_LEVEL (Standard koenigsdorf), PKT_X/PKT_Z (Weltmitte), Bilder nach PKT_DIR; je Himmelsrichtung ein Bild aus Bodennähe.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const DIR = process.env.PKT_DIR || '/tmp/pkt', X = +(process.env.PKT_X ?? -400), Z = +(process.env.PKT_Z ?? 500), PORT = +(process.env.PKT_PORT || 2615), CDP = +(process.env.PKT_CDP || 9615);
const sleep = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(DIR, { recursive: true });
const dd = fs.mkdtempSync(path.join(os.tmpdir(), 'pkt-')); fs.writeFileSync(path.join(dd, 'einstellungen.json'), JSON.stringify({ level: process.env.PKT_LEVEL || 'koenigsdorf', spielart: { art: 'gefecht' } }));
const server = await starte({ port: PORT, leise: true, einstellungsDatei: path.join(dd, 'einstellungen.json'), optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=pkt&figur=mia&sprache=aus`, { breite: 960, hoehe: 540 });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000)) throw new Error('Start: ' + A.fehler.slice(0, 3));
  const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear();
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')");
  const h = r.welt.hoeheBei?.(X, Z) ?? 0; console.log('hoehe', h);
  Object.assign(la, { schutzT: 9999, lp: 100, x: X, z: Z, y: h });
  await sleep(6000);
  if (process.env.PKT_SCAN) console.log('SCAN', JSON.stringify(await A.ev(`(() => { const sc = __z3d.szene.scene, out = {}, X = ${X}, Z = ${Z}, V = new (__z3d.szene.kamera.position.constructor)();
    sc.traverse(o => { if (!o.isMesh && !o.isInstancedMesh) return; o.updateWorldMatrix(true, false); V.setFromMatrixPosition(o.matrixWorld); if (o.isInstancedMesh || o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere?.radius ?? 0;
      const w = o.isInstancedMesh ? null : V; if (o.isInstancedMesh) { const M = new (o.matrixWorld.constructor)(), P = V.clone(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); P.setFromMatrixPosition(M); if (Math.abs(P.x - X) < 60 && Math.abs(P.z - Z) < 60) { const k = (o.name || o.parent?.name || '?') + '|' + (o.material.name || o.material.map?.name || ''); out[k] = (out[k] || 0) + 1; } } return; }
      const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld); if (Math.abs(c.x - X) < 60 + r && Math.abs(c.z - Z) < 60 + r && r < 80) { const k = (o.name || o.parent?.name || '?') + '|' + (o.material.name || '') + '|' + (o.parent?.parent?.name || '') ; out[k] = (out[k] || 0) + 1; } });
    return out; })()`)));
  if (process.env.PKT_SRV) { const gef = []; const gesehen = new Set(), nah = (x, z) => Math.abs(x - X) < 90 && Math.abs(z - Z) < 90;
    const lauf = (o, pf, t) => { if (!o || typeof o !== 'object' || gesehen.has(o) || t > 4) return; gesehen.add(o);
      if (typeof o.x === 'number' && typeof o.z === 'number' && nah(o.x, o.z)) { gef.push(pf + ' ' + JSON.stringify(o, (k, v) => typeof v === 'object' && v && k !== '' && !Array.isArray(v) ? '{}' : v).slice(0, 160)); return; }
      if (o instanceof Map) { for (const [k, v] of o) lauf(v, pf + '[' + k + ']', t + 1); return; } if (o instanceof Set) { for (const v of o) lauf(v, pf + '{}', t + 1); return; }
      if (ArrayBuffer.isView(o)) return; for (const k of Object.keys(o)) { if (k === 'welt' || k === 'room' || k === 'clients') continue; try { lauf(o[k], pf + '.' + k, t + 1); } catch {} } };
    lauf(r, 'r', 0); console.log('SRV', gef.length); for (const g of gef.slice(0, 60)) console.log('  ', g); }
  if (process.env.PKT_SCAN2) console.log('SCAN2', JSON.stringify(await A.ev(`(() => { const sc = __z3d.szene.scene, out = [], X = ${X}, Z = ${Z};
    sc.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.geometry) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld), r = o.geometry.boundingSphere.radius;
      if (Math.abs(c.x - X) < 60 + r && Math.abs(c.z - Z) < 60 + r && !/Tree|Leaves|Grass|Rocks|Flowers|Bark/.test(o.material?.name || '')) out.push([o.name, o.parent?.name, o.material?.name, o.visible, +r.toFixed(0), +c.x.toFixed(0), +c.y.toFixed(0), +c.z.toFixed(0)].join('|')); }); return out; })()`)));
  // Mitte und vier Ecken des 100-m-Felds, je Blick zur Mitte und in die Gegenrichtung (yaw: Vorwärts = (-sin, -cos))
  const ST = process.env.PKT_STUFE; if (ST) await A.ev(`__z3d.szene.qualitaetSetzen('${ST}')`);
  const R = 40, pos = [['m', 0, 0], ['nw', -R, -R], ['no', R, -R], ['so', R, R], ['sw', -R, R]];
  for (const [n, dx, dz] of pos) for (const [k, yaw] of (n === 'm' ? [['a', 0], ['b', Math.PI / 2], ['c', Math.PI], ['d', -Math.PI / 2]] : [['z', Math.atan2(dx, dz) + Math.PI], ['w', Math.atan2(dx, dz)]])) {
    Object.assign(la, { x: X + dx, z: Z + dz, y: r.welt.hoeheBei?.(X + dx, Z + dz) ?? 0 }); await A.ev(`__z3d.steuerung.yaw = ${yaw}; __z3d.steuerung.pitch = 0.18`); await sleep(2500);
    const s = await A.rufe('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(path.join(DIR, `${process.env.PKT_VOR ?? ''}${n}${k}.jpg`), Buffer.from(s.result.data, 'base64')); }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }
