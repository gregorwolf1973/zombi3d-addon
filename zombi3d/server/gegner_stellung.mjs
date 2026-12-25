// 0.75.0 Gefecht: verschanzte Soldaten in Häusern jenseits der Demarkationslinie. Ein besetztes Haus hat 2–6 Mann; jeder steht 1,2 m hinter einem Fenster
// (tief im Raum, wie es die Vorschriften empfehlen: von außen schwer zu sehen), bevorzugt im Obergeschoss und mit Blick nach Südwesten, zur Bundeswehr.
// Je Soldat mehrere Stellungen im selben Geschoss: nach zwei, drei Feuerstößen oder unter Beschuss wechselt er ans nächste Fenster (server/gegner_ki.mjs).
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { NORDOST, jenseits } from '../gemeinsam/front.mjs';
import { aufPodest } from '../gemeinsam/wohnblock.mjs';

export const POSTEN_TIEFE = 1.2;   // m hinter der Fensteröffnung
const RADIUS = 0.35, BRUESTUNG_MAX = 1.1;   // m über dem Geschossboden

// liegt der Standplatz (mit Körperbreite) im Rechteck der Treppe?
const aufTreppe = (innen, T, x, z) => !!T && [[0, 0], [RADIUS, 0], [-RADIUS, 0], [0, RADIUS], [0, -RADIUS]].some(([dx, dz]) => innen.fortschritt(T, x + dx, z + dz) !== null);
// Stellungen hinter den Fenstern des Geschosses eb (0 Erd-, 1 Obergeschoss) von Haus h: [{ x, z, e, blick, fx, fz, y }]
export function stellungsPosten(innen, h, eb, kollision, seite = 'n', zugang = false) {   // 0.99.77 zugang: auch verbarrikadierbare Fensteröffnungen (Kirche, server/botplan.mjs verteidigen)   // 0.77.0 seite 'bw': Fenster nach Nordosten bevorzugt
  const plan = h.plan, waende = eb === 1 ? plan.og?.waende : plan.waende; if (!waende) return [];
  const aus = [];
  for (const w of waende) {
    if (!w.aus) continue;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L < 0.5) continue;
    const ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L;
    for (const o of w.oe ?? []) {
      if (!(o[4] === 'fenster' || (zugang && o[4] === 'zugang' && o[2] > 0.3)) || o[1] - o[0] < 0.5 || o[2] > BRUESTUNG_MAX) continue;   // hohe Fenster (Bad, Treppe): stehend sieht man nicht hinunter
      const u = (o[0] + o[1]) / 2, cx = w.a[0] + ux * u, cz = w.a[1] + uz * u;
      let nx = -uz, nz = ux; if (innen.hausAn(cx + nx, cz + nz) !== h.k) { nx = -nx; nz = -nz; }   // nach innen
      if (innen.hausAn(cx + nx, cz + nz) !== h.k) continue;
      const x = cx + nx * POSTEN_TIEFE, z = cz + nz * POSTEN_TIEFE;
      if (kollision.blockiert(x, z, RADIUS, eb)) continue;
      if (aufTreppe(innen, h.treppe, x, z)) continue;   // 0.99.153 Paket G: kein Posten auf der Treppe bzw. über der Treppenöffnung – wer dorthin ging, rutschte ins andere Geschoss und stand für immer auf den Stufen (versperrte dem Sturmtrupp die Treppe, der Raum wurde nie „frei“)
      if (plan.block) {   // 25.12. Hochhaus: nicht in den leeren Räumen der Nachbaraufgänge (keine Tür), nicht auf Treppe oder Podest unterm Dach
        const T2 = plan.og?.treppe2, R = innen.raumAn(h.k, x, z, eb); if ((eb === 1 ? plan.og.raeume[R - 100] : plan.raeume[R])?.zu || (eb === 1 && T2 && (aufTreppe(innen, T2, x, z) || aufPodest(T2.podest, x, z)))) continue;
      }
      const sw = -(-nx * NORDOST.x + -nz * NORDOST.z) * (seite === 'bw' ? -1 : 1);   // Fenster schaut zum Feind (Seite N: nach Südwesten): > 0
      aus.push({ x, z, e: eb, blick: Math.atan2(-nx, -nz), fx: cx, fz: cz, y: plan.yf + eb * GESCHOSS_H + (o[2] + o[3]) / 2, sw });
    }
  }
  return aus.sort((a, b) => b.sw - a.sw);
}

// Haus für eine Besatzung: jenseits der Linie, im Abstand min…max zum nächsten Spieler, noch nicht besetzt; Ergebnis { h, posten, eb } oder null
export function hausWaehlen(raum, spieler, besetzt, rnd, { min = 45, max = 230, seite = 'n' } = {}) {
  const innen = raum.welt.innen, k = raum.welt.kollision, f = raum.gegner.front, ps = [...spieler.values()]; if (!innen || !ps.length) return null;
  const kand = [];
  for (const h of innen.haeuser) {
    const p = h.plan; if (!p || p.halle || p.lager || h.einsturz || besetzt.has(h.nr) || !(p.ring?.length >= 3)) continue;
    const c = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }; if (jenseits(f, c) * (seite === 'bw' ? -1 : 1) < 8) continue;   // auf der eigenen Seite der Linie
    let d = Infinity; for (const q of ps) d = Math.min(d, Math.hypot(q.x - c.x, q.z - c.z));
    if (d < min || d > max) continue;
    kand.push({ h, d });
  }
  kand.sort((a, b) => a.d - b.d);
  for (const { h } of kand.slice(0, 12).sort(() => rnd() - 0.5)) {
    const wahl = postenWahl(raum, h, rnd, seite);
    if (wahl) return { h, ...wahl };
    besetzt.add(h.nr);   // taugt nicht: nicht noch einmal prüfen
  }
  return null;
}
// 0.99.0 Stellungen für ein bestimmtes Haus (auch für den Häuserkampf, server/haeuserkampf.mjs): { posten, eb } oder null, wenn keine zwei Fenster taugen
export function postenWahl(raum, h, rnd, seite = 'n') {
  const innen = raum.welt.innen, k = raum.welt.kollision;
  const og = h.plan.og ? stellungsPosten(innen, h, 1, k, seite) : [], eg = stellungsPosten(innen, h, 0, k, seite);
  return og.length >= 2 && (rnd() < 0.75 || eg.length < 2) ? { posten: og, eb: 1 } : eg.length >= 2 ? { posten: eg, eb: 0 } : null;
}
