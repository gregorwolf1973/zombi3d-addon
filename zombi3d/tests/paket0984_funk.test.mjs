// 0.98.4 weitere gesprochene Funksprüche: jede Meldung des Servers trifft ihr Muster, jede Aufnahme existiert
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { funkVon, FUNKSPRUECHE, FUNK_DATEIEN } from '../gemeinsam/funk.mjs';

const F = t => `📻 Funk: „${t}“`, A = t => `📻 Funk: ${t}`;
const FAELLE = [
  ['drohne_abgeschossen', F('Feinddrohne abgeschossen. Ende.')],
  ['skyranger_drohne', F('Skyranger: Feinddrohne abgeschossen. Ende.')],
  ['drohne_vernichtet', F('Feinddrohne vernichtet. Ende.')],
  ['deckung', F('Volle Deckung! Granateinschlag!')],
  ['artillerie_anforderung', F('Artillerie schießt auf Anforderung von Anna.')],
  ['artillerie_ziel', F('Panzerhaubitze 2000: Feuer auf markiertes Ziel, 1200 Meter. Einschlag in 31 Sekunden.')],
  ['artillerie_ziel', F('Mörser: Feuer auf Ziel, 800 Meter. Einschlag in 12 Sekunden.')],
  ['vorruecken_bw', F('Feindmeldung: Panzer T-80 mit abgesessener Infanterie rückt aus Südwest vor!')],
  ['vorruecken_n_mit', F('Feindmeldung: Panzer mit aufgesessener Infanterie rückt aus Nordost vor!')],
  ['vorruecken_n_ohne', F('Feindmeldung: Panzer ohne Infanterie rückt aus Nordost vor!')],
  ['grossangriff_n', F('Achtung, Großangriff! Feind greift mit Panzern und Infanterie an 3 Stellen der Linie an!')],
  ['grossangriff_bw', F('Sturm! Angriff an 3 Stellen, Panzer voraus!')],
  ['gegenstoss_n', F('Gegenstoß! Leopard und Marder mit 8 Mann Infanterie greifen an, Marder gibt Feuerschutz.')],
  ['gegenstoss_bw', F('Feindpanzer im Gegenstoß! Panzerabwehr nach vorn!')],
  ['haus_bw', F('Feindmeldung: Bundeswehr-Trupp rückt auf ein Haus vor, es wird gestürmt!')],
  ['haus_n', F('Feindmeldung: Ein Trupp rückt auf ein Haus vor, es wird gestürmt!')],
  ['raum_frei', F('Raum frei!')], ['haus_gesichert', F('Haus gesichert!')], ['granate', F('Granate!')],
  ['fahrzeug_gesichert', F('Feindmeldung: Soldaten sichern euer verlassenes Fahrzeug (Marder)!')],
  ['auftrag_zerstoeren', A('Neuer Auftrag: Zerstört den Panzer an Pkt 4712. Ende.')],
  ['auftrag_halten', A('Neuer Auftrag: Haltet Pkt 4712 (4 min) – Nachschub kommt. Ende.')],
  ['auftrag_abholen', A('Neuer Auftrag: Erreicht den Abholpunkt Pkt 4712. Ende.')],
  ['auftrag_gefangene', A('Neuer Auftrag: 3 Kameraden in Gefangenschaft bei Pkt 4712, bewacht von 4 Mann. Befreit sie! Ende.')],
  ['auftrag_halbzeit', A('Halbzeit an Pkt 4712. Haltet durch! Ende.')],
  ['auftrag_angriff', A('Feindmeldung: Infanterie greift Pkt 4712 an! Ende.')],
  ['nachschub_lkw', A('Nachschub-LKW unterwegs zu Pkt 4712. Haltet die Stellung bis er da ist! Ende.')],
  ['nachschub_abwurf', A('Nachschub wird abgeworfen bei Pkt 4712. Ende.')],
  ['nachschub_da', A('Nachschub ist da bei Pkt 4712: liegt am Boden bereit. Ende.')],
  ['auftrag_erfuellt', A('Auftrag erfüllt: Zerstört den Panzer – Nachschub liegt am Boden. Ende.')],
  ['auftrag_gescheitert', A('Auftrag gescheitert: Haltet Pkt 4712 – alle gefallen. Ende.')],
  // bleiben bei ihren alten Aufnahmen
  ['feind_nordost', F('Feindmeldung: Infanterie greift aus Nordost an. Ende.')],
  ['feind_suedwest', F('Feindmeldung: Infanterie greift aus Südwest an. Ende.')],
];

test('Funksprüche 0.98.4: jede Meldung trifft genau ihren Spruch', () => {
  for (const [id, text] of FAELLE) assert.equal(funkVon(text)?.id, id, text);
});

test('Funksprüche 0.98.4: Ruf aus dem Haus (ohne 📻) und Meldungen ohne Spruch bleiben stumm', () => {
  assert.equal(funkVon('🗣 Ruf aus dem Haus: „Raum frei!“'), null);
  assert.equal(funkVon('📻 Genug erledigt! Jetzt im Safehouse (oder mit Funkgerät) Hilfe rufen.'), null);
});

test('Funksprüche 0.98.4: ids eindeutig, jede Aufnahme da (16 kHz, 1–7 s), Credits bleiben gültig', () => {
  const ids = FUNKSPRUECHE.map(f => f.id); assert.equal(new Set(ids).size, ids.length);
  assert.ok(FUNKSPRUECHE.length >= 41);
  for (const d of FUNK_DATEIEN) {
    const p = new URL('../client/toene/' + d, import.meta.url); assert.ok(existsSync(p), d);
    // 0.99.72 OGG Vorbis: Abtastrate aus dem Kennungspaket der ersten Seite, Länge = Granulposition der letzten Seite / Rate
    const b = readFileSync(p); assert.equal(b.toString('latin1', 0, 4), 'OggS'); const pk = 27 + b[26];
    assert.equal(b.toString('latin1', pk + 1, pk + 7), 'vorbis'); const rate = b.readUInt32LE(pk + 12); assert.equal(rate, 16000);
    const s = Number(b.readBigUInt64LE(b.lastIndexOf('OggS') + 6)) / rate; assert.ok(s > 1 && s < 7, `${d}: ${s.toFixed(1)} s`);
  }
});

test('Funksprüche 0.98.4: die Server-Texte stehen noch im Quelltext (Muster nicht verwaist)', () => {
  const q = d => readFileSync(new URL('../server/' + d, import.meta.url), 'utf8');
  for (const [d, teil] of [['aufklaerung.mjs', 'Volle Deckung! Granateinschlag!'], ['flak.mjs', 'Skyranger: Feinddrohne abgeschossen'], ['drohne.mjs', 'Artillerie schießt auf Anforderung'],
    ['kolonne.mjs', ': Feuer auf ${t.markiert'], ['vorruecken.mjs', 'rückt aus ${himmelsName(seite)} vor'], ['grossangriff.mjs', 'Gegenstoß! Leopard und Marder'], ['haeuserkampf.mjs', 'rückt auf ein Haus vor'],
    ['fahrzeugwache.mjs', 'sichern euer verlassenes Fahrzeug'], ['auftraege.mjs', 'Halbzeit an'], ['aufgaben.mjs', 'Auftrag gescheitert:']]) assert.ok(q(d).includes(teil), `${d}: ${teil}`);
});
