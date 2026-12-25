// 25.12.2026 Gregor: „Prüfe die Bewegungsabläufe der Soldaten und Zivilisten … Welche Bewegungen fehlen?“ – was die Zivilisten in ruhigen Augenblicken tun: auf einer freien Bank sitzen,
// zu zweit stehen bleiben und reden (einer spricht, der andere hört zu, nickt oder schüttelt den Kopf), telefonieren, einen Karton tragen, vor dem Haus gärtnern; nach einem nahen
// Einschlag humpelt mancher. Alles endet sofort, wenn es knallt oder Gefahr naht (server/menschen.mjs ruft alltagSchritt nur, wenn sie sonst nichts tun). Darstellung: client/alltag.mjs.
import { MA } from '../gemeinsam/menschen.mjs';

export const ALLTAG = {
  ruhe: 20,            // s nach dem letzten Knall in Hörweite
  pause: [25, 70],     // s zwischen zwei Beschäftigungen eines Menschen
  bankWeit: 14, bankS: [25, 70], bankAnteil: 0.7, sitztSchon: 0.3,      // m bis zur Bank, s sitzen, Anteil derer, die sich an einer Bank setzen
  redeWeit: 14, redeS: [18, 45], redeAnteil: 0.6, redeAbstand: 1.05,
  telefonS: [12, 28], telefonAnteil: 0.1,
  tragAnteil: 0.22,    // so viele kommen mit einem Karton aus der Tür
  tragTempo: 0.75,     // Faktor auf das Gehtempo
  gartenS: [20, 50], gartenAnteil: 0.3,                 // wer an einer Haustür ankommt
  humpelAnteil: 0.35, humpelNah: 14, humpelS: [40, 110], humpelTempo: 0.6, humpelRennen: 0.45,
};
const zwischen = (rnd, [a, b]) => a + rnd() * (b - a), abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const SITZ_VOR = 0.2, SITZ_QUER = 0.55, STEH_VOR = 0.85;   // m: Bank gemeinsam/strassenmoebel.mjs (Lehne bei −z, Vorderseite nach (sin w, cos w)); zwei Plätze je Bank, Standplatz davor

const BAENKE = new WeakMap();
// Sitzplätze der Karte: { x, z, w, vx, vz (davor), nr }
export function sitzplaetze(welt) {
  let l = BAENKE.get(welt); if (l) return l; l = [];
  for (const b of welt.moebel ?? []) if (b.art === 'bank') for (const q of [-SITZ_QUER, SITZ_QUER]) {
    const s = Math.sin(b.w), c = Math.cos(b.w), x = b.x + s * SITZ_VOR + c * q, z = b.z + c * SITZ_VOR - s * q, vx = b.x + s * STEH_VOR + c * q, vz = b.z + c * STEH_VOR - s * q;
    if (!welt.kollision.blockiert(vx, vz, 0.3)) l.push({ x, z, w: b.w, vx, vz, bank: b, nr: l.length });
  }
  BAENKE.set(welt, l); return l;
}

// beim Aufstellen (server/menschen.mjs): mancher sitzt schon auf einer Bank – freier Platz, für den passt(platz) gilt, oder null
export function aufBankSetzen(sys, m, passt) {
  if (sys.rnd() > ALLTAG.sitztSchon) return false; const l = sitzplaetze(sys.raum.welt).filter(p => passt(p) && ![...sys.liste.values()].some(q => q.tut?.platz === p)); if (!l.length) return false;
  const p = l[Math.floor(sys.rnd() * l.length)]; m.tut = { art: 'bank', t: 0, platz: p, sitzt: true, dauer: zwischen(sys.rnd, ALLTAG.bankS) }; m.x = p.x; m.z = p.z; m.blick = p.w; m.traegt = false; m.steht = 0; return true;
}

// etwas hat ihn gestört (Knall, Flucht, Biss): alles fallen lassen
export function alltagAbbrechen(m) {
  const T = m.tut; if (T?.art === 'bank' && T.sitzt) { m.x = T.platz.vx; m.z = T.platz.vz; }
  if (T?.mit?.tut?.mit === m) { T.mit.tut = null; T.mit.steht = Math.min(T.mit.steht, 0.5); }
  m.tut = null; m.traegt = false;
}
// nach dem Aufstehen (server/menschen.mjs liegenSchritt): wer nah am Einschlag lag, humpelt manchmal
export function humpelnVielleicht(m, ort, rnd) { if (ort && abst(m, ort) < ALLTAG.humpelNah && rnd() < ALLTAG.humpelAnteil) m.humpelT = zwischen(rnd, ALLTAG.humpelS); }
// Bewegung und Tempo beim Gehen/Rennen
export const gangArt = (m, schnell) => (m.humpelT > 0 ? { anim: MA.humpeln, f: schnell ? ALLTAG.humpelRennen : ALLTAG.humpelTempo } : m.traegt && !schnell ? { anim: MA.tragen, f: ALLTAG.tragTempo } : { anim: schnell ? MA.rennen : MA.gehen, f: 1 });

// true = beschäftigt (Haltung gesetzt, dieser Takt ist erledigt). sys = MenschenSystem; gehe(m, ziel, dt) = ein Schritt dorthin, true = angekommen, null = kein Weg
export function alltagSchritt(sys, m, dt, gehe) {
  const T = m.tut, A = ALLTAG, rnd = sys.rnd; if (m.folgt) { if (T) alltagAbbrechen(m); return false; }
  if (!T) {
    if (sys.zeit - (m.knallT ?? -99) < A.ruhe || (m.tutT = (m.tutT ?? rnd() * 20) - dt) > 0 || m.humpelT > 0) return false;
    m.tutT = 2 + rnd() * 2;   // nächste Prüfung
    return waehlen(sys, m);
  }
  T.t += dt; m.anim = 'stehen';
  if (T.art === 'bank') {
    const P = T.platz;
    if (!T.sitzt) {
      const da = gehe(m, { x: P.vx, z: P.vz }, dt); if (da === null || T.t > 25) { fertig(sys, m); return false; } if (!da) return true;
      T.sitzt = true; T.t = 0; m.x = P.x; m.z = P.z; m.traegt = false;
    }
    m.blick = P.w; const neben = [...sys.liste.values()].find(q => q !== m && q.tut?.sitzt && q.tut.platz.bank === P.bank);
    m.netzAnim = neben && (Math.floor((sys.zeit + P.nr * 7) / 6) + P.nr) % 2 ? MA.sitzreden : MA.sitzen;
    if (T.t > T.dauer) { m.x = P.vx; m.z = P.vz; fertig(sys, m); m.steht = 0.4; }
    return true;
  }
  if (T.art === 'reden') {
    const o = T.mit; if (!sys.liste.has(o.kennung) || o.tut?.mit !== m) { fertig(sys, m); return false; }
    const d = abst(m, o);
    if (d > A.redeAbstand + 0.25 && !T.da) { if (T.t > 14) { fertig(sys, m); return false; } const e = gehe(m, { x: (m.x + o.x) / 2, z: (m.z + o.z) / 2 }, dt); if (e === null) { fertig(sys, m); return false; } return true; }
    if (d < 0.8) { const w = d > 0.01 ? Math.atan2(m.x - o.x, m.z - o.z) : rnd() * 6.28; [m.x, m.z] = sys.raum.welt.kollision.bewege(m.x, m.z, m.x + Math.sin(w) * 0.6 * dt, m.z + Math.cos(w) * 0.6 * dt, 0.35, 0); }   // zu nah: einen halben Schritt zurück
    T.da = true; m.blick = Math.atan2(o.x - m.x, o.z - m.z); m.traegt = false;
    // T.takt gehört dem Paar (der erste führt): wechselnd spricht einer, der andere hört zu
    const P = T.fuehrt ? T : o.tut; P.wort ??= 0; if (T.fuehrt && (P.wortT = (P.wortT ?? 0) - dt) <= 0) { P.wort++; P.wortT = 4 + rnd() * 5; P.miene = rnd(); }
    const spricht = (P.wort % 2 === 0) === !!T.fuehrt; m.netzAnim = spricht ? MA.reden : (P.wortT ?? 9) < 2.4 ? (P.miene < 0.45 ? MA.nicken : P.miene < 0.65 ? MA.kopfschuetteln : MA.zuhoeren) : MA.zuhoeren;
    if (T.fuehrt && T.t > T.dauer) { fertig(sys, o); fertig(sys, m); }
    return true;
  }
  if (T.art === 'telefon') { m.netzAnim = MA.telefonieren; if (T.t > T.dauer) fertig(sys, m); return true; }
  if (T.art === 'garten') {   // ein paar Handgriffe, einen Schritt weiter, wieder
    if (T.geht) { const e = gehe(m, T.geht, dt); if (e === false && T.t < T.dauer + 10) return true; T.geht = null; T.griffT = 0; }
    m.netzAnim = T.giesst ? MA.giessen : MA.ernten;
    if ((T.griffT = (T.griffT ?? 0) + dt) > (T.giesst ? 7.6 : 5)) {
      if (T.t > T.dauer) { fertig(sys, m); m.gaertner = true; return true; }
      const w = rnd() * Math.PI * 2, x = T.x + Math.sin(w) * 1.6, z = T.z + Math.cos(w) * 1.6; T.griffT = 0; if (sys.frei(x, z)) T.geht = { x, z };
    }
    return true;
  }
  m.tut = null; return false;
}
function fertig(sys, m) { m.tut = null; m.tutT = zwischen(sys.rnd, ALLTAG.pause); m.netzAnim = MA.stehen; }
function waehlen(sys, m) {
  const A = ALLTAG, rnd = sys.rnd, neu = (o, art, mehr) => { o.tut = { art, t: 0, ...mehr }; };
  // jemand in der Nähe, der auch Zeit hat
  const o = [...sys.liste.values()].find(q => q !== m && !q.tut && !q.gebissen && !q.liegt && !q.versteck && !q.zuflucht && !(q.flucht > 0) && !(q.humpelT > 0) && !q.folgt && abst(q, m) < A.redeWeit && sys.zeit - (q.knallT ?? -99) >= A.ruhe && (q.tutT ?? 0) < 15 && sys.raum.welt.kollision.sichtfrei(m.x, m.z, q.x, q.z));
  if (o && rnd() < A.redeAnteil) { const dauer = zwischen(rnd, A.redeS); neu(m, 'reden', { mit: o, fuehrt: true, dauer }); neu(o, 'reden', { mit: m, dauer }); return true; }
  if (!m.traegt) {
    let best = null, bd = A.bankWeit; for (const p of sitzplaetze(sys.raum.welt)) { const d = Math.hypot(p.vx - m.x, p.vz - m.z); if (d < bd && ![...sys.liste.values()].some(q => q.tut?.platz === p) && !p.bank.weg) { bd = d; best = p; } }
    if (best && rnd() < A.bankAnteil) { neu(m, 'bank', { platz: best, dauer: zwischen(rnd, A.bankS) }); return true; }
    if (rnd() < A.telefonAnteil) { neu(m, 'telefon', { dauer: zwischen(rnd, A.telefonS) }); return true; }
  }
  m.tutT = 6 + rnd() * 8; return false;
}
// am Haus angekommen: manche gärtnern noch, bevor sie hineingehen
export function gartenVielleicht(sys, m) {
  if (m.gaertner || m.zielArt !== 'haus' || m.traegt || m.zuflucht || sys.zeit - (m.knallT ?? -99) < ALLTAG.ruhe || sys.rnd() > ALLTAG.gartenAnteil) return false;
  for (let v = 0; v < 8; v++) { const w = sys.rnd() * Math.PI * 2, d = 2.5 + sys.rnd() * 3, x = m.x + Math.sin(w) * d, z = m.z + Math.cos(w) * d; if (!weich(sys, x, z) || !sys.frei(x, z, 0.5) || !sys.raum.welt.kollision.sichtfrei(m.x, m.z, x, z)) continue;
    m.tut = { art: 'garten', t: 0, x, z, geht: { x, z }, giesst: sys.rnd() < 0.5, dauer: zwischen(sys.rnd, ALLTAG.gartenS) }; return true; }
  m.gaertner = true; return false;
}
// Gras, Erde, Feld – nicht auf Asphalt oder Pflaster (Bodenraster der Welt; ohne Raster überall)
const WEICH = new Set(['gras', 'wald']), weich = (sys, x, z) => { const b = sys.raum.welt.boden; return !b || WEICH.has(b.bei(x, z)); };
