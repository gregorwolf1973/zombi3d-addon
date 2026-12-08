// Gemeinsames für die Tests der Gegner-Verhalten (P6): fester Zufall, Zombie-System ohne Nachschub mit nur den verlangten Verhalten
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

export { welt, offenerPlatz };
export const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function sys(gegner = {}, seed = 3, optionen = {}) {
  const s = new ZombieSystem({ welt, einst: ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, gegner, ...optionen }), rnd: mulberry(seed) });
  s.nachschubAn = false; return s;
}
export const spieler = (...l) => new Map(l.map((p, i) => ['s' + i, { anim: 'stehen', ebene: 0, blick: 0, zielt: 0, lp: 100, ...p }]));
export const lauf = (s, sp, sek, schaden = () => {}, je = null) => { for (let t = 0; t < Math.round(sek / 0.05); t++) { s.schritt(0.05, sp, schaden); je?.(t * 0.05); } };
export const entf = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Zombie, der s0 jagt (ohne Reaktionsverzug)
export function jaeger(s, x, z, ziel = 's0', typ = undefined) { const o = s.spawn(x, z, typ ?? s.arten()[0]); o.ziel = ziel; o.reakT = 0; return o; }
