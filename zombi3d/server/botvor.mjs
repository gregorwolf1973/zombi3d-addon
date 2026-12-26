// 0.96.0 Gregor: Bots im Krieg ohne Befehl: Sie rücken 10–20 m VOR dem Spieler (zur Front hin bzw. in seine Gehrichtung), von Deckung zu Deckung, gefächert
// nebeneinander (±30° um seine Richtung, nie in seiner Schusslinie), legen sich dort hin und beobachten. Bleibt er stehen, halten sie die Stellung vor ihm;
// geht er zurück oder ins Haus, folgen sie wie bisher. Feinde in Sicht bekämpfen sie vorher (botgefecht.mjs); Befehle übersteuern (b.befehl, b.taktik).
import { NORDOST } from '../gemeinsam/front.mjs';
import { deckungSuchen } from './gegner_deckung.mjs';

export const VOR = { hang: 2, hangWeg: 0.7, sperre: 25, min: 10, max: 20, faecher: 30 * Math.PI / 180, mind: 12 * Math.PI / 180, still: 0.8, tempoFenster: 1, zuWeit: 45, deckR: 7, halt: 1.6, neuAb: 6 };
const winkelDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Bewegung des Menschen über ~1 s: { vx, vz, v } (m/s); je Bot nachgeführt
function geschwindigkeit(b, m, jetzt) {
  const g = b.vorM ??= { x: m.x, z: m.z, t: jetzt, vx: 0, vz: 0 };
  if (jetzt - g.t >= VOR.tempoFenster) { const dt = jetzt - g.t; g.vx = (m.x - g.x) / dt; g.vz = (m.z - g.z) / dt; g.x = m.x; g.z = m.z; g.t = jetzt; }
  return { vx: g.vx, vz: g.vz, v: Math.hypot(g.vx, g.vz) };
}

// Richtung (rad, wie `blick`), in die der Trupp vorrückt: Gehrichtung des Menschen, sonst Blick, sonst Front; null = er geht zurück → folgen
export function vorRichtung(raum, an, g, seite) {
  const front = Math.atan2(NORDOST.x, NORDOST.z) + (seite === 'n' ? Math.PI : 0);   // Feind liegt für BW im Nordosten, für N im Südwesten
  if (g.v > VOR.still) { const w = Math.atan2(g.vx, g.vz); return Math.abs(winkelDiff(w, front)) > 2 ? null : w; }   // klar zurück (> ~115° von der Front): folgen
  const bl = an.blick ?? front; return Math.abs(winkelDiff(bl, front)) < 1.9 ? bl : front;
}

// Ziel q für den Bot l erreichbar? Geradeaus frei oder ein Weg über das Wegfeld (Häuser, Hecken, Stämme umgangen), der nicht viel länger ist
export function erreichbar(raum, l, q) {
  const weg = raum.bots.weg; if (!weg) return true;
  if (weg.frei(l.x, l.z, q.x, q.z)) return true;
  const hoechstens = Math.hypot(q.x - l.x, q.z - l.z) * 2.2 + 12, w = weg.pfad(l.x, l.z, q.x, q.z, 1, hoechstens + 3); if (!w || w.rest > 1.5) return false;
  let len = 0, a = l; for (const pt of w.punkte) { len += Math.hypot(pt.x - a.x, pt.z - a.z); a = pt; }
  return len < hoechstens;
}

// Platz des Bots nr (von n): Fächerwinkel abwechselnd links/rechts, mindestens VOR.mind neben der Blickachse; Abstand 12–20 m
export function fachPunkt(an, richtung, nr, n) {
  const seite = nr % 2 ? -1 : 1, stufe = Math.floor(nr / 2), stufen = Math.max(1, Math.ceil(n / 2) - 1);
  const w = seite * (VOR.mind + (VOR.faecher - VOR.mind) * Math.min(1, stufe / stufen)), r = VOR.min + 2 + (nr % 3) * 3;
  return { x: an.x + Math.sin(richtung + w) * r, z: an.z + Math.cos(richtung + w) * r, w };
}

// true = der Bot ist entschieden (b.tun / b.liegt gesetzt); false = nicht zuständig → folgen
export function vorSpieler(raum, sid, l, b, m) {
  if (raum.einst.spielart !== 'gefecht' || !m || b.befehl || b.taktik || (b.afk && !b.modus)) { b.vorP = null; return false; }
  const an = m.l, k = raum.welt.kollision, innen = raum.welt.innen, eb = l.ebene ?? 0, jetzt = raum.bots.zeit;
  if ((an.ebene ?? 0) !== eb || an.fz != null || m.d > VOR.zuWeit || (innen?.hausAn(an.x, an.z) ?? -1) >= 0 || (innen?.hausAn(l.x, l.z) ?? -1) >= 0) { b.vorP = null; return false; }
  const seite = l.seite ?? 'bw', g = geschwindigkeit(b, an, jetzt), richtung = vorRichtung(raum, an, g, seite);
  if (richtung == null) { b.vorP = null; return false; }
  const alle = raum.bots.botListe(), nr = Math.max(0, alle.findIndex(([s]) => s === sid)), n = alle.length;
  let p = b.vorP;
  const ref = fachPunkt(an, richtung, nr, n), moving = g.v > VOR.still;
  // neuer Platz: noch keiner, der Mensch zieht weiter (Platz nicht mehr 8–26 m vor ihm) oder die Richtung hat sich gedreht
  const rel = p ? { v: (p.x - an.x) * Math.sin(richtung) + (p.z - an.z) * Math.cos(richtung), d: abstand(p, an) } : null;
  if (!p || (moving && (rel.v < 8 || rel.d > 26)) || (!moving && rel.d > 30) || abstand(p, ref) > VOR.neuAb + (moving ? 0 : 99)) {
    if (b.lage?.feind > 0 && b.lage.urteil !== 'angreifen' && !moving) { b.vorP = null; return false; }   // 0.99.1 Gregor: bei bekanntem Feind ohne Überlegenheit nur vor, wenn der Mensch vorgeht
    const gefahr = { x: an.x + Math.sin(richtung) * 100, z: an.z + Math.cos(richtung) * 100, e: eb };
    const belegt = alle.filter(([s]) => s !== sid).map(([, , c]) => c.vorP).filter(Boolean);
    const d = deckungSuchen({ x: ref.x, z: ref.z, ebene: eb }, gefahr, k, Math.random, { min: 10, max: 400, wunsch: 100, radius: VOR.deckR, belegt, buesche: false });
    // 0.96.0 nur begehbare, erreichbare Punkte (nicht in Haus, Hecke oder hinter einer Wand), nicht nahe einem Platz, an dem der Bot hing
    const schlecht = (b.vorSchlecht ??= []).filter(e => e.bis > jetzt); b.vorSchlecht = schlecht;
    const ok = q => q && !k.blockiert(q.x, q.z, 0.45, eb) && !schlecht.some(e => Math.hypot(e.x - q.x, e.z - q.z) < 4) && (innen?.hausAn(q.x, q.z) ?? -1) < 0 && k.sichtfreiBreit(an.x, an.z, q.x, q.z, 0.3, eb)
      && Math.abs(winkelDiff(Math.atan2(q.x - an.x, q.z - an.z), an.blick ?? richtung)) > VOR.mind * 0.7 && erreichbar(raum, l, q);
    const dreh = (q, w) => { const dx = q.x - an.x, dz = q.z - an.z, c = Math.cos(w), s = Math.sin(w); return { x: an.x + dx * c + dz * s, z: an.z - dx * s + dz * c }; };   // um den Menschen gedreht
    const alt = [ref, ...[0.3, -0.3, 0.6, -0.6].map(w => dreh(ref, w))].find(ok);
    p = ok(d) ? { x: d.x, z: d.z, deck: true } : alt ? { x: alt.x, z: alt.z, deck: false } : null;
    b.vorMess = null;
    b.vorP = p;
  }
  if (!p) return false;
  const da = Math.hypot(l.x - p.x, l.z - p.z);
  // 0.96.0 Hängen erkennen: unterwegs und in 2 s kaum voran (Wand, Hecke) oder Weg 'fest' → Platz merken, neuen suchen
  if (da > VOR.halt) {
    const m = b.vorMess ??= { x: l.x, z: l.z, t: jetzt };
    if (b.erg?.key === 'vor' && b.erg.r === 'fest') m.t = -1e9;
    if (jetzt - m.t >= VOR.hang) {
      if (Math.hypot(l.x - m.x, l.z - m.z) < VOR.hangWeg) { (b.vorSchlecht ??= []).push({ x: p.x, z: p.z, bis: jetzt + VOR.sperre }); b.vorP = null; b.vorMess = null; b.erg = null; b.tun = null; b.vorSeit = null; return false; }
      m.x = l.x; m.z = l.z; m.t = jetzt;
    }
  } else b.vorMess = null;
  if (da > VOR.halt && !(b.vorSeit && jetzt - b.vorSeit > 14)) { b.vorSeit ??= jetzt; b.tun = { key: 'vor', ziel: { x: p.x, z: p.z, ebene: eb }, halt: 0.6, rennen: da > 8 || m.d > 25 }; return true; }
  b.vorSeit = null; b.liegt = true; b.tun = null; return true;   // angekommen: hinlegen und beobachten
}
