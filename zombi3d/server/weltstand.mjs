// Dauerhafte Schäden: alles Zerstörte wird neben den Einstellungen gespeichert (Add-on: /data/welt.json) und beim Anlegen eines Raums wiederhergestellt –
// es übersteht neue Runden, das Schließen des Raums und Updates. Ohne Datenordner (Tests) bleibt es im Arbeitsspeicher.
import fs from 'node:fs';
import { jsonLesen, textSchreiben, TextNebenher } from './jsonspeicher.mjs';
import { lochSetzen } from '../gemeinsam/wandloch.mjs';
import { LIEGT, LOCH } from '../gemeinsam/zaeune.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';

// 24.12. Zaunstücke stehen im Spielstand nur mit ihrer Nummer. Ändert ein Update die Zäune, träfe die Nummer ein fremdes Stück: Kennung aus Anzahl und Lage mitspeichern,
// bei Abweichung bleiben die alten Nummern weg (die Zäune stehen dann einmalig wieder).
export function zaunKennung(zaeune) {
  let h = 0x811c9dc5; for (const s of zaeune?.seg ?? []) for (const v of [s.x0, s.z0, s.x1, s.z1]) h = Math.imul(h ^ Math.round(v * 100), 0x01000193) >>> 0;
  return (zaeune?.seg.length ?? 0) + '-' + h.toString(36);
}
export class Weltstand {
  constructor(datei) { this.datei = datei; this._daten = jsonLesen(datei); this.zuletzt = ''; this.nebenher = new TextNebenher(datei); }
  get daten() { return this._daten ??= this.zuletzt ? JSON.parse(this.zuletzt) : null; }   // erst beim nächsten Raum zurücklesen, nicht bei jedem Sichern
  get vorhanden() { return !!this.daten; }
  loeschen() { this._daten = null; this.zuletzt = ''; this.nebenher.verwerfen(); if (this.datei) try { fs.rmSync(this.datei, { force: true }); } catch (e) { console.error('welt.json nicht gelöscht:', e.message); } }
  erfassen(r) {
    const z = r.zerst.stand(), innen = r.welt.innen;
    return {
      level: r.einst.level, spielart: r.einst.spielart,
      zerst: { b: z.b, p: z.p, k: z.k, v: z.v, a: z.a, z: z.z, zl: z.zl, zk: (this.zk ??= zaunKennung(r.welt.kollision.zaeune)), m: r.zerst.moebelWeg(), g: r.zerst.gartenWeg(), pl: z.pl, l: z.l, h: r.zerst.hallen.daten(), e: r.zerst.einsturz?.daten() },   // 0.99.152 h: Hallenschäden (server/hallenschaden.mjs)   // 0.99.150 g: plattgewalzte Gartendinge (Ids von kollision.gartenBruch)
      kaputt: [...(innen?.tueren ?? [])].filter(([, t]) => t.kaputt).map(([id]) => id),
      barr: r.barrikaden.tueren.filter(t => t.barr > 0).map(t => [t.id, Math.round(t.barr)]),
      scheiben: [...r.scheiben.kaputt.values()],
      einschlaege: r.einschlaege.liste, mulden: r.einschlaege.mulden,
      lampen: [...r.lampen],
      autos: r.fahr.liste.filter(f => f.platt && f.x < 1e5).map(f => ({ k: f.nr === undefined && !f.wrack ? f.k : undefined, art: f.art, x: f.x, z: f.z, w: f.w, flags: f.flags })),
      krieg: { haeuser: [...r.kriegsschaden.haeuser], loecher: r.kriegsschaden.loecher, wracks: r.kriegsschaden.wracks },
    };
  }
  // nebenher (24.12., alle 20 s im Spiel): schreiben, ohne den Spieltakt anzuhalten; beim Schließen des Raums sofort
  sichern(r, nebenher = false) {
    const text = JSON.stringify(this.erfassen(r));
    if (text === this.zuletzt) { if (!nebenher && this.nebenher.offen) { this.nebenher.verwerfen(); textSchreiben(this.datei, text); } return; }
    this.zuletzt = text; this._daten = null; if (nebenher) this.nebenher.schreiben(text); else { this.nebenher.verwerfen(); textSchreiben(this.datei, text); }
  }
  anwenden(r) {
    const d = this.daten; if (!d || d.level !== r.einst.level || d.spielart !== r.einst.spielart) return false;
    const welt = r.welt, kol = welt.kollision, innen = welt.innen, zerst = r.zerst;
    for (const [k, w] of d.zerst?.b ?? []) if (kol.baeume[k]) zerst.baumFaellen(k, w / 100, false);
    for (const k of d.zerst?.p ?? []) zerst.platt.add(k);
    for (const i of d.zerst?.v ?? []) zerst.verhauPlatt.add(i);   // 21.12. plattgewalzte Stämme des Baumverhaus
    for (const k of d.zerst?.k ?? []) zerst.haselKahl(k, false);   // 12.12. kahle Haselsträucher
    for (const [k, n] of d.zerst?.a ?? []) if (kol.baeume[k]) { zerst.laub.set(k, n); if (n >= 2) kol.baumKahl[k] = 1; }   // 19.12. entlaubte Bäume
    const zaunGleich = d.zerst?.zk === (this.zk ??= zaunKennung(kol.zaeune));   // auch die Gartendinge stehen nach den Zäunen
    if (zaunGleich) { const zl = new Set(d.zerst?.zl ?? []); for (const k of d.zerst?.z ?? []) if (kol.zaeune?.seg[k] && !kol.zaeune.weg[k]) kol.zaeune.fallen(k, zl.has(k) ? LOCH : LIEGT); }
    kol.plakatBruch?.ausSeiten(d.zerst?.pl);   // 25.12. umgefahrene Plakatwände
    for (const id of d.zerst?.m ?? []) if (kol.moebelBruch?.teile[id]) kol.moebelBruch.fallen(id);
    if (zaunGleich) for (const id of d.zerst?.g ?? []) if (kol.gartenBruch?.teile[id]) kol.gartenBruch.fallen(id);
    const hk = new Map((innen?.haeuser ?? []).map((h, i) => [h.nr, i]));
    for (const [nr, wi, u0, u1, hoch] of d.zerst?.l ?? []) {
      const loch = hk.has(nr) ? lochSetzen(innen, hk.get(nr), wi, u0 / 100, u1 / 100, hoch ? hoch / 100 : null) : null; if (!loch) continue;
      zerst.loecher.push(loch); welt.wegfeld?.neuBerechnen?.(loch.x, loch.z, loch.b / 2 + 2); for (const id of loch.behaelter) r.behaelter?.liste.delete(id);
    }
    zerst.hallen.laden(d.zerst?.h); zerst.einsturz?.laden(d.zerst?.e);   // 25.12. eingestürzte Häuser (server/einsturz.mjs)
    for (const id of d.kaputt ?? []) innen?.setzeTuer(id, 2);
    for (const [id, w] of d.barr ?? []) { const t = r.barrikaden.tueren.find(q => q.id === id); if (t) r.barrikaden.setzen(t, w); }
    for (const c of d.scheiben ?? []) r.scheiben.kaputt.set(c % (1 << 24), c);
    r.einschlaege.laden(d.einschlaege, d.mulden);   // 20.12. samt echter Trichter
    for (const [i, w] of d.lampen ?? []) r.lampen.set(i, w);
    for (const a of d.autos ?? []) {
      if (a.k !== undefined) { const f = r.fahr.liste[a.k]; if (f && f.art === a.art) r.fahr.wrackStellen(f, a.x, a.z, a.w, a.flags); }
      else r.fahr.wrackAblegen(a);
    }
    autosAusWracks(r);
    if (d.krieg) { r.kriegsschaden.haeuser = new Set(d.krieg.haeuser); r.kriegsschaden.loecher = d.krieg.loecher; r.kriegsschaden.wracks = d.krieg.wracks; }
    this.zuletzt = JSON.stringify(d); return true;
  }
}

// 13.12. Gregor: „Auto steht in Transporter“ – Wracks kommen an ihre gespeicherte Stelle, heile Autos stehen bei jedem Start auf ihren Plätzen (Zivilverkehr
// stellt sie zurück, Parkplätze ändern sich mit neuen Versionen). Steckt ein heiles Fahrzeug in einem Wrack, rückt es längs (dann quer) bis 9 m weiter auf freien Platz.
const ecken = f => { const s = Math.sin(f.w), c = Math.cos(f.w), L = f.l / 2, B = f.b / 2; return [[L, B], [L, -B], [-L, -B], [-L, B]].map(([u, v]) => [f.x + s * u + c * v, f.z + c * u - s * v]); };
function ueberlappt(P, Q) {
  for (const R of [P, Q]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = R[i], [x2, z2] = R[(i + 1) % 4], nx = z1 - z2, nz = x2 - x1, a = P.map(([x, z]) => x * nx + z * nz), b = Q.map(([x, z]) => x * nx + z * nz);
    if (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)) return false;
  }
  return true;
}
export function autosAusWracks(r) {
  const liste = r.fahr?.liste ?? [], kol = r.welt.kollision, wracks = liste.filter(g => g.platt && g.x < 1e5); if (!wracks.length) return 0;
  let n = 0;
  for (const f of liste) {
    if (f.platt || !(f.x < 1e5) || f.insassen?.length || !f.l || !wracks.some(g => Math.hypot(g.x - f.x, g.z - f.z) < (g.l + f.l) / 2 + 1 && ueberlappt(ecken(f), ecken(g)))) continue;
    const ux = Math.sin(f.w), uz = Math.cos(f.w);
    for (const [d, q] of [[2, 0], [-2, 0], [3.5, 0], [-3.5, 0], [5, 0], [-5, 0], [7, 0], [-7, 0], [9, 0], [-9, 0], [0, 2.2], [0, -2.2], [4, 2.2], [-4, 2.2], [4, -2.2], [-4, -2.2]]) {
      const x = f.x + ux * d + uz * q, z = f.z + uz * d - ux * q;
      if (!fahrzeugFrei(kol, f.art, f.k, x, z, f.w)) continue;
      if (r.verkehr?.versetzen) r.verkehr.versetzen(f, x, z, f.w); else { f.x = x; f.z = z; kol.hind?.versetze(f.k, x, z, f.w); r.fahr.aktivieren?.(f); }
      n++; break;
    }
  }
  return n;
}
