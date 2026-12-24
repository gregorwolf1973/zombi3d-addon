// 0.99.113 Gregor: Aufträge waren mit Panzer/Marder zu einfach. Sitzt während eines Auftrags ein Spieler der Bundeswehr in einem Kampffahrzeug näher als
// GW.nah m am Ziel, setzt die Seite N Panzerabwehrtrupps auf das FAHRZEUG an (seitlich/hinten, möglichst ohne Sicht), mit Funkwarnung GW.warnung s vorher.
// Einstellung truppen.gegenwehr: 0 aus, 1 normal, 2 stark (je Trupp ein Mann mit RPG mehr).
import { SEITE } from '../gemeinsam/front.mjs';
import { bwSpieler, funk, pkt } from './auftraege.mjs';

export const GW = {
  nah: 500, drohne: [30, 60, 45],   // s bis zur ersten Drohne, Abstand normal, stark
  warnung: 15, nach: 90, ab: [70, 100], hoechstens: 3, t80: 0.25,
  arten: {   // trupps je Welle, mann je Trupp, davon rpg, nachschub = weitere Wellen
    leopard: { trupps: 2, mann: 4, rpg: 2, nachschub: 2 },
    marder: { trupps: 2, mann: 3, rpg: 1, nachschub: 1 },
    puma: { trupps: 1, mann: 4, rpg: 2, nachschub: 1 },
    skyranger: { trupps: 1, mann: 3, rpg: 1, nachschub: 0 },
  },
};

// Kampffahrzeug mit Spieler beim Auftragsziel (das stärkste zuerst)
function fahrzeug(s, ort) {
  const liste = bwSpieler(s).filter(l => l.fz != null && !l.suUnsichtbar).map(l => s.raum.fahr?.liste[l.fz])
    .filter(f => f && !f.platt && GW.arten[f.art] && Math.hypot(f.x - ort.x, f.z - ort.z) <= GW.nah);
  const rang = Object.keys(GW.arten);
  return liste.sort((a, b) => rang.indexOf(a.art) - rang.indexOf(b.art))[0] ?? null;
}

function platz(s, f) {
  const r = s.raum, k = r.welt.kollision;
  for (let v = 0; v < 60; v++) {
    const w = (f.w ?? 0) + Math.PI / 3 + s.rnd() * Math.PI * 4 / 3, e = GW.ab[0] + s.rnd() * (GW.ab[1] - GW.ab[0]);
    const o = { x: f.x + Math.sin(w) * e, z: f.z + Math.cos(w) * e };
    if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, 1.5) || (r.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
    if (v < 40 && k.sichtfrei(o.x, o.z, f.x, f.z, 0)) continue;
    if (bwSpieler(s).some(q => Math.hypot(q.x - o.x, q.z - o.z) < 60)) continue;
    return o;
  }
  return null;
}

function welle(s, f, stark) {
  const r = s.raum, A = GW.arten[f.art], rpg = A.rpg + (stark ? 1 : 0), mann = A.mann + (stark ? 1 : 0);
  const waffen = Array.from({ length: mann }, (_, i) => (i < rpg ? 'pzabw' : i === rpg ? 'mg' : 'schuetze'));
  s.gwTrupps = (s.gwTrupps ?? []).filter(t => r.gegner.soldaten(SEITE.N).some(z => z.trupp === t.trupp));
  let neu = 0;
  for (let i = 0; i < A.trupps && s.gwTrupps.length < GW.hoechstens; i++) {
    const o = platz(s, f); if (!o || !r.gegner.trupp(r.gegner.spieler(SEITE.N), mann, 0, false, false, SEITE.N, o, waffen)) continue;
    const trupp = r.gegner.trupps.at(-1); trupp.punkt = { x: f.x, z: f.z }; s.gwTrupps.push({ trupp, f }); neu++;
  }
  return neu;
}

export function gegenwehr(s) {
  const r = s.raum, stufe = Number(r.einst.truppen?.gegenwehr ?? 1);
  if (!(stufe > 0) || !r.fahr || !r.gegner) return;
  for (const g of s.gwTrupps ?? []) if (g.trupp.punkt && !g.f.platt) Object.assign(g.trupp.punkt, { x: g.f.x, z: g.f.z });   // dem Fahrzeug folgen
  if (r.grossangriff?.ruhtN()) return;   // Ruhephase nach einem Großangriff
  for (const a of s.offene()) {
    const d = a.d; if (!d.ort) continue;
    const f = fahrzeug(s, d.ort); if (!f) continue;
    const G = d.gw ??= { wellen: 0, t: 0, warnung: null, drohne: GW.drohne[0] };
    const ki = r.drohnen?.ki;   // 0.99.114 eine FPV-Drohne nach der anderen auf das Fahrzeug
    if (ki && a.art !== 'drohnen' && (G.drohne -= s.dt) <= 0 && !ki.liste.some(q => q.f === f)) {
      G.drohne = GW.drohne[stufe >= 2 ? 2 : 1]; ki.start(f);
      funk(s, `Achtung! Feinddrohne im Anflug auf euer Fahrzeug bei ${pkt(s, f)}! Ende.`);
    }
    if (G.warnung != null) {
      if ((G.warnung -= s.dt) > 0) continue;
      G.warnung = null; G.t = GW.nach;
      if (welle(s, f, stufe >= 2)) G.wellen++;
      if (f.art === 'leopard' && !G.t80 && s.rnd() < GW.t80) {
        G.t80 = true;
        if (r.drohnen?.zielSetzen?.('t80', { x: f.x + Math.cos(f.w ?? 0) * 120, z: f.z - Math.sin(f.w ?? 0) * 120 })) funk(s, 'Feindmeldung: Ein T-90 rückt auf euren Leopard an! Ende.');
      }
    } else if (G.wellen <= GW.arten[f.art].nachschub && (G.t -= s.dt) <= 0) {
      G.warnung = GW.warnung;
      funk(s, `Feindmeldung: Panzerabwehr setzt sich auf euer Fahrzeug an, bei ${pkt(s, f)}! Ende.`);
    }
    return;   // nur ein Auftrag zugleich
  }
}
