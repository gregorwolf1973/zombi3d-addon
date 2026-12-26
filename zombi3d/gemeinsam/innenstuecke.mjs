// Geometrie der Innenräume als gedrehte Rechtecke („Stücke“): { cx, cz, ux, uz, hl, ht } = Mitte, Längsachse (Einheitsvektor), halbe Länge, halbe Dicke.
// Wände, Möbel und geschlossene Haustüren werden zu Stücken; Kreis (Figur), Strahl (Schuss, Sicht) und Rechteck-Überlappung (Möbelplatzierung) rechnen darauf.
// Gemeinsam für Server, Client (Vorhersage) und das Werkzeug tools/innen_vorbereiten.mjs. Maße in Metern, x = Ost, z = Süd.
import { MOEBEL } from './moebelkatalog.mjs';
import { KIPP_FREI } from './innenzustand.mjs';

export const stueck = (cx, cz, ux, uz, hl, ht) => ({ cx, cz, ux, uz, hl, ht });

// Wand (Mittellinie a → b, Dicke d) in Stücke zerlegen, Lücken = Türöffnungen (typ 'tuer'), Wandlöcher (typ 'loch', gemeinsam/wandloch.mjs) und die Zugänge des
// Safehouse (typ 'zugang': Seitentüren und Fenster, was dort sperrt, regelt Innen); gewöhnliche Fenster bleiben fest
export function wandStuecke(w) {
  const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 1e-6) return [];
  const ux = dx / L, uz = dz / L, tueren = (w.oe ?? []).filter(o => o[4] === 'tuer' || o[4] === 'loch' || o[4] === 'zugang').sort((p, q) => p[0] - q[0]), aus = [];
  const fenster = (w.oe ?? []).filter(o => o[4] === 'fenster' || o[4] === 'bresche');
  const stk = (u0, u1) => {
    if (u1 - u0 <= 1e-3) return;
    const s = wandTeil(w, ux, uz, u0, u1), m = (u0 + u1) / 2;
    for (const o of fenster) if (o[1] > u0 && o[0] < u1) (s.fe ??= []).push([Math.max(o[0], u0) - m, Math.min(o[1], u1) - m, o[2], o[3], ...(o[4] === 'bresche' ? [1] : [])]);   // 5. Wert 1: Loch im Obergeschoss (gemeinsam/wandloch.mjs) · 0.75.0 Fenster im Stück: [u0, u1 (längs ab Mitte), unten, oben über dem Geschossboden]
    aus.push(s);
  };
  let u = 0; for (const t of tueren) { stk(u, Math.max(u, t[0])); u = Math.max(u, t[1]); } stk(u, L);
  return aus;
}
// ein Stück der Wand von u0 bis u1; nur für die Kamerasicht: oben = Höhe eines Geländers, aus = Außenwand (außen steht die Fassade höher)
function wandTeil(w, ux, uz, u0, u1) {
  const s = stueck(w.a[0] + ux * (u0 + u1) / 2, w.a[1] + uz * (u0 + u1) / 2, ux, uz, (u1 - u0) / 2, w.d / 2);
  if (w.h) s.oben = w.h; if (w.aus) s.aus = true; if (w.gel) s.gel = true;   // 0.99.49 Geländer aus Rohr: Kamera und Schüsse gehen durch
  return s;
}
// Stürze über den Öffnungen einer Wand (für Körper und Schüsse kein Hindernis, aber sie verdecken der Kamera die Sicht): unten = Oberkante der Öffnung (m über dem Boden)
export function sturzStuecke(w) {
  const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 1e-6) return [];
  const ux = dx / L, uz = dz / L;
  return (w.oe ?? []).filter(o => (o[4] === 'tuer' || o[4] === 'loch' || o[4] === 'zugang') && o[1] - o[0] > 1e-3).map(o => Object.assign(wandTeil(w, ux, uz, o[0], o[1]), { unten: o[3], sturz: true }));
}
// Möbelstück als Rechteck (Breite entlang (cos w, −sin w)); null für flache/Deko-Teile und kleine umgekippte Teile (ohne Kollision)
export function moebelStueck(m) {
  const k = MOEBEL[m.art]; if (!k || k.flach || k.deko || (m.u && KIPP_FREI.has(m.art))) return null;
  const s = stueck(m.x, m.z, Math.cos(m.w), -Math.sin(m.w), k.b / 2, k.t / 2);
  if (k.h <= STEIG_MAX_H) s.steig = k.h;   // niedrig genug zum Drübersteigen (gemeinsam/bewegung.mjs): Höhe der Oberkante in m
  return s;
}
export const STEIG_MAX_H = 0.8;   // m: höhere Möbel (Sofa 0,85, Schränke, Regale, Kühlschrank) blockieren weiter
// geschlossene Haustür: dünne Platte in der Türöffnung
export const tuerStueck = t => stueck(t.x, t.z, -t.nz, t.nx, t.b / 2, 0.06);

// Kreis (x, z, r) berührt das Stück?
export function kreisTrifft(s, x, z, r) {
  const dx = x - s.cx, dz = z - s.cz, weit = s.hl + s.ht + r; if (dx > weit || dx < -weit || dz > weit || dz < -weit) return false;   // 23.12. meist weit weg: ohne Drehung erledigt
  const lu = dx * s.ux + dz * s.uz, lv = -dx * s.uz + dz * s.ux;
  const ex = Math.max(Math.abs(lu) - s.hl, 0), ez = Math.max(Math.abs(lv) - s.ht, 0);
  return ex * ex + ez * ez < r * r || (Math.abs(lu) <= s.hl && Math.abs(lv) <= s.ht);
}
// Strecke (x0,z0)→(x1,z1) gegen das Stück: Anteil t des Eintritts oder null
export function strahlTrifft(s, x0, z0, x1, z1) {
  const r = s.hl + s.ht;   // 26.12. liegt die ganze Strecke auf einer Seite daneben: ohne Drehung erledigt (wie kreisTrifft; Sichtstrahlen der KI)
  if ((x0 - s.cx > r && x1 - s.cx > r) || (s.cx - x0 > r && s.cx - x1 > r) || (z0 - s.cz > r && z1 - s.cz > r) || (s.cz - z0 > r && s.cz - z1 > r)) return null;
  const dx = x1 - x0, dz = z1 - z0, px = x0 - s.cx, pz = z0 - s.cz;
  const pu = px * s.ux + pz * s.uz, pv = -px * s.uz + pz * s.ux, du = dx * s.ux + dz * s.uz, dv = -dx * s.uz + dz * s.ux;
  // zwei Achsen (längs, quer) ohne Hilfsarrays (0.51.1: heißer Pfad, Speichermüll auf dem Tablet)
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 2; k++) {
    const p = k ? pv : pu, d = k ? dv : du, h = k ? s.ht : s.hl;
    if (Math.abs(d) < 1e-12) { if (Math.abs(p) > h) return null; continue; }
    let ta = (-h - p) / d, tb = (h - p) / d; if (ta > tb) { const q = ta; ta = tb; tb = q; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return null;
  }
  return t0;
}
// Zwei gedrehte Rechtecke überlappen (Trennachsen), mit zusätzlichem Abstand m
export function stueckeUeberlappen(a, b, m = 0) {
  for (const [ux, uz] of [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]]) {
    const ra = a.hl * Math.abs(a.ux * ux + a.uz * uz) + a.ht * Math.abs(-a.uz * ux + a.ux * uz) + m / 2;
    const rb = b.hl * Math.abs(b.ux * ux + b.uz * uz) + b.ht * Math.abs(-b.uz * ux + b.ux * uz) + m / 2;
    if (Math.abs((b.cx - a.cx) * ux + (b.cz - a.cz) * uz) > ra + rb) return false;
  }
  return true;
}
export const stueckAus = (cx, cz, w, b, t) => stueck(cx, cz, Math.cos(w), -Math.sin(w), b / 2, t / 2);
