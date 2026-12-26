// Wandlöcher (E6): Ein Kanonentreffer reißt ein Loch in die Wand eines begehbaren Hauses – eine echte Öffnung (Typ 'loch' in `wand.oe`), durch die Figuren gehen,
// Schüsse fliegen und Zombies ihren Weg finden. Server (maßgeblich, server/zerstoerung.mjs) und Client (Vorhersage, Darstellung) rufen `lochSetzen` mit denselben
// Werten in derselben Reihenfolge auf; `lochPlanen` (nur Server) legt fest, wo das Loch entsteht. Das Safehouse bekommt keine Löcher.
import { imPolygon } from './kollision.mjs';
import { suchMoebel } from './innenwelt.mjs';
import { stueck, stueckeUeberlappen, kreisTrifft, wandStuecke, sturzStuecke, moebelStueck } from './innenstuecke.mjs';
import { GESCHOSS_H } from './innenplan.mjs';

export const LOCH_HOEHE = 2.2;      // m über dem Hausboden
export const LOCH_BREITE = 2.5;     // m (Vorgabe; Verwaltung: Fahrzeuge → Wandloch: Breite)
export const LOCH_MIN = 1.2;        // m: schmaler entsteht kein Loch (Türbreite 1,1 m)
export const LOCH_RAND = 1.0;       // m: so viel Wand bleibt an den Wandenden stehen (Hausecken; 0.84.1: vorher 0,35 m – sah aus wie eine durchsichtige Ecke)
const TUER_ABSTAND = 0.25;
const ECK_ABSTAND = 0.75;           // m: Abstand zu Fenstern am Wandende (0.99.38; mehr als FENSTER_NAH, sonst schluckt das Loch sie doch)          // m: Abstand zur Haustür (das Türblatt bleibt in seinem Rahmen)
const DURCHGANG = 0.85;             // m beiderseits der Wand: dort stehende Möbel gehen mit zu Bruch
// 0.99.152 Gregor 11.12. (Paket F): Hallen (Lagerhallen und Großhallen, nicht Läden/Märkte, nie das Safehouse) bekommen Löcher – aber nur durch Panzerkanone und
// Artillerie (server/hallenschaden.mjs, lochPlanen mit opt.halle); in den hohen Großhallen ist das herausgerissene Wandstück höher (HALLE_LOCH_HOEHE)
export const HALLE_LOCH_HOEHE = 3.6;
export const hallePlan = plan => !!plan && plan.halle === 'gewerbe' && !plan.thema && !plan.lager;

// 24.12. Gregor: „Ich möchte in oberen Geschossen auch Wände durchschießen können und Fenster usw.“ – Obergeschoss (plan.og): Das Loch heißt 'bresche', hat eine Unterkante
// (die Brüstung bleibt stehen, niemand fällt hinaus oder läuft hindurch), nahe Fenster gehen darin auf. Für Wege zählt es nicht, für Schüsse, Sicht und Splitter schon.
// Netz und Spielstand wie beim Erdgeschoss [Haus, Wand, u0, u1, Höhe?], nur Wandnummer + OG_WAND. Höhen in m über dem Boden des Obergeschosses, mk = Bordkanone.
export const OG_WAND = 1000, BRESCHE = { unten: 0.5, oben: 2.1, mkUnten: 0.75, mkOben: 1.85 };
export const ogHoehe = plan => plan.ebH ?? GESCHOSS_H;
const mitOben = plan => !!plan.og && !plan.gross && !plan.rohbau && !plan.halle && !plan.lager;

const rund = v => Math.round(v * 100) / 100;
const wandAchse = w => { const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz) || 1e-9; return { L, ux: dx / L, uz: dz / L }; };

// Öffnungen einer Wand samt Löchern [[u0, u1], …], überlappungsfrei und nach u sortiert: Löcher verschmelzen mit Türen und anderen Löchern, Fenster werden beschnitten
// 0.99.38 Gregor (Bild: Fensterrest mit Rahmen und schwebenden Ziegeln neben dem Loch): ein Fenster, das ins Loch reicht oder höchstens FENSTER_NAH m daneben liegt,
// geht ganz im Loch auf; das Loch reicht dann bis zur Oberkante des Fensters (o[3] des Lochs = seine Höhe über dem Hausboden)
export const FENSTER_NAH = 0.6;
export function oeffnungenMit(oe0, loecher) {
  let oe = oe0.map(o => [...o]);
  for (let [u0, u1, hl] of loecher) {
    let h = hl ?? LOCH_HOEHE;
    for (let neu = true; neu;) {   // mit Türen/Löchern/nahen Fenstern verschmelzen, bis nichts mehr dazukommt
      neu = false;
      oe = oe.filter(o => {
        const fenster = o[4] === 'fenster', weit = fenster ? FENSTER_NAH : 0;
        if ((o[4] !== 'tuer' && o[4] !== 'loch' && !fenster) || o[1] <= u0 - weit || o[0] >= u1 + weit) return true;
        u0 = Math.min(u0, o[0]); u1 = Math.max(u1, o[1]); if (o[4] !== 'tuer') h = Math.max(h, o[3]); neu = true; return false;
      });
    }
    const rest = [];
    for (const o of oe) {
      if (o[1] <= u0 || o[0] >= u1) { rest.push(o); continue; }
      if (o[0] < u0 - 0.15) rest.push([o[0], u0, o[2], o[3], o[4]]);
      if (o[1] > u1 + 0.15) rest.push([u1, o[1], o[2], o[3], o[4]]);
    }
    rest.push([u0, u1, 0, rund(h), 'loch']); oe = rest;
  }
  return oe.sort((p, q) => p[0] - q[0]);
}

// dasselbe für das Obergeschoss: [[u0, u1, unten, oben], …] als Öffnungen 'bresche'; Türen bleiben, Fenster gehen darin auf oder werden beschnitten
export function breschenMit(oe0, breschen) {
  let oe = oe0.map(o => [...o]);
  for (let [u0, u1, y0, y1] of breschen) {
    for (let neu = true; neu;) {
      neu = false;
      oe = oe.filter(o => {
        const weit = o[4] === 'fenster' ? FENSTER_NAH : o[4] === 'bresche' ? 0.3 : null;
        if (weit === null || o[1] <= u0 - weit || o[0] >= u1 + weit) return true;
        u0 = Math.min(u0, o[0]); u1 = Math.max(u1, o[1]); y0 = Math.min(y0, o[2]); y1 = Math.max(y1, o[3]); neu = true; return false;
      });
    }
    oe.push([u0, u1, rund(y0), rund(y1), 'bresche']);
  }
  return oe.sort((p, q) => p[0] - q[0]);
}

// Wand des Erdgeschosses bei (x, z) (Einschlagpunkt): { hk, wi, u (m ab Wandanfang), L } oder null. Geländer und niedrige Wände zählen nicht.
// 24.12. y: Höhe des Einschlags – trifft er das Obergeschoss, wird dort gesucht (wi + OG_WAND); über dem Obergeschoss gibt es keine Räume (null)
export function wandBei(innen, x, z, r = 0.7, y = null) {
  let best = null, bd = r;
  for (const h of innen.nahe(x, z, r + 0.5)) {
    const eh = ogHoehe(h.plan), eb = y === null || !mitOben(h.plan) ? 0 : Math.floor((y - h.plan.yf) / eh); if (eb > 1) continue;
    (eb === 1 ? h.plan.og : h.plan).waende.forEach((w, wi) => {
    if ((w.h ?? 9) < 2 || w.gel) return;
    const { L, ux, uz } = wandAchse(w); if (L < 0.05) return;
    const px = x - w.a[0], pz = z - w.a[1], u = px * ux + pz * uz, q = -px * uz + pz * ux, d = Math.hypot(Math.max(-u, 0, u - L), Math.max(Math.abs(q) - w.d / 2, 0));
    if (d < bd) { bd = d; best = { hk: h.k, wi: eb === 1 ? wi + OG_WAND : wi, u: Math.max(0, Math.min(L, u)), L }; }
    });
  }
  return best;
}

// Wo reißt ein Treffer bei (x, z) ein Loch der Breite `breite`? → { hk, wi, u0, u1 } (auf cm gerundet), { tuer: id } (Haustür getroffen: sie zerbricht) oder null
// (kein begehbares Haus, Safehouse, Wand zu kurz, Treppe dahinter, schon ein Loch, massives Nachbarhaus direkt dahinter).
export function lochPlanen(innen, x, z, breite = LOCH_BREITE, opt = {}) {   // opt.halle: auch Hallen (hallePlan) – nur Panzerkanone und Artillerie (0.99.152)
  const t = innen ? wandBei(innen, x, z, opt.r ?? 0.7, opt.y ?? null) : null; if (!t) return null;
  if (t.wi >= OG_WAND) return brescheplanen(innen, t, breite);
  const h = innen.haeuser[t.hk], plan = h.plan, w = plan.waende[t.wi], oe = w.oe ?? [];
  if ((plan.halle || plan.lager) && !(opt.halle && hallePlan(plan))) return null;   // Safehouse (Kirche): darf nicht wehrlos werden; Hallen nur auf Wunsch
  if (oe.some(o => o[4] === 'loch' && t.u > o[0] && t.u < o[1])) return null;
  const tuer = w.aus ? oe.find(o => o[4] === 'tuer' && t.u > o[0] - 0.1 && t.u < o[1] + 0.1) : null;
  if (tuer) return h.haustuer ? { hk: t.hk, tuer: h.haustuer.id } : null;
  const hb = Math.min(breite, t.L - 2 * LOCH_RAND) / 2; if (2 * hb < LOCH_MIN) return null;
  const m = Math.max(LOCH_RAND + hb, Math.min(t.L - LOCH_RAND - hb, t.u));
  let u0 = m - hb, u1 = m + hb;
  if (w.aus) for (const o of oe) if (o[4] === 'tuer' && u1 > o[0] - TUER_ABSTAND && u0 < o[1] + TUER_ABSTAND) { if (t.u < (o[0] + o[1]) / 2) u1 = o[0] - TUER_ABSTAND; else u0 = o[1] + TUER_ABSTAND; }
  // 0.99.38: Fenster am Wandende reichen in die Nachbarwand hinein (ein Fenster, zwei Planwände) – ein Loch, das sie schluckte, rissen die Außenhaut über die
  // Hausecke auf (dunkler Streifen der Innenwand); darum hält das Loch von ihnen Abstand wie von der Haustür
  for (const o of oe) if (o[4] === 'fenster' && (o[0] < 0.05 || o[1] > t.L - 0.05) && u1 > o[0] - ECK_ABSTAND && u0 < o[1] + ECK_ABSTAND) { if (o[0] < 0.05) u0 = Math.max(u0, o[1] + ECK_ABSTAND); else u1 = Math.min(u1, o[0] - ECK_ABSTAND); }
  u0 = rund(u0); u1 = rund(u1); if (u1 - u0 < LOCH_MIN) return null;
  const T = h.treppe, { ux, uz } = wandAchse(w);
  if (w.aus) for (const q of [-1, 1]) {   // Brandwand: steht hinter der Außenwand ein massives Haus ohne Innenräume (opt.bebaut), führte das Loch nur gegen dessen Mauer
    const a = q * (w.d / 2 + 0.35), px = w.a[0] + ux * (u0 + u1) / 2 - uz * a, pz = w.a[1] + uz * (u0 + u1) / 2 + ux * a; if (imPolygon(h.ring, px, pz)) continue;
    if (innen.hausAn(px, pz) < 0 && opt.bebaut?.(px, pz, plan.nr)) return null;   // ins begehbare Nachbarhaus darf man sich durchsprengen
  }
  if (T) for (const s of [0.05, 0.3, 0.5, 0.7, 0.95]) for (const q of [-1, 1]) {   // nie seitlich auf die Treppe (dort wechselt das Geschoss)
    const u = u0 + (u1 - u0) * s, a = q * (w.d / 2 + 0.3);
    if (innen.fortschritt(T, w.a[0] + ux * u - uz * a, w.a[1] + uz * u + ux * a) !== null) return null;
  }
  return { hk: t.hk, wi: t.wi, u0, u1 };
}

// Obergeschoss: gleiche Regeln für Wandenden und Fenster am Eck; vor Zimmertüren endet das Loch
function brescheplanen(innen, t, breite) {
  const w = innen.haeuser[t.hk].plan.og.waende[t.wi - OG_WAND], oe = w.oe ?? [];
  if (oe.some(o => o[4] === 'bresche' && t.u > o[0] && t.u < o[1])) return null;
  const rand = Math.min(LOCH_RAND, t.L / 5), hb = Math.min(breite, t.L - 2 * rand) / 2; if (2 * hb < LOCH_MIN) return null;
  const m = Math.max(rand + hb, Math.min(t.L - rand - hb, t.u)); let u0 = m - hb, u1 = m + hb;
  for (const o of oe) if (o[4] === 'tuer' && u1 > o[0] - TUER_ABSTAND && u0 < o[1] + TUER_ABSTAND) { if (t.u < (o[0] + o[1]) / 2) u1 = o[0] - TUER_ABSTAND; else u0 = o[1] + TUER_ABSTAND; }
  for (const o of oe) if (o[4] === 'fenster' && (o[0] < 0.05 || o[1] > t.L - 0.05) && u1 > o[0] - ECK_ABSTAND && u0 < o[1] + ECK_ABSTAND) { if (o[0] < 0.05) u0 = Math.max(u0, o[1] + ECK_ABSTAND); else u1 = Math.min(u1, o[0] - ECK_ABSTAND); }
  u0 = rund(u0); u1 = rund(u1); return u1 - u0 < LOCH_MIN ? null : { hk: t.hk, wi: t.wi, u0, u1, oben: true };
}
function brescheSetzen(innen, hk, wi, u0, u1, hoch) {
  const h = innen.haeuser[hk], w = h?.plan.og?.waende[wi - OG_WAND]; if (!w || !(u1 > u0)) return null;
  const { L, ux, uz } = wandAchse(w); u0 = Math.max(0, u0); u1 = Math.min(L, u1); const unten = hoch ? BRESCHE.mkUnten : BRESCHE.unten, oben = hoch ? BRESCHE.mkOben : BRESCHE.oben;
  w.oe0 ??= w.oe ?? []; (w.loecher ??= []).push([u0, u1, unten, oben]); w.oe = breschenMit(w.oe0, w.loecher);
  const x = w.a[0] + ux * (u0 + u1) / 2, z = w.a[1] + uz * (u0 + u1) / 2, s = w.d / 2 + 0.45, drin = q => imPolygon(h.ring, x - uz * q, z + ux * q);
  let nx = -uz, nz = ux; if (drin(s) && !drin(-s)) { nx = -nx; nz = -nz; }   // Normale zeigt nach draußen
  h.loecherOben ??= [];
  const loch = { id: `O${hk}_${h.loecherOben.length}`, hk, wi, u0, u1, x, z, ux, uz, nx, nz, b: u1 - u0, ...(hoch ? { hoch } : {}), d: w.d, aus: !!w.aus && drin(s) !== drin(-s), ebene: 1, y: h.plan.yf + ogHoehe(h.plan) + unten, h: oben - unten, moebel: [], behaelter: [] };
  h.loecherOben.push(loch);
  // Möbel, die höher als die Brüstung vor dem Loch stehen, gehen zu Bruch
  const zone = stueck(x, z, ux, uz, (u1 - u0) / 2, w.d / 2 + DURCHGANG), tot = (h.moebelTot1 ??= new Set());
  h.plan.og.moebel.forEach((m, mi) => { const q = tot.has(mi) ? null : moebelStueck(m); if (q && q.steig === undefined && stueckeUeberlappen(q, zone)) { tot.add(mi); loch.moebel.push(mi); } });
  obenBauen(innen, h);
  return loch;
}
const obenBauen = (innen, h) => innen.obenBauen(h);

// Loch in Wand wi des Hauses hk zwischen u0 und u1 (m ab Wandanfang) öffnen: Kollision, Raumgraph, Rampe und zerstörte Möbel. Liefert das Loch
// { id, hk, wi, u0, u1, x, z (Mitte), ux, uz (Wandrichtung), nx, nz (bei Außenwänden nach draußen), b, d, aus, r1, r2, moebel: [Indizes], behaelter: [Ids] } oder null.
export function lochSetzen(innen, hk, wi, u0, u1, hoch = null) {   // hoch: m über dem Hausboden (24.12. kleinere Löcher der Bordkanone), sonst LOCH_HOEHE
  if (wi >= OG_WAND) return innen ? brescheSetzen(innen, hk, wi, u0, u1, hoch) : null;
  const h = innen?.haeuser[hk], w = h?.plan.waende[wi]; if (!w || !(u1 > u0)) return null;
  const { L, ux, uz } = wandAchse(w); u0 = Math.max(0, u0); u1 = Math.min(L, u1);
  const hl = hallePlan(h.plan) && w.aus ? Math.min(HALLE_LOCH_HOEHE, (w.h ?? HALLE_LOCH_HOEHE + 0.4) - 0.4) : null;   // 0.99.152 Groß-, Lager- und Werkstatthallen (nur Panzerkanone/Artillerie reißen dort Löcher): höheres Loch
  w.oe0 ??= w.oe ?? []; (w.loecher ??= []).push(hl ? [u0, u1, hl] : hoch ? [u0, u1, hoch] : [u0, u1]); w.oe = oeffnungenMit(w.oe0, w.loecher);
  const x = w.a[0] + ux * (u0 + u1) / 2, z = w.a[1] + uz * (u0 + u1) / 2;
  const raum = (s) => { const px = x - uz * s, pz = z + ux * s; return imPolygon(h.ring, px, pz) ? innen.raumAn(hk, px, pz, 0) : -1; };
  let nx = -uz, nz = ux, r1 = raum(w.d / 2 + 0.45), r2 = raum(-w.d / 2 - 0.45);
  if (r2 === -1 && r1 !== -1) { nx = -nx; nz = -nz; [r1, r2] = [r2, r1]; }   // Normale zeigt nach draußen (wie bei der Haustür), r1 = −1
  const loch = { id: `L${hk}_${h.loecher.length}`, hk, wi, u0, u1, x, z, ux, uz, nx, nz, b: u1 - u0, ...(hoch && !hl ? { hoch } : {}), d: w.d, aus: r1 === -1 && r2 !== -1, r1, r2, haus: false, offen: true, kaputt: true, loch: true, moebel: [], behaelter: [] };
  h.loecher.push(loch); if (loch.aus) h.eing.push(loch);
  // Möbel im Durchgang gehen zu Bruch (samt ihrem Behälter)
  const zone = stueck(x, z, ux, uz, (u1 - u0) / 2, w.d / 2 + DURCHGANG), tot = (h.moebelTot ??= new Set());
  h.plan.moebel.forEach((m, mi) => {
    if (tot.has(mi)) return;
    const s = h.moebel.find(q => q.mi === mi);
    if (s ? stueckeUeberlappen(s, zone) : kreisTrifft(zone, m.x, m.z, 0.25)) { tot.add(mi); loch.moebel.push(mi); for (const b of [...h.plan.behaelter, ...suchMoebel(h.plan)]) if (Math.abs(b.x - m.x) < 0.05 && Math.abs(b.z - m.z) < 0.05) loch.behaelter.push(b.id); }
  });
  innen.stueckeBauen(h);
  return loch;
}

// Alle Löcher schließen (Raumende: die Welt gehört dem Prozess, nicht dem Raum). Liefert die geschlossenen Löcher.
export function loecherSchliessen(innen) {
  const aus = [];
  for (const h of innen?.haeuser ?? []) {
    if (h.loecherOben?.length) {
      for (const w of h.plan.og.waende) if (w.oe0) { w.oe = w.oe0; delete w.oe0; delete w.loecher; }
      aus.push(...h.loecherOben); h.loecherOben = []; h.moebelTot1 = null; obenBauen(innen, h);
    }
    if (!h.loecher.length) continue;
    for (const w of h.plan.waende) if (w.oe0) { w.oe = w.oe0; delete w.oe0; delete w.loecher; }
    aus.push(...h.loecher); h.loecher = []; h.eing = h.haustuer ? [h.haustuer, ...(h.zugaenge ?? [])] : []; h.moebelTot = null; innen.stueckeBauen(h);
  }
  return aus;
}

// Sichtbare Öffnungen eines Hauses (verschmolzene Löcher je Wand) für die Darstellung: [{ wi, u0, u1, x, z (Mitte), ux, uz, nx, nz, d, aus, L }]
export function lochOeffnungen(h) {
  const aus = [];
  h.plan.waende.forEach((w, wi) => {
    if (!w.loecher) return;
    const l = h.loecher.find(q => q.wi === wi), { L } = wandAchse(w);
    for (const o of w.oe) if (o[4] === 'loch') aus.push({ wi, u0: o[0], u1: o[1], h: o[3] ?? LOCH_HOEHE, x: w.a[0] + l.ux * (o[0] + o[1]) / 2, z: w.a[1] + l.uz * (o[0] + o[1]) / 2, ux: l.ux, uz: l.uz, nx: l.nx, nz: l.nz, d: w.d, aus: l.aus, L });
  });
  return aus;
}
// dasselbe für die Breschen des Obergeschosses; unten/h: Kanten über dem Boden des Obergeschosses, wi: Wand in plan.og.waende
export function breschen(h) {
  const aus = []; if (!h.loecherOben?.length) return aus;
  h.plan.og.waende.forEach((w, wi) => {
    const l = w.loecher && h.loecherOben.find(q => q.wi === wi + OG_WAND); if (!l) return; const { L } = wandAchse(w);
    for (const o of w.oe) if (o[4] === 'bresche') aus.push({ wi, u0: o[0], u1: o[1], unten: o[2], h: o[3], eb: 1, x: w.a[0] + l.ux * (o[0] + o[1]) / 2, z: w.a[1] + l.uz * (o[0] + o[1]) / 2, ux: l.ux, uz: l.uz, nx: l.nx, nz: l.nz, d: w.d, aus: l.aus, L });
  });
  return aus;
}
export const hatLoch = h => !!h && (h.loecher.length > 0 || !!h.loecherOben?.length);
// 17.12. Liegt ein Punkt der Außenwand (x, z) in einer dieser Öffnungen? (Bretter geschluckter Fenster)
export const inOeffnung = (oeffnungen, x, z, rand = 0.25) => oeffnungen.some(o => Math.abs((x - o.x) * o.ux + (z - o.z) * o.uz) < (o.u1 - o.u0) / 2 + rand && Math.abs((x - o.x) * o.uz - (z - o.z) * o.ux) < 0.6);
