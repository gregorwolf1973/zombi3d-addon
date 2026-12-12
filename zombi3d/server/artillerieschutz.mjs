// 0.99.145 Gregor: „Bei einem Artillerieangriff sollen die eigenen Soldaten es auch checken und in Deckung gehen oder ausweichen (zurückziehen).“
// Gilt für Soldaten und Bots der Bundeswehr im Freien: Wer im Zielgebiet eines feindlichen Schlags steht, rennt hinaus (lieber Richtung eigene Seite), legt sich dort
// hin und kehrt NACHLAUF s nach dem letzten Einschlag zurück. Wer in einem Haus ist, bleibt drin.
import { jenseits } from '../gemeinsam/front.mjs';

export const SCHUTZ = Object.freeze({ nachlauf: 10, rand: 7, mindest: 40, einzel: 30 });   // s, m über den Radius hinaus, m Mindestradius eines Schlags, m um einen Einzeltreffer

const uhr = raum => raum.zombies?.zeit ?? 0;
// Feuerauftrag (server/aufklaerung.mjs) bzw. Einzeltreffer (server/einschlag.mjs, a = null); seite = wer schießt
export function artillerieAlarm(raum, a, x = a.x, z = a.z, seite = a.seite) {
  (raum.artAlarm ??= []).push(a ? { a, seite, bis: uhr(raum) + SCHUTZ.nachlauf } : { x, z, r: SCHUTZ.einzel, seite, bis: uhr(raum) + SCHUTZ.nachlauf });
}
// der Alarm der Gegenseite, in dessen Gebiet o steht (mit rand), sonst null
export function alarmBei(raum, seite, o, rand = 0) {
  const L = raum.artAlarm; if (!L?.length) return null;
  const t = uhr(raum);
  for (let i = L.length - 1; i >= 0; i--) {
    const e = L[i];
    if (e.a) { if (raum.aufklaerung?.feuer.includes(e.a)) e.bis = t + SCHUTZ.nachlauf; Object.assign(e, { x: e.a.x, z: e.a.z, r: e.a.fest ? 50 : Math.max(SCHUTZ.mindest, (e.a.streu ?? 20) + 22) }); }
    if (t >= e.bis || e.bis - t > SCHUTZ.nachlauf + 1) { L.splice(i, 1); continue; }   // abgelaufen (oder neues Spiel: Uhr zurück)
  }
  return L.find(e => e.seite !== seite && Math.hypot(o.x - e.x, o.z - e.z) < e.r + rand) ?? null;
}
// Zuflucht außerhalb des Gebiets: vom Mittelpunkt weg, reihum schräg; zuerst nur diesseits der Linie
export function zuflucht(raum, e, o) {
  const k = raum.welt.kollision, f = raum.gegner?.front, d = e.r + SCHUTZ.rand, weg = Math.atan2(o.x - e.x, o.z - e.z);
  for (const diesseits of [true, false]) for (const dw of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
    const p = { x: e.x + Math.sin(weg + dw) * d, z: e.z + Math.cos(weg + dw) * d };
    if (diesseits && f && jenseits(f, p) > -5) continue;
    if (k.blockiert(p.x, p.z, 0.5, 0) || (k.grenze && !k.grenze.innen(p.x, p.z)) || (raum.welt.innen?.hausAn(p.x, p.z) ?? -1) >= 0) continue;
    return p;
  }
  return null;
}
// Was tun? { ziel, da } = dorthin rennen bzw. dort liegen; null = kein Alarm. merk: Ablage je Figur
export function schutz(raum, seite, o, merk) {
  if ((o.ebene ?? 0) !== 0 || (raum.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) { merk.art = null; return null; }
  const e = alarmBei(raum, seite, o, merk.art ? SCHUTZ.rand + 4 : 0);
  if (!e) { merk.art = null; return null; }
  if (!merk.art || merk.art.e !== e || Math.hypot(merk.art.p.x - e.x, merk.art.p.z - e.z) < e.r) { const p = zuflucht(raum, e, o); if (!p) return null; merk.art = { e, p }; }
  const p = merk.art.p;
  return { ziel: p, mitte: e, da: Math.hypot(p.x - o.x, p.z - o.z) < 1.5 };
}
