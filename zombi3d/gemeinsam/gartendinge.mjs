// Hintergärten (Gregor 8.12.): bei rund 40 % der Wohnhäuser 1–3 Gartendinge 3–9 m hinter/neben dem Haus ("hinten" = von der nächsten Straße abgewandt). Reine Rechnung
// aus Weltdaten, fest (hash01), auf Server und Client gleich; Darstellung: client/gartendinge.mjs. Seit 17.12. feste Hindernisse (gartenHindernisse).
// 0.99.150 Gregor 11.12.: „Panzer fährt durch ein Gartenhaus → das Gartenhaus wird plattgewalzt“ – Panzer und Lkw walzen alle Gartendinge platt wie Straßenmöbel
// (gemeinsam/moebelbruch.mjs; kollision.gartenBruch, Server server/welt.mjs, Client client/gartendinge.mjs; gerufen aus gemeinsam/fahren.mjs moebelBruch). Dauerhaft wie alle Schäden.
import { hash01 } from './front.mjs';
import { imPolygon } from './kollision.mjs';
import { hausReihen } from './zaunarten.mjs';
import { istFahrbahn } from './bodenkarte.mjs';
import { rahmenVon } from './karte.mjs';
import { REIHEN_ARTEN } from './reihengaerten.mjs';

// Grundfläche (halbe Länge hx quer, hz tief; lokal +z = Vorderseite), Gewicht der Häufigkeit
export const GARTEN = {
  gartenhaus: { hx: 1.0, hz: 1.5, w: 0.18 }, waeschespinne: { hx: 1.7, hz: 1.7, w: 0.15 }, terrasse: { hx: 1.5, hz: 1.4, w: 0.12 }, terrasse2: { hx: 1.3, hz: 1.2, w: 0.08 },
  trampolin: { hx: 1.9, hz: 1.9, w: 0.12 }, sandkasten: { hx: 0.8, hz: 0.8, w: 0.1 }, komposter: { hx: 0.6, hz: 0.6, w: 0.12 }, holzstapel: { hx: 1.0, hz: 0.45, w: 0.13 },
};
// 25.12.2026 LVL3 Kertsch: Höfe der Privathäuser – Weinlaube, Sommerdusche mit Blechtank, Gemüsebeet, Wäscheleine zwischen zwei Rohren, Bude aus Resten (client/krimgarten.mjs)
export const GARTEN_KRIM = {
  laube: { hx: 1.5, hz: 2.4, w: 0.24 }, dusche: { hx: 0.65, hz: 0.65, w: 0.13 }, beet: { hx: 1.5, hz: 2.2, w: 0.26 }, leine: { hx: 0.4, hz: 2.6, w: 0.15 }, bude: { hx: 1.1, hz: 1.4, w: 0.15 }, holzstapel: { hx: 1.0, hz: 0.45, w: 0.07 },
};
export const ARTEN = Object.keys(GARTEN);
// 13.12. Reihenhaus-Gärten (gemeinsam/reihengaerten.mjs): Sichtschutzwand, Gartentor, Gartenmöbel, Markise, Carport, Kinderding – feste Lagen aus zaeune.reihen, nicht zufällig
export const masse = art => GARTEN[art] ?? GARTEN_KRIM[art] ?? REIHEN_ARTEN[art];
export const GARTEN_REGEL = { anteil: 0.4, max: 3, ab: 3, bis: 9, versuche: 16, saat: 53 };
const artWahl = (u, G = GARTEN) => { const A = Object.keys(G); let t = u * A.reduce((s, a) => s + G[a].w, 0); for (const a of A) { t -= G[a].w; if (t < 0) return a; } return A[0]; };
const mitte = r => r.reduce((m, q) => [m[0] + q[0] / r.length, m[1] + q[1] / r.length], [0, 0]);
const G = 12, zk = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G);
const rd = v => Math.round(v * 100) / 100;

// Lagen wie im Client (ohne die Streifen vor Garagentoren, gemeinsam/torfrei.mjs): Server und Client rechnen dieselbe Liste; daten wie gartenRechnen, dazu torFrei
export const gartenLagen = (daten, torFrei = null) => gartenRechnen(daten).filter(l => !torFrei?.imStreifen(l.x, l.z, 0.5));
// Umriss je Stück für MoebelBruch ({ x, z, w, l längs (lokal z), b quer (lokal x) }), Ids = Index in der Lageliste
export const gartenBruchListe = lagen => lagen.map(l => ({ x: l.x, z: l.z, w: l.w, l: masse(l.art).hz * 2, b: masse(l.art).hx * 2 }));

// 17.12. Gregor: „wir können durch z.B. gartenhäuser laufen, das sollte nicht sein“ – Hindernisse je Art: [quer, tief (Mitte, lokal), tief, quer (Maße), Höhe] in m, wie gezeichnet
// (client/gartenbau.mjs, client/reihengaerten.mjs). Ohne Eintrag bleibt es offen: Sandkasten (22 cm hoher Rand), Gartentor, Markise, Kinderding
// und dünne Stangen wie bei Laternen und Schildern (Wäschespinne, Carportpfosten: Zombies und Kameraden blieben daran vor den Haustüren hängen).
const FEST = {
  gartenhaus: [[0, 0, 3.0, 2.0, 2.4]], trampolin: [[0, 0, 3.2, 2.5, 0.75], [0, 0, 2.5, 3.2, 0.75]], komposter: [[0, 0, 1.0, 1.0, 0.93]], holzstapel: [[0, 0, 0.6, 1.95, 1.25]],
  terrasse: [[0, 0, 1.9, 0.5, 0.85], [0, 0, 0.8, 2.2, 0.85]], terrasse2: [[0, 0, 1.9, 0.5, 0.85], [0, 0, 0.8, 1.2, 0.85]],
  bude: [[0, 0, 2.6, 2.0, 2.1]], dusche: [[0, 0, 1.0, 1.0, 2.4]],
  sichtschutz: [[0, 0, 0.1, 2.8, 1.8]], gartenmoebel: [[0, 0, 2.1, 0.5, 0.9], [0, 0, 0.5, 2.1, 0.9], [0, 0, 1.0, 1.0, 0.9]],
};
const CARPORT_AUTO = [0, 0, 4.3, 1.75, 1.4];   // v = 1: darunter parkt ein Auto
// Stücke genau vor einem Hauseingang: dort parkt kein Auto unter dem Carport bzw. steht keine Sichtschutzwand. Feste Liste, weil der Client die Hauspläne erst nachlädt;
// tests/feste_dinge.test.mjs prüft sie gegen alle Eingänge und nennt fehlende (Art, x, z in ganzen m).
const VOR_TUER = new Set(['carport -93 138', 'carport -80 121', 'sichtschutz -259 -18', 'carport 119 233', 'carport 371 265', 'carport 109 361', 'sichtschutz 496 470', 'carport -493 411', 'sichtschutz 219 491', 'carport -52 235', 'carport 184 -556', 'carport 133 -506', 'carport -70 -571']);
const vorTuer = l => VOR_TUER.has(`${l.art} ${Math.round(l.x)} ${Math.round(l.z)}`);
// 24.12. seit den neuen Zäunen (0.99.383) stand noch eine davor: zur Seite gerückt statt entfernt, damit die Nummern der Gartendinge in gespeicherten Welten gleich bleiben
const VERSETZT = { 'sichtschutz -102 312': [-1.7, 2.1] };
const versetzen = l => { const v = VERSETZT[`${l.art} ${Math.round(l.x)} ${Math.round(l.z)}`]; return v ? { ...l, x: l.x + v[0], z: l.z + v[1] } : l; };
const eingaengeFrei = lagen => lagen.map(versetzen).filter(l => !(l.art === 'sichtschutz' && vorTuer(l))).map(l => (l.v === 1 && vorTuer(l) ? { ...l, v: 0 } : l));
// → Einträge für gemeinsam/hindernisse.mjs; gid = Index in der Lageliste (plattgewalzt → frei, kollision.gartenBruch), umfahr: Panzer und Lkw fahren hindurch
export const gartenHindernisse = lagen => lagen.flatMap((g, gid) => {
  const c = Math.cos(g.w), s = Math.sin(g.w); return [...(FEST[g.art] ?? []), ...(g.art === 'carport' && g.v === 1 ? [CARPORT_AUTO] : [])].map(([u, v, l, b, h]) => ({ x: g.x + u * c + v * s, z: g.z - u * s + v * c, w: g.w, l, b, h, kiste: true, garten: g.art, gid, umfahr: true }));
});

// daten: { ringe, haeuser (haeuser_info.haeuser), strassen (strassen.json), zaeune (Zaeune oder null), grenze, halb (meta), kollision, hoehe (x, z) → m }
export function gartenRechnen({ ringe, haeuser, strassen, zaeune = null, grenze = null, halb, kollision = null, hoehe = () => 0 }) {
  const alle = (strassen?.strassen ?? []).filter(s => s.p?.length >= 4 && s.t !== 'rail'), fahr = alle.filter(s => istFahrbahn(s) && s.t !== 'service');
  const R = halb !== undefined ? rahmenVon(halb) : null, { nahe } = hausReihen(ringe);
  const segGitter = new Map(), put = (s, a, b, c, d) => { for (let i = Math.floor(Math.min(a, c) / G) - 1; i <= Math.floor(Math.max(a, c) / G) + 1; i++) for (let j = Math.floor(Math.min(b, d) / G) - 1; j <= Math.floor(Math.max(b, d) / G) + 1; j++) { const k = i * 65536 + j; (segGitter.get(k) ?? segGitter.set(k, []).get(k)).push(s); } };
  for (const s of alle) for (let i = 0; i + 3 < s.p.length; i += 2) put({ ax: s.p[i], az: s.p[i + 1], bx: s.p[i + 2], bz: s.p[i + 3], halb: (s.b ?? 2) / 2 }, s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3]);
  const distSeg = (q, x, z) => { const dx = q.bx - q.ax, dz = q.bz - q.az, l2 = dx * dx + dz * dz || 1e-6, u = Math.max(0, Math.min(1, ((x - q.ax) * dx + (z - q.az) * dz) / l2)); return Math.hypot(x - q.ax - u * dx, z - q.az - u * dz); };
  const aufStrasse = (x, z, r) => (segGitter.get(zk(x, z)) ?? []).some(q => distSeg(q, x, z) < q.halb + r + 0.5);
  const zaun = (x, z, r) => { if (!zaeune) return false; for (const dx of [-8, 0, 8]) for (const dz of [-8, 0, 8]) for (const k of zaeune.bei(x + dx, z + dz) ?? []) { const s = zaeune.seg[k]; if (distSeg({ ax: s.x0, az: s.z0, bx: s.x1, bz: s.z1 }, x, z) < s.halb + r + 0.45) return true; } return false; };
  const ringGitter = new Map(); ringe.forEach((r, i) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } for (let x = Math.floor(a / G); x <= Math.floor(c / G); x++) for (let z = Math.floor(b / G); z <= Math.floor(d / G); z++) { const k = x * 65536 + z; (ringGitter.get(k) ?? ringGitter.set(k, []).get(k)).push(i); } });
  const imHaus = (x, z) => (ringGitter.get(zk(x, z)) ?? []).some(i => imPolygon(ringe[i], x, z));
  const fahrFuss = (x, z) => {
    let best = null;
    for (const s of fahr) { const p = s.p; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue; if (Math.abs((ax + p[i + 2]) / 2 - x) > 90 || Math.abs((az + p[i + 3]) / 2 - z) > 90) continue; const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), fx = ax + dx * u, fz = az + dz * u, d = Math.hypot(x - fx, z - fz); if (!best || d < best.d) best = { d, fx, fz }; } }
    return best;
  };
  const krim = !!halb?.meer, KG = krim ? GARTEN_KRIM : GARTEN, anteil = krim ? 0.75 : GARTEN_REGEL.anteil, gesetzt = new Map(), aus = [];
  for (const d of (krim ? null : zaeune?.reihen?.dinge) ?? []) { const e = { art: d.art, x: d.x, z: d.z, w: d.w, haus: d.haus, v: d.v }; aus.push(e); const k = zk(d.x, d.z); (gesetzt.get(k) ?? gesetzt.set(k, []).get(k)).push(e); }   // zuerst die festen Reihenhaus-Dinge, die Zufallsdinge weichen aus
  const platz = (art, x, z, w) => {
    const g = KG[art], c = Math.cos(w), sn = Math.sin(w), r = Math.max(g.hx, g.hz);
    let lo = 1e9, hi = -1e9;
    for (const [u, v] of [[0, 0], [g.hx, g.hz], [-g.hx, g.hz], [g.hx, -g.hz], [-g.hx, -g.hz], [g.hx, 0], [-g.hx, 0], [0, g.hz], [0, -g.hz]]) {
      const px = x + u * c + v * sn, pz = z - u * sn + v * c;
      if (R && !(px > R.xw + 4 && px < R.xe - 4 && pz > R.zn + 4 && pz < R.zs - 4)) return false;
      if (grenze && !grenze.innen(px, pz)) return false;
      if (imHaus(px, pz) || nahe(px, pz, 0.9) || aufStrasse(px, pz, 0.2) || zaun(px, pz, 0.1) || (kollision && kollision.blockiert(px, pz, 0.2))) return false;
      const y = hoehe(px, pz); lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    if (hi - lo > 0.7) return false;
    for (const dx of [-G, 0, G]) for (const dz of [-G, 0, G]) for (const o of gesetzt.get(zk(x + dx, z + dz)) ?? []) if (Math.hypot(o.x - x, o.z - z) < r + Math.max(masse(o.art).hx, masse(o.art).hz) + 0.4) return false;
    return true;
  };
  haeuser.forEach((h, i) => {
    if (h.kl !== 'wohn' || !ringe[i] || ringe[i].length < 3 || hash01(i, 1, GARTEN_REGEL.saat) >= anteil || (krim && h.area > 260)) return;
    const [cx, cz] = mitte(ringe[i]), f = fahrFuss(cx, cz), a0 = hash01(i, 2, GARTEN_REGEL.saat) * 6.283;
    let bx = f ? cx - f.fx : Math.sin(a0), bz = f ? cz - f.fz : Math.cos(a0); const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    const n = 1 + Math.min(GARTEN_REGEL.max - 1, Math.floor(hash01(i, 3, GARTEN_REGEL.saat) * GARTEN_REGEL.max));
    for (let t = 0; t < n; t++) {
      const art = artWahl(hash01(i, 10 + t, GARTEN_REGEL.saat), KG), g = KG[art];
      // 13.12. Gregor: Holzstapel und Komposter nur am Einfamilienhaus (60–200 m²) oder streng im Hintergarten – an größeren Häusern nur die ersten Versuche (±46° hinter dem Haus), nie seitlich/vorn
      const nurHinten = (art === 'holzstapel' || art === 'komposter') && !(h.area >= 60 && h.area <= 200);
      for (let v = 0; v < GARTEN_REGEL.versuche; v++) {
        if (nurHinten && v >= 8) break;
        const hs = k => hash01(i * 64 + t * 16 + v, k, GARTEN_REGEL.saat), ang = (hs(1) - 0.5) * (v < 8 ? 1.6 : 3.4), co = Math.cos(ang), si = Math.sin(ang), dx = bx * co - bz * si, dz = bx * si + bz * co;
        let ext = 0; for (const [x, z] of ringe[i]) ext = Math.max(ext, (x - cx) * dx + (z - cz) * dz);
        const d = GARTEN_REGEL.ab + hs(2) * (GARTEN_REGEL.bis - GARTEN_REGEL.ab) + Math.max(g.hx, g.hz), x = cx + dx * (ext + d), z = cz + dz * (ext + d);
        const w = art === 'gartenhaus' ? Math.atan2(-bx, -bz) + (hs(3) < 0.5 ? 0 : 0.0) : Math.atan2(bx, bz) + (hs(3) < 0.5 ? 0 : Math.PI / 2) + (hs(4) - 0.5) * 0.3;
        if (!platz(art, x, z, w)) continue;
        const e = { art, x: rd(x), z: rd(z), w: rd(w), haus: i }; aus.push(e); const k = zk(x, z); (gesetzt.get(k) ?? gesetzt.set(k, []).get(k)).push(e); break;
      }
    }
  });
  return eingaengeFrei(aus);
}
