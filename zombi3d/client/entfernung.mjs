// 12.12. Gregor: „Zeige Entfernung zum Ziel bei Panzer und Scharfschützengewehr. Vom Schützen bis zum Ziel (Koordinatenkreuz). Zeige Windgeschwindigkeit und
// Richtung beim Scharfschützengewehr an.“ – Laser-Entfernungsmesser: Strahl durch die Bildmitte (gemeinsam/schuss.mjs schiesse: Gelände, Wände, Fahrzeuge,
// Bäume, Soldaten/Zombies), gemessen vom Schützen (Augenpunkt bzw. Turm) bis zum ersten Treffer, ganze Meter. Zeigt sich unter dem Fadenkreuz:
// im Zielfernrohr des Scharfschützengewehrs (dort auch der Wind: Pfeil, wohin er weht, Stärke und Querwind) und beim Richtschützen im Panzer.
import { schiesse } from '../gemeinsam/schuss.mjs';

export const MESS_WEIT = 1500, MESS_TAKT = 0.15;   // m Reichweite des Messers; s zwischen zwei Messungen

// Ergebnis in m (gerundet) oder null, wenn bis MESS_WEIT nichts getroffen wird. o/d: Strahl der Kamera, von: Ort des Schützen [x, y, z]
// ab: so viele m des Strahls überspringen (Panzer: die Kamera hängt hinter dem eigenen Fahrzeug, wie client/fahrklient.mjs zielPunkt)
export function entfernungMessen({ o, d, von, kollision, gelaende, ziele = [], ebene = 0, weit = MESS_WEIT, ab = 0 }) {
  if (ab) o = [o[0] + d[0] * ab, o[1] + d[1] * ab, o[2] + d[2] * ab];
  const r = schiesse({ o, d, auge: o, reichweite: weit, ziele, kollision, gelaende, ebene });
  if (!r || r.art === 'nichts') return null;
  return Math.round(Math.hypot(r.punkt[0] - von[0], r.punkt[1] - von[1], r.punkt[2] - von[2]));
}

// Wind relativ zur Blickrichtung (yaw wie client/steuerung.mjs: Blick nach −sin(yaw), −cos(yaw)); w = [x, z] m/s, wohin er weht.
// → { v (m/s), quer (m/s, + = weht nach rechts), laengs (+ = vom Schützen weg), winkel (rad, 0 = vom Schützen weg, + = nach rechts) }
export function windRelativ(w, yaw) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;   // vorwärts und rechts (Blick nach unten auf die Karte: rechts = vorwärts um −90° gedreht)
  const laengs = w[0] * fx + w[1] * fz, quer = w[0] * rx + w[1] * rz;
  return { v: Math.hypot(w[0], w[1]), quer, laengs, winkel: Math.atan2(quer, laengs) };
}

const zahl = (x, n = 1) => x.toFixed(n).replace('.', ',');
export function windText(r) {
  if (r.v < 0.2) return 'Wind still';
  const q = Math.abs(r.quer) < 0.2 ? 'kaum Querwind' : `quer ${zahl(Math.abs(r.quer))} m/s nach ${r.quer > 0 ? 'rechts' : 'links'}`;
  return `Wind ${zahl(r.v)} m/s · ${q}`;
}

let el = null, stand = '';
function anzeigeEl() {
  if (el) return el;
  el = document.createElement('div'); el.id = 'entfernung';
  el.innerHTML = '<b></b><span class="wind"><svg viewBox="-10 -10 20 20"><circle r="9"/><path d="M0 7 L0 -6 M-3.5 -2.5 L0 -6.5 L3.5 -2.5"/></svg><i></i></span>';
  document.body.appendChild(el); return el;
}
// a: null (aus) oder { m (Meter oder null), art ('scharf' | 'panzer'), wind (windRelativ oder null) }
export function entfernungZeigen(a) {
  const neu = a ? `${a.art}|${a.m ?? '-'}|${a.wind ? Math.round(a.wind.v * 10) + ',' + Math.round(a.wind.winkel * 20) + ',' + Math.round(a.wind.quer * 10) : ''}` : '';
  if (neu === stand) return; stand = neu;
  const e = anzeigeEl(); e.style.display = a ? '' : 'none'; if (!a) return;
  e.className = a.art;
  e.querySelector('b').textContent = a.m == null ? '– – – m' : `${a.m} m`;
  const w = e.querySelector('.wind'); w.style.display = a.wind ? '' : 'none';
  if (a.wind) { w.querySelector('svg path').setAttribute('transform', `rotate(${(a.wind.winkel * 180 / Math.PI).toFixed(0)})`); w.querySelector('svg path').style.opacity = a.wind.v < 0.2 ? 0 : 1; w.querySelector('i').textContent = windText(a.wind); }
}

// Jedes Bild aus der Spielschleife (client/spiel.mjs); misst höchstens alle MESS_TAKT s
export class EntfernungsMesser {
  constructor() { this.t = 0; this.m = null; }
  schritt(dt, lage, messen) {
    if (!lage) { this.t = 0; entfernungZeigen(null); return; }
    if ((this.t -= dt) <= 0) { this.t = MESS_TAKT; this.m = messen(); }
    entfernungZeigen({ ...lage, m: this.m });
  }
}
