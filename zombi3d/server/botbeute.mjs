// 0.96.0 Gregor: Kriegs-Bots nehmen Gefundenes vom Boden (Bodendinge, Leichen-Drops) mit, ziehen Weste und Helm an, nehmen die bessere Waffe (autowaffen RANG),
// laden passende Munition nach und setzen Handgranaten (gegen Gruppen/Gedeckte) und Panzerfaust/RPG (gegen Panzer) ein.
// Aus Gelegenheit: höchstens BEUTE.umweg m Umweg, nur wenn kein Feind in der Nähe ist; Befehle (b.befehl) gehen vor. Kisten durchsucht der Planer (botplan.mjs, willNehmen).
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN, SCHUSS_AUGEN } from '../gemeinsam/waffen.mjs';
import { GRANATEN_ARTEN, GRANATE, SCHRITT, WURF_TREFF, wurfFaktor, abwurf, flug } from '../gemeinsam/granaten.mjs';
import { benutzen, ausruesten } from './ausruestung.mjs';
import { waffeWechseln, schussErlaubt } from './waffen.mjs';
import { schiessen } from './schiessen.mjs';
import { PANZERKLASSE } from '../gemeinsam/fahrzeuge.mjs';

export const BEUTE = { umweg: 15, feindNah: 22, zeit: 14, sperre: 40, handgranaten: 3, wurfPause: 7, wurfMin: 13, wurfMax: 26, panzerMin: 22, panzerMax: 150 };
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const kriegBot = (raum, b) => raum.einst.spielart === 'gefecht' && (!b.afk || b.modus) && !b.befehl;
export const werferArt = id => !!WAFFEN[id]?.rakete && !WAFFEN[id].nurSpieler;   // 21.12. GL40: nur Spieler
const hatWerfer = l => l.w.plaetze.some(p => p && werferArt(p.art)) || l.inv.plaetze.some(p => werferArt(p.id));

// Wie viele Stück will der Bot vom Boden? (0 = nichts). Ergänzt willNehmen (botkampf.mjs) um Westen, Helm, Granaten und Kriegswaffen.
export function beuteWunsch(raum, l, id, willNehmen) {
  const g = GEGENSTAENDE[id]; if (!g || WAFFEN[id]?.nurSpieler || id === 'mun_gl40' || id === 'mun_vog25') return 0;
  if (g.typ === 'weste') return !l.w.weste || l.w.weste.halt <= 0 || (id === 'schutzweste' && l.w.weste.id !== 'schutzweste') ? (l.inv.zaehle(id) ? 0 : 1) : 0;
  if (g.typ === 'helm') return !l.w.helm || l.w.helm.halt <= 0 ? (l.inv.zaehle(id) ? 0 : 1) : 0;
  if (id === 'granate') return Math.max(0, BEUTE.handgranaten - l.inv.zaehle(id));
  if (g.typ === 'waffe' && werferArt(id)) return hatWerfer(l) ? 0 : 1;
  return willNehmen(raum, l, id, 'boden');
}

// Platz im Inventar für id?
const platzFuer = (l, id) => l.inv.plaetze.length < l.inv.max || l.inv.plaetze.some(p => p.id === id && p.n < (GEGENSTAENDE[id]?.stapel ?? 1));

// Ein Denk-Takt: zur nächsten brauchbaren Beute am Boden gehen bzw. sie aufnehmen. true = entschieden (b.tun gesetzt)
export function beuteSchritt(raum, sid, l, b, zs, willNehmen) {
  if (!kriegBot(raum, b) || l.unten || l.aktion || l.fz != null || (zs[0]?.d ?? 99) < BEUTE.feindNah * (b.munSuche ? 0.5 : 1)) { b.beute = null; return false; }
  const jetzt = raum.bots.zeit, eb = l.ebene ?? 0, boden = raum.boden; if (!boden?.liste.size) { b.beute = null; return false; }
  const sperre = b.beuteSperre ??= new Map();
  let w = b.beute && boden.liste.get(b.beute.id);
  if (w && (jetzt - b.beute.seit > BEUTE.zeit || b.erg?.key === 'beute' && b.erg.r === 'fest')) { sperre.set(w.id, jetzt + BEUTE.sperre); w = null; }
  if (!w || (sperre.get(w.id) ?? 0) > jetzt) {
    const umweg = BEUTE.umweg * (b.munSuche ? 4 : 1);   // 20.12. ohne Munition sucht er weiter (server/botmunition.mjs)
    b.beute = null; w = null; let bd = umweg;
    for (const e of boden.liste.values()) {
      if (e.keinAuto || (e.e ?? 0) !== eb || (sperre.get(e.id) ?? 0) > jetzt) continue;
      const d = abstand(e, l); if (d >= bd || !platzFuer(l, e.item.id) || beuteWunsch(raum, l, e.item.id, willNehmen) <= 0) continue;
      bd = d; w = e;
    }
    if (!w) return false;
    const weg = raum.bots.weg;   // erreichbar? (geradeaus frei oder Pfad ans Ziel)
    if (!weg.frei(l.x, l.z, w.x, w.z)) { const p = weg.pfad(l.x, l.z, w.x, w.z, 1); if (!p || p.rest > 1.5 || p.punkte.length * 1.3 > umweg + 8) { sperre.set(w.id, jetzt + BEUTE.sperre); return false; } }
    b.beute = { id: w.id, seit: jetzt };
  }
  if (abstand(w, l) <= 1.2) {   // aufnehmen (Bots ohne Aufheben-Wartezeit, wie autoNehmen)
    const k = l.inv.hinzu(w.item.id, w.item.n, w.item.mag); b.beute = null;
    if (k < 1) { sperre.set(w.id, jetzt + BEUTE.sperre); return false; }
    if (k >= w.item.n) boden.entferne(w.id); else { w.item.n -= k; boden.senden('bd-', w.id); boden.senden('bd', boden.zeile(w)); }
    l.w.aenderung = true; b.versorgtBis = 0;   // gleich ausrüsten/anziehen
    return false;
  }
  b.tun = { key: 'beute', ziel: { x: w.x, z: w.z, ebene: eb }, halt: 0.8, rennen: abstand(w, l) > 6 };
  return true;
}

// Weste und Helm aus dem Inventar anziehen, wenn die getragenen fehlen/kaputt sind (aus versorgen); true = etwas getan
export function schutzAnlegen(l) {
  const inv = l.inv.plaetze;
  for (let i = 0; i < inv.length; i++) {
    const id = inv[i].id, g = GEGENSTAENDE[id];
    if (g?.typ === 'weste' && (!l.w.weste || l.w.weste.halt <= 0 || (id === 'schutzweste' && l.w.weste.id !== 'schutzweste' && inv[i].mag !== 0))) { benutzen(l, i); return true; }
    if (g?.typ === 'helm' && (!l.w.helm || l.w.helm.halt <= 0) && inv[i].mag !== 0) { benutzen(l, i); return true; }
  }
  return false;
}

// Wurfwinkel für eine Handgranate von l nach ort (wie GranatSystem.feindWurf); null = kein guter Wurf
function wurfRichtung(raum, l, ort) {
  const welt = raum.welt, eb = l.ebene ?? 0, w = Math.atan2(ort.x - l.x, ort.z - l.z), boden = welt.gelaende.hoeheAn(l.x, l.z, eb);
  let best = null, bd = WURF_TREFF, land = null;
  for (let n = -0.1; n <= 0.8; n += 0.1) {
    const d = [Math.sin(w) * Math.cos(n), Math.sin(n), Math.cos(w) * Math.cos(n)], g = abwurf('granate', l.x, l.z, boden, d.map(c => c * wurfFaktor(l)), eb);
    for (let t = 0; t < GRANATE.zuender; t += SCHRITT) flug(g, SCHRITT, welt.kollision, welt.gelaende);
    const ab = Math.hypot(g.x - ort.x, g.z - ort.z); if (ab < bd && Math.hypot(g.x - l.x, g.z - l.z) > GRANATE.radius + 3) { bd = ab; best = d; land = { x: g.x, z: g.z }; }
  }
  return best && !raum.granaten.freundeAm(l.seite ?? 'bw', land, eb, l) ? best : null;   // 11.12. nie dorthin, wo Eigene stehen (Landepunkt, nicht Ziel)
}

// Handgranate gegen Gruppen (≥ 2 Feinde dicht beisammen) oder Gedeckte (Schussbahn gesperrt), nie nahe eigener Leute; true = geworfen
export function granateWerfen(raum, sid, l, b, zs) {
  const jetzt = raum.bots.zeit; if (!kriegBot(raum, b) || b.ruhig || jetzt < (b.wurfAb ?? 0) || !(l.inv.zaehle('granate') > 0) || l.unten || l.aktion) return false;
  const feinde = zs.filter(e => (e.z.soldat || e.z.spieler) && e.sicht && e.d >= BEUTE.wurfMin && e.d <= BEUTE.wurfMax);
  for (const e of feinde) {
    const nah = feinde.filter(q => abstand(q.z, e.z) < 7).length;
    if (nah < 2 && !((b.gesperrtN ?? 0) >= 2 || e.liegt)) continue;
    const ort = { x: e.z.x, z: e.z.z };
    if ([...raum.lauf].some(([s, q]) => s !== sid && (q.seite ?? 'bw') === (l.seite ?? 'bw') && abstand(q, ort) < GRANATE.radius + 3)) continue;   // Mitspieler im Wirkungskreis
    const d = wurfRichtung(raum, l, ort); if (!d) continue;
    b.wurfAb = jetzt + BEUTE.wurfPause;
    return !!raum.granaten.werfen(sid, [GRANATEN_ARTEN.indexOf('granate'), ...d]);
  }
  return false;
}

// Panzerfaust/RPG gegen einen gepanzerten Feind in Sicht (keine Soldaten dicht dran); legt den Werfer an, zielt und schießt. true = beschäftigt
export function panzerSchuss(raum, sid, l, b, zs) {
  const jetzt = raum.bots.zeit; if (!kriegBot(raum, b) || b.ruhig || l.unten || l.aktion || (l.ebene ?? 0) !== 0 || (zs[0]?.d ?? 99) < 12 || !raum.kriegswaffen?.an) return false;
  const platz = l.w.plaetze[0];
  const imInv = l.inv.plaetze.findIndex(p => werferArt(p.id) && (p.mag ?? 0) + (l.w.munition.rakete ?? 0) > 0);
  const imPlatz = platz && werferArt(platz.art) && platz.mag + (l.w.munition.rakete ?? 0) > 0;
  if (!imPlatz && imInv < 0) return false;
  let ziel = null, zd = BEUTE.panzerMax;
  for (const e of raum.kriegswaffen.fahrzeuge()) {
    if (e.f.zerstoert || e.f.platt) continue;
    const seite = e.g ? (e.g.kolonne?.K?.seite ?? (e.g.insassen?.length ? raum.lauf.get(e.g.insassen[0])?.seite ?? null : null)) : e.f.seite;   // 0.99.25 auch Kolonnen und bemannte Feindfahrzeuge (vorher nur Postenpanzer)
    if (e.g && !seite) continue;   // leere Fahrzeuge nicht
    if (seite && seite === (l.seite ?? 'bw')) continue;
    const d = Math.hypot(e.f.x - l.x, e.f.z - l.z) * (PANZERKLASSE[e.f.art] ? 1 : 1.5); if (d < BEUTE.panzerMin || d > zd || !raum.welt.kollision.sichtfrei(l.x, l.z, e.f.x, e.f.z, 0)) continue;   // Gepanzerte zuerst, LKW nur, wenn nichts anderes da ist
    zd = d; ziel = e.f;
  }
  if (!ziel) return false;
  if (!imPlatz) { if (!ausruesten(l, imInv).ok) return false; }
  b.panzerBis = jetzt + 4;
  if (l.w.aktiv !== 1) waffeWechseln(l, 1);
  b.liegt = false; b.tun = null; b.feuer = null;
  const w = Math.atan2(ziel.x - l.x, ziel.z - l.z); b.ein.b = w;
  if (schussErlaubt(l, 0) !== 'ok') return true;
  const eb = 0, auge = [l.x, raum.welt.gelaende.hoeheAn(l.x, l.z, eb) + SCHUSS_AUGEN, l.z], hoch = (ziel.h ?? 2.5) * 0.5 + raum.welt.gelaende.hoeheAn(ziel.x, ziel.z, 0);
  const v = [ziel.x - auge[0], hoch - auge[1], ziel.z - auge[2]], n = Math.hypot(...v) || 1;
  schiessen(raum, sid, [...auge, v[0] / n, v[1] / n, v[2] / n, 1, 0]);
  return true;
}
