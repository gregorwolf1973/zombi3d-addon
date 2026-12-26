// Waffen im Client: Eingaben (Feuer, Zielen, Nachladen, Wechsel) → Nachrichten an den Server, sofortige Darstellung (Mündungsfeuer, Leuchtspur, Einschläge, Ton),
// Zielkamera/Sichtfeld, Rückstoß, Fadenkreuz, Munitionsanzeige. Treffer und Schaden entscheidet der Server (server/schiessen.mjs); die Rückmeldung kommt als
// 'marker' (Treffermarker), 'zt' (Blut), 'waffen' (eigener Bestand), 'nachladen'/'leer'. Fremde Schüsse kommen als 'sp'.
import { vorbeiflug } from './tonlogik.mjs';
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import * as THREE from 'three';
const FLAMME = d => (!d ? null : d.isVector3 ? d : Array.isArray(d) ? new THREE.Vector3(d[0], d[1], d[2]).normalize() : new THREE.Vector3(d.x, d.y, d.z).normalize());   // Schussrichtung für die Mündungsflamme
import { visierZeigen, VISIER_ARTEN, FERNGLAS_VERGR } from './visier.mjs';
import { richten, KUGEL } from '../gemeinsam/ballistik.mjs';
import { Schwanken, Hueftschwank } from './schwanken.mjs';
import { rueckstossMuster } from './rueckstoss.mjs';
import { wind } from './wind.mjs';
import { ScheibenBruch } from './scheibenbruch.mjs';
import { WAFFEN, WAFFEN_ID, einzelDruck, UNTERLAUF, streuungSpieler, anschlagAnim, serieLuecke, FOV_NORMAL, ZIEL_FOV_FAHRZEUG, zielFov, blickFaktor, SCHUSS_AUGEN, DURCHSCHLAG, ZF_ZOOM, ZF_GEWEHRE, VISIER_WEITE, visierWinkel, zfStufe, zielVergroesserung, fovVergroessert } from '../gemeinsam/waffen.mjs';
import { schiesse, kugelSchuss, streuen, schussUrsprung } from '../gemeinsam/schuss.mjs';
import { zielAnalyse, HILFE_STUFEN, autoFeuerSoll } from './zielhilfe.mjs';
import { ZIEL_STEIL } from './steuerung.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { flammenForm } from './blitztextur.mjs';
import { tasteName } from './tastenbelegung.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';

export const NAMEN = { pistole: 'Pistole', gewehr: 'G95', schrot: 'Schrotflinte', armbrust: 'Armbrust', messer: 'Messer', schlaeger: 'Schläger', ak: 'AK-74', pkm: 'PKM', mg3: 'MG3', mg5: 'MG5', scharf: 'Scharfschützengewehr', g28: 'G28', rpg7: 'RPG-7', panzerfaust: 'Panzerfaust 3', gl40: 'Granatpistole 40 mm', akgp: 'AK-74 mit GP-30', gp30: 'Granatwerfer GP-30' };
const KICK = { pistole: 0.018, gewehr: 0.016, schrot: 0.04, armbrust: 0.008, ak: 0.014, pkm: 0.012, mg3: 0.011, mg5: 0.01, scharf: 0.05, g28: 0.03, rpg7: 0.05, panzerfaust: 0.05, gl40: 0.03, akgp: 0.013, gp30: 0.034 };
// 0.88.0 Verziehen (Gregor): jeder Schuss reißt den Blick bleibend etwas hoch (hoch, rad) und zur Seite (seit, rad, zufällig mit leichtem Zug nach rechts: zug);
// beim Zielen ziel-mal, im Liegen liegen-mal so stark. 18.12. Gregor „warum verreißt das G95 so stark“: G95 von 0,012/0,03 (Jagdgewehr-Erbe) auf AK-Niveau. Bei Dauerfeuer wandert das Ziel also, man muss nachführen.
export const VERZIEHEN = { pistole: { hoch: 0.007, seit: 0.004 }, gewehr: { hoch: 0.005, seit: 0.0035 }, schrot: { hoch: 0.022, seit: 0.008 }, armbrust: { hoch: 0.002, seit: 0.001 },
  ak: { hoch: 0.0045, seit: 0.0035 }, pkm: { hoch: 0.004, seit: 0.0035 }, mg3: { hoch: 0.0042, seit: 0.0038 }, mg5: { hoch: 0.0036, seit: 0.003 }, scharf: { hoch: 0.016, seit: 0.004 }, g28: { hoch: 0.0085, seit: 0.003 }, rpg7: { hoch: 0.01, seit: 0.004 }, panzerfaust: { hoch: 0.01, seit: 0.004 }, gl40: { hoch: 0.012, seit: 0.004 }, akgp: { hoch: 0.0042, seit: 0.0034 }, gp30: { hoch: 0.013, seit: 0.004 },
  zug: 0.25, ziel: 0.6, liegen: 0.35 };
const BOLZEN_TEMPO = 70;   // m/s: nur die Darstellung, getroffen wird sofort
const ART_NAME = ['nichts', 'zombie', 'wand', 'baum', 'boden'];

export class WaffenKlient {
  // k: { netz, hud, ton, effekte, sfx, szene, gelaende, kollision, steuerung, einst, drinnen: (x, z) => bool, figur: () => Figur, fremde: Map, ego: EgoSicht, schlagen: () => void }
  constructor(k) {
    Object.assign(this, k);
    this.inv = { a: 0, p: [null, null], m: { pistole: 0, gewehr: 0, schrot: 0, armbrust: 0, rakete: 0, gl40: 0, vog25: 0 } };
    this.pfeile = [];
    // 12.12. Zielfernrohr: Steuerung fragt beim Mausrad / + / − (pruefen = nur fragen, ob es gerade zoomt)
    this.steuerung.zielZoom = (r, pruefen) => !ZF_ZOOM[this.art] || !this.zielt || this.steuerung.imFahrzeug ? false : pruefen ? true : this.zfSchalten(r);
    this.feuerT = 0; this.nachladeT = 0; this.nachladeGes = 0; this.leerT = 0; this.schussT = 0; this.zielF = 0; this.fov = FOV_NORMAL; this.rnd = Math.random; this.schwanken = new Schwanken(); this.hueft = new Hueftschwank();
    this.v = new THREE.Vector3(); this.cam = new THREE.Vector3(); this.dir = new THREE.Vector3();
    this.netz.ereignis.waffen = m => this.bestand(m);
    this.netz.ereignis.nachladen = d => this.nachladenStart(d);
    this.netz.ereignis.leer = () => this.leerKlick();
    this.netz.ereignis.marker = ([kopf, tot]) => { this.hud.marker(!!kopf, !!tot); this.eigenTon('treffer', 0.6); };
    this.netz.ereignis.schussFremd = m => this.fremderSchuss(m);
  }
  // 25.12. AK-74 mit GP-30: der Platz ist [Gewehr, Magazin, Werfer an 0/1, Granate im Rohr]; art/magazin meinen das, was gerade schießt
  get platz() { return this.inv.a ? this.inv.p[this.inv.a - 1] ?? null : null; }
  get art() { const p = this.platz; return p ? (p[2] ? UNTERLAUF[p[0]] ?? p[0] : p[0]) : null; }
  get rohrVoll() { const p = this.platz; return !p || (UNTERLAUF[p[0]] ? p[3] > 0 : p[1] > 0); }   // Geschoss vorn im Rohr zeigen (Panzerfaust, RPG-7, Granatwerfer)
  get nk() { return this.inv.nk ?? null; }   // Nahkampfwaffe auf Platz 3 (messer | schlaeger) oder null = Faust
  get magazin() { const p = this.platz; return p ? (p[2] ? p[3] : p[1]) ?? 0 : 0; }
  // 12.12. Zielfernrohr G22: Stufe ×3 / ×6 / ×12 (gemeinsam/waffen.mjs ZF_ZOOM), gemerkt im Browser; umschalten nur beim Zielen (Mausrad, + / −, Touch-Knopf 🔭)
  // 20.12. Stufe je Waffe; der G22 behält den alten Schlüssel
  zfSchluessel(art) { return art === 'gewehr' || art === 'gl40' || art === 'g28' || art === 'gp30' ? 'zombi3d.zf.' + art : 'zombi3d.zf'; }
  // 25.12. Gregor: „beim Zielen mit dem Scharfschützenvisier immer mit der kleinsten Vergrößerung anfangen, damit man das Ziel schnell findet“ – der G22 beginnt jedes Anlegen bei ×3 (zfAnfang)
  zfAnfang() { const an = this.zielt && ZF_GEWEHRE.includes(this.art) ? this.art : null; if (an && this._zfAn !== an) (this._zfJe ??= {})[an] = 0; this._zfAn = an; }   // 25.12. auch das G28
  get zf() { const art = ZF_ZOOM[this.art] ? this.art : 'scharf'; if (ZF_GEWEHRE.includes(art)) this.zfAnfang(); this._zfJe ??= {}; if (this._zfJe[art] === undefined) { let n = null; try { n = localStorage.getItem(this.zfSchluessel(art)); } catch { /* privates Fenster */ } this._zfJe[art] = zfStufe(art, n); } return this._zfJe[art]; }
  zfSchalten(r) {
    const L = ZF_ZOOM[this.art]; if (!L || !this.zielt) return false;
    const neu = r ? zfStufe(this.art, this.zf + r) : (this.zf + 1) % L.length;   // r = 0 (Touch): reihum
    if (neu !== this.zf) { this._zfJe[this.art] = neu; try { localStorage.setItem(this.zfSchluessel(this.art), String(neu)); } catch { /* privates Fenster */ } }
    this.hud?.meldung?.(VISIER_WEITE[this.art] ? `Visier ${VISIER_WEITE[this.art][this.zf]} m (Mausrad, + / −)` : `Zielfernrohr ×${zielVergroesserung(this.art, this.zf)} (Mausrad, + / −)`); return true;
  }
  zfKnopf() {   // Touch: runder Knopf 🔭 neben Autofeuer, schaltet reihum
    const t = document.getElementById('t-auto'); if (!t || document.getElementById('t-zf')) return;
    const b = Object.assign(document.createElement('button'), { id: 't-zf', className: 'nur-zf', type: 'button', textContent: '🔭', title: 'Vergrößerung umschalten' });
    b.addEventListener('pointerdown', ev => { ev.preventDefault(); if (!document.body.classList.contains('anordnen')) this.zfSchalten(0); }); b.addEventListener('contextmenu', ev => ev.preventDefault()); t.after(b);
  }
  // Hinweis unten im Zielfernrohr: Stufe und wie man sie ändert (Touch: Knopf 🔭); nur neu schreiben, wenn sich etwas ändert
  zfHilfe(an) {
    let el = this._zfEl; if (!an && !el) return;
    if (!el) { el = this._zfEl = Object.assign(document.createElement('div'), { id: 'zf-hilfe' }); document.body.append(el); }
    const vw = VISIER_WEITE[this.art], t = !an ? '' : vw ? `Visier ${vw[this.zf]} m · ` + (document.body.classList.contains('touch') ? '🔭 tippen = Entfernung einstellen' : 'Mausrad oder + / − = Entfernung einstellen') : `×${zielVergroesserung(this.art, this.zf)} · ` + (document.body.classList.contains('touch') ? '🔭 tippen = Vergrößerung ändern' : 'Mausrad oder + / − = Vergrößerung ändern');
    if (t !== el.textContent) el.textContent = t; el.hidden = !an;
  }
  get zielt() { return !!this.art && this.steuerung.zielen && !this.netz.ich.unten; }
  get nachladend() { return this.nachladeT > 0; }

  bestand(m) { this.inv = m; this.hud.waffen(m, NAMEN);
    const gp = !!UNTERLAUF[this.platz?.[0]]; if (gp !== this._gp) { this._gp = gp; document.body.classList.toggle('werfer', gp); if (gp && !this._gpGesagt) { this._gpGesagt = true; this.hud.meldung?.(document.body.classList.contains('touch') ? 'Granatwerfer GP-30 unter dem Lauf: Knopf „GP-30“ schaltet um' : `Granatwerfer GP-30 unter dem Lauf: Taste ${tasteName('granatwerfer')} schaltet um`); } }
    if (!m.n) { this.nachladeT = 0; this.hud.nachladen(null); } }
  // Granatwerfer unter dem Lauf an/aus (Taste „granatwerfer“, Knopf auf dem Tablet oder die Zahl der Waffe noch einmal)
  werfer() {
    const p = this.platz; if (!p || !UNTERLAUF[p[0]] || this.netz.ich.unten || this.steuerung.imFahrzeug) return;
    this.inv.p[this.inv.a - 1] = [p[0], p[1], p[2] ? 0 : 1, p[3] ?? 0]; this.nachladeT = 0; this.figur()?.ueberAus(); this.hud.waffen(this.inv, NAMEN); this.hud.nachladen(null); this.netz.waffe(9);
  }
  waehlen(n) {
    if (n && n === this.inv.a && UNTERLAUF[this.platz?.[0]]) { this.werfer(); return; }
    const slots = [0, ...this.inv.p.map((p, i) => (p ? i + 1 : -1))].filter(i => i >= 0);
    if (n === 'weiter' || n === 'zurueck') { const i = slots.indexOf(this.inv.a); n = slots[(i + (n === 'weiter' ? 1 : slots.length - 1)) % slots.length]; }
    if (n === this.inv.a || !slots.includes(n)) return;
    this.inv = { ...this.inv, a: n }; this.nachladeT = 0; this.figur()?.ueberAus(); this.hud.waffen(this.inv, NAMEN); this.hud.nachladen(null);
    this.netz.waffe(n);
  }
  nachladen() { const a = this.art; if (a && !this.nachladend) this.netz.nachladen(); }
  nachladenStart(dauer) {
    if (!this.art) return;
    this.nachladeT = this.nachladeGes = dauer; this.figur()?.ueberlagern('nachladen', dauer);
    this.eigenTon('nachladen', 0.8, 3.3 / dauer);
  }
  leerKlick() { if (this.leerT <= 0) { this.leerT = 0.4; this.eigenTon('leer', 0.7); } }
  // Rückmeldung zum eigenen Handeln: ohne Ort, mit Vorrang
  eigenTon(id, vol, rate = 1) { this.ton.spiele(id, this.cam.setFromMatrixPosition(this.szene.kamera.matrixWorld), vol, rate, { eigen: true }); }

  // Mündung (Weltposition): Ego = Mündung des Viewmodels (egosicht.mjs), sonst die Waffe der eigenen Figur; sonst ca. Brusthöhe vor dem Spieler
  muendung(v, pos) { return (this.steuerung.egoModus ? this.ego.muendungWelt(v, this.szene.kamera) : null) ?? this.figur()?.muendungWelt(v) ?? v.set(pos.x, pos.y + 1.4, pos.z); }

  // 0.99.150 Zielliste der eigenen Schussdarstellung: Aufgesessene dort, wo sie gezeichnet werden (zielLage setzt client/gegnerklient.mjs)
  zombieZiele() { const l = this.netz.zombies(); return this.zielLage ? l.map(this.zielLage) : l; }
  // Ein Schuss vom Fadenkreuz aus (Kamerastrahl). Rückgabe true, wenn gefeuert wurde.
  schiessen(pos) {
    const art = this.art; if (!art) return false;
    if (this.feuerT > 0 || this.nachladend) return false;
    if (this.magazin <= 0) { if (this.inv.m[WAFFEN[art].munition] > 0) { this.netz.nachladen(); this.feuerT = 0.3; } else { this.leerKlick(); this.beiLeer?.(); } return false; }
    const wd = WAFFEN[art], auge = [pos.x, pos.y + SCHUSS_AUGEN, pos.z], zielt = this.zielt;
    const { o, d } = this.schussStrahl(pos), ebene = this.netz.vor.ebene ?? 0;
    this.netz.schuss(o, d, zielt);
    { const p = this.platz; p[p[2] ? 3 : 1]--; } this.hud.waffen(this.inv, NAMEN);
    this.feuerT = wd.pause; this.schussT = 0.5;
    const mp = this.muendung(this.v, pos).clone();
    const ziele = this.zombieZiele().filter(z => z.anim !== 4);
    const jetzt = performance.now() / 1000; this.serieN = jetzt - (this.serieT ?? -1e9) < serieLuecke(art) && this.serieArt === art ? (this.serieN ?? 0) + 1 : 0; this.serieT = jetzt; this.serieArt = art;   // 19.12. A2/A3: Schuss Nr. der Serie (wie server/schiessen.mjs)
    const streu = streuungSpieler(art, anschlagAnim(this.netz.vor), zielt, this.serieN);
    for (let k = 0; k < wd.kugeln && !wd.rakete; k++) {   // Darstellung: Kugeln mit eigener Streuung (der Server rechnet die echten Treffer)
      const sa = { o, d: k ? streuen(d, streu, this.rnd) : d, auge, reichweite: wd.reichweite, ziele, kollision: this.kollision, gelaende: this.gelaende, ebene, durch: DURCHSCHLAG[art] };
      const r = KUGEL[art] ? kugelSchuss(art, sa, [wind.grund.x, wind.grund.z]) : schiesse(sa);   // 3b Fall + Wind wie der Server (server/schiessen.mjs)
      if (art === 'armbrust') { this.bolzen(mp, r.punkt); continue; }
      this.sfx.kugelSpur('ich', mp, r.punkt); this.einschlag(r, k ? null : d); ScheibenBruch.aktiv?.schuss(mp.toArray?.() ?? mp, r.punkt);
    }
    const ego = this.steuerung.egoModus && this.ego.sichtbar;   // Ego: das Mündungsfeuer sitzt am Viewmodel; in der Welt bleibt nur der Lichtschein
    this.sfx.rauchK = art === 'pistole' ? 0.85 : 1;   // 0.99.150 Mündungsrauch: Pistole kleiner
    const form = flammenForm(art, this.inv.dp === 1) ?? 'alt';   // 0.99.264 Form des Mündungsfeuers je Waffe (Blüte, Feuerball, Glimmen mit Dämpfer)
    if (art !== 'armbrust') this.sfx.muendungsblitz(mp, ego ? 0.001 : art === 'pistole' ? 0.35 : 0.55, (art === 'pistole' ? 5 : 8) * (ego ? 0.6 : 1), false, FLAMME(d), form);
    if (ego) this.ego.feuer(art === 'armbrust' ? 0 : art === 'pistole' ? 0.11 : form === 'mg' ? (zielt ? 0.24 : 0.32) : 0.17, form);   // 24.12. MG größer (vorher 0,2); beim Zielen etwas kleiner, sonst verdeckt es das Ziel
    this.schussTon(art, mp, 1, this.inv.dp === 1, true);
    if (art !== 'armbrust' && !wd.rakete) this.huelse(pos.x, pos.z, mp, true);
    // Rückstoß beim Zielen: auf dem Bildschirm bei jeder Vergrößerung gleich groß (0,7 beim früheren 40°-Zoom)
    const rk = 1 - vt(this.netz.vorteile, 'schiessen', 'rueckstoss');   // 14.12. Ausbildung Schießen: weniger Rückstoß
    this.steuerung.kick = (this.steuerung.kick ?? 0) + rk * KICK[art] * (zielt ? 0.7 * blickFaktor(zielFov(art, this.zf)) / blickFaktor(ZIEL_FOV_FAHRZEUG) : 1);
    this.ego.rueckstoss(art === 'pistole' ? 0.035 : art === 'schrot' ? 0.075 : 0.045); this.figur()?.feuern(ego);
    const V = VERZIEHEN[art], st = this.steuerung;
    if (V) { const f = rk * (zielt ? VERZIEHEN.ziel : 1) * (st.liegt ? VERZIEHEN.liegen : st.duckt ? 0.75 : 1), m = rueckstossMuster(art, this.serieN, this.rnd); st.pitch -= V.hoch * f * m.hoch; st.yaw -= V.seit * f * m.seit; }   // 19.12. A2: festes Muster je Waffe (client/rueckstoss.mjs)
    return true;
  }
  // Strahl, den ein Schuss jetzt nähme (so geht er an den Server): der Kamerastrahl, Ursprung bis zum Schützen vorgeschoben (gemeinsam/schuss.mjs schussUrsprung –
  // der Server nimmt Startpunkte nur bis 4,5 m vom Spieler an); Draufsicht: von der Brust auf den Punkt unter dem Fadenkreuz
  // 26.12. ohne Zielen: der Schuss geht dorthin, wo das wandernde Fadenkreuz gerade steht (client/schwanken.mjs Hueftschwank)
  hueftAblenken(s) {
    const { x, y } = this.hueft; if (!x && !y) return s; const e = this.szene.kamera.matrixWorld.elements, d = s.d.map((v, i) => v + e[i] * Math.tan(x) + e[4 + i] * Math.tan(y)), l = Math.hypot(...d);
    return { ...s, d: d.map(v => v / l) };
  }
  schussStrahl(pos) {
    const k = this.kameraStrahl(pos); if (k.draufsicht) return k;
    const e = this.zielt ? visierWinkel(this.art, this.zf) : 0; if (e) { const f = Math.hypot(k.d[0], k.d[2]) || 1e-6, h = Math.min(1.5, Math.atan2(k.d[1], f) + e), c = Math.cos(h) / f; k.d = [k.d[0] * c, Math.sin(h), k.d[2] * c]; }   // 25.12. Granatpistole: Visier auf Entfernung gestellt
    const art = this.art, s = schussUrsprung({ o: k.o, d: k.d, auge: [pos.x, pos.y + SCHUSS_AUGEN, pos.z], reichweite: WAFFEN[art]?.reichweite ?? 30,
      ziele: this.zombieZiele().filter(z => z.anim !== 4), kollision: this.kollision, gelaende: this.gelaende, ebene: this.netz.vor.ebene ?? 0 });
    return { ...s, draufsicht: false };
  }
  // Blickstrahl des Fadenkreuzes (Zielhilfe: Winkel zum Zombie); Draufsicht wie schussStrahl
  kameraStrahl(pos) {
    const cam = this.szene.kamera;
    let o = cam.getWorldPosition(new THREE.Vector3()).toArray(), d = cam.getWorldDirection(new THREE.Vector3()).toArray();
    const dz = this.draufsichtZiel(pos);
    if (dz) { o = [pos.x, pos.y + 1.3, pos.z]; d = new THREE.Vector3(dz.x - o[0], dz.y - o[1], dz.z - o[2]).normalize().toArray();
      const R = WAFFEN[this.art]?.rakete; if (R) d = richten(o, [dz.x, dz.y, dz.z], R.tempo);   // ohne Zielfernrohr hält das Spiel selbst höher
    }
    return dz ? { o, d, draufsicht: true } : this.hueftAblenken({ o, d, draufsicht: false });
  }
  // Touch: Zielhilfe (Wischen über Zombies langsamer, sanfter Zug zur Körpermitte) und automatisches Schießen. Wirkt nur im Touch-Modus; am PC bleibt alles aus.
  // Ergebnis in steuerung.hilfeBremse (Touch-Wischen multipliziert damit); gibt die ID des Zombies unter dem Fadenkreuz oder null zurück.
  touchHilfe(dt, pos, menueOffen) {
    const st = this.steuerung, auto = !!this.einst?.touchAutoFeuer, stufe = st.touchModus ? this.einst?.touchZielhilfe ?? 'schwach' : 'aus', art = this.art;   // 0.92.0 am PC: nur Autofeuer, kein Zug
    st.hilfeBremse = 1;
    if ((!st.touchModus && !auto) || !art || menueOffen || this.netz.ich.unten || (stufe === 'aus' && !auto)) return null;
    const { o, d, draufsicht } = this.kameraStrahl(pos);
    const meine = document.body.classList.contains('krieg') ? this.einst?.seite ?? 'bw' : null;   // 0.92.0 im Krieg nie auf die eigenen Soldaten
    const ziele = this.zombieZiele().filter(z => z.anim !== 4 && !(meine && GEGNER[ZOMBIE_TYPEN[z.typ]] && (GEGNER[ZOMBIE_TYPEN[z.typ]].seite ?? 'n') === meine)), spieler = this.netz.fremde().map(f => ({ id: 'p' + f.id, x: f.x, z: f.z, e: f.ebene }));
    // steiler Blick nur wegen des Hauses (nicht vom Spieler so gewischt): die Zielhilfe zieht weiter seitlich, die Neigung bleibt
    const nurInnen = draufsicht && st.pitch <= ZIEL_STEIL;
    const a = zielAnalyse({ o, d, auge: [pos.x, pos.y + SCHUSS_AUGEN, pos.z], reichweite: WAFFEN[art].reichweite, ziele, spieler, kollision: this.kollision, gelaende: this.gelaende, stufe: HILFE_STUFEN[stufe] ? stufe : 'schwach', zug: (!draufsicht || nurInnen) && stufe !== 'aus', zoom: st.blickFaktor, ebene: this.netz.vor.ebene ?? 0 });
    if (stufe !== 'aus') {
      st.hilfeBremse = a.bremse;
      const aktiv = st.feuer || (st.drehT && performance.now() - st.drehT < 300), k = 1 - Math.exp(-(HILFE_STUFEN[stufe]?.zug ?? 0) * dt);   // gezogen wird nur, solange der Finger zielt oder feuert
      if (a.zug && aktiv) st.zugZu(a.zug.yaw * k, nurInnen ? 0 : a.zug.pitch * k);
    }
    return a.ueber;
  }
  // Schussgeräusch laut Verwaltung (Ton-Id und Lautstärke je Waffe, Schalldämpfer der eigenen Pistole); ohne Datei zur Ton-Id: der erzeugte Ton der Waffe
  // feind (26.12.): 0 = eigene Seite, sonst Anteil der weiter tragenden Kurve (client/tonlogik.mjs feindDaempfung)
  schussTon(art, mp, vol, gedaempft, eigen = false, quelle = undefined, feind = 0) {
    const wd = WAFFEN[art], laut = vol * (wd.tonLaut ?? 1) * (gedaempft && wd.daempferTon !== undefined ? wd.daempferTon : 1) * (art === 'schrot' ? 1.1 : 1);
    // 18.12. Einzelschüsse: eigene Schüsse aus der Ego-Fassung (falls belegt), Nachhall nach dem letzten Schuss; ohne Dateien (Asset-Ordner fehlt) der alte Gewehrton
    const t = this.ton, einzel = t.hatDateien?.(wd.ton + 'Hall');
    if (einzel || !t.hatDateien || t.hatDateien(wd.ton) || !/^schuss(G95|Mg3|Mg5|Ak|Pkm|G22|G28)$/.test(wd.ton)) {
      const id = einzel && eigen && t.hatDateien(wd.ton + 'Ego') ? wd.ton + 'Ego' : wd.ton;
      t.spiele(id, mp, laut, wd.tonHoehe ?? 1, { schuss: true, eigen, quelle, feind, ersatzId: 'schussGewehr', ...(einzel ? { hallId: wd.ton + 'Hall', hallNach: wd.pause <= 0.35 ? wd.pause * 1.35 : 0 } : {}) });
    } else t.spiele('schussGewehr', mp, laut, 1, { schuss: true, eigen, quelle, feind });
  }
  // Hülse fällt (wie im 2D-Spiel): nur in Häusern, 0,3–0,5 s nach dem Schuss, am Schützen
  huelse(x, z, mp, eigen) {
    if (!this.drinnen?.(x, z)) return;
    const p = [mp.x, Math.max(0, mp.y - 1.1), mp.z];
    setTimeout(() => this.ton.spiele('huelse', p, 1, 1, { eigen }), 300 + Math.random() * 200);
  }
  // Draufsicht (steiler Blick, nicht zielen): Punkt, auf den die Figur schießt – erster Treffer des Kamerastrahls (Zombie, Wand, Boden); am Boden 1 m hoch (Brust eines Zombies)
  draufsichtZiel(pos) {
    if (!this.steuerung.draufsicht || !pos) return null;
    const cam = this.szene.kamera, o = cam.getWorldPosition(new THREE.Vector3()).toArray(), d = cam.getWorldDirection(new THREE.Vector3()).toArray();
    // im Haus steht die Kamera hinter Wänden, über die sie hinwegsieht: Treffer zählen erst ab dem Schützen
    const drin = !!this.drinnen?.(pos.x, pos.z), ebene = drin ? this.netz.vor.ebene ?? 0 : 0, auge = drin ? [pos.x, pos.y + SCHUSS_AUGEN, pos.z] : o;
    const r = schiesse({ o, d, auge, reichweite: 250, ziele: this.zombieZiele().filter(z => z.anim !== 4), kollision: this.kollision, gelaende: this.gelaende, ebene });
    if (!r?.punkt) return null;
    const p = { x: r.punkt[0], y: r.punkt[1], z: r.punkt[2] };
    const hausBoden = drin && r.art === 'wand' && p.y < this.gelaende.hoeheAn(p.x, p.z, ebene) + 0.15;   // Boden des Obergeschosses (zählt als Decke darunter)
    if (r.art === 'boden' || hausBoden) p.y = (hausBoden ? this.gelaende.hoeheAn(p.x, p.z, ebene) : p.y) + 1.0;
    return Math.hypot(p.x - pos.x, p.z - pos.z) < 0.8 ? null : p;
  }
  einschlag(r, d, fremd = false) {   // fremd (19.12. A1): Kugel eines anderen – schlägt sie neben einem ein, hält sie nieder
    if (r.art === 'wand' || r.art === 'baum' || r.art === 'boden') { const dd = d ?? [0, 0, 0], stoff0 = this.effekte.material?.(r.punkt, r.art), wand = r.art === 'wand' && stoff0 !== 'blech' ? this.sfx.einschuesse.wandTreffer(r.punkt, dd) : null, stoff = wand ? (['klinker', 'ziegel'].includes(wand.stoff) ? 'stein' : wand.stoff) : stoff0;   // 22.12. Stoff und Farbe der getroffenen Wand (client/einschuesse.mjs)
      this.effekte.einschlag(r.punkt, dd, r.art === 'boden', r.art, wand); this.sfx.loch(r.punkt, dd, r.art === 'boden', r.art, stoff, wand); this.ton?.kugelEinschlag(r.punkt, stoff ?? (r.art === 'baum' ? 'holz' : r.art === 'boden' ? 'erde' : 'putz'), 1, fremd); }
  }

  // Schuss eines Mitspielers: m = [id, waffenIndex, [x,y,z,art, ...] in cm, Schalldämpfer 0/1]
  fremderSchuss([id, wi, flach, dp]) {
    const art = WAFFEN_ID[wi]; if (!art || art === 'faust') return;
    // Lädt die Figur noch (Modell unterwegs), zählt die Lage aus dem Netz: Der Schuss ist trotzdem zu hören und zu sehen
    const fig = id === this.netz.id ? this.figur() : this.fremde.get(id), f = fig ? null : this.netz.fremde().find(q => q.id === id); if (!fig && !f) return;   // eigene Kennung: die Wache schießt (client/wacheklient.mjs)
    const ort = fig ? fig.gruppe.position : { x: f.x, y: this.gelaende.hoeheAn(f.x, f.z, f.ebene), z: f.z };
    const mp = fig?.muendungWelt(this.v)?.clone() ?? new THREE.Vector3(ort.x, ort.y + 1.4, ort.z);
    for (let i = 0; i < flach.length; i += 4) {
      const p = [flach[i] / 100, flach[i + 1] / 100, flach[i + 2] / 100], a = ART_NAME[flach[i + 3]], dir = new THREE.Vector3(p[0] - mp.x, p[1] - mp.y, p[2] - mp.z).normalize().toArray();
      if (art === 'armbrust') { this.bolzen(mp, p); continue; }
      this.sfx.kugelSpur('s' + id, mp, p); this.einschlag({ art: a, punkt: p }, dir, id !== this.netz.id); ScheibenBruch.aktiv?.schuss(mp.toArray(), p);
    }
    this.sfx.rauchK = art === 'pistole' ? 0.85 : 1;
    if (art !== 'armbrust') { this.sfx.muendungsblitz(mp, art === 'pistole' ? 0.35 : 0.55, art === 'pistole' ? 3 : 5, false, flach.length >= 3 ? new THREE.Vector3(flach[0] / 100 - mp.x, flach[1] / 100 - mp.y, flach[2] / 100 - mp.z).normalize() : null, flammenForm(art, dp === 1) ?? 'alt'); if (!WAFFEN[art].rakete) this.huelse(ort.x, ort.z, mp, false); }
    if (id !== this.netz.id && flach.length >= 3 && art !== 'armbrust' && !WAFFEN[art].rakete && this.ton.bereit) { const h = this.ton.hoererOrt(); this.ton.zack(vorbeiflug(mp, { x: flach[0] / 100, y: flach[1] / 100, z: flach[2] / 100 }, { x: h[0], y: h[1], z: h[2] })); }   // 14.12. Kugel eines Mitspielers nah vorbei: Geschossknall
    this.schussTon(art, mp, 1, dp === 1, false, id); fig?.feuern();
  }

  // Fliegender Bolzen (0.54.0): Schaft mit Spitze von der Waffe zum Einschlag
  bolzen(von, nach) {
    this.pfeilForm ??= [new THREE.CylinderGeometry(0.008, 0.008, 0.38, 5).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8a6a45 })];
    const m = new THREE.Mesh(...this.pfeilForm), a = new THREE.Vector3().copy(von), b = new THREE.Vector3(...nach), weg = a.distanceTo(b);
    m.position.copy(a); this.szene.scene.add(m); m.lookAt(b); this.pfeile.push({ m, a, b, t: 0, dauer: Math.max(0.03, weg / BOLZEN_TEMPO) });
  }
  pfeileSchritt(dt) {
    for (let i = this.pfeile.length - 1; i >= 0; i--) { const p = this.pfeile[i]; p.t += dt; if (p.t >= p.dauer) { p.m.removeFromParent(); this.pfeile.splice(i, 1); } else p.m.position.lerpVectors(p.a, p.b, p.t / p.dauer); }
  }

  // Jedes Bild: Zielkamera (Kamera näher, Sichtfeld je Waffe enger, Blick dreht entsprechend langsamer), Rückstoß abklingen, Feuer bei gehaltener Taste, Nachladebalken, Fadenkreuz
  aktualisieren(dt, pos, menueOffen) {
    const st = this.steuerung, cam = this.szene.kamera;
    this.zielF += ((this.zielt ? 1 : 0) - this.zielF) * Math.min(1, dt * 10); st.zielF = this.zielF;
    st.kick = (st.kick ?? 0) * Math.exp(-dt * 9);
    const fg = !!this.fernglas && !menueOffen && !st.imFahrzeug && !this.netz.ich.unten;   // 12.12. Fernglas (client/spiel.mjs fernglasSchalten): 7-fach, Waffe unten
    this.zfAnfang(); const soll = fg ? fovVergroessert(FERNGLAS_VERGR) : !this.zielt ? FOV_NORMAL : st.imFahrzeug ? st.fahrZielFov ?? ZIEL_FOV_FAHRZEUG : zielFov(this.art, this.zf);
    const zfKnopf = this.zielt && !st.imFahrzeug && !!ZF_ZOOM[this.art]; if (zfKnopf !== this._zfKnopf) { this._zfKnopf = zfKnopf; document.body.classList.toggle('zf', zfKnopf); this.zfKnopf(); }   // Touch-Knopf 🔭 nur beim Zielen mit Zielfernrohr
    this.zfHilfe(zfKnopf);   // 12.12. Gregor: „beim Visieren hinschreiben, wie man den Zoom verstellt“
    this.fov += (soll - this.fov) * Math.min(1, dt * 10);   // weich, auch beim Waffenwechsel im Zielen
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    st.blickFaktor = blickFaktor(cam.fov);
    this.feuerT -= dt; this.leerT -= dt; this.schussT -= dt; this.pfeileSchritt(dt);
    if (this.nachladeT > 0) { this.nachladeT -= dt; this.hud.nachladen(Math.min(1, 1 - this.nachladeT / this.nachladeGes)); if (this.nachladeT <= 0) { this.nachladeT = 0; this.hud.nachladen(null); } }
    if (!menueOffen && !this.netz.ich.unten && !fg) { if (WAFFEN[this.art]?.einzel) { if (einzelDruck(this.abzug ??= {}, st, performance.now(), this.feuerT > 0 && !this.nachladend)) this.schiessen(pos); } else if (st.feuer) { if (this.inv.a === 0) this.schlagen(); else this.schiessen(pos); } }
    if (!st.feuer && this.abzug) this.abzug.los = true;
    const ueber = this.touchHilfe(dt, pos, menueOffen);
    if (autoFeuerSoll({ schalter: this.einst?.touchAutoFeuer, touch: true, art: this.art, munition: this.magazin + (this.art ? this.inv.m[WAFFEN[this.art].munition] ?? 0 : 0), menueOffen, unten: this.netz.ich.unten, ueber })) this.schiessen(pos);
    const w = this.art ? WAFFEN[this.art] : null;
    // 3b Schwanken beim Zielen (client/schwanken.mjs) bewegt den Blick wirklich; Umschalt hält den Atem an. Nicht im Fahrzeug, in der Draufsicht, im Menü
    const sz = this.zielt && !menueOffen && !st.imFahrzeug && !st.draufsicht && !st.innenSteil && !st.touchModus;   // 13.12. Gregor: auf Touchgeräten kein Schwanken und kein Atemanhalten
    const sw = this.schwanken.schritt(dt, { zielt: sz, anim: this.netz.vor.anim, art: this.art, atem: !!(st.tasten?.ShiftLeft || st.tasten?.ShiftRight), auto: !!st.touchModus, geuebt: ((this.netz.ich.abz ?? 0) >> 2 & 7) >= 3, druck: this.druck ?? 0 });   // Tablet: Atem automatisch (client/schwanken.mjs)
    st.yaw += sw.dy; st.pitch += sw.dp; atemZeigen(sz ? this.schwanken.anzeige : null);
    this.hueft.schritt(dt, { an: !!this.art && !menueOffen && !st.imFahrzeug && !st.draufsicht && !st.innenSteil && !st.touchModus, art: this.art, anim: anschlagAnim(this.netz.vor), druck: this.druck ?? 0, zielF: this.zielF }); this.ego.hueft = this.hueft;   // 26.12. Touch bleibt ruhig (wie beim Zielen)
    const serie = this.art === this.serieArt && performance.now() / 1000 - (this.serieT ?? -1e9) < serieLuecke(this.art) ? this.serieN + 1 : 0;   // 19.12. A3: Fadenkreuz wächst bei Dauerfeuer mit
    const px = w ? Math.tan(streuungSpieler(this.art, anschlagAnim(this.netz.vor), this.zielt, serie)) * (innerHeight / 2) / Math.tan(cam.fov * Math.PI / 360) : 0;
    // 20.12. Gregor: „Das Fadenkreuz wegmachen“ – in der Ego-Ansicht mit Maus zielt man über das Visier (client/visierlinie.mjs); Touch und Außenansicht behalten es
    // 25.12. Gregor: „ein ganz dezentes Fadenkreuz, damit ich sehe, wo ich aus der Hüfte hinschieße“ – in der Ego-Ansicht mit Maus nur ohne Zielen: blasser Punkt und feine Striche ('fein', client/stil.css)
    this.hud.fadenkreuz(!!w && !this.netz.ich.unten && !menueOffen, px, !!st.touchModus || !this.egoSichtbar || (!this.zielt && this.zielF < 0.4 && 'fein'), this.hueft);
    const zo = this.art === 'mg5';   // 22.12. MG5 durch die Zieloptik ZO 4x30i
    const zfg = ZF_GEWEHRE.includes(this.art), angelegt = (!zfg && !zo) || this.zielF > 0.9;   // 20.12. Gregor (Weg A): G22 erst ans Auge führen (Ego-Modell bleibt sichtbar), dann ins Zielfernrohr blenden
    const visier = this.zielt && angelegt && !menueOffen && !st.imFahrzeug && !this.netz.ich.unten && VISIER_ARTEN.includes(this.art);
    visierZeigen(fg ? 'fernglas' : visier ? this.art : null, cam.fov);
    const fernrohr = fg || visier || (zfg && this.zielt && angelegt && !menueOffen); this.fernrohr = fernrohr;
    document.body.classList.toggle('fernglas', fg);   // 13.12. fg immer true/false: toggle(k, undefined) schaltet um – vor dem ersten Fernglas flackerte so der Zielfernrohr-Rand jedes zweite Bild
    document.body.classList.toggle('zielfernrohr', fernrohr); document.body.classList.toggle('visier', visier); document.body.classList.toggle('zf-scharf', fernrohr && !fg && (zo || zfg));
    if (visier || fg) this.hud.fadenkreuz(false, 0);
  }
}

// 3b Atem-Anzeige unter dem Fadenkreuz: Balken = Luft; beim Anhalten hell, ohne Luft rot (Zittern), beim Durchatmen grau
let atemEl = null, atemStand = '';
function atemZeigen(a) {
  const neu = a ? `${a.atmet ? 'a' : a.zittert ? 'z' : 'h'}${Math.round(a.luft * 40)}` : '';
  if (neu === atemStand) return; atemStand = neu;
  if (!atemEl) { atemEl = document.createElement('div'); atemEl.id = 'atem'; atemEl.innerHTML = '<i></i>'; document.body.appendChild(atemEl); }
  atemEl.style.display = a ? '' : 'none'; if (!a) return;
  atemEl.className = a.atmet ? 'atmet' : a.zittert ? 'zittert' : 'haelt';
  atemEl.firstChild.style.width = `${Math.round(a.luft * 100)}%`;
}
