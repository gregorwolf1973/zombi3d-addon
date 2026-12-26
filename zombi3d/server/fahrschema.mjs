// Netzform eines Fahrzeugs (0.16.0). Im Zustand stehen nur Fahrzeuge, die benutzt wurden (eingestiegen, gewalzt); alle anderen stehen, wo welt/behaelter.json sie hat.
// x, z in cm; w und turm (Turmrichtung in der Welt) in 65536 Stufen; v in cm/s; rohr in 1/100 rad; lenk in 1/100; seq = letzte verarbeitete Fahreingabe;
// flags: Bit 0 platt (Wrack), 1 Blaulicht/Martinshorn, 2 Radio, 3 Licht (von Hand an), 4 ausgebrannt (E11: von der Kanone getroffen, dann ist auch Bit 0 gesetzt), 5 Licht von Hand aus (gemeinsam/fahrlicht.mjs), am Wrack (Bit 0): war ausgebrannt und wurde danach plattgewalzt, bleibt also verkohlt (FZ_RUSS), 6 Zivilauto mit Fahrer (server/verkehr.mjs); insassen = Sitzungs-IDs mit Komma (der erste fährt);
// glas = Schaden an den Scheiben 0–100 (100 = zerbrochen), seiten = Bits der betroffenen Scheiben (gemeinsam/scheiben.mjs SEITEN) – beide neu am Ende.
import { schema, t } from '@colyseus/schema';

export const Fahrzeug = schema({
  x: t.int32(), z: t.int32(), w: t.uint16(), v: t.int16(), lenk: t.int8(), turm: t.uint16(), rohr: t.int8(), seq: t.uint32(), flags: t.uint8(), insassen: t.string(), glas: t.uint8(), seiten: t.uint8(), eb: t.uint8(), teile: t.uint8(), zug: t.uint16(),   // eb: Geschoss (13.12. Tiefgarage UG); teile: Bits gemeinsam/schleppen.mjs TEIL, zug: k+1 des ziehenden Fahrzeugs (22.12.)
}, 'Fahrzeug');
export const FZ_PLATT = 1, FZ_BLAULICHT = 2, FZ_RADIO = 4, FZ_LICHT = 8, FZ_BRAND = 16, FZ_ZIVIL = 64, FZ_GESPERRT = 128, FZ_RUSS = 32;   // 0.99.20 Bit 7: nicht fahrbar (Drohnenziel, bemannt; klasse null)
export const winkelZu16 = w => ((Math.round(w / (2 * Math.PI) * 65536) % 65536) + 65536) % 65536;
export const winkelVon16 = s => s / 65536 * 2 * Math.PI;
