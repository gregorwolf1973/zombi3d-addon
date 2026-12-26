// 26.12. Gregor: „Ich brauche vom ersten Treffer an eine Anzeige, wo der Gegner ist, teilweise sind die so klein, dass man sie nicht sieht.“
// Der Server weiß bei jedem Treffer, wer geschossen hat, und sagt es dem Getroffenen ('so' = [Kennung, x, z (cm), Ebene, Art]) – kurz bevor 'getroffen' kommt.
// Gilt für Gewehr und MG (server/raum.mjs), Bordwaffen (server/kolonne.mjs) und Panzerfäuste (server/kriegswaffen.mjs), auch für Insassen eines getroffenen
// Fahrzeugs. Nur Feinde; je Schütze höchstens alle ORT.takt s. Gezeichnet wird in client/schuetzenmarke.mjs.
import { zuCm } from '../gemeinsam/regeln.mjs';

export const ORT = { takt: 0.25, splitter: 1 };   // s; m, um die der Splitterkreis für die Anzeige größer gerechnet wird
export const ORT_ART = { schuetze: 0, fahrzeug: 1, rakete: 2 };

export class SchuetzenOrt {
  constructor(raum) { this.raum = raum; this.zuletzt = new Map(); }
  // q: { nr, x, z, eb, seite, art } – true = gesendet
  melden(sid, q) {
    const l = this.raum.lauf.get(sid); if (!l || l.bot || l.unten || l.schutzT > 0 || (q.seite && q.seite === (l.seite ?? 'bw'))) return false;
    const jetzt = this.raum.zombies?.zeit ?? 0, k = sid + ':' + q.nr; if (Math.abs(jetzt - (this.zuletzt.get(k) ?? -1e9)) < ORT.takt) return false;
    if (this.zuletzt.size > 300) this.zuletzt.clear();
    this.zuletzt.set(k, jetzt); this.raum.clientSenden(sid, 'so', [String(q.nr), zuCm(q.x), zuCm(q.z), q.eb ?? 0, q.art ?? 0]); return true;
  }
  // Einschlag bei (x, z): alle zu Fuß im Umkreis r, dazu die Insassen des getroffenen Fahrzeugs
  einschlag(x, z, r, q, insassen = null) {
    for (const [sid, l] of this.raum.lauf) if (l.fz == null && !l.anBord && Math.hypot(l.x - x, l.z - z) <= r + ORT.splitter) this.melden(sid, q);
    for (const sid of insassen ?? []) this.melden(sid, q);
  }
}
export const vonSoldat = (z, art = ORT_ART.schuetze) => ({ nr: z.id, x: z.x, z: z.z, eb: z.ebene ?? 0, seite: z.seite, art });
export const vonFahrzeug = (g, seite) => ({ nr: 'f' + g.k, x: g.x, z: g.z, eb: 0, seite, art: ORT_ART.fahrzeug });
