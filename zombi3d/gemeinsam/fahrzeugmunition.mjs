// Begrenzte Munition für Fahrzeuge, die EIN SPIELER bedient (reine Regel, keine Abhängigkeiten; Server: server/fahrzeugmun.mjs, Anzeige: client/fahrklient.mjs).
// KI-Fahrzeuge (Kolonnen, Posten, Wachen, Bots als Schützen) bleiben unbegrenzt. Das Spiel kennt je Fahrzeug nur EINE Turmwaffe (TURM[art].waffe), darum gibt es nur diese.
// gesamt = alles an Bord (inkl. bereit); bereit = sofort schussbereit (Gurt/Magazin/Ladeautomat). Ist bereit = 0 und gesamt > 0, wird im Stand aus dem Wannenvorrat umgeladen.
// Quelle der Zahlen: Wikipedia; „(geschätzt)“ = dort nicht belegt, von uns angesetzt.
import { mgNeu, mgFehlt, mgSchritt, BORDMG } from './bordmg.mjs';   // 25.12. Bord-MG: eigener Vorrat (m.mg)
export const MUN_UMLADEN_S = 20;   // s im Stand: füllt „bereit“ aus dem Wannenvorrat wieder auf (bei Fahrt pausiert es)
export const MUN_AUF_S = 30;       // s im Stand an einer Ladestelle von leer bis voll (gleichmäßig steigend)
export const MUN_RADIUS = 12;      // m um eine Ladestelle
export const MUN_STEHT = 0.3;      // m/s: darunter „steht“ das Fahrzeug
export const FZMUN = Object.freeze({
  leopard: { waffe: 'kanone', gesamt: 42, bereit: 15 },     // Leopard 2: 120 mm, 42 Schuss (15 im Turmmagazin)
  marder: { waffe: 'mk', gesamt: 1250, bereit: 250 },       // Marder: 20 mm, 1250 (geschätzt); bereit 250 (geschätzt: ein Gurtkasten)
  puma: { waffe: 'mk', gesamt: 400, bereit: 200 },          // Puma: 30 mm, 400, davon 200 bereit
  skyranger: { waffe: 'mk', gesamt: 252, bereit: 252 },     // Skyranger 30: 30 mm, 252 Schuss (Wikipedia); bereit = gesamt (geschätzt, kein getrenntes Wannenlager)
});
// Vorrat für später (heute kann ein Spieler diese Arten nicht mit einer Turmwaffe bedienen – TURM kennt sie nicht):
// boxer 200 (12,7 mm, geschätzt); lynx 30 mm 400 (wie Puma, geschätzt) + MG 2000 (geschätzt); pzh 60 / 30 bereit (geschätzt);
// t80 (T-72) 125 mm 39 / 22 bereit + MG 2000 (geschätzt); btr82 30 mm 300 + MG 2000 (geschätzt).
export const VORRAT_SPAETER = Object.freeze({
  boxer: { gesamt: 200, bereit: 200 }, lynx: { gesamt: 400, bereit: 200 }, pzh: { gesamt: 60, bereit: 30 }, t80: { gesamt: 39, bereit: 22 }, btr82: { gesamt: 300, bereit: 150 },
});

// frischer Vorrat (voll) oder null für Arten ohne Vorrat
export const munNeu = art => { const t = FZMUN[art]; return t ? { gesamt: t.gesamt, bereit: t.bereit, umlad: 0, ladend: false, rest: 0, mg: mgNeu(art) } : null; };
export const munFehlt = (m, art) => !!m && (m.gesamt < munMax(art) || mgFehlt(m.mg, art));   // an der Ladestelle gibt es etwas nachzufüllen
export const munMax = art => FZMUN[art]?.gesamt ?? 0;
// darf ein Mensch jetzt schießen? 'ok' | 'umladen' (bereit leer, Vorrat da) | 'leer' (nichts mehr)
export const munKann = m => (!m ? 'ok' : m.bereit > 0 ? 'ok' : m.gesamt > 0 ? 'umladen' : 'leer');
export function munSchuss(m) { if (m && m.bereit > 0) { m.bereit--; m.gesamt--; } }
// ein Schritt (dt s): steht = Fahrzeug im Stand, ladestelle = steht an einer Ladestelle. Liefert true, wenn sich etwas Sichtbares geändert haben kann.
export function munSchritt(m, art, dt, steht, ladestelle) {
  if (!m) return false; const T = FZMUN[art]; if (!T) return false; let g = false;
  const lad = steht && ladestelle && munFehlt(m, art);
  if (lad !== m.ladend) { m.ladend = lad; m.rest = 0; g = true; }
  mgSchritt(m.mg, art, dt, lad ? dt / MUN_AUF_S : 0);
  if (lad) {
    m.rest += T.gesamt * dt / MUN_AUF_S; const n = Math.floor(m.rest);
    if (n > 0) { m.rest -= n; m.gesamt = Math.min(T.gesamt, m.gesamt + n); g = true; }
    if (m.gesamt >= T.gesamt) { m.bereit = T.bereit; m.umlad = 0; if (!mgFehlt(m.mg, art)) m.ladend = false; g = true; }
  }
  if (steht && m.bereit <= 0 && m.gesamt > 0) {
    m.umlad += dt;
    if (m.umlad >= MUN_UMLADEN_S) { m.bereit = Math.min(T.bereit, m.gesamt); m.umlad = 0; }
    g = true;
  }
  return g;
}
// Anzeigewerte für den Client: [bereit, gesamt, Umladen noch s (0 = nicht im Gange), Aufmunitionieren % (−1 = nicht im Gange)]
export function munAnzeige(m, art) {
  const T = FZMUN[art]; if (!m || !T) return null;
  return [m.bereit, m.gesamt, m.bereit <= 0 && m.gesamt > 0 && m.umlad > 0 ? Math.ceil(MUN_UMLADEN_S - m.umlad) : 0, m.ladend ? Math.min(100, Math.floor(Math.min(m.gesamt / T.gesamt, m.mg ? m.mg.gesamt / BORDMG[art].gesamt : 1) * 100)) : -1];
}
