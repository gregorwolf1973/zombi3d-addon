// 0.99.23 Funkfilter (Gregor: „zu viele Funksprüche“): Einstellung im Esc-Menü alles / wichtig (Vorgabe) / aus. Gefiltert werden nur Sprüche „📻 Funk…“;
// Antworten auf eigene Anforderungen (📻 Artillerie: …) und die Evakuierung kommen immer. Bei „wichtig“: was die ganze Lage betrifft immer, alles andere nur,
// wenn der Server einen Ort mitschickt und der höchstens FUNK_UMKREIS m entfernt ist.
export const FUNK_UMKREIS = 400;
export const FUNK_MODI = Object.freeze({ alles: 'alle Funksprüche', wichtig: 'nur wichtige und nahe', aus: 'aus' });
const WICHTIG = [/Großangriff/, /Gegenstoß/, /Sturm!/, /Feindpanzer/, /Panzerkolonne/, /Feinddrohne über euch/, /Einschlag in/, /Artillerie schießt/, /verloren/, /überrannt/, /stößt vor/];
export const funkWichtig = text => WICHTIG.some(r => r.test(text));
// abstand: m zum Ort des Geschehens oder null (ohne Ort)
export function funkZeigen(text, modus = 'wichtig', abstand = null) {
  if (typeof text !== 'string' || !text.startsWith('📻 Funk')) return true;
  if (modus === 'alles') return true;
  if (modus === 'aus') return false;
  return funkWichtig(text) || (abstand != null && abstand <= FUNK_UMKREIS);
}

// Funk entzerren (Gregor 8.12.: „Funksprüche kommen viele auf einmal“). Server (server/funksenden.mjs): nur was den Spieler betrifft geht an ihn – Geschehen ≤ FUNK_NAH m
// entfernt, oder art 'auftrag' (aktiver Auftrag, Lage der Linie), 'eigen' (eigener Trupp, eigene Fahrzeuge), 'antwort' (Antwort auf einen Befehl). Client: Warteschlange
// (gemeinsam/funkschlange.mjs); Vorrang haben Auftrag neu/erfüllt/gescheitert, Sieg/Niederlage und direkte Antworten (Artillerie, Hilfe gerufen).
export const FUNK_NAH = 300;
export const funkBetrifft = (abstand, art = null) => art === 'auftrag' || art === 'eigen' || art === 'antwort' || (Number.isFinite(abstand) && abstand <= FUNK_NAH);
const VORRANG = [/Neuer Auftrag/, /Auftrag erfüllt/, /Auftrag gescheitert/, /Halbzeit/, /Niederlage/, /Sieg/, /^📻 Artillerie:/, /hat Hilfe gerufen/, /Funkgerät/];
export const funkVorrang = text => typeof text === 'string' && VORRANG.some(r => r.test(text));
