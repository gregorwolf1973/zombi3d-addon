// Ausbilder Jan an der Station Erste Hilfe (11.12.2026, Gregor: „Dort sollte ein Ausbilder sein … die sollen auch sprechen“).
// Figur: rb_sanitaeter (Rettungsdienst-Kleidung), wird erst geladen, wenn man in die Nähe der Station kommt. Ohne Übung steht Jan neben der Tafel und schaut
// zum Spieler; während der Übung kniet er der eigenen Figur gegenüber an der Puppe (bei drei Verwundeten steht er dahinter).
// Stimme: vorab vertonte Sätze (tools/eh_stimme.py, Piper; Dateien client/toene/eh/<schlüssel>.ogg, Liste liste.json), satzweise in der Sprache des Spielers
// (gemeinsam/erstehilfe.mjs saetze, sprechSchluessel). Fehlt ein Satz, bleibt er stumm (der Text steht ohnehin im Fenster). beiSatz(text | null): Untertitel des gesprochenen Satzes.
import * as THREE from 'three';
import { beiVerdeckt, verdeckt, ausbilderAudio } from './tonruhe.mjs';
import { Figur, figurLaden } from './figur.mjs';
import { saetze, sprechSchluessel } from '../gemeinsam/erstehilfe.mjs';
import { t as tr, sprache } from './uebersetzung.mjs';

const SPEICHER_AN = 'zombi3d.ehStimme', SPEICHER_TEMPO = 'zombi3d.ehTempo';
export const TEMPI = Object.freeze([{ n: 'langsam', f: 0.85 }, { n: 'normal', f: 1 }, { n: 'schnell', f: 1.2 }]);
const lies = (k, v) => { try { return localStorage.getItem(k) ?? v; } catch { return v; } };
const merk = (k, v) => { try { localStorage.setItem(k, v); } catch { /* privates Fenster */ } };

// 16.12. Mitspieler haben Vorrang: solange einer spricht, reden auch Jan und Brandl leiser (client/sprache.mjs beiVorrang → client/spiel.mjs)
let leiser = 1; const laufend = ausbilderAudio;   // 19.12. gemeinsam mit client/tonruhe.mjs (Geplauder wartet)
export function sprecherLeiser(f) { if (f === leiser) return; leiser = f; for (const a of laufend) a.volume = a.__laut * f; }

export class EhStimme {
  // einst: Spieleinstellungen (lautstaerke)
  constructor({ einst = {}, basis = 'toene/eh/' } = {}) {
    this.einst = einst; this.basis = basis; this.liste = null; this.schlange = []; this.audio = null; this.sucht = false;
    beiVerdeckt(v => { if (this.angehalten) return; if (v) this.audio?.pause(); else if (this.audio) this.audio.play().catch(() => {}); else this.weiter(); });   // 15.12. Seite verdeckt: Stimme hält an, danach weiter
    this.an = lies(SPEICHER_AN, 'an') !== 'aus'; this.tempoName = TEMPI.some(x => x.n === lies(SPEICHER_TEMPO, '')) ? lies(SPEICHER_TEMPO, '') : 'normal';
  }
  get tempo() { return TEMPI.find(x => x.n === this.tempoName)?.f ?? 1; }
  anSetzen(an) { this.an = !!an; merk(SPEICHER_AN, an ? 'an' : 'aus'); if (!an) this.stopp(); }
  tempoWeiter() { const i = TEMPI.findIndex(x => x.n === this.tempoName); this.tempoName = TEMPI[(i + 1) % TEMPI.length].n; merk(SPEICHER_TEMPO, this.tempoName); if (this.audio) this.audio.playbackRate = this.tempo; return this.tempoName; }
  listeLaden() { return (this.liste ??= fetch(this.basis + 'liste.json').then(r => (r.ok ? r.json() : [])).then(a => new Set(a)).catch(() => new Set())); }
  // texte: deutscher Text oder Liste (wie im Quelltext); vorn: laufende Ansage abbrechen (sonst hinten anstellen)
  sagen(texte, { vorn = true } = {}) {
    if (vorn) { this.stopp(); this.anhalten(false); }
    if (!this.an) return;
    for (const t of [texte].flat()) if (t) for (const s of saetze(sprache === 'de' ? t : tr(t))) this.schlange.push({ k: sprechSchluessel(s, sprache), s });
    this.weiter();
  }
  async weiter() {
    if (this.audio || this.sucht || !this.an || this.angehalten || verdeckt()) return;
    this.sucht = true; const L = await this.listeLaden(); this.sucht = false;
    while (this.schlange.length && !this.audio && !verdeckt() && !this.angehalten) {
      const { k, s } = this.schlange.shift(); if (!L.has(k)) continue;
      const a = this.audio = new Audio(this.basis + k + '.ogg');
      a.playbackRate = this.tempo; a.__laut = Math.max(0, Math.min(1, Number(this.einst.lautstaerke ?? 0.8))); a.volume = a.__laut * leiser; laufend.add(a);
      const fertig = () => { laufend.delete(a); if (this.audio === a) { this.audio = null; this.beiSatz?.(null); this.weiter(); } };
      a.onended = a.onerror = fertig; this.beiSatz?.(s);   // Untertitel (erstehilfeui.mjs)
      a.play().catch(fertig);
    }
  }
  stopp() { this.schlange = []; const a = this.audio; this.audio = null; if (a) { laufend.delete(a); a.onended = a.onerror = null; a.pause(); } this.beiSatz?.(null); }
  // 13.12. Gregor „Pausenknopf beim Vortrag“: an = anhalten (Satz bleibt stehen), aus = an derselben Stelle weiter; beiPause(an) meldet es dem Fenster
  anhalten(an = !this.angehalten) {
    if (!!an === !!this.angehalten) return this.angehalten;
    this.angehalten = !!an;
    if (an) this.audio?.pause(); else if (this.audio) this.audio.play().catch(() => {}); else this.weiter();
    this.beiPause?.(this.angehalten); return this.angehalten;
  }
  get spricht() { return !!this.audio && !this.audio.paused; }
}

const NAH = 90, SICHT = 140;   // m: ab hier laden / zeigen
export class Ausbilder {
  // k: { scene, gelaende, waffenModelle, figur?, name?, waffe?, zielFn? } – 12.12. auch für den Schießlehrer (client/schiesslehrer.mjs: eigene Figur, Waffe und Platz)
  constructor(k) { this.figur = 'rb_sanitaeter'; this.name = 'Jan'; this.waffe = 'faust'; Object.assign(this, k); this.fig = null; this.laedt = false; this.pos = null; this.blick = 0; this.kopf = null; this.t = 0; }
  async laden() {
    if (this.laedt) return; this.laedt = true;
    const d = await figurLaden(this.figur); if (!d) return;
    this.fig = new Figur(d, this.name, this.waffenModelle); this.fig.waffeSetzen?.(this.waffe); this.scene.add(this.fig.gruppe);
    this.fig.koerper?.traverse(o => { if (!this.kopf && o.isBone && /Head$/.test(o.name)) this.kopf = o; });
  }
  // Ziel: neben der Tafel (zum Spieler) oder an der Puppe gegenüber dem Helfer
  ziel(platz, uebung, kam) {
    const k = platz.knien?.[1], p = platz.puppen?.[1];
    if (uebung && k && p) {
      const dx = p.x - k.x, dz = p.z - k.z, l = Math.hypot(dx, dz) || 1, weit = (uebung.fall?.puppen?.length ?? 1) > 1, a = weit ? 1.7 : 0.75;
      return { x: p.x + dx / l * a, z: p.z + dz / l * a, knien: !weit, sieht: k };
    }
    const t = platz.tafel, fx = Math.sin(t.w), fz = Math.cos(t.w);
    return { x: t.x + fx * 1.0 + fz * 1.3, z: t.z + fz * 1.0 - fx * 1.3, knien: false, sieht: { x: kam.position.x, z: kam.position.z } };
  }
  // je Bild; uebung = laufende Übung (ohne Ende) oder null; spricht = Stimme läuft (Kopf nickt mit)
  aktualisieren(dt, kam, platz, uebung, spricht) {
    if (!platz?.tafel) return;
    const d = Math.hypot(kam.position.x - platz.tafel.x, kam.position.z - platz.tafel.z);
    if (!this.fig) { if (d < NAH) this.laden(); return; }
    const sicht = d < SICHT; this.fig.sichtbar?.(sicht); if (!sicht) return;
    const z = this.zielFn?.(platz, uebung, kam) ?? this.ziel(platz, uebung, kam); this.pos ??= { x: z.x, z: z.z };
    const dx = z.x - this.pos.x, dz = z.z - this.pos.z, weg = Math.hypot(dx, dz);
    let anim = z.knien ? 'helfen' : z.anim ?? 'stehen', soll = Math.atan2(z.sieht.x - this.pos.x, z.sieht.z - this.pos.z);
    if (weg > 0.08) { const s = Math.min(1, 1.5 * dt / weg); this.pos.x += dx * s; this.pos.z += dz * s; anim = 'gehen'; soll = Math.atan2(dx, dz); }
    const dw = Math.atan2(Math.sin(soll - this.blick), Math.cos(soll - this.blick)); this.blick += dw * Math.min(1, dt * 5);
    const f = this.fig, y = this.gelaende.hoeheAn(this.pos.x, this.pos.z, 0);
    const zielt = !!z.zielt && weg <= 0.08;
    f.setzeAnim(anim, { waffe: this.waffe, zielt, richtung: 'vor' }); f.setzePose(this.pos.x, y, this.pos.z, this.blick); f.aktualisieren(dt);
    // 12.12. Gregor: „Brandls Gewehr schwebt“ – ohne Haltung bleibt die Waffe, wo das Modell sie ablegt; wie bei den Postensoldaten (client/militaerklient.mjs) in die Hände legen
    if (this.waffe !== 'faust') f.haltungAnwenden(dt, (this.blickZiel ??= new THREE.Vector3()).set(this.pos.x + Math.sin(this.blick) * 30, y + 1.4, this.pos.z + Math.cos(this.blick) * 30), zielt);
    f.schildAnpassen?.(kam);
    if (spricht && this.kopf) { this.t += dt; this.kopf.rotation.x += Math.sin(this.t * 7.5) * 0.05; this.kopf.rotation.y += Math.sin(this.t * 2.1) * 0.06; }   // beim Sprechen leicht nicken
  }
}
