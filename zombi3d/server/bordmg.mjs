// 25.12.2026 Bord-MG der Panzer für den Spieler am Turm (Regel und Zahlen: gemeinsam/bordmg.mjs). Client → Server: 'bordmg' je Schuss. Die Kugel fliegt von der Mündung des MG zu dem Punkt,
// auf den die Kanone zeigt, und wird gerechnet wie ein Schuss aus der Hand (gemeinsam/schuss.mjs: Trefferzonen, Fenster, Scheiben, Laub). Gegen gepanzerte Fahrzeuge wirkt sie nicht.
import { BORDMG, mgMuendung, mgKann, mgSchuss } from '../gemeinsam/bordmg.mjs';
import { muendung, schussBahn } from '../gemeinsam/kanone.mjs';
import { fahrHoehe } from '../gemeinsam/fahren.mjs';
import { schiesse, streuen, DURCH } from '../gemeinsam/schuss.mjs';
import { ZONEN, ZONEN_FAKTOR, schadenAnteil } from '../gemeinsam/waffen.mjs';
import { zuCm, zombieMerkmal, flugRichtung } from '../gemeinsam/regeln.mjs';
import { sitzFuss } from '../gemeinsam/vorruecken.mjs';
import { unterBeschuss } from './gegner_ki.mjs';

const VORAB = 0.2;   // s: so viele Schüsse darf der Client auf einmal melden (langsame Geräte: mehrere je Bild)
const NETZ = { nichts: 0, boden: 1, wand: 2, baum: 3, auto: 4, zombie: 5, spieler: 5 };   // Arten der Nachricht 'kn'

export function bordMgFeuern(fahr, sid, rnd = Math.random, jetzt = performance.now() / 1000) {
  const f = fahr.von(sid), B = f && BORDMG[f.art]; if (!B || fahr.schuetze(f) !== sid || f.platt) return null;
  if ((f.mgT ?? 0) > jetzt + VORAB) return null;
  const r = fahr.raum, l = r.lauf.get(sid), m = l && !l.bot ? f.mun?.mg : null, seite = l?.seite ?? 'bw', kann = mgKann(m);
  if (kann !== 'ok') { if (kann === 'leer' && !(f.munHinweisT > 0)) { f.munHinweisT = 6; fahr.melde(sid, 'Bord-MG leer – Aufmunitionieren am Stützpunkt oder BW-Posten'); } return null; }
  f.mgT = Math.max(jetzt, f.mgT ?? 0) + B.pause; mgSchuss(m, f.art); if (m) f.munKey = null; const n = (f.mgN = (f.mgN ?? 0) + 1);
  const { kollision, gelaende } = r.welt, mu = muendung(f, fahrHoehe(gelaende, f)), o = mgMuendung(mu, f, B), ziele = [], spieler = [], weit2 = (B.reichweite + 6) ** 2;
  for (const z of r.zombies.liste.values()) if (!z.tot && !(z.soldat && z.seite === seite) && (z.x - f.x) ** 2 + (z.z - f.z) ** 2 < weit2) ziele.push({ id: z.id, x: z.x, z: z.z, e: z.ebene ?? 0, typ: z.typ, anim: z.anim, merkmal: zombieMerkmal(z), hoch: sitzFuss(z), blick: z.blick });
  for (const [pid, q] of r.lauf) if (pid !== sid && !q.unten && !q.versteckt && q.fz == null && (r.einst.friendlyFire || (q.seite ?? 'bw') !== seite)) spieler.push({ id: pid, x: q.x, z: q.z, e: q.ebene ?? 0 });
  const p = schussBahn({ m: mu.m, d: mu.d, reichweite: B.reichweite, kollision, gelaende, zombies: ziele.filter(z => !z.e), k: f.k, zaun: 'hart' }).punkt;   // dorthin zeigt die Zielmarke
  let d = p.map((c, i) => c - o[i]); const L = Math.hypot(...d); d = L > 4 ? d.map(c => c / L) : mu.d; d = streuen(d, B.streuung, rnd);
  const s = schiesse({ o, d, auge: o, reichweite: B.reichweite, ziele, spieler, kollision, gelaende, ebene: 0, durch: 'blech', ohneK: f.k }), [ix, iy, iz] = s.punkt; let marke = 0;
  if (r.aufklaerung?.liste.length) marke = Math.max(marke, r.aufklaerung.beschuss(l, o, d, B.reichweite)); if (r.drohnen?.ki?.liste.length) marke = Math.max(marke, r.drohnen.ki.beschuss(l, o, d, B.reichweite));
  if (marke) r.clientSenden(sid, 'marker', [0, marke > 1 ? 1 : 0]);
  for (const e of s.durch ?? []) if (e.glas) fahr.scheibeZerschiessen?.(e.k, e.seite);
  if (s.art === 'baum') r.zerst?.baumBeschuss?.(ix, iz);
  if (s.art === 'zombie' || s.art === 'spieler') {
    const schaden = B.schaden * (r.einst.waffenFaktor ?? 1) * ZONEN_FAKTOR[s.zone] * schadenAnteil(B, Math.hypot(ix - o[0], iz - o[2])) * (1 - DURCH.verlust) ** (s.durch?.length ?? 0);
    if (s.art === 'spieler') { r.spielerGetroffen(s.id, schaden, false, 'schuss', s.zone); r.clientSenden(sid, 'marker', [s.zone === 'kopf' ? 1 : 0, 0]); }
    else {
      const z = r.zombies.liste.get(s.id), tot = r.zombies.treffer(z, schaden, f.x, f.z, sid, { rueck: 0.25, taumel: 0.3, bein: s.zone === 'bein' ? schaden : 0, schuss: true, kopf: s.zone === 'kopf' });
      r.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0, zuCm(iy - gelaende.hoeheAn(z.x, z.z, z.ebene ?? 0)), ZONEN.indexOf(s.zone), Number(z.id), flugRichtung(f.x, f.z, z.x, z.z)]); r.clientSenden(sid, 'marker', [s.zone === 'kopf' ? 1 : 0, tot ? 1 : 0]);
    }
  }
  if (s.art === 'auto') { const g = fahr.liste.find(q => q !== f && !q.platt && q.kolonne && Math.hypot(q.x - ix, q.z - iz) < 7); if (g && n % 4 === 1) r.kriegswaffen?.gewarntVon?.({ g, f: g }, sid, f); }   // die Besatzung merkt, woher es kommt
  if (n % 4 === 1) {   // Lärm, Niederhalten und Schrecken nicht für jede Kugel einzeln
    if (s.art !== 'nichts') { for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && z.seite !== seite && Math.hypot(z.x - ix, z.z - iz) < 6) unterBeschuss(z, 3); r.menschen?.schuss(ix, iz, 40); }
    fahr.laerm(f.x, f.z, B.laerm * fahr.einst.laerm); r.menschen?.schuss(f.x, f.z, 100);
  }
  r.broadcast('kn', [f.k, B.bild, ...o.map(zuCm), zuCm(ix), zuCm(iy), zuCm(iz), NETZ[s.art] ?? 0]);
  return s;
}
