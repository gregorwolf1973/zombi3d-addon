// 26.12. Gregor: „Ich brauche vom ersten Treffer an eine Anzeige, wo der Gegner ist, teilweise sind die so klein, dass man sie nicht sieht.“
// Wer auf mich trifft, wird markiert (server/schuetzenort.mjs, Nachricht 'so'): im Bild ein roter Rahmen um den Schützen – auch auf 300 m groß genug –, darunter
// Art und Entfernung; dazu ein roter Bogen auf einem Kreis um die Bildmitte, der zu ihm zeigt (immer, wenn er nicht im Bild ist, sonst kurz nach dem Treffer).
// Der Bogen (Gregor, 26.12.: „ein Teilkreis, der in der Mitte etwas dicker ist und an den Rändern dünner wird“) ist eine Sichel aus zwei Kreisbögen, je Schütze eine; er ersetzt den Keil.
// Bis MARKE.zahl Schützen gleichzeitig. Jeder weitere Schuss eines schon bekannten Schützen setzt die Marke neu, auch wenn er vorbeigeht; sie folgt ihm nicht
// durch Wände, sondern bleibt, wo zuletzt geschossen wurde, und verschwindet nach MARKE.dauer s oder wenn er fällt.
// Ersetzt den Trefferpfeil vom 14.12. (nur der letzte Schütze, nur Richtung, nur mit laufendem Ton).
import * as THREE from 'three';
import { pfeilWinkel } from './trefferpfeil.mjs';

export const MARKE = { zahl: 4, dauer: 8, blass: 2, frisch: 0.5, bogenS: 2.5, klein: 30, gross: 150, hoehe: [2.1, 3.6, 2.1], mitte: [1, 1.5, 1], randX: 0.95, randY: 0.9 };
export const ART_NAME = ['Schütze', 'Panzer', 'Panzerfaust'];

// Kantenlänge des Rahmens in Pixeln: h m hohes Ziel in d m Abstand, p11 = Projektionsmatrix[5], H = Bildhöhe
export const rahmenGroesse = (h, d, p11, H) => Math.max(MARKE.klein, Math.min(MARKE.gross, h * p11 * H / (2 * Math.max(1, d)) * 1.15));
// auf 5 m genau, unter 30 m auf 1 m
export const weiteText = d => (d < 30 ? Math.round(d) : Math.round(d / 5) * 5) + ' m';

// Sichel auf dem Kreis mit Halbmesser r um (0, 0), Mitte oben: ± halb Grad breit, in der Mitte dick Einheiten stark, an den Enden spitz
export const BOGEN = { r: 100, halb: 27, dick: 7, feld: 115 };
export function bogenPfad({ r, halb, dick } = BOGEN) {
  const a = halb * Math.PI / 180, x = r * Math.sin(a), y = r * Math.cos(a), kreis = h => (x * x + h * h) / (2 * h), n = q => +q.toFixed(2);   // Kreis durch beide Enden und den Scheitel h über der Sehne
  const aussen = kreis(r + dick / 2 - y), innen = kreis(r - dick / 2 - y); return `M${n(-x)} ${n(-y)}A${n(aussen)} ${n(aussen)} 0 0 1 ${n(x)} ${n(-y)}A${n(innen)} ${n(innen)} 0 0 0 ${n(-x)} ${n(-y)}Z`;
}
const bogenBild = () => { const f = BOGEN.feld, x = BOGEN.r * Math.sin(BOGEN.halb * Math.PI / 180); return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-f} ${-f} ${2 * f} ${2 * f}"><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${-x}" x2="${x}"><stop stop-color="#e8241a" stop-opacity=".35"/><stop offset=".3" stop-color="#f22a1e"/><stop offset=".7" stop-color="#f22a1e"/><stop offset="1" stop-color="#e8241a" stop-opacity=".35"/></linearGradient><path d="${bogenPfad()}" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="2.4" stroke-linejoin="round"/><path d="${bogenPfad()}" fill="url(#g)"/></svg>`)}")`; };

export class SchuetzenMarken {
  // boden(x, z, ebene) → y; gefallen(nr) → true, wenn der Schütze liegt; wurzel: Element (Tests ohne document)
  constructor({ boden, gefallen, wurzel = null }) { Object.assign(this, { boden, gefallen, wurzel }); this.liste = new Map(); this.el = new Map(); this.v = new THREE.Vector3(); this.d = new THREE.Vector3(); }
  setzen(nr, x, z, eb, art, treffer) {
    const m = this.liste.get(nr) ?? {}; Object.assign(m, { nr, x, z, eb, art, t: MARKE.dauer }); if (treffer) m.seit = 0; m.seit ??= 0; this.liste.delete(nr); this.liste.set(nr, m);   // neueste zuletzt
    while (this.liste.size > MARKE.zahl) this.liste.delete(this.liste.keys().next().value);
  }
  melden([nr, x, z, eb, art]) { this.setzen(String(nr), x / 100, z / 100, eb, art, true); }
  // jeder Schuss der Feinde (client/gegnerklient.mjs feuern): nur schon bekannte Schützen
  schuss(nr, x, z, eb) { const m = this.liste.get(String(nr)); if (m) this.setzen(m.nr, x, z, eb ?? m.eb, m.art, false); }
  // wer hat mich gerade eben getroffen? (Kamera-Ruck, Blutrichtung) { x, z } oder null
  letzter() { let b = null; for (const m of this.liste.values()) if (m.seit < MARKE.frisch && (!b || m.seit <= b.seit)) b = m; return b; }
  leeren() { this.liste.clear(); this.raeumen(); }
  raeumen() { for (const [nr, e] of this.el) if (!this.liste.has(nr)) { e.rahmen.remove(); e.bogen.remove(); this.el.delete(nr); } }
  bauen() {
    this.wurzel ??= (() => { const w = document.createElement('div'); w.id = 'schuetzenmarken'; document.body.append(w); return w; })();
    const mk = k => { const e = document.createElement('div'); e.className = k; e.append(document.createElement('i'), document.createElement('span')); this.wurzel.append(e); return e; };
    const bogen = document.createElement('div'); bogen.className = 'bogen'; bogen.style.backgroundImage = this.bild ??= bogenBild(); this.wurzel.append(bogen); return { rahmen: mk('rahmen'), bogen };
  }
  // jedes Bild nach dem Setzen der Kamera
  aktualisieren(dt, cam, an = true) {
    if (!this.liste.size && !this.el.size) return;
    const B = innerWidth, H = innerHeight, d = cam.getWorldDirection(this.d), flach = Math.hypot(d.x, d.z) > 0.3; let bx = d.x, bz = d.z;
    if (!flach) { const e = cam.matrixWorld.elements; bx = e[4]; bz = e[6]; }   // Draufsicht: „oben“ im Bild
    const belegt = [];   // Beschriftungen, neueste zuerst: stehen zwei Schützen in derselben Richtung, bleibt nur die der letzten
    for (const m of [...this.liste.values()].reverse()) {
      m.t -= dt; m.seit += dt; if (this.gefallen?.(m.nr)) m.t = Math.min(m.t, 0.25); if (m.t <= 0) { this.liste.delete(m.nr); continue; }
      let e = this.el.get(m.nr); if (!e) this.el.set(m.nr, e = this.bauen());
      const p = this.v.set(m.x, this.boden(m.x, m.z, m.eb) + MARKE.mitte[m.art], m.z), weit = cam.position.distanceTo(p), tief = (m.x - cam.position.x) * d.x + (p.y - cam.position.y) * d.y + (m.z - cam.position.z) * d.z;
      p.project(cam); const drin = tief > 0 && Math.abs(p.x) < MARKE.randX && Math.abs(p.y) < MARKE.randY, blass = String(Math.min(1, m.t / MARKE.blass).toFixed(2)), text = weiteText(weit), r = e.rahmen, k = e.bogen;
      r.hidden = !an || !drin; k.hidden = !an || (drin && m.seit > MARKE.bogenS);
      if (!r.hidden) {
        const g = Math.round(rahmenGroesse(MARKE.hoehe[m.art], weit, cam.projectionMatrix.elements[5], H)); r.style.transform = `translate(${((p.x + 1) / 2 * B).toFixed(1)}px, ${((1 - p.y) / 2 * H).toFixed(1)}px)`; r.style.opacity = blass;
        if (r.g !== g) { r.g = g; r.style.setProperty('--g', g + 'px'); } r.classList.toggle('neu', m.seit < 0.35); this.schreiben(r, `${ART_NAME[m.art]} · ${text}`, belegt, (p.x + 1) / 2 * B, (1 - p.y) / 2 * H + g / 2 + 12, 110);
      }
      if (!k.hidden) {
        k.style.transform = `rotate(${pfeilWinkel(cam.position.x, cam.position.z, bx, bz, m.x, m.z).toFixed(1)}deg)`;   // Kasten mittig im Bild: Drehen führt die Sichel auf dem Kreis
        k.style.opacity = drin ? String(Math.max(0, Math.min(1, (MARKE.bogenS - m.seit) / 0.6)).toFixed(2)) : blass; k.classList.toggle('neu', m.seit < 0.2);
      }
    }
    this.raeumen();
  }
  schreiben(e, t, belegt, x, y, breit) {
    if (e.text !== t) { e.text = t; e.lastChild.textContent = t; }
    const zu = belegt.some(q => Math.abs(q.x - x) < (q.breit + breit) / 2 && Math.abs(q.y - y) < 16); if (e.lastChild.hidden !== zu) e.lastChild.hidden = zu; if (!zu) belegt.push({ x, y, breit });
  }
}
