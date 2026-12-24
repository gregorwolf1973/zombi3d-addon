// Rufe (0.51.9): 'sag' [Satz-Nr., Stimme-Nr., x cm, z cm] an alle Spieler in Hörweite (gemeinsam/stimmen.mjs). Der Client spielt den Satz und zeigt ihn über dem Kopf.
import { SAETZE, STIMMEN, STIMME_WEITE, satzWaehlen, eigeneRufe } from '../gemeinsam/stimmen.mjs';
// geschlecht ('m' | 'w'): nur für Wachen mit eigenen Aufnahmen – möglichst die passende Stimme
// wo (23.12.): { ebene, tief } – Geschoss und tiefe Sprechblase für jemanden, der am Boden kauert; erster: diesen Satz (Id) statt eines zufälligen
export function sagen(raum, art, stimme, x, z, rnd = Math.random, geschlecht = 'm', wo = null) {
  let satz, nr;
  const eigen = art === 'soldat' ? eigeneRufe(raum.eigeneToene?.() ?? raum.constructor.toeneDateien?.()) : [];
  if (eigen.length) { const passt = eigen.filter(e => STIMMEN[e[1]] === 'eigen_' + geschlecht), l = passt.length ? passt : eigen; [satz, nr] = l[Math.floor(rnd() * l.length)] ?? l[0]; }
  else { satz = wo?.erster ? SAETZE.findIndex(s => s.id === wo.erster) : satzWaehlen(art, rnd); nr = Math.max(0, STIMMEN.indexOf(stimme)); }
  const weite = STIMME_WEITE[art] ?? 60, m = [satz, nr, Math.round(x * 100), Math.round(z * 100), ...(wo ? [wo.ebene ?? 0, wo.tief ? 1 : 0] : [])];
  let n = 0;
  for (const c of raum.clients ?? []) { const l = raum.lauf.get(c.sessionId); if (l && Math.hypot(l.x - x, l.z - z) <= weite) { c.send('sag', m); n++; } }
  raum.gesagt?.push(m);   // Tests
  return SAETZE[satz];
}
