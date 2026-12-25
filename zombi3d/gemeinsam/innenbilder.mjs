// Bilder an den Innenwänden (0.35.0): gerahmte Gemälde (gemeinsam/gemaelde.mjs). Reine Funktionen ohne THREE: Plan → Hängeplätze; fester Zufall je Haus und
// Raum, deshalb sehen alle Spieler dieselben Bilder. Gehängt wird nur an freie Wandflächen: nie vor oder über Fenstern (auch vernagelten), Türen, Wandecken,
// Treppen oder vor Möbeln, die bis an das Bild reichen. Maßgeblich ist der unversehrte Plan; Wandlöcher der Kanone nehmen nur die Bilder weg, die dort
// hingen (bilderOhneLoecher) – die übrigen bleiben, wo sie sind. Gezeichnet in client/innendeko.mjs.
import { mulberry32, hashText } from './zufall.mjs';
import { imPolygon } from './kollision.mjs';
import { stueck, stueckAus, wandStuecke, stueckeUeberlappen } from './innenstuecke.mjs';
import { MOEBEL } from './moebelkatalog.mjs';
import { GEMAELDE } from './gemaelde.mjs';

// Bilder je Raum: [mindestens, höchstens] und bevorzugte Motive
export const BILDER_JE_RAUM = {
  wohnzimmer: [2, 3, ['landschaft', 'portraet', 'stillleben']], wohnkueche: [1, 2, ['stillleben', 'landschaft']], flur: [1, 2, ['portraet', 'landschaft']],
  schlafzimmer: [1, 2, ['landschaft', 'portraet', 'stillleben']], kinderzimmer: [0, 1, ['landschaft']], kueche: [0, 1, ['stillleben']],
};
const ANTEIL = { bewohnt: 1, verbarrikadiert: 0.85, gepluendert: 0.55 };   // geplündert: viele Bilder fehlen; ausgebrannt, Lager und Hallen: keine
export const BILD_MITTE = 1.58, BILD_UNTEN = 1.05, BILD_OBEN = 2.4, BILD_TIEFE = 0.04;   // m über dem Boden; Dicke vor der Wand
const LUFT = { tuer: 0.22, fenster: 0.38, zugang: 0.4 }, ECKE = 0.14, MOEBEL_VOR = 0.45, ABSTAND = 0.3, LOCH_LUFT = 0.45;   // m
const r3 = v => Math.round(v * 1000) / 1000;
const oeffnungen = w => w.oe0 ?? w.oe ?? [];   // ohne Wandlöcher (gemeinsam/wandloch.mjs merkt sich die ursprünglichen)

// Grundfläche eines Möbels (umgekippt: es liegt, Höhe und Tiefe tauschen)
function moebelFlaeche(m) {
  const k = MOEBEL[m.art]; if (!k || k.flach) return null;
  return { s: stueckAus(m.x, m.z, m.w, k.b, m.u ? k.h : k.t), oben: (m.y ?? 0) + (m.u ? k.t : k.h) };
}

// Prüfwerkzeug eines Geschosses: passt ein Bild (Breite b, Höhe h) an Wand wi, Seite n, Mitte u in den Raum ri?
function pruefer(plan, geschoss) {
  const og = geschoss !== plan;
  const waende = geschoss.waende.map(w => wandStuecke({ ...w, oe: oeffnungen(w) }));
  const moebel = geschoss.moebel.map(moebelFlaeche).filter(Boolean);
  const tueren = geschoss.tueren ?? [], aussen = og ? [] : [...tueren.filter(t => t.haus), ...(plan.zugaenge ?? [])];
  const T = plan.treppe, treppe = T ? stueckAus(T.x, T.z, T.w, T.B + 0.3, T.L + 0.3) : null;
  return (ri, wi, nx, nz, u, b, h) => {
    const w = geschoss.waende[wi], dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const u0 = u - b / 2, u1 = u + b / 2; if (u0 < ECKE || u1 > L - ECKE) return null;
    for (const o of oeffnungen(w)) { const l = LUFT[o[4]] ?? 0.3; if (u1 > o[0] - l && u0 < o[1] + l) return null; }
    const fx = w.a[0] + ux * u + nx * w.d / 2, fz = w.a[1] + uz * u + nz * w.d / 2;   // Mitte auf der Wandfläche
    const polys = geschoss.raeume[ri].polys;
    for (const q of [-b / 2 - 0.08, -b / 4, 0, b / 4, b / 2 + 0.08]) if (!polys.some(pg => imPolygon(pg, fx + ux * q + nx * 0.14, fz + uz * q + nz * 0.14))) return null;
    // Fenster (auch an überlappenden Außenwänden): Bretter davor ragen seitlich über die Öffnung hinaus
    for (const f of geschoss.fenster) if (f.nx * nx + f.nz * nz > 0.7) {
      const ex = f.x - fx, ez = f.z - fz; if (Math.abs(ex * nx + ez * nz) < 0.9 && Math.abs(ex * ux + ez * uz) < b / 2 + (f.b + 0.55) / 2 + 0.05) return null;
    }
    // keine Ecke, kein Wandstoß, keine zweite Wand davor
    const flach = stueck(fx + nx * 0.075, fz + nz * 0.075, ux, uz, b / 2 + 0.1, 0.065);
    if (waende.some((l, i) => i !== wi && l.some(s => stueckeUeberlappen(flach, s)))) return null;
    // Raum davor: Möbel, die bis ans Bild reichen, Türbereiche, Treppe
    const vor = stueck(fx + nx * (MOEBEL_VOR / 2 + 0.005), fz + nz * (MOEBEL_VOR / 2 + 0.005), ux, uz, b / 2 + 0.06, MOEBEL_VOR / 2), unten = BILD_UNTEN;
    const y = Math.max(unten + h / 2, Math.min(BILD_OBEN - h / 2, BILD_MITTE));
    if (moebel.some(m => m.oben > y - h / 2 - 0.08 && stueckeUeberlappen(vor, m.s))) return null;
    if (tueren.some(t => stueckeUeberlappen(vor, stueck(t.x, t.z, -t.nz, t.nx, t.b / 2 + 0.1, 0.5)))) return null;
    if (aussen.some(t => Math.hypot(t.x - fx, t.z - fz) < 1.3 + b / 2)) return null;   // das Türblatt schwingt nach innen
    if (treppe && stueckeUeberlappen(vor, treppe)) return null;
    return { wi, u0: r3(u0), u1: r3(u1), x: r3(fx), y, z: r3(fz), nx: r3(nx), nz: r3(nz), b: r3(b), h: r3(h), vor };
  };
}

// Bilder eines Geschosses: [{ m (Index in GEMAELDE), raum, wi, u0, u1, x, y, z (Mitte auf der Wandfläche, y absolut), nx, nz (in den Raum), b, h }]
export function wandBilder(plan, geschoss = plan) {
  const anteil = plan.halle || plan.lager ? 0 : ANTEIL[plan.zustand] ?? 0; if (!anteil) return [];
  const og = geschoss === plan ? '' : 'o', passt = pruefer(plan, geschoss), aus = [], belegt = [], benutzt = new Set();
  geschoss.raeume.forEach((raum, ri) => {
    const soll = BILDER_JE_RAUM[raum.typ]; if (!soll) return;
    const rnd = mulberry32(hashText(`${plan.id}#bild${og}${ri}`));
    const [min, max, gruppen] = soll; let n = min + Math.floor(rnd() * (max - min + 1));
    // alle Wandstellen des Raums in zufälliger Reihenfolge
    const stellen = [];
    geschoss.waende.forEach((w, wi) => {
      if (w.h) return;   // Geländer
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L < 0.8) return;
      const ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L;
      for (const s of [1, -1]) for (let u = 0.4; u <= L - 0.4; u += 0.2) {
        const nx = -uz * s, nz = ux * s, px = w.a[0] + ux * u + nx * (w.d / 2 + 0.14), pz = w.a[1] + uz * u + nz * (w.d / 2 + 0.14);
        if (raum.polys.some(pg => imPolygon(pg, px, pz))) stellen.push({ wi, nx, nz, u, k: rnd() });
      }
    });
    stellen.sort((a, b) => a.k - b.k);
    for (; n > 0; n--) {
      if (rnd() >= anteil) continue;
      // Motiv: eine bevorzugte Gruppe, im Haus möglichst noch nicht aufgehängt
      const gruppe = gruppen[Math.floor(rnd() * gruppen.length)], passend = GEMAELDE.map((g, m) => m).filter(m => GEMAELDE[m].gruppe === gruppe), frei = passend.filter(m => !benutzt.has(m)), wahl = frei.length ? frei : passend;
      const m = wahl[Math.floor(rnd() * wahl.length)], g = GEMAELDE[m], seite = g.w / g.h;
      const mass = seite >= 1 ? [Math.min(0.8 + rnd() * 0.3, 0.8 * seite), 0] : [0, 0.62 + rnd() * 0.18];
      const b0 = mass[0] || mass[1] * seite, h0 = mass[1] || b0 / seite;
      let bild = null;
      for (const f of [1, 0.75]) {   // passt es nirgends, eine Nummer kleiner
        for (const s of stellen) {
          const p = passt(ri, s.wi, s.nx, s.nz, s.u, b0 * f, h0 * f);
          if (p && !belegt.some(q => stueckeUeberlappen(p.vor, q, ABSTAND))) { bild = p; break; }
        }
        if (bild) break;
      }
      if (!bild) continue;
      belegt.push(bild.vor); benutzt.add(m);
      const { vor, ...rest } = bild; aus.push({ m, raum: ri, ...rest, y: r3(geschoss.yf + bild.y) });
    }
  });
  return aus;
}

// Bilder, deren Wand an ihrer Stelle noch steht (Wandlöcher: oe vom Typ 'loch', mit etwas Abstand zum gezackten Rand)
export const bilderOhneLoecher = (bilder, geschoss) => bilder.filter(p => !(geschoss.waende[p.wi].oe ?? []).some(o => (o[4] === 'loch' || o[4] === 'bresche') && p.u1 > o[0] - LOCH_LUFT && p.u0 < o[1] + LOCH_LUFT));
