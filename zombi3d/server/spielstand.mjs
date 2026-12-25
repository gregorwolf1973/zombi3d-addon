// 15.12. Konten: Spielstände angemeldeter Spieler stehen zusätzlich in spielstaende.json (spielstandDatei) und überstehen Neustart und Update; „neues Spiel“ und der
// Wechsel der Spielart leeren sie. Gäste bleiben nur im Arbeitsspeicher.
// Spielstand je Name im Arbeitsspeicher (überlebt Verbindungsabbruch und Wiederbeitritt desselben Namens, bis der Server neu startet; wie im 2D-Vorbild).
// Gespeichert: Inventar (inkl. Munition), Waffenplätze mit Magazin, Nahkampfwaffe, Schalldämpfer, Durst und Hunger. Nicht gespeichert: Ort, Leben (Neustart am Safehouse).
// Wer liegend geht, startet vorher neu (SpielRaum.figurEntfernen): die Ausrüstung bleibt als Bündel liegen, gesichert wird nur das Messer.
import { jsonLesen, jsonSchreiben } from './jsonspeicher.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';

const stand = new Map();   // kleingeschriebener Name → Stand
const schluessel = n => String(n).toLowerCase();
const MINDEST = 20;
let ablage = null, zuletzt = '';   // { datei, darf(name), art() } – ohne Datei nur im Arbeitsspeicher
export function spielstandDatei(datei, darf = () => false, art = () => '') {
  ablage = datei ? { datei, darf, art } : null; zuletzt = ''; if (!datei) return;
  stand.clear(); const d = jsonLesen(datei); if (!d || d.art !== art()) return;   // andere Spielart: andere Ausrüstung
  for (const [k, s] of Object.entries(d.liste ?? {})) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.plaetze) || !s.inv || typeof s.inv !== 'object') continue;
    s.plaetze = s.plaetze.map(p => (p && WAFFEN[p.art] ? p : null)); stand.set(k, s);   // Waffen, die es nach einem Update nicht mehr gibt, fallen weg
  }
}
export function spielstandSpeichern() {
  if (!ablage) return;
  const d = { art: ablage.art(), liste: Object.fromEntries([...stand].filter(([k]) => ablage.darf(k))) }, text = JSON.stringify(d);
  if (text !== zuletzt && jsonSchreiben(ablage.datei, d)) zuletzt = text;
}
// Zwischenstand aller angemeldeten Spieler eines Raums (alle 20 s, server/raum.mjs takten); Liegende nicht: ihre Ausrüstung ist noch nicht entschieden
export function spielstandZwischen(raum) {
  if (!ablage || raum.stand || raum.wechsel) return;
  for (const [sid, l] of raum.lauf) { const name = raum.state.spieler.get(sid)?.name; if (!l.bot && !l.unten && name && ablage.darf(name)) merken(name, l); }
  spielstandSpeichern();
}
export function spielstandVergessen(name) { stand.delete(schluessel(name)); spielstandSpeichern(); }   // Konto gelöscht

export function spielstandSichern(name, l) { merken(name, l); if (ablage?.darf(name)) spielstandSpeichern(); }
function merken(name, l) {
  stand.set(schluessel(name), { inv: l.inv.speichern(), plaetze: l.w.plaetze.map(p => p && { ...p }), nahkampf: l.w.nahkampf, daempfer: l.w.daempfer, weste: l.w.weste && { ...l.w.weste }, helm: l.w.helm && { ...l.w.helm }, aktiv: l.w.aktiv, durst: l.durst, hunger: l.hunger });
}
export const spielstandDa = name => stand.has(schluessel(name));   // war dieser Name in diesem Spiel schon dabei? (Ausrüstungswahl: server/startausruestung.mjs)
export function spielstandLaden(name, l) {
  const s = stand.get(schluessel(name)); if (!s) return false;
  l.inv.laden(s.inv); l.w.plaetze = s.plaetze.map(p => p && { ...p, mag: Math.min(p.mag ?? 0, WAFFEN[p.art].magazin) }); l.w.nahkampf = s.nahkampf; l.w.daempfer = s.daempfer; l.w.weste = s.weste ? { ...s.weste } : null; l.w.helm = s.helm ? { ...s.helm } : null; l.w.aktiv = s.aktiv; l.w.aenderung = true;
  l.durst = Math.max(MINDEST, s.durst ?? 100); l.hunger = Math.max(MINDEST, s.hunger ?? 100);   // Wiederkommen: nie fast verdurstet (wie 2D)
  return true;
}
// Ausrüstungsbündel (server/buendel.mjs) einer Welt, die gerade schließt (niemand mehr da): die nächste übernimmt sie, damit mit dem Spielstand nichts verloren geht
const buendel = [];
export const buendelMerken = liste => { buendel.push(...liste); };
export const buendelHolen = () => buendel.splice(0);
// Zufallsfunde (server/zufallsfunde.mjs): schon untersuchte Fahrzeuge und Verstecke, vergebene Schalldämpfer – je Spiel, auch wenn dazwischen alle gehen
export const zufallStand = { fahrzeuge: new Set(), verstecke: new Set(), daempfer: 0 };
export const ortsstandLoeschen = () => { buendel.length = 0; zufallStand.fahrzeuge.clear(); zufallStand.verstecke.clear(); zufallStand.daempfer = 0; };   // 24.12. Feldzug: anderes Gebiet – was an Orten hängt, gilt dort nicht; die Ausrüstung bleibt
export const spielstandLoeschen = () => { stand.clear(); ortsstandLoeschen(); spielstandSpeichern(); };   // neues Spiel (und Tests)
