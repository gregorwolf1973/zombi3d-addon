// Ansteckung durch Zombiebisse (Paket D). Ein Biss steckt Spieler und Bots mit der eingestellten Chance an (Verwaltung, je Level: an/aus, Chance, Dauer, Folge).
// Die Uhr (lauf.infekt, Restsekunden) läuft nur draußen: im Safehouse (Kirche), am Boden, bei getrennter Figur und im Evakuierungsbus ruht sie. Folgen: Tempo ×0,85
// (lauf.infektF, gemeinsam/bewegung.mjs), Anzeige im HUD, Namensschild. Läuft sie ab, gilt die gewählte Folge: „boden“ (die Figur geht zu Boden, normaler Ablauf mit
// Wiederbeleben/Neustart – Medikit hilft nicht) oder „zombie“ (zusätzlich entsteht an ihrer Stelle ein Zombie). Heilung: Gegenstand Spritze (ausruestung.mjs).
import { infiziert, setzeInfekt, heilen } from '../gemeinsam/ansteckung.mjs';
export { infiziert, setzeInfekt, heilen };
import { zuBoden } from './leben.mjs';
import { aktionAbbrechen } from './aktionen.mjs';
import { zombieTempoFaktor, ZA } from '../gemeinsam/regeln.mjs';
import { wert } from './ki_staerke.mjs';

export const SAFEHOUSE_RADIUS = 14;   // m um die Kiste, wenn die Welt kein Kirchen-Innere kennt

// Steht die Figur im Safehouse (Kirche; ohne begehbare Häuser: nahe der Safehouse-Kiste)?
export function imSafehouse(raum, l) {
  if (raum.stuetzpunkt?.imSafe?.(l)) return true;   // Paket 4: zweites Safehouse im Lager am Kaufland
  const innen = raum.welt?.innen, k = innen?.haeuser?.findIndex(h => h.plan.lager) ?? -1;
  if (k >= 0) return innen.hausAn(l.x, l.z) === k;
  const c = raum.kiste ?? raum.welt?.start?.[0]; return !!c && Math.hypot(l.x - c.x, l.z - c.z) < SAFEHOUSE_RADIUS;
}

// Ein Zombiebiss auf die Figur: steckt mit der Chance an (einst: { an, chance 0..1, dauer s }); true, wenn sie jetzt infiziert wurde
export function anstecken(l, einst, rnd = Math.random) {
  if (!einst?.an || infiziert(l) || l.unten || !(einst.chance > 0) || rnd() >= einst.chance) return false;
  setzeInfekt(l, einst.dauer); return true;
}

// Ein Schritt für alle Figuren: Uhr, Folge bei Ablauf
export function ansteckungSchritt(raum, dt) {
  const einst = raum.einst.ansteckung;
  for (const [id, l] of raum.lauf) {
    if (!infiziert(l)) continue;
    if (!einst?.an) { setzeInfekt(l, 0); continue; }   // in der Verwaltung ausgeschaltet: alle gesund
    if (l.unten || l.verwaist || l.anBord || imSafehouse(raum, l)) continue;
    setzeInfekt(l, l.infekt - dt);
    if (l.infekt <= 0) folge(raum, id, l, einst.folge);
  }
}

// Die Zeit ist um. Die Figur geht zu Boden (wie bei 0 Leben); bei „zombie“ steht an ihrer Stelle ein Zombie
export function folge(raum, id, l, art) {
  setzeInfekt(l, 0);
  const name = raum.state.spieler.get(id)?.name ?? l.name ?? 'Spieler';
  raum.fahr?.aussteigen(id, true); raum.verstecke?.verlassen(id); aktionAbbrechen(raum, id);   // erst aussteigen: der Zombie steht neben dem Fahrzeug
  const x = l.x, z = l.z, ebene = l.ebene ?? 0;
  zuBoden(l);
  let zombie = null;
  if (art === 'zombie') zombie = zombieAn(raum, x, z, ebene, l);
  raum.broadcast('meldung', zombie ? `${name} ist der Infektion erlegen und wird zum Zombie!` : `${name} ist der Infektion erlegen und liegt am Boden!`);
  return zombie;
}

// Zombie an der Stelle der Figur. Ein Spielermodell als Zombie gibt es nicht (nur die Menschen der Stadt, client/zombiefiguren.mjs): eine der erlaubten Arten in normaler Gestalt
function zombieAn(raum, x, z, ebene, l) {
  const zs = raum.zombies; if (!zs) return null;
  const arten = zs.arten().filter(t => zombieTempoFaktor(t) >= 1), typ = arten.length ? arten[Math.floor(zs.rnd() * arten.length)] : zs.zufallsTyp();
  const o = zs.spawn(x, z, typ, ebene, {}, 0);
  o.blick = l.blick; o.aufstehT = wert(raum.einst.ki, 'aufstehS'); o.anim = ZA.aufstehen; o.verwandelt = true;
  return o;
}
