// Dauerhafte Schäden: alles Zerstörte wird neben den Einstellungen gespeichert (Add-on: /data/welt.json) und beim Anlegen eines Raums wiederhergestellt –
// es übersteht neue Runden, das Schließen des Raums und Updates. Ohne Datenordner (Tests) bleibt es im Arbeitsspeicher.
import fs from 'node:fs';
import { jsonLesen, jsonSchreiben } from './jsonspeicher.mjs';
import { lochSetzen } from '../gemeinsam/wandloch.mjs';

export class Weltstand {
  constructor(datei) { this.datei = datei; this.daten = jsonLesen(datei); this.zuletzt = ''; }
  get vorhanden() { return !!this.daten; }
  loeschen() { this.daten = null; this.zuletzt = ''; if (this.datei) try { fs.rmSync(this.datei, { force: true }); } catch (e) { console.error('welt.json nicht gelöscht:', e.message); } }
  erfassen(r) {
    const z = r.zerst.stand(), innen = r.welt.innen;
    return {
      level: r.einst.level, spielart: r.einst.spielart,
      zerst: { b: z.b, p: z.p, z: z.z, m: r.zerst.moebelWeg(), g: r.zerst.gartenWeg(), l: z.l, h: r.zerst.hallen.daten() },   // 0.99.152 h: Hallenschäden (server/hallenschaden.mjs)   // 0.99.150 g: plattgewalzte Gartendinge (Ids von kollision.gartenBruch)
      kaputt: [...(innen?.tueren ?? [])].filter(([, t]) => t.kaputt).map(([id]) => id),
      barr: r.barrikaden.tueren.filter(t => t.barr > 0).map(t => [t.id, Math.round(t.barr)]),
      scheiben: [...r.scheiben.kaputt.values()],
      einschlaege: r.einschlaege.liste,
      lampen: [...r.lampen],
      autos: r.fahr.liste.filter(f => f.platt && f.x < 1e5).map(f => ({ k: f.nr === undefined && !f.wrack ? f.k : undefined, art: f.art, x: f.x, z: f.z, w: f.w, flags: f.flags })),
      krieg: { haeuser: [...r.kriegsschaden.haeuser], loecher: r.kriegsschaden.loecher, wracks: r.kriegsschaden.wracks },
    };
  }
  sichern(r) {
    const d = this.erfassen(r), text = JSON.stringify(d);
    if (text === this.zuletzt) return;
    this.zuletzt = text; this.daten = JSON.parse(text); jsonSchreiben(this.datei, this.daten);
  }
  anwenden(r) {
    const d = this.daten; if (!d || d.level !== r.einst.level || d.spielart !== r.einst.spielart) return false;
    const welt = r.welt, kol = welt.kollision, innen = welt.innen, zerst = r.zerst;
    for (const [k, w] of d.zerst?.b ?? []) if (kol.baeume[k]) zerst.baumFaellen(k, w / 100, false);
    for (const k of d.zerst?.p ?? []) zerst.platt.add(k);
    for (const k of d.zerst?.z ?? []) if (kol.zaeune?.seg[k] && !kol.zaeune.weg[k]) kol.zaeune.fallen(k);
    for (const id of d.zerst?.m ?? []) if (kol.moebelBruch?.teile[id]) kol.moebelBruch.fallen(id);
    for (const id of d.zerst?.g ?? []) if (kol.gartenBruch?.teile[id]) kol.gartenBruch.fallen(id);
    const hk = new Map((innen?.haeuser ?? []).map((h, i) => [h.nr, i]));
    for (const [nr, wi, u0, u1] of d.zerst?.l ?? []) {
      const loch = hk.has(nr) ? lochSetzen(innen, hk.get(nr), wi, u0 / 100, u1 / 100) : null; if (!loch) continue;
      zerst.loecher.push(loch); welt.wegfeld?.neuBerechnen?.(loch.x, loch.z, loch.b / 2 + 2); for (const id of loch.behaelter) r.behaelter?.liste.delete(id);
    }
    zerst.hallen.laden(d.zerst?.h);
    for (const id of d.kaputt ?? []) innen?.setzeTuer(id, 2);
    for (const [id, w] of d.barr ?? []) { const t = r.barrikaden.tueren.find(q => q.id === id); if (t) r.barrikaden.setzen(t, w); }
    for (const c of d.scheiben ?? []) r.scheiben.kaputt.set(c % (1 << 24), c);
    r.einschlaege.liste.push(...(d.einschlaege ?? []));
    for (const [i, w] of d.lampen ?? []) r.lampen.set(i, w);
    for (const a of d.autos ?? []) {
      if (a.k !== undefined) { const f = r.fahr.liste[a.k]; if (f && f.art === a.art) r.fahr.wrackStellen(f, a.x, a.z, a.w, a.flags); }
      else r.fahr.wrackAblegen(a);
    }
    if (d.krieg) { r.kriegsschaden.haeuser = new Set(d.krieg.haeuser); r.kriegsschaden.loecher = d.krieg.loecher; r.kriegsschaden.wracks = d.krieg.wracks; }
    this.zuletzt = JSON.stringify(d); return true;
  }
}
