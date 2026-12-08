// Testhilfen (keine Testdatei: Endung .mjs ohne .test)
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';

export const WELT_ORDNER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt');
export const welt = ladeWelt(WELT_ORDNER);
welt.kollision.setzeGrenze(null);   // 0.39.0: die älteren Tests prüfen die ganze Karte (auch Häuser hinter den Rändern); die Ränder prüft tests/raender.test.mjs mit welt.grenze

export function freierPort() {
  return new Promise((ok, fehl) => {
    const s = net.createServer(); s.once('error', fehl);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
  });
}
export async function bis(bedingung, ms = 5000) {
  const ende = Date.now() + ms;
  while (Date.now() < ende) { if (await bedingung()) return true; await new Promise(r => setTimeout(r, 25)); }
  return !!(await bedingung());
}
export const warte = ms => new Promise(r => setTimeout(r, ms));

// Offene Stelle ohne Haus/Baum im Umkreis (Meter), im Inneren der Karte – für Tests mit Zombies
export function offenerPlatz(radius = 12) {
  const k = welt.kollision;
  for (let i = -900; i <= 500; i += 5) for (let j = -800; j <= 620; j += 5) {   // 1,5-km-Karte (x −960…540, z −840…660): wie bisher die erste offene Stelle der Reihe nach
    let ok = !k.blockiert(i, j, radius);
    for (let a = 0; ok && a < 16; a++) { const w = a / 16 * Math.PI * 2; if (k.blockiert(i + Math.sin(w) * radius, j + Math.cos(w) * radius, 0.5) || !k.sichtfrei(i, j, i + Math.sin(w) * radius, j + Math.cos(w) * radius)) ok = false; }
    if (ok) return { x: i, z: j };
  }
  throw new Error('kein offener Platz');
}
