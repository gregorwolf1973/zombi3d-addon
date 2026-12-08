// Trefferfolgen (P6): Beinschüsse machen aus Läufern Kriecher, schwere Treffer werfen um (liegen, aufstehen), kleine lassen nur taumeln (zombies.mjs treffer).
// z.liegt = { t, art: 'um' | 'lauern' }, z.aufstehT, z.kriecht, z.beinSchaden, z.zaeh (Brecher halten mehr aus)
import { ZA, zombieTempoFaktor } from '../gemeinsam/regeln.mjs';
import { wert } from './ki_staerke.mjs';
import { SPRUNG_FLUG } from './ki_sprung.mjs';

export const KRIECH_TEMPO = 0.35;      // Anteil des Jagdtempos nach Beinschüssen
export const KRIECH_STURZ = 0.7;       // s liegen, wenn die Beine nachgeben
export const UMWERF_PAUSE = 4;         // s nach dem Aufstehen, in denen er nicht erneut umfällt
export const WUCHT_TAUMEL = 0.8;       // Stöße mit so langer Benommenheit (Fahrzeug, Kanone) werfen immer um

// Zeiten (s), an die der Client die Zombie-Bewegungen anpasst (Nachricht 'kiZeiten', client/animwahl.mjs ZOMBIE_ZEITEN)
export const zombieZeiten = ki => ({ sprungVorlauf: wert(ki, 'sprungVorlauf'), sprungFlug: SPRUNG_FLUG, schreiS: wert(ki, 'schreiS'), liegtS: wert(ki, 'liegtS'), aufstehS: wert(ki, 'aufstehS'), kriechSturz: KRIECH_STURZ, kriechTempo: KRIECH_TEMPO });

export function umwerfen(z, sekunden) {
  z.liegt = { t: sekunden, art: 'um' }; z.aufstehT = 0; z.taumelT = 0; z.angriffT = 0; z.wirkT = 0; z.wurfT = 0; z.sprung = null; z.platz = null; z.geduckt = false; z.anim = ZA.liegen;
}

export function zumKriecher(z) { umwerfen(z, KRIECH_STURZ); z.kriecht = true; }

// Folgen eines nicht tödlichen Treffers. e = { schaden, bein (davon in die Beine), wucht }. Ergebnis: 'kriecht' | 'um' | null (normal taumeln)
export function trefferFolge(z, ki, { schaden, bein = 0, wucht = false }) {
  if (!ki?.trefferfolgen) return null;
  const zaeh = z.zaeh ?? 1;
  if (bein > 0) z.beinSchaden = (z.beinSchaden ?? 0) + bein;
  if (!z.kriecht && zombieTempoFaktor(z.typ) >= 1 && z.beinSchaden >= wert(ki, 'kriechAb') * z.lpMax * zaeh) {
    zumKriecher(z); return 'kriecht';
  }
  if (z.kriecht || zombieTempoFaktor(z.typ) < 1 || z.umwerfPause > 0) return null;
  if (wucht || schaden >= wert(ki, 'umwerfenAb') * z.lpMax * zaeh) { umwerfen(z, wert(ki, 'liegtS')); return 'um'; }
  return null;
}

// Ein Tick am Boden oder beim Aufstehen; true = der Zombie tut in diesem Tick sonst nichts
export function liegenSchritt(z, ki, dt) {
  if (z.liegt) {
    z.anim = ZA.liegen;
    if (z.liegt.art === 'lauern') return true;   // steht erst auf, wenn ihn etwas weckt (ki_rollen.mjs)
    if ((z.liegt.t -= dt) > 0) return true;
    z.liegt = null;
    if (z.kriecht) { z.umwerfPause = UMWERF_PAUSE; return false; }   // bleibt unten und kriecht weiter
    z.aufstehT = wert(ki, 'aufstehS'); z.anim = ZA.aufstehen; return true;
  }
  if (z.aufstehT > 0) {
    z.aufstehT -= dt; z.anim = ZA.aufstehen;
    if (z.aufstehT <= 0) z.umwerfPause = UMWERF_PAUSE;
    return true;
  }
  return false;
}
