// Schleppen und Liegenbleiben (22.12. Bergepanzer Büffel). Schnittstelle (auch für Aufträge):
//   anhaengen(zug, last) → true/false   Last an die starre Stange des Zugs (beide benutzte Fahrzeuge, z. B. nach raum.fahr.hinstellen; höchstens SCHLEPP.weit m zu weit)
//   loesen(zug) → die Last | null        (von selbst, wenn Zug oder Last zerstört wird)
//   liegenbleiben(f) / instandsetzen(f)  f fährt und dreht nicht, raucht, sieht beschädigt aus (kein Wrack)
//   Felder am Fahrzeug: f.schlepp (seine Last), f.gezogenVon (sein Zug), f.liegt, f.teile (Bits gemeinsam/schleppen.mjs TEIL); Netz: s.teile, s.zug (k des Zugs + 1)
// Die Bewegung der Last rechnet server/fahren.mjs je Takt über schleppVor() (vor dem Fahren) und schleppSchritt() (danach).
import { TEIL, SCHLEPP, PANZERWRACK, nachziehen, anordnen, kupplungsAbstand } from '../gemeinsam/schleppen.mjs';
import { fahrzeugFrei, turmDrehen, winkelDiff } from '../gemeinsam/fahren.mjs';
import { TURM_TEMPO, ROHR_TEMPO } from '../gemeinsam/kanone.mjs';
import { WEG } from '../gemeinsam/postenpanzer.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { abstandZurHuelle } from './fahren.mjs';

const da = f => !!f && !f.platt && f.x < 1e5;
// 23.12. Gregor („ein Bergepanzer soll Wracks beiseite ziehen/schieben“): auch Wracks von Panzern lassen sich anhängen
const panzerWrack = f => !!f && !!f.platt && f.x < 1e5 && PANZERWRACK.has(f.art), haelt = f => da(f) || panzerWrack(f);
export function anhaengen(zug, last) {
  if (!da(zug) || !haelt(last) || zug === last || zug.schlepp || zug.gezogenVon || last.gezogenVon || last.schlepp) return false;
  if (kupplungsAbstand(zug, last) > SCHLEPP.stange + SCHLEPP.weit) return false;
  zug.schlepp = last; zug.zogWrack = !!last.platt; last.gezogenVon = zug; zug.teile = (zug.teile ?? 0) | TEIL.STANGE; last.queue && (last.queue.length = 0); zug.kuppeln = true;
  return true;
}
export function loesen(zug) {
  const last = zug?.schlepp; if (!last) return null;
  zug.schlepp = null; last.gezogenVon = null; last.v = 0; zug.teile &= ~TEIL.STANGE; zug.sperre = last;
  return last;
}
export function liegenbleiben(f) { if (!da(f)) return false; f.liegt = true; f.v = 0; if (f.queue) f.queue.length = 0; return true; }
export function instandsetzen(f) { if (!f?.liegt || f.platt) return false; f.liegt = false; f.teile = (f.teile ?? 0) & ~(TEIL.FEST | TEIL.KETTE); return true; }
export function teilUmschalten(f, bit) { f.teile = (f.teile ?? 0) ^ bit; }
// alles lösen (Fahrzeug geht in den Vorrat zurück)
export function trennen(f) { if (f.schlepp) loesen(f); if (f.gezogenVon) loesen(f.gezogenVon); f.liegt = false; f.teile = 0; f.sperre = null; }

// vor dem Fahren: Zug und Last sind füreinander kein Hindernis (die Stange hält den Abstand); Lage des Zugs merken
export function schleppVor(fahr) {
  const h = fahr.raum.welt.kollision.hind;
  for (const f of fahr.aktiv) {
    const a = h?.liste[f.k]; if (a) a.partner = f.schlepp?.k ?? f.gezogenVon?.k ?? -1;
    if (f.schlepp) f.vorZug = { x: f.x, z: f.z, w: f.w };
  }
}
export function schleppSchritt(fahr, dt) {
  const raum = fahr.raum, welt = raum.welt, kol = welt.kollision, bw = !!fahr.einst.baumWalzen;
  for (const zug of fahr.aktiv) {
    if (zug.art === 'bueffel' && !zug.raeumt && Math.abs(zug.v) > 0.1 && !(zug.schiebT > 0)) zug.teile &= ~(TEIL.SCHILD | TEIL.KRAN);   // in Fahrt: Kran abgelegt, Schild oben
    if (zug.sperre && kupplungsAbstand(zug, zug.sperre) > SCHLEPP.stange + 1.5) zug.sperre = null;
    // selbst ankuppeln: ein Fahrer setzt mit dem Büffel an ein liegengebliebenes Fahrzeug zurück
    if (zug.art === 'bueffel' && !zug.schlepp && zug.insassen.length && zug.v <= 0.05) for (const l of fahr.aktiv) {
      if (l === zug || !(l.liegt || panzerWrack(l)) || l.bergen || l === zug.sperre || !haelt(l) || kupplungsAbstand(zug, l) > SCHLEPP.stange + SCHLEPP.kuppeln || Math.abs(winkelDiff(zug.w, l.w)) > SCHLEPP.winkel) continue;
      if (anhaengen(zug, l)) { fahr.meldeAlle(zug, '🔗 Angehängt – Schleppfahrt höchstens 15 km/h'); break; }
    }
    const last = zug.schlepp; if (!last) continue;
    if (!da(zug) || !(zug.zogWrack ? haelt(last) : da(last)) || !fahr.aktiv.has(last)) { loesen(zug); continue; }
    const vor = zug.vorZug ?? zug, ds = Math.hypot(zug.x - vor.x, zug.z - vor.z), erst = zug.kuppeln; zug.kuppeln = false;
    if (erst || ds > 1e-5 || zug.w !== vor.w) {
      const p = nachziehen(zug, last, ds, zug.v < -0.01);
      const frei = q => fahrzeugFrei(kol, last.art, last.k, q.x, q.z, q.w, bw, zug.v, false, last.eb ?? 0);
      const a = kol.hind?.liste[last.k]; if (a) a.partner = zug.k;
      if (!erst && !zug.kolonne && !zug.raeumt && !frei(p) && frei(last)) {   // die Last hinge in einer Wand: der Zug bleibt stehen
        Object.assign(zug, { x: vor.x, z: vor.z, w: vor.w, v: 0 }); kol.hind?.versetze(zug.k, zug.x, zug.z, zug.w);
        last.v = 0; continue;
      }
      if (last.platt) { fahr.wrackSchieben(last, p.x, p.z, p.w); continue; }   // Wrack: Turm bleibt, wie er liegt
      Object.assign(last, p); kol.hind?.versetze(last.k, last.x, last.z, last.w, last.eb ?? 0);
      const b = raum.behaelter?.liste.get('a' + last.k); if (b) { b.x = last.x; b.z = last.z; }
    }
    if (last.platt) continue;
    last.v = zug.v; if (ds > 1e-4 && last.teile & TEIL.FEST) last.teile &= ~TEIL.FEST;   // 24.12. aus dem Schlamm gezogen
    if (last.x !== WEG) { last.turm = turmDrehen(last.turm, last.w + Math.PI, dt, TURM_TEMPO); last.rohr = turmDrehen(last.rohr, 0, dt, ROHR_TEMPO); }   // Turm auf 6 Uhr: das Rohr ragte sonst in den Zug
    if (ds > 1e-5) fahr.wirkung(last);
  }
}

// Der Spieler fährt mit dem Büffel langsam gegen ein Wrack: der Schild geht von selbst herunter und drückt es im Schritttempo vor sich her, solange dahinter Platz ist.
// Vor der Fahrphysik je Eingabe e (server/fahren.mjs); das Wrack rückt zuerst, der Büffel folgt in die Lücke.
export const SCHILD = Object.freeze({ nah: 3, an: 0.45, tempo: 1.4, max: 4 });   // m davor senken, m davor schieben, m/s, schneller als das rammt er nur
export function schildSchieben(fahr, f, e) {
  f.schiebT = Math.max(0, (f.schiebT ?? 0) - e.d); if (!(e.g > 0) || f.schlepp || f.v < -0.1 || f.v > SCHILD.max) return;
  const F = FAHRZEUGE.bueffel, ux = Math.sin(f.w), uz = Math.cos(f.w), bug = (F.kv ?? 0) + F.kl / 2, kol = fahr.raum.welt.kollision;
  for (const o of fahr.aktiv) {
    if (!o.platt || o.x > 1e5 || o.gezogenVon || (o.eb ?? 0) !== (f.eb ?? 0) || Math.hypot(o.x - f.x, o.z - f.z) > 16) continue;
    let d = Infinity, quer = 0; for (const q of [-1.5, -0.75, 0, 0.75, 1.5]) for (const l of [0, 1, 2]) { const ab = abstandZurHuelle(o, f.x + ux * (bug + l) + uz * q, f.z + uz * (bug + l) - ux * q) + l; if (ab < d - 1e-6) { d = ab; quer = q; } }
    if (d > SCHILD.nah) continue; f.schiebT = 0.6; f.teile = (f.teile ?? 0) | TEIL.SCHILD; if (d > SCHILD.an) continue;
    const ds = SCHILD.tempo * Math.min(0.25, Math.max(0, Number(e.d) || 0)), w = o.w - Math.sign(quer) * ds * 0.03, x = o.x + ux * ds, z = o.z + uz * ds;
    const a = kol.hind?.liste[f.k], weg = a?.weg; if (a) a.weg = true; const geht = fahrzeugFrei(kol, o.art, o.k, x, z, w, false, 0, false, o.eb ?? 0); if (a) a.weg = weg;
    if (geht) fahr.wrackSchieben(o, x, z, w);
  }
}

// Testmenü: Büffel an die Straße beim Spieler, 3 m dahinter (rückwärts anfahren!) ein liegengebliebener Leopard
export function testAufstellen(raum, l) {
  const fahr = raum.fahr, kol = raum.welt.kollision, netz = raum.verkehr.netz;
  const fern = g => [...raum.lauf.values()].every(p => Math.hypot(p.x - g.x, p.z - g.z) > 150);
  const frei = art => fahr.liste.find(g => g.art === art && g.nr !== undefined && !g.schema && !g.wrack) ?? fahr.liste.find(g => g.art === art && g.schema && !g.platt && !g.wrack && !g.insassen.length && !g.kolonne && !g.schlepp && !g.gezogenVon && g.x < 1e5 && fern(g));
  const b = frei('bueffel'), leo = frei('leopard'); if (!b || !leo) return 'Kein Büffel oder Leopard mehr frei';
  const knoten = netz.knoten.map(k => ({ k, d: Math.hypot(k.x - l.x, k.z - l.z) })).filter(e => e.d >= 10 && e.d <= 90).sort((a, c) => a.d - c.d);
  for (const { k } of knoten) for (const i of k.nach.keys()) {
    const n = netz.knoten[i]; if (!n) continue;
    const w = Math.atan2(n.x - k.x, n.z - k.z), zug = { art: 'bueffel', x: k.x, z: k.z, w }, p = anordnen(zug, 'leopard', w);
    p.x -= Math.sin(w) * 3; p.z -= Math.cos(w) * 3;
    if (!fahrzeugFrei(kol, 'bueffel', b.k, k.x, k.z, w, false, 0, true) || !fahrzeugFrei(kol, 'leopard', leo.k, p.x, p.z, p.w, false, 0, true)) continue;
    if ([...raum.lauf.values()].some(q => Math.hypot(q.x - k.x, q.z - k.z) < 9 || Math.hypot(q.x - p.x, q.z - p.z) < 9)) continue;
    const zz = fahr.hinstellen(b, k.x, k.z, w), ll = fahr.hinstellen(leo, p.x, p.z, p.w); if (!zz || !ll) return 'Aufstellen ging nicht';
    trennen(zz); trennen(ll); liegenbleiben(ll);
    return null;
  }
  return 'Kein gerades Straßenstück in der Nähe';
}
export function testBefehl(raum, l, art) {
  if (art === 'aufstellen') return testAufstellen(raum, l);
  const fahr = raum.fahr, nah = (liste, von) => liste.sort((a, b) => Math.hypot(a.x - von.x, a.z - von.z) - Math.hypot(b.x - von.x, b.z - von.z))[0];
  const zug = nah([...fahr.aktiv].filter(f => f.art === 'bueffel' && da(f)), l); if (!zug) return 'Kein Büffel aufgestellt';
  const leos = [...fahr.aktiv].filter(f => f.art === 'leopard' && da(f) && Math.hypot(f.x - zug.x, f.z - zug.z) < 40);
  if (art === 'schild') return void teilUmschalten(zug, TEIL.SCHILD) ?? null;
  if (art === 'kran') return void teilUmschalten(zug, TEIL.KRAN) ?? null;
  if (art === 'loesen') return loesen(zug) ? null : 'Nichts angehängt';
  if (art === 'anhaengen') return anhaengen(zug, nah(leos.filter(f => f.liegt), zug) ?? nah(leos, zug)) ? null : 'Kein Leopard nah genug hinter dem Büffel';
  if (art === 'liegen') return liegenbleiben(nah(leos.filter(f => !f.liegt), zug)) ? null : 'Kein Leopard beim Büffel';
  if (art === 'instand') return instandsetzen(nah(leos.filter(f => f.liegt), zug)) ? null : 'Kein liegengebliebener Leopard';
  return 'Unbekannte Aktion';
}
