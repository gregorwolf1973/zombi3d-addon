// Genaue Rechenwerte (Meter, Bogenmaß) bleiben im Laufzeit-Objekt des Servers; ins Schema (und auf die Leitung) kommen nur
// gerundete Ganzzahlen und nur bei Änderung – so entstehen keine überflüssigen Patches. Aufruf einmal je Patch (SpielRaum.netzAbgleich).
import { zuCm, winkelZuStufe, SPIELER_LP, zombieMerkmal, ZA } from '../gemeinsam/regeln.mjs';
import { WAFFEN_ID } from '../gemeinsam/waffen.mjs';
import { aktiveWaffe } from './waffen.mjs';

export function netzKopieren(spieler, lauf) {
  const x = zuCm(lauf.x), z = zuCm(lauf.z), b = winkelZuStufe(lauf.blick);
  const anim = lauf.unten ? 'boden' : lauf.aufT > 0 ? 'aufstehen' : lauf.kniet || lauf.ehKniet ? 'helfen' : lauf.aktion?.art === 'durchsuchen' ? 'durchsuchen' : lauf.aktion?.art === 'aufheben' ? 'aufheben' : lauf.schlagT > 0 ? 'schlagen' : lauf.treffT > 0 ? 'treffer' : lauf.anim;
  const lp = Math.round(Math.max(0, Math.min(SPIELER_LP, lauf.lp))), hilfe = Math.round(lauf.hilfe * 100), rest = Math.min(255, lauf.rest);
  const a = aktiveWaffe(lauf), waffe = a ? WAFFEN_ID.indexOf(a.art) : lauf.w.nahkampf ? WAFFEN_ID.indexOf(lauf.w.nahkampf) : 0;
  const flags = (lauf.zielt && !lauf.unten ? 1 : 0) | (lauf.w.nachladenT > 0 ? 2 : 0) | (lauf.lampe && !lauf.unten ? 4 : 0) | (lauf.afkBot || lauf.wache ? 8 : 0) | (lauf.versteckt ? 16 : 0) | (lauf.anBord ? 32 : 0) | (lauf.seite === 'n' ? 64 : 0) | (lauf.w.helm ? 128 : 0) | (lauf.w.weste ? 256 : 0) | ((lauf.geduckt && !lauf.unten) || lauf.botDuck && (lauf.afkBot || lauf.wache) ? 512 : 0) | (lauf.maske ? 1024 : 0) | (lauf.fernglas && !lauf.unten && lauf.fz == null ? 2048 : 0) | (lauf.gkSchulter ? 4096 : 0) | (lauf.gkAus ? 8192 : 0);   // Bit 10: trägt die ABC-Schutzmaske (4a, server/abc.mjs)
  // Bit 9: geht gebückt bzw. kniet im Stand (Bot unter Beschuss, Spieler geduckt 24.12.)   // 10.12. Bit 7/8: trägt Helm/Weste (client/tracht.mjs)   // Bit 6: Seite N (0.77.0)   // Bit 3: ein Bot vertritt den Spieler (AFK, server/bots.mjs) bzw. sichert ihn (offenes Fenster, server/botwache.mjs); Bit 4: versteckt (P7); Bit 5: im Evakuierungsbus (P3)
  if (spieler.waffe !== waffe) spieler.waffe = waffe;
  if (spieler.flags !== flags) spieler.flags = flags;
  if (spieler.x !== x) spieler.x = x;
  if (spieler.z !== z) spieler.z = z;
  if (spieler.blick !== b) spieler.blick = b;
  if (spieler.anim !== anim) spieler.anim = anim;
  if (spieler.lp !== lp) spieler.lp = lp;
  const durst = Math.ceil(lauf.durst ?? 100), hunger = Math.ceil(lauf.hunger ?? 100);
  if (spieler.durst !== durst) spieler.durst = durst;
  if (spieler.hunger !== hunger) spieler.hunger = hunger;
  if (spieler.hilfe !== hilfe) spieler.hilfe = hilfe;
  if (spieler.rest !== rest) spieler.rest = rest;
  const frage = lauf.unten ? lauf.frage ?? 0 : 0; if (spieler.frage !== frage) spieler.frage = frage;
  const inf = Math.min(65535, Math.ceil(lauf.infekt ?? 0)); if (spieler.infekt !== inf) spieler.infekt = inf;
  const eb = lauf.ebene ?? 0; if (spieler.ebene !== eb) spieler.ebene = eb;
  const fz = lauf.fz == null ? 0 : lauf.fz + 1; if (spieler.fz !== fz) spieler.fz = fz;
}

// Zombie (einfaches Objekt) → Schema; ferne dürfen seltener aktualisiert werden (Aufrufer entscheidet)
export function zombieKopieren(sz, z) {
  const x = zuCm(z.x), zz = zuCm(z.z), b = winkelZuStufe(z.schaut !== undefined && z.anim === ZA.gehen ? z.schaut : z.blick), lp = Math.ceil(20 * z.lp / z.lpMax);   // 25.12. schaut: Soldaten gehen seit- und rückwärts und behalten den Feind im Blick
  if (sz.x !== x) sz.x = x;
  if (sz.z !== zz) sz.z = zz;
  if (sz.blick !== b) sz.blick = b;
  if (sz.anim !== z.anim) sz.anim = z.anim;
  if (sz.lp !== lp) sz.lp = lp;
  const eb = z.ebene ?? 0; if (sz.ebene !== eb) sz.ebene = eb;
  const m = zombieMerkmal(z); if (sz.merkmal !== m) sz.merkmal = m;
}
