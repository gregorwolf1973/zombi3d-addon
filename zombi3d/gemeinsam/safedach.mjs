// 14.12. Gregor: „Wenn ich auf das Dach zum NH90 klettere, wäre es schön, wenn ich ihn dort stehen sähe und erst hinlaufen und einsteigen kann.
// Wenn ich vom Dach falle, sollen mir LP abgezogen werden.“ – Das Flachdach des Safehouse (Kirche) ist eine eigene Ebene DACH_EB, eingebaut wie die
// Tiefgarage (gemeinsam/tiefgarage.mjs tgEinbauen): gelaende.hoeheAn, kollision.blockiert/strahl/ebeneNach/sichtfrei kennen sie.
// Höhen (im Spiel abgetastet, tools/_dachmess.mjs): Dachhaut plan.yf + DACH.haut (client/kircheaussen.mjs H.dach), in der Mitte ein erhöhtes Quadrat
// (Kantenlänge 2 × DACH.aufsatz) auf Höhe der Landefläche des NH90 (safeLage().dach.y), am Rand eine Rampe DACH.rampe m breit.
// Wer über den Rand (Umriss + DACH.rand) läuft, fällt: Ebene 0, Schaden DACH.sturz × Lebenskraft (server/raum.mjs, server/spieler.mjs).
// Hinauf und hinunter geht es über das Gerüst (gemeinsam/hubschrauber.mjs GERUEST): oben steht man an DACH.oben m innen vor der Wand.
import { imPolygon, randAbstand } from './kollision.mjs';
import { HELI, safeLage } from './hubschrauber.mjs';

export const DACH_EB = 8;
export const DACH = { haut: 8.6, aufsatz: 11.25, rampe: 1.0, rand: 0.3, oben: 1.6, halb: 22.8, sturz: 0.6, heli: { breit: 1.35, lang: 7.5 } };

// Dach aus hausInfo/start (wie safeLage) und dem Hausplan (lazy: im Client kommt er erst mit der Weltkachel; vorher gilt ein Quadrat DACH.halb)
export function dachBauen(hausInfo, start, innen = null) {
  const L = safeLage(hausInfo, start); if (!L) return null;
  const M = L.dach, nx = L.leiter.nx, nz = L.leiter.nz, ux = -nz, uz = nx;
  const lok = (x, z) => [(x - M.x) * ux + (z - M.z) * uz, (x - M.x) * nx + (z - M.z) * nz];   // [entlang der Eingangsseite, zur Eingangsseite hin]
  let plan = null;
  const planHole = () => { if (plan || !innen) return plan; const k = innen.hausAn?.(M.x, M.z) ?? -1; plan = k >= 0 ? innen.haeuser[k]?.plan ?? null : null; return plan; };
  const haut = () => (planHole() ? plan.yf + DACH.haut : M.y - 0.92);
  // Fläche: im Umriss oder höchstens DACH.rand darüber hinaus (Attika)
  const auf = (x, z, rand = DACH.rand) => {
    const p = planHole();
    if (p) return imPolygon(p.ring, x, z) || randAbstand(p.ring, x, z) <= rand;
    const [a, b] = lok(x, z); return Math.max(Math.abs(a), Math.abs(b)) <= DACH.halb + rand;
  };
  // Anteil t der Strecke (x0, z0) → (x1, z1), ab dem sie über den Dachrand hinaus ist (Umriss + 0,6 m); 1 = bleibt auf dem Dach
  const raus = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.25));
    for (let i = 0; i <= n; i++) if (!auf(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, 0.6)) return i / n;
    return 1;
  };
  // Höhe der Lauffläche: Quadrat in der Mitte, Rampe, sonst Dachhaut
  const hoehe = (x, z) => {
    const [a, b] = lok(x, z), d = Math.max(Math.abs(a), Math.abs(b)) - DACH.aufsatz, h0 = haut();
    if (d <= 0) return M.y; if (d >= DACH.rampe) return h0;
    return M.y + (h0 - M.y) * d / DACH.rampe;
  };
  // oben am Gerüst: Standplatz auf dem Dach innen vor der Wand
  const wx = L.leiter.x - nx * 0.25, wz = L.leiter.z - nz * 0.25;
  const oben = { x: wx - nx * DACH.oben, z: wz - nz * DACH.oben };
  // der NH90 steht auf dem Dach: sein Rumpf sperrt (h = { x, z, w } oder null)
  let heli = null;
  const heliTrifft = (x, z, r) => {
    if (!heli) return false;
    const dx = x - heli.x, dz = z - heli.z, s = Math.sin(heli.w), c = Math.cos(heli.w), quer = dx * c - dz * s, laengs = dx * s + dz * c;   // Modell: +z vorn, +x rechts (Tür)
    return Math.abs(quer) <= DACH.heli.breit * HELI.massstab + r && Math.abs(laengs) <= DACH.heli.lang * HELI.massstab + r;
  };
  return { L, M, auf, raus, hoehe, haut, oben, lok, setzeHeli: h => { heli = h ? { x: h.x, z: h.z, w: h.w } : null; }, heliTrifft, plan: planHole };
}

// gelaende und kollision um das Dach erweitern (Server: server/welt.mjs, Client: client/welt.mjs), nach tgEinbauen
export function dachEinbauen(gelaende, kollision, hausInfo, start) {
  if (!gelaende || gelaende.dach) return gelaende?.dach ?? null;
  const D = dachBauen(hausInfo, start, gelaende.innen ?? kollision?.innen ?? null); if (!D) return null;
  const hAlt = gelaende.hoeheAn.bind(gelaende);
  gelaende.hoeheAn = (x, z, eb = 0) => (eb === DACH_EB ? (D.auf(x, z) ? D.hoehe(x, z) : gelaende.terrainAn(x, z)) : hAlt(x, z, eb));
  gelaende.dach = D;
  if (kollision) {
    const bAlt = kollision.blockiert.bind(kollision), sAlt = kollision.strahl.bind(kollision), eAlt = kollision.ebeneNach.bind(kollision), sfAlt = kollision.sichtfrei.bind(kollision);
    kollision.blockiert = (x, z, r = 0.3, eb = 0, hopt = null) => (eb === DACH_EB ? D.heliTrifft(x, z, r) : bAlt(x, z, r, eb, hopt));
    // vom Dach: erst jenseits des Dachrands zählt etwas (die Brüstung ist niedriger als die Firsthöhe des alten Modells), dort mit Höhen wie auf Ebene 0
    const vomDach = (x0, z0, x1, z1, y0, y1, zaehlt) => {
      const t0 = D.raus(x0, z0, x1, z1); if (t0 >= 1) return 1;
      const ya = y0 + (y1 - y0) * t0, t = sAlt(x0 + (x1 - x0) * t0, z0 + (z1 - z0) * t0, x1, z1, 0, zaehlt, [ya, y1]);
      return t >= 1 ? 1 : t0 + (1 - t0) * t;
    };
    kollision.strahl = (x0, z0, x1, z1, eb = 0, zaehlt = null, hoch = null) => {
      if (eb !== DACH_EB) return sAlt(x0, z0, x1, z1, eb, zaehlt, hoch);
      const [y0, y1] = hoch ?? [D.hoehe(x0, z0) + 1.5, D.hoehe(x0, z0) + 1.5];
      return vomDach(x0, z0, x1, z1, y0, y1, zaehlt);
    };
    kollision.dachStrahl = vomDach;
    kollision.ebeneNach = (x, z, eb) => (eb === DACH_EB ? (D.auf(x, z) ? DACH_EB : 0) : eAlt(x, z, eb));
    // Sicht zwischen Dach und Boden: Strahl mit Augenhöhen
    const auge = (x, z, e) => (e === DACH_EB ? D.hoehe(x, z) : gelaende.terrainAn(x, z)) + 1.5;
    kollision.sichtfrei = (x0, z0, x1, z1, e0 = 0, e1 = e0) => {
      if (e0 !== DACH_EB && e1 !== DACH_EB) return sfAlt(x0, z0, x1, z1, e0, e1);
      if (e0 === e1) return true;
      if ((e0 === DACH_EB ? e1 : e0) !== 0) return false;
      return e0 === DACH_EB ? vomDach(x0, z0, x1, z1, auge(x0, z0, e0), auge(x1, z1, e1), null) >= 1 : vomDach(x1, z1, x0, z0, auge(x1, z1, e1), auge(x0, z0, e0), null) >= 1;
    };
    kollision.dach = D;
  }
  return D;
}
