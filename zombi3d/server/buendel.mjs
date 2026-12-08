// Ausrüstungsbündel: beim Neustart am Safehouse bleibt alles Getragene (Waffen samt Magazinfüllung, Nahkampfwaffe, Schalldämpfer, Rucksack, Inventar mit Munition,
// Lampe, Funkgerät, Schlüssel …) als Bündel liegen; die Figur wacht nur mit einem Messer auf (ein getragenes Messer ist genau dieses – es entsteht kein zweites).
// Jeder kann ein Bündel mit E zurückholen; was nicht hineinpasst, bleibt darin. Bündel verfallen nicht, erst das neue Spiel räumt sie ab.
// Netz: 'buendel' [[id, Name, x cm, z cm, Ebene, Zahl der Dinge], …] (ganze Liste, beim Beitritt und bei Änderung); Client → Server: 'buendel' id.
// Eintrag in `dinge`: { id, n, mag?, p? } – p merkt den angelegten Platz: 'w0'/'w1' Waffenplatz, 'dp' Schalldämpfer, 'nk' Nahkampf.
import { waffenPlatz } from '../gemeinsam/waffen.mjs';
import { buendelErreichbar } from '../gemeinsam/buendel.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { zuCm } from '../gemeinsam/regeln.mjs';
import { NAHKAMPF_RANG } from './botkampf.mjs';
import { buendelMerken, buendelHolen } from './spielstand.mjs';

export const NEUSTART_WAFFE = 'messer';

// Alles aus dem Lauf nehmen (er behält nur das Messer) → Liste der Dinge fürs Bündel
export function ausraeumen(l) {
  const w = l.w, dinge = [];
  if (l.inv.rucksack) dinge.push({ id: 'rucksack', n: 1 });   // zuerst: schafft beim Zurückholen wieder Platz
  w.plaetze.forEach((a, i) => { if (a) dinge.push({ id: a.art, n: 1, mag: a.mag, p: 'w' + i }); });
  if (w.daempfer) dinge.push({ id: 'schalldaempfer', n: 1, p: 'dp' });
  if (w.weste) dinge.push({ id: w.weste.id, n: 1, mag: Math.round(w.weste.halt), p: 'we' });
  if (w.helm) dinge.push({ id: w.helm.id, n: 1, mag: Math.round(w.helm.halt), p: 'he' });
  for (const p of l.inv.plaetze) dinge.push({ ...p });
  if (w.nahkampf && w.nahkampf !== NEUSTART_WAFFE) dinge.push({ id: w.nahkampf, n: 1, p: 'nk' });
  l.inv.plaetze = []; l.inv.rucksack = false; l.inv.angelegt = null; l.inv.geaendert = true;
  Object.assign(w, { plaetze: [null, null], aktiv: 0, nahkampf: NEUSTART_WAFFE, daempfer: false, weste: null, helm: null, nachladenT: 0, feuerT: 0, aenderung: true });
  l.lampe = false;
  return dinge;
}

// Ein Ding zurück an die Figur; liefert, was davon im Bündel bleibt (null = alles genommen)
export function zurueckgeben(l, d) {
  const w = l.w;
  if (d.p === 'w0' || d.p === 'w1') {
    const platz = waffenPlatz(d.id);
    if (!w.plaetze[platz]) { w.plaetze[platz] = { art: d.id, mag: d.mag ?? 0 }; if (!w.aktiv) w.aktiv = platz + 1; return null; }
  } else if (d.p === 'dp') { if (!w.daempfer) { w.daempfer = true; return null; } }
  else if (d.p === 'we') { if (!w.weste) { w.weste = { id: d.id, halt: d.mag ?? 100 }; return null; } }
  else if (d.p === 'he') { if (!w.helm) { w.helm = { id: d.id, halt: d.mag ?? 100 }; return null; } }
  else if (d.p === 'nk') {
    if (!w.nahkampf) { w.nahkampf = d.id; return null; }
    if ((NAHKAMPF_RANG[d.id] ?? 0) > (NAHKAMPF_RANG[w.nahkampf] ?? 0)) {   // die bessere kommt in die Hand, die alte ins Inventar – passt sie nicht, bleibt sie im Bündel
      const alt = w.nahkampf; w.nahkampf = d.id; return l.inv.hinzu(alt, 1) ? null : { id: alt, n: 1, p: 'nk' };
    }
  }
  const k = l.inv.hinzu(d.id, d.n, d.mag);
  return k >= d.n ? null : { ...d, n: d.n - k };
}

export class BuendelSystem {
  constructor(raum) {
    this.raum = raum; this.liste = new Map(); this.nr = 0;
    for (const b of buendelHolen()) this.legen(b.name, b.dinge, b.x, b.z, b.e);
    raum.onMessage('buendel', (c, id) => this.nimm(c.sessionId, Number(id)));
  }
  zeile(b) { return [b.id, b.name, zuCm(b.x), zuCm(b.z), b.e, b.dinge.length]; }
  alle() { return [...this.liste.values()].map(b => this.zeile(b)); }
  senden() { this.raum.broadcast?.('buendel', this.alle()); }
  beitritt(client) { client.send('buendel', this.alle()); }

  // freie Stelle: dort, wo er liegt; steckt der Punkt in einer Wand, einem Möbel oder Fahrzeug, die nächste freie daneben (gleiches Geschoss)
  platz(x, z, e) {
    const k = this.raum.welt.kollision;
    if (!k.blockiert(x, z, 0.2, e)) return { x, z };
    let ersatz = null;
    for (const r of [0.4, 0.7, 1.1, 1.6, 2.4, 3.5, 5]) for (let i = 0; i < 16; i++) {
      const w = i * Math.PI / 8, p = { x: x + Math.sin(w) * r, z: z + Math.cos(w) * r };
      if (k.blockiert(p.x, p.z, 0.3, e) || k.ebeneNach(p.x, p.z, e) !== e) continue;
      if (k.sichtfrei(x, z, p.x, p.z, e)) return p;   // am liebsten ohne Wand dazwischen
      ersatz ??= p;
    }
    return ersatz ?? { x, z };
  }
  legen(name, dinge, x, z, e) {
    const b = { id: ++this.nr, name: String(name ?? ''), ...this.platz(x, z, e), e, dinge };
    this.liste.set(b.id, b); return b;
  }
  // Neustart: die Ausrüstung des Laufs an seiner Stelle ablegen; null, wenn er außer dem Messer nichts trug
  ablegen(name, l) {
    const e = l.ebene ?? 0, dinge = ausraeumen(l); if (!dinge.length) return null;
    const b = this.legen(name, dinge, l.x, l.z, e); this.senden(); return b;
  }

  nimm(sid, id) {
    const l = this.raum.lauf.get(sid), b = this.liste.get(id);
    if (!l || !b || l.unten || l.aufT > 0 || l.fz != null || l.versteckt || l.anBord || !buendelErreichbar(this.raum.welt.kollision, b, l.x, l.z, l.ebene ?? 0, 0.4)) return false;
    let genommen = 0; const rest = [];
    for (const d of b.dinge) {
      const r = zurueckgeben(l, d);
      if (!r || r.n < d.n || r.id !== d.id) genommen++;
      if (r) rest.push(r);
    }
    b.dinge = rest; l.inv.angelegt = null; l.inv.geaendert = true; l.w.aenderung = true;
    if (!rest.length) this.liste.delete(id);
    const wessen = b.name === this.raum.state.spieler.get(sid)?.name ? 'Deine Ausrüstung' : `Ausrüstung von ${b.name}`;
    this.raum.clientSenden(sid, 'meldung', !genommen ? 'Kein Platz im Inventar' : rest.length ? `${wessen} aufgenommen – was nicht passt (${rest.map(r => GEGENSTAENDE[r.id].name).join(', ')}), bleibt liegen` : `${wessen} zurückgeholt`);
    if (genommen) this.senden();
    return genommen > 0;
  }

  leeren() { this.liste.clear(); this.senden(); }   // neues Spiel
  uebergeben() { buendelMerken([...this.liste.values()]); this.liste.clear(); }   // Welt schließt (server/spielstand.mjs)
}
