// Werbung im Straßenbild (Gregor 13.12.: „mehr Abwechslung, aber Grafik und Rechenleistung sparsam“): Planen an Gartenzäunen, Großflächen (18/1) an
// Hauptstraßen, Plakate an Laternen, Aufsteller vor Geschäften und ein paar Litfaßsäulen. Alles erfunden (keine echten Marken, keine Parteien) und
// selbst gezeichnet in EINEM Bild (Canvas-Atlas, einmal gebaut, von allen Kacheln geteilt). Je Weltkachel EIN Netz → ein Zeichenaufruf
// (+ einer im Schattendurchgang). Ein Plakat sind 2 Dreiecke. Im Gefecht sind die Plakate verblasst und angerissen (Shader, aPapier), an Laternen
// und Litfaßsäulen hängen dann auch Aushänge der Behörden. Rein sichtbar: keine Kollision. Standorte fest (Hash nach Ort), nur in der Nähe (Ebene 'klein').
import { weltSprache } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';
import { imRing, naechsterAufLinie } from '../gemeinsam/orte.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { ZA_ZAUN } from '../gemeinsam/zaeune.mjs';
import { mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';
import { OHNE_KULISSE } from '../gemeinsam/kulissen.mjs';

const SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
const hash = (x, z, s = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + s * 37.719) * 43758.5453; return v - Math.floor(v); };
const GROSS = new Set(['primary', 'secondary', 'tertiary']), WOHN = new Set(['primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified']);

// ---------------------------------------------------------------- Motive (erfunden). f: Format g = Großfläche, b = Plane 2:1, p = Plakat hoch, k = Krise
const MOTIVE = [
  // 13.12. Gregor: „Lass die von Gemini oder einer anderen KI bessere Plakate malen“ – Großflächen und Laternenplakate als Bilder (client/aushang/*.jpg, mit Google Gemini erzeugt,
  // erfundene Firmen; Rohblätter und Zuschnitt: zombi3d-quellen/plakate/zuschneiden.py). bild: Dateiname ohne .jpg; hg nur als Farbe, bis das Bild geladen ist
  { id: 'baeckerei', f: 'g', bild: 'baeckerei', hg: ['#8a5a2b', '#5a3a1b'] },
  { id: 'rafting', f: 'g', bild: 'rafting', hg: ['#2f6f9e', '#1d4766'] },
  { id: 'bauverein', f: 'g', bild: 'bauverein', hg: ['#6fa64a', '#3f6e2a'] },
  { id: 'elektro', f: 'g', bild: 'elektro', hg: ['#1d4e9e', '#0b2350'] },
  { id: 'metzgerei', f: 'g', bild: 'metzgerei', hg: ['#7d1c22', '#4e1014'] },
  { id: 'freibad', f: 'g', bild: 'freibad', hg: ['#5fb3d8', '#2f7fa8'] },
  { id: 'trachten', f: 'g', bild: 'trachten', hg: ['#e9dcc0', '#b9a780'] },
  { id: 'gasthof', f: 'g', bild: 'gasthof', hg: ['#1f4a2e', '#10301c'] },
  { id: 'kinder', f: 'b', bild: 'kinder', hg: ['#ffe100', '#ffd000'], titel: 'Bitte langsam!', zeile: 'Hier spielen Kinder', zeichen: 'kind', schrift: '#111' },
  { id: 'verkauf', f: 'b', bild: 'verkauf', hg: ['#ffffff', '#ffffff'], titel: 'ZU VERKAUFEN', zeile: 'Immobilien Kastner · 4-Zi.-Haus', zeichen: 'haus', schrift: '#b8001f', rand: '#b8001f' },
  { id: 'flohmarkt', f: 'b', bild: 'flohmarkt', hg: ['#2aa198', '#1b6f69'], titel: 'Kinderflohmarkt', zeile: 'Sa 9–13 Uhr · Pfarrsaal', zeichen: 'teddy', schrift: '#fff' },
  { id: 'sommerfest', f: 'b', bild: 'sommerfest', hg: ['#7ac143', '#4e8f24'], titel: 'Sommerfest SV Gartenberg', zeile: 'Sportplatz · Grillen · Tombola', zeichen: 'ball', schrift: '#fff' },
  { id: 'bau', f: 'b', bild: 'bau', hg: ['#2b2b2b', '#111'], titel: 'Hier baut Gruber Bau', zeile: 'Ihr Partner für Neubau und Sanierung', zeichen: 'kran', schrift: '#ffcf00' },
  { id: 'garten', f: 'b', bild: 'garten', hg: ['#3f7d3a', '#24521f'], titel: 'Gartenbau Wagner', zeile: 'Hecke zu hoch? Wir schneiden!', zeichen: 'blatt', schrift: '#fff' },
  { id: 'hund', f: 'b', bild: 'hund', hg: ['#8a4fff', '#5a24c9'], titel: 'Hundeschule Pfotenglück', zeile: 'Welpenkurs ab Mai', zeichen: 'pfote', schrift: '#fff' },
  { id: 'abi', f: 'b', bild: 'abi', hg: ['#00a0e0', '#006b9a'], titel: 'Abi 2026 geschafft!', zeile: 'Glückwunsch, Lena!', zeichen: 'sterne', schrift: '#fff' },
  { id: 'feuerwehrfest', f: 'p', bild: 'feuerwehrfest', hg: ['#c8102e', '#1d2d5a'] },
  { id: 'flohmarkt_platz', f: 'p', bild: 'flohmarkt_platz', hg: ['#e0714a', '#b04a2a'] },
  { id: 'blasmusik', f: 'p', bild: 'blasmusik', hg: ['#1f5a32', '#103a1e'] },
  { id: 'kinderzirkus', f: 'p', bild: 'kinderzirkus', hg: ['#fff3c4', '#f0c94a'] },
  { id: 'vhs', f: 'p', bild: 'vhs', hg: ['#f5efe0', '#e07050'] },
  { id: 'tanzschule', f: 'p', bild: 'tanzschule', hg: ['#7a1830', '#3d0a18'] },
  { id: 'christkindl', f: 'p', bild: 'christkindl', hg: ['#16305a', '#0a1830'] },
  { id: 'theater', f: 'p', bild: 'theater', hg: ['#6a1a1a', '#3a0d0d'] },
  { id: 'blut', f: 'p', bild: 'blut', hg: ['#ffffff', '#f4f4f4'], titel: 'Blutspenden', zeile: 'rettet Leben', klein: 'Di 15–20 Uhr · Schulturnhalle', zeichen: 'tropfen', schrift: '#c40018' },
  { id: 'katze', f: 'p', bild: 'katze', hg: ['#ffffff', '#ffffff'], titel: 'VERMISST', zeile: 'Katze Minka, getigert', klein: 'Bitte melden – Belohnung!', zeichen: 'katze', schrift: '#111', zettel: true },
  { id: 'mittag', f: 'p', bild: 'mittag', hg: ['#2a2f2c', '#1d211f'], titel: 'Mittagstisch', zeile: 'Schweinebraten 8,90 €', klein: 'Heute: Kaspressknödel', zeichen: 'kreide', schrift: '#f4f1e4', kreide: true },
  { id: 'brezen', f: 'p', bild: 'brezen', hg: ['#2a2f2c', '#1d211f'], titel: 'Frische Brezn', zeile: '6 Stück 3,50 €', klein: 'Kaffee to go 1,90 €', zeichen: 'kreide', schrift: '#f4f1e4', kreide: true },
  { id: 'evak', f: 'k', bild: 'evak', hg: ['#ffffff', '#ffffff'], titel: 'EVAKUIERUNG', zeile: 'Sammelpunkt: Schulturnhalle', klein: 'Nur Handgepäck · Ausweis mitnehmen', zeichen: 'warn', schrift: '#111', amt: true },
  { id: 'sperre', f: 'k', bild: 'sperre', hg: ['#ffffff', '#ffffff'], titel: 'AUSGANGSSPERRE', zeile: '20 Uhr bis 6 Uhr', klein: 'Anordnung der Stadt Geretsried', zeichen: 'warn', schrift: '#111', amt: true },
  { id: 'wasser', f: 'k', bild: 'wasser', hg: ['#fff7d6', '#fff7d6'], titel: 'Trinkwasser abkochen!', zeile: 'mindestens 3 Minuten', klein: 'Ausgabe: Feuerwehrhaus', zeichen: 'tropfen', schrift: '#111', amt: true },
  { id: 'essen', f: 'k', bild: 'essen', hg: ['#ffffff', '#ffffff'], titel: 'Lebensmittelausgabe', zeile: 'Mo · Mi · Fr 10–12 Uhr', klein: 'Pfarrheim St. Josef · Berechtigungsschein mitbringen', zeichen: 'warn', schrift: '#111', amt: true },   // 13.12. vierter Aushang (Gemini-Blatt plakat_amt1)
];

// 24.12. Kertsch: dieselben Plätze, aber russische Plakate – gezeichnet (malen() unten) statt der deutschen Bilder; [Titel, Zeile, Zusatz, Zeichen, Farbe 1, Farbe 2, Schrift]. Alles erfunden.
const RUSSISCH = {
  baeckerei: ['СВЕЖИЙ ХЛЕБ', 'каждое утро с 7:00', 'ул. Свердлова', 'sonne', '#b9772f', '#6b3a12', '#fff6e0'], rafting: ['МОРСКИЕ ПРОГУЛКИ', 'катер · рыбалка', 'причал № 2', 'sonne', '#2f7fb0', '#123f63', '#ffffff'],
  bauverein: ['НОВЫЕ КВАРТИРЫ', 'с видом на пролив', 'сдача дома: лето', 'haus', '#6fa64a', '#2f5a20', '#ffffff'], elektro: ['ТЕХНИКА ДЛЯ ДОМА', 'холодильники · плиты', 'рассрочка', 'stern', '#1d4e9e', '#0b2350', '#ffd400'],
  metzgerei: ['МЯСО · КОЛБАСЫ', 'от местных хозяйств', null, 'stern', '#8c1c22', '#4e1014', '#fff'], freibad: ['ГОРОДСКОЙ ПЛЯЖ', 'лежаки · зонты · кафе', 'вход свободный', 'sonne', '#5fb3d8', '#1f6f98', '#fff'],
  trachten: ['ОДЕЖДА И ОБУВЬ', 'весенняя коллекция', null, 'sterne', '#e9dcc0', '#b9a780', '#3d2a18'], gasthof: ['РЕСТОРАН «ЯКОРЬ»', 'рыба · мидии · вино', 'набережная', 'maske', '#1f3a5a', '#0c1c30', '#f2dfb0'],
  kinder: ['ОСТОРОЖНО, ДЕТИ!', 'сбавьте скорость', null, 'kind', '#ffe100', '#ffd000', '#111'], verkauf: ['ПРОДАЁТСЯ', 'дом · 4 комнаты · участок', null, 'haus', '#ffffff', '#ffffff', '#b8001f'], flohmarkt: ['ДЕТСКАЯ ЯРМАРКА', 'сб 9–13', null, 'teddy', '#2aa198', '#1b6f69', '#fff'],
  sommerfest: ['ДЕНЬ РЫБАКА', 'стадион · уха · концерт', null, 'ball', '#1f7ac1', '#0f4a80', '#fff'], bau: ['СТРОИМ ДОМА', 'фундамент · кровля · ремонт', null, 'kran', '#2b2b2b', '#111111', '#ffcf00'], garten: ['САЖЕНЦЫ', 'розы · виноград · персик', null, 'blatt', '#3f7d3a', '#24521f', '#fff'],
  hund: ['ДРЕССИРОВКА', 'щенки с трёх месяцев', null, 'pfote', '#8a4fff', '#5a24c9', '#fff'], abi: ['ВЫПУСК 2026', 'Поздравляем!', null, 'sterne', '#00a0e0', '#006b9a', '#fff'],
  feuerwehrfest: ['ДЕНЬ ПОЖАРНОЙ ОХРАНЫ', 'показ техники', 'суббота, 11:00', 'stern', '#c8102e', '#5a0c18', '#fff'], flohmarkt_platz: ['БАРАХОЛКА', 'каждое воскресенье', 'площадь', 'teddy', '#e0714a', '#b04a2a', '#fff'], blasmusik: ['КОНЦЕРТ', 'духовой оркестр', 'Дом культуры · 18:00', 'note', '#1f5a32', '#103a1e', '#fff'],
  kinderzirkus: ['ЦИРК', 'клоуны · акробаты', 'городской парк', 'zelt', '#fff3c4', '#f0c94a', '#a3141b'], vhs: ['КУРСЫ', 'компьютер · английский', 'набор открыт', 'stern', '#f5efe0', '#e8b89a', '#7a2a18'], tanzschule: ['ТАНЦЫ', 'вальс · танго', 'Дом культуры', 'note', '#7a1830', '#3d0a18', '#ffe0c0'],
  christkindl: ['НОВЫЙ ГОД', 'ёлка на площади', '31 декабря', 'sterne', '#16305a', '#0a1830', '#fff'], theater: ['ТЕАТР', '«Чайка»', 'начало в 19:00', 'maske', '#6a1a1a', '#3a0d0d', '#ffe9b0'], blut: ['СДАЙ КРОВЬ', 'спаси жизнь', 'вт 9–14 · больница', 'tropfen', '#ffffff', '#f4f4f4', '#c40018'],
  katze: ['ПРОПАЛА', 'кошка Мурка, полосатая', 'Вознаграждение!', 'katze', '#ffffff', '#ffffff', '#111'], mittag: ['ОБЕД', 'борщ · котлеты', 'компот', 'kreide', '#2a2f2c', '#1d211f', '#f4f1e4'], brezen: ['ПИРОЖКИ', 'с капустой · с мясом', 'чай · кофе', 'kreide', '#2a2f2c', '#1d211f', '#f4f1e4'],
  evak: ['ЭВАКУАЦИЯ', 'сбор: школа, спортзал', 'только ручная кладь · паспорт', 'warn', '#ffffff', '#ffffff', '#111'], sperre: ['КОМЕНДАНТСКИЙ ЧАС', 'с 20:00 до 6:00', 'приказ коменданта', 'warn', '#ffffff', '#ffffff', '#111'],
  wasser: ['КИПЯТИТЕ ВОДУ!', 'не менее 3 минут', 'выдача: пожарная часть', 'tropfen', '#fff7d6', '#fff7d6', '#111'], essen: ['ВЫДАЧА ПРОДУКТОВ', 'пн · ср · пт 10–12', 'Дом культуры · талоны', 'warn', '#ffffff', '#ffffff', '#111'],
};
export const RUSSISCHE_PLAKATE = RUSSISCH, PLAKATE = MOTIVE;   // Prüfung: tests/weltschrift.test.mjs

// kleine Bildzeichen (Vektor), Mitte (x, y), Größe s
function bildzeichen(g, art, x, y, s, farbe) {
  g.save(); g.translate(x, y); g.fillStyle = farbe; g.strokeStyle = farbe; g.lineWidth = s * 0.08; g.lineCap = 'round'; g.lineJoin = 'round';
  const kreis = (cx, cy, r, f = true) => { g.beginPath(); g.arc(cx, cy, r, 0, 2 * Math.PI); f ? g.fill() : g.stroke(); };
  switch (art) {
    case 'flaschen': for (let i = -1; i <= 1; i++) { g.fillRect(i * s * 0.32 - s * 0.1, -s * 0.15, s * 0.2, s * 0.6); g.fillRect(i * s * 0.32 - s * 0.04, -s * 0.42, s * 0.08, s * 0.3); } break;
    case 'zelt': g.beginPath(); g.moveTo(-s * 0.55, s * 0.4); g.lineTo(0, -s * 0.5); g.lineTo(s * 0.55, s * 0.4); g.closePath(); g.fill(); g.fillStyle = '#c8102e'; g.beginPath(); g.moveTo(-s * 0.12, s * 0.4); g.lineTo(0, s * 0.05); g.lineTo(s * 0.12, s * 0.4); g.fill(); break;
    case 'auto': g.beginPath(); g.moveTo(-s * 0.6, s * 0.15); g.lineTo(-s * 0.45, -s * 0.05); g.lineTo(-s * 0.2, -s * 0.28); g.lineTo(s * 0.25, -s * 0.28); g.lineTo(s * 0.45, -s * 0.05); g.lineTo(s * 0.6, s * 0.0); g.lineTo(s * 0.6, s * 0.2); g.lineTo(-s * 0.6, s * 0.2); g.closePath(); g.fill(); g.fillStyle = '#222'; kreis(-s * 0.32, s * 0.22, s * 0.13); kreis(s * 0.32, s * 0.22, s * 0.13); break;
    case 'rauten': for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i + j) % 2 ? '#2a6ebb' : '#e9f2fb'; g.beginPath(); const cx = (i - 2) * s * 0.24 + (j % 2) * s * 0.12, cy = (j - 1) * s * 0.24; g.moveTo(cx, cy - s * 0.12); g.lineTo(cx + s * 0.12, cy); g.lineTo(cx, cy + s * 0.12); g.lineTo(cx - s * 0.12, cy); g.fill(); } break;
    case 'prozent': g.font = `900 ${s}px ${SCHRIFT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('%', 0, 0); break;
    case 'pizza': g.fillStyle = '#f2c14e'; kreis(0, 0, s * 0.45); g.fillStyle = '#c8102e'; for (let i = 0; i < 6; i++) kreis(Math.cos(i) * s * 0.25, Math.sin(i * 1.7) * s * 0.25, s * 0.07); break;
    case 'lenkrad': kreis(0, 0, s * 0.42, false); kreis(0, 0, s * 0.1); g.beginPath(); g.moveTo(-s * 0.4, 0); g.lineTo(s * 0.4, 0); g.moveTo(0, 0); g.lineTo(0, s * 0.4); g.stroke(); break;
    case 'sterne': case 'stern': for (let i = 0; i < (art === 'stern' ? 1 : 5); i++) { const cx = art === 'stern' ? 0 : (hash(i, 3) - 0.5) * s * 1.2, cy = art === 'stern' ? 0 : (hash(i, 7) - 0.5) * s * 0.8, r = art === 'stern' ? s * 0.45 : s * 0.1; g.beginPath(); for (let k = 0; k < 10; k++) { const w = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(w) * rr, cy + Math.sin(w) * rr); } g.fill(); } break;
    case 'kind': kreis(0, -s * 0.3, s * 0.13); g.beginPath(); g.moveTo(0, -s * 0.15); g.lineTo(0, s * 0.15); g.moveTo(-s * 0.25, -s * 0.05); g.lineTo(s * 0.25, -s * 0.12); g.moveTo(0, s * 0.15); g.lineTo(-s * 0.2, s * 0.45); g.moveTo(0, s * 0.15); g.lineTo(s * 0.22, s * 0.42); g.stroke(); kreis(s * 0.38, s * 0.35, s * 0.1); break;
    case 'haus': g.beginPath(); g.moveTo(-s * 0.4, 0); g.lineTo(0, -s * 0.4); g.lineTo(s * 0.4, 0); g.lineTo(s * 0.4, s * 0.4); g.lineTo(-s * 0.4, s * 0.4); g.closePath(); g.fill(); break;
    case 'teddy': kreis(0, 0, s * 0.3); kreis(-s * 0.25, -s * 0.25, s * 0.12); kreis(s * 0.25, -s * 0.25, s * 0.12); kreis(0, s * 0.42, s * 0.22); break;
    case 'ball': kreis(0, 0, s * 0.42, false); g.beginPath(); for (let k = 0; k < 5; k++) { const w = k * 2 * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(w) * s * 0.16, Math.sin(w) * s * 0.16); } g.fill(); break;
    case 'kran': g.fillRect(-s * 0.05, -s * 0.5, s * 0.1, s); g.fillRect(-s * 0.45, -s * 0.5, s * 0.9, s * 0.08); g.beginPath(); g.moveTo(s * 0.35, -s * 0.42); g.lineTo(s * 0.35, s * 0.1); g.stroke(); break;
    case 'blatt': g.beginPath(); g.ellipse(0, 0, s * 0.22, s * 0.45, 0.6, 0, 2 * Math.PI); g.fill(); break;
    case 'pfote': kreis(0, s * 0.12, s * 0.22); for (let i = 0; i < 4; i++) kreis((i - 1.5) * s * 0.17, -s * 0.2 - (i % 3 ? s * 0.08 : 0), s * 0.08); break;
    case 'note': kreis(-s * 0.15, s * 0.3, s * 0.14); g.fillRect(-s * 0.04, -s * 0.4, s * 0.07, s * 0.7); g.fillRect(-s * 0.04, -s * 0.4, s * 0.3, s * 0.1); break;
    case 'tropfen': g.beginPath(); g.moveTo(0, -s * 0.45); g.bezierCurveTo(s * 0.4, 0, s * 0.35, s * 0.4, 0, s * 0.4); g.bezierCurveTo(-s * 0.35, s * 0.4, -s * 0.4, 0, 0, -s * 0.45); g.fill(); break;
    case 'maske': g.beginPath(); g.ellipse(0, 0, s * 0.3, s * 0.4, 0, 0, 2 * Math.PI); g.fill(); g.fillStyle = '#140a26'; kreis(-s * 0.11, -s * 0.08, s * 0.06); kreis(s * 0.11, -s * 0.08, s * 0.06); g.beginPath(); g.arc(0, s * 0.12, s * 0.12, 0, Math.PI); g.fill(); break;
    case 'sonne': kreis(0, 0, s * 0.22); for (let k = 0; k < 8; k++) { const w = k * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(w) * s * 0.3, Math.sin(w) * s * 0.3); g.lineTo(Math.cos(w) * s * 0.45, Math.sin(w) * s * 0.45); g.stroke(); } break;
    case 'katze': g.beginPath(); g.ellipse(0, s * 0.05, s * 0.3, s * 0.28, 0, 0, 2 * Math.PI); g.fill(); g.beginPath(); g.moveTo(-s * 0.28, -s * 0.05); g.lineTo(-s * 0.2, -s * 0.42); g.lineTo(-s * 0.02, -s * 0.2); g.moveTo(s * 0.28, -s * 0.05); g.lineTo(s * 0.2, -s * 0.42); g.lineTo(s * 0.02, -s * 0.2); g.fill(); break;
    case 'warn': g.beginPath(); g.moveTo(0, -s * 0.45); g.lineTo(s * 0.5, s * 0.4); g.lineTo(-s * 0.5, s * 0.4); g.closePath(); g.fillStyle = '#d40000'; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -s * 0.25); g.lineTo(s * 0.32, s * 0.3); g.lineTo(-s * 0.32, s * 0.3); g.fill(); g.fillStyle = '#111'; g.fillRect(-s * 0.04, -s * 0.1, s * 0.08, s * 0.25); kreis(0, s * 0.22, s * 0.045); break;
    case 'kreide': g.strokeStyle = 'rgba(244,241,228,0.6)'; g.lineWidth = s * 0.04; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(-s * 0.4, (i - 1) * s * 0.2); g.bezierCurveTo(-s * 0.1, (i - 1.2) * s * 0.2, s * 0.1, (i - 0.8) * s * 0.2, s * 0.4, (i - 1) * s * 0.2); } g.stroke(); break;
    default: break;
  }
  g.restore();
}

// Text in eine Breite einpassen (kleiner werden), mehrzeilig über \n bzw. Bindestrich-Umbruch des Titels bei Plakaten
function text(g, t, x, y, breite, groesse, farbe, gewicht = 800) {
  let s = groesse; g.font = `${gewicht} ${s}px ${SCHRIFT}`;
  while (g.measureText(t).width > breite && s > 8) g.font = `${gewicht} ${--s}px ${SCHRIFT}`;
  g.fillStyle = farbe; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); return s;
}

// Motiv m in das Rechteck (0, 0, w, h) malen
function malen(g, m, w, h) {
  if (m.bild) {   // Bild kommt nachgeladen (atlas); Seitenverhältnis halten (Litfaßsäule hat andere Felder)
    const [fw, fh] = FORMAT[m.f], k = Math.min(w / fw, h / fh), bw = fw * k, bh = fh * k, ox = (w - bw) / 2, oy = (h - bh) / 2;
    g.fillStyle = m.hg[0]; g.fillRect(ox, oy, bw, bh); (BILDER_OFFEN ??= []).push({ m, t: g.getTransform(), x: ox, y: oy, w: bw, h: bh, W: w, H: h }); return;
  }
  const verlauf = g.createLinearGradient(0, 0, w * 0.3, h); verlauf.addColorStop(0, m.hg[0]); verlauf.addColorStop(1, m.hg[1]); g.fillStyle = verlauf; g.fillRect(0, 0, w, h);
  if (m.streifen) { g.fillStyle = 'rgba(255,255,255,0.12)'; for (let x = -h; x < w; x += w * 0.08) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + w * 0.04, 0); g.lineTo(x + w * 0.04, h); g.fill(); } }
  if (m.kreide) { g.strokeStyle = '#7b5a36'; g.lineWidth = w * 0.05; g.strokeRect(w * 0.025, h * 0.02, w * 0.95, h * 0.96); }
  if (m.rand) { g.strokeStyle = m.rand; g.lineWidth = h * 0.06; g.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06); }
  if (m.amt) { g.fillStyle = '#d40000'; g.fillRect(0, 0, w, h * 0.06); g.fillRect(0, h * 0.94, w, h * 0.06); }
  const kreide = m.kreide ? 400 : 800;
  if (m.f === 'g') {   // Querformat: Zeichen links, Text rechts
    bildzeichen(g, m.zeichen, w * 0.2, h * 0.5, h * 0.55, m.schrift);
    text(g, m.titel, w * 0.62, h * 0.3, w * 0.66, h * 0.17, m.schrift, 900);
    text(g, m.zeile, w * 0.62, h * 0.55, w * 0.66, h * 0.12, m.schrift, 700);
    if (m.klein) text(g, m.klein, w * 0.62, h * 0.76, w * 0.66, h * 0.07, m.schrift, 500);
  } else if (m.f === 'b') {   // Plane 2:1
    bildzeichen(g, m.zeichen, w * 0.14, h * 0.5, h * 0.62, m.schrift);
    text(g, m.titel, w * 0.58, h * 0.38, w * 0.74, h * 0.26, m.schrift, 900);
    text(g, m.zeile, w * 0.58, h * 0.7, w * 0.74, h * 0.13, m.schrift, 600);
    g.fillStyle = 'rgba(255,255,255,0.75)'; for (const [x, y] of [[0.03, 0.06], [0.97, 0.06], [0.03, 0.94], [0.97, 0.94]]) { g.beginPath(); g.arc(w * x, h * y, h * 0.025, 0, 2 * Math.PI); g.fill(); }   // Ösen
  } else {   // Hochformat (Plakat, Aufsteller, Aushang)
    const zeilen = m.titel.includes('-') && !m.titel.includes(' ') ? m.titel.split('-').map((t, i, a) => i < a.length - 1 ? t + '-' : t) : [m.titel];
    zeilen.forEach((t, i) => text(g, t, w / 2, h * (0.16 + i * 0.11), w * 0.86, h * 0.1, m.schrift, m.kreide ? 600 : 900));
    bildzeichen(g, m.zeichen, w / 2, h * (m.kreide ? 0.6 : 0.47), w * 0.42, m.schrift);
    text(g, m.zeile, w / 2, h * (m.kreide ? 0.38 : 0.72), w * 0.86, h * 0.065, m.schrift, kreide - 100);
    if (m.klein) text(g, m.klein, w / 2, h * (m.kreide ? 0.82 : 0.84), w * 0.86, h * 0.045, m.schrift, 500);
    if (m.zettel) { g.fillStyle = '#333'; for (let i = 0; i < 6; i++) g.fillRect(w * (0.08 + i * 0.15), h * 0.93, w * 0.03, h * 0.07); }   // Abreißzettel
  }
}

// ---------------------------------------------------------------- Atlas: alle Motive einmal, Regale (Zeilen gleicher Höhe), 2048 breit
const FORMAT = { g: [512, 362], b: [512, 256], p: [256, 362], k: [256, 362] };   // 13.12. k (Behördenaushänge) auch als Bilder   // 13.12. p und b größer: Bildplakate (Gemini) sonst zu unscharf
let ATLAS = null, BILDER_OFFEN = null;
function atlas(sparsam) {
  if (ATLAS) return ATLAS;
  // 25.12. Gregor: „langweilige Schilder, lass Gemini was Schickes machen“ – Kertsch hat eigene Bildplakate (aushang/ru_<id>.jpg), der Text hier dient nur noch als Ersatz
  if (weltSprache() === 'ru') for (const m of MOTIVE) { const [titel, zeile, klein, zeichen, a, b, schrift] = RUSSISCH[m.id]; Object.assign(m, { bild: 'ru_' + m.id, titel, zeile, klein, zeichen, hg: [a, b], schrift }); }
  const s = sparsam ? 0.5 : 1, W = 2048 * s, zellen = new Map(), plan = [];
  let x = 0, y = 0, zeile = 0;
  const platz = (name, w, h) => { w = Math.round(w * s); h = Math.round(h * s); if (x + w > W) { x = 0; y += zeile; zeile = 0; } plan.push({ name, x, y, w, h }); x += w; zeile = Math.max(zeile, h); };
  for (const m of MOTIVE) platz(m.id, ...FORMAT[m.f]);
  platz('litfass', 1024, 300); platz('litfass_k', 1024, 300);
  for (const f of ['grau', 'weiss', 'gruen', 'holz', 'dunkel']) platz(f, 16, 16);
  const H = 2 ** Math.ceil(Math.log2(y + zeile)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const farben = { grau: '#7d8288', weiss: '#ecebe6', gruen: '#2f4a35', holz: '#8a6a45', dunkel: '#2a2c2e' };
  for (const p of plan) {
    g.save(); g.translate(p.x, p.y); g.beginPath(); g.rect(0, 0, p.w, p.h); g.clip();
    if (farben[p.name]) { g.fillStyle = farben[p.name]; g.fillRect(0, 0, p.w, p.h); }
    else if (p.name.startsWith('litfass')) {   // Säulenrundum: vier Plakate nebeneinander auf grünlichem Grund, oben ein Band
      g.fillStyle = '#3c5a46'; g.fillRect(0, 0, p.w, p.h);
      const liste = p.name === 'litfass_k' ? MOTIVE.filter(m => m.f === 'k' || m.id === 'katze').concat(MOTIVE.filter(m => m.f === 'k')) : MOTIVE.filter(m => m.f === 'p' && !m.kreide);
      const bw = p.w / 4 - 8;
      for (let i = 0; i < 4; i++) { const m = liste[(i * 2 + (p.name === 'litfass' ? 1 : 0)) % liste.length]; g.save(); g.translate(4 + i * (bw + 8), p.h * 0.06); malen(g, m, bw, p.h * 0.9); g.restore(); }
    } else malen(g, MOTIVE.find(m => m.id === p.name), p.w, p.h);
    g.restore();
    zellen.set(p.name, { u0: (p.x + 1) / W, u1: (p.x + p.w - 1) / W, v0: 1 - (p.y + p.h - 1) / H, v1: 1 - (p.y + 1) / H });
  }
  const bild = new THREE.CanvasTexture(c); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 4;
  // 13.12. Bildplakate nachladen und an ihre Stellen malen (Zelle und Litfaßsäulen); jedes Bild einmal laden
  const offen = BILDER_OFFEN ?? []; BILDER_OFFEN = null; const je = new Map(); for (const o of offen) (je.get(o.m.bild) ?? je.set(o.m.bild, []).get(o.m.bild)).push(o);
  for (const [name, ziele] of je) { const im = new Image(); im.onload = () => { for (const o of ziele) { g.setTransform(o.t); g.drawImage(im, o.x, o.y, o.w, o.h); } g.setTransform(1, 0, 0, 1, 0, 0); bild.needsUpdate = true; };
    im.onerror = () => { for (const { m, t, W, H } of ziele) if (m.titel) { g.setTransform(t); malen(g, { ...m, bild: null }, W, H); } g.setTransform(1, 0, 0, 1, 0, 0); bild.needsUpdate = true; };   // Bild fehlt: gezeichnete Fassung
    im.src = `aushang/${name}.jpg`; }
  return (ATLAS = { bild, zellen, motive: f => MOTIVE.filter(m => m.f === f) });
}

// ---------------------------------------------------------------- Geometrie (Vierecke, Quader, Säule) mit Kennung Papier (für den Kriegsshader)
class Bau {
  constructor() { this.p = []; this.n = []; this.uv = []; this.pa = []; this.i = []; }
  viereck(ecken, normale, z, papier = 0, flach = false) {
    const k = this.p.length / 3, u = flach ? Array(4).fill([(z.u0 + z.u1) / 2, (z.v0 + z.v1) / 2]) : [[z.u0, z.v0], [z.u1, z.v0], [z.u1, z.v1], [z.u0, z.v1]];
    ecken.forEach((e, i) => { this.p.push(...e); this.n.push(...normale); this.uv.push(...u[i]); this.pa.push(papier); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // senkrechte Tafel, Mitte m, waagerechte Normale (nx, nz), Breite b, Höhe h; Rückseite mit Zelle `hinten` (null = keine)
  tafel([x, y, z], nx, nz, b, h, vorn, hinten = null, abstand = 0.01, papier = 1) {   // papier 2 = nichts dahinter, also nie durchlöchern
    const tx = nz, tz = -nx, e = (d, s, t) => [x + nx * d + tx * s * b / 2, y + t * h / 2, z + nz * d + tz * s * b / 2];
    this.viereck([e(abstand, -1, -1), e(abstand, 1, -1), e(abstand, 1, 1), e(abstand, -1, 1)], [nx, 0, nz], vorn, papier);
    if (hinten) this.viereck([e(-abstand, 1, -1), e(-abstand, -1, -1), e(-abstand, -1, 1), e(-abstand, 1, 1)], [-nx, 0, -nz], hinten, hinten.papier ? papier : 0, !hinten.papier);
  }
  // geneigte Tafel (Aufsteller): unten bei (x0, y0, z0), oben bei (x1, y1, z1), Normale n (Einheitsvektor), Breite b
  schraeg(u, o, n, b, zelle, papier = 1) {
    const tx = n[2], tz = -n[0], e = (p, s) => [p[0] + tx * s * b / 2, p[1], p[2] + tz * s * b / 2];
    this.viereck([e(u, -1), e(u, 1), e(o, 1), e(o, -1)], n, zelle, papier);
  }
  quader([x, y, z], b, h, t, zelle) {
    const e = (i, j, k) => [x + i * b / 2, y + j * h / 2, z + k * t / 2];
    for (const [n, q] of [[[0, 0, 1], [e(-1, -1, 1), e(1, -1, 1), e(1, 1, 1), e(-1, 1, 1)]], [[0, 0, -1], [e(1, -1, -1), e(-1, -1, -1), e(-1, 1, -1), e(1, 1, -1)]],
      [[1, 0, 0], [e(1, -1, 1), e(1, -1, -1), e(1, 1, -1), e(1, 1, 1)]], [[-1, 0, 0], [e(-1, -1, -1), e(-1, -1, 1), e(-1, 1, 1), e(-1, 1, -1)]],
      [[0, 1, 0], [e(-1, 1, 1), e(1, 1, 1), e(1, 1, -1), e(-1, 1, -1)]]]) this.viereck(q, n, zelle, 0, true);
  }
  saeule([x, y, z], r, h, zelle, seiten = 12, papier = 2) {   // Mantel mit dem Bild rundum (u läuft einmal herum)
    const k0 = this.p.length / 3;
    for (let i = 0; i <= seiten; i++) {
      const w = i / seiten * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w), u = zelle.u1 - (zelle.u1 - zelle.u0) * i / seiten;   // von außen gesehen läuft das Bild links → rechts
      this.p.push(x + c * r, y, z + s * r, x + c * r, y + h, z + s * r); this.n.push(c, 0, s, c, 0, s); this.uv.push(u, zelle.v0, u, zelle.v1); this.pa.push(papier, papier);
    }
    for (let i = 0; i < seiten; i++) { const a = k0 + i * 2; this.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  deckel([x, y, z], r, zelle, seiten = 12, oben = true) {   // waagerechte Scheibe (nach oben oder unten)
    const ny = oben ? 1 : -1, k0 = this.p.length / 3, u = (zelle.u0 + zelle.u1) / 2, v = (zelle.v0 + zelle.v1) / 2;
    this.p.push(x, y, z); this.n.push(0, ny, 0); this.uv.push(u, v); this.pa.push(0);
    for (let i = 0; i <= seiten; i++) { const w = i / seiten * 2 * Math.PI; this.p.push(x + Math.cos(w) * r, y, z + Math.sin(w) * r); this.n.push(0, ny, 0); this.uv.push(u, v); this.pa.push(0); }
    for (let i = 0; i < seiten; i++) this.i.push(k0, k0 + i + (oben ? 2 : 1), k0 + i + (oben ? 1 : 2));
  }
  netz(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aPapier', new THREE.Float32BufferAttribute(this.pa, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return new THREE.Mesh(g, mat);
  }
}

// ---------------------------------------------------------------- Standorte (einmal, fest)
// Ergebnis je Art: { x, z, nx, nz, ... }; frei(x, z): kein Haus, kein Hindernis, kein Auto
export function werbeOrte({ strassen, zaeune, hausInfo, frei, laternen = null }) {   // laternen: wirkliche Mastorte [{ x, z, nx, nz, neu }] (gemeinsam/laternen.mjs laternenOrte)
  const liste = strassen?.strassen ?? [], aus = { plane: [], gross: [], laterne: [], aufsteller: [], litfass: [] };
  const wohn = liste.filter(s => WOHN.has(s.t)), haupt = liste.filter(s => GROSS.has(s.t)), fuss = liste.filter(s => s.t === 'pedestrian');
  const naechste = (l, x, z) => { let best = null; for (const s of l) { const q = naechsterAufLinie(s.p, x, z); if (q && (!best || q.d < best.q.d)) best = { s, q }; } return best; };
  const weitWeg = (l, x, z, d) => l.every(p => Math.hypot(p.x - x, p.z - z) > d);
  // Planen an Gartenzäunen: Stück ≥ 1,6 m, 0,75–1,6 m hoch, nah an einer Wohn-/Hauptstraße, mit Blick zur Straße; etwa jede dritte Stelle, mindestens 35 m Abstand
  for (const [zk, s] of (zaeune?.seg ?? []).entries()) {
    if (s.art !== ZA_ZAUN || s.durch || s.h < 0.75 || s.h > 1.6) continue;
    const l = Math.sqrt(s.l2 ?? (s.dx * s.dx + s.dz * s.dz)); if (l < 1.6) continue;
    const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2; if (hash(x, z, 1) > 0.33) continue;
    const n = naechste(wohn, x, z); if (!n || n.q.d > n.s.b / 2 + Math.max(n.s.gl ?? 2, n.s.gr ?? 2) + 4) continue;
    let nx = -s.dz / l, nz = s.dx / l; if ((n.q.x - x) * nx + (n.q.z - z) * nz < 0) { nx = -nx; nz = -nz; }
    if (!weitWeg(aus.plane, x, z, 35)) continue;
    aus.plane.push({ x, z, nx, nz, b: Math.min(2, l * 0.95), h: Math.min(0.95, s.h - 0.12), y0: 0.08, zk });   // zk: Zaunstück (fällt es um, verschwindet die Plane)
  }
  // Großflächen an Hauptstraßen: alle ~140 m eine Stelle, 3 m neben dem Gehweg, schräg zur Fahrtrichtung
  for (const s of haupt) {
    let lauf = 40 + hash(s.p[0], s.p[1], 2) * 100;
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const ax = s.p[i], az = s.p[i + 1], dx = s.p[i + 2] - ax, dz = s.p[i + 3] - az, L = Math.hypot(dx, dz); if (!L) continue;
      for (let t = lauf; t < L; t += 140) {
        const ux = dx / L, uz = dz / L, seite = hash(ax + t, az, 3) < 0.5 ? 1 : -1, ab = s.b / 2 + (seite > 0 ? s.gr ?? 2 : s.gl ?? 2) + 3.2;
        const x = ax + ux * t - uz * seite * ab, z = az + uz * t + ux * seite * ab;
        const w = (seite > 0 ? 1 : -1) * 0.6, nx0 = uz * seite, nz0 = -ux * seite, nx = nx0 * Math.cos(w) - nz0 * Math.sin(w), nz = nx0 * Math.sin(w) + nz0 * Math.cos(w);   // zur Straße, 35° zur Fahrtrichtung
        const tx = nz, tz = -nx;
        if (![-1.6, 0, 1.6].every(q => frei(x + tx * q, z + tz * q) && frei(x + tx * q - nx * 0.8, z + tz * q - nz * 0.8))) continue;
        if (!weitWeg(aus.gross, x, z, 90)) continue;
        aus.gross.push({ x, z, nx, nz });
      }
      lauf = Math.max(0, lauf - L);
    }
  }
  // Plakate an Laternen (zwei Seiten, quer zur Straße), etwa jede sechste
  // 13.12. Gregor „schwebendes schild“: laternenOrte rückt die Masten der Karte auf den Gehweg – die Plakate hingen noch am alten Kartenpunkt in der Luft. Darum an den wirklichen Mast.
  for (const [x, z, ax, az, li] of laternen ? laternen.map((l, i) => [l.x, l.z, l.nx, l.nz, i, l.neu]).filter(l => !l[5]) : strassen?.laternen ?? []) {   // li: Nummer der Laterne (umgeknickt → Plakat weg)
    if (hash(x, z, 4) > 0.17) continue;
    const n = naechste(wohn, x, z); if (!n || n.q.d > 14) continue;
    const L = Math.hypot(ax, az) || 1; aus.laterne.push({ x, z, nx: -az / L, nz: ax / L, li: laternen ? li : -1 });
  }
  // Aufsteller vor Geschäften: neben der Tür, zur Straße gedreht
  for (const h of hausInfo ?? []) {
    if (h.kl !== 'gewerbe' || !h.tuer || hash(h.x, h.z, 5) > 0.45) continue;
    const [tx, , tz, nx, nz] = h.tuer, sx = -nz, sz = nx, x = tx + nx * 1.6 + sx * 1.3, z = tz + nz * 1.6 + sz * 1.3;
    if (!frei(x, z) || !frei(x + nx * 0.5, z + nz * 0.5)) continue;
    aus.aufsteller.push({ x, z, nx, nz });
  }
  // Litfaßsäulen: an Fußgängerzonen und großen Kreuzungen, höchstens 6, 150 m auseinander
  const kandidaten = [...fuss.flatMap(s => [[s.p[0], s.p[1], s]]), ...haupt.flatMap(s => [[s.p[s.p.length - 2], s.p[s.p.length - 1], s]])];
  for (const [px, pz, s] of kandidaten) {
    if (aus.litfass.length >= 6) break;
    for (const [ox, oz] of [[4, 0], [-4, 0], [0, 4], [0, -4], [5, 5], [-5, -5]]) {
      const x = px + ox, z = pz + oz, n = naechste(liste, x, z); if (!n || n.q.d < (n.s.b ?? 5) / 2 + 1.2) continue;
      if (![[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].every(([a, b]) => frei(x + a, z + b)) || !weitWeg(aus.litfass, x, z, 150)) continue;
      aus.litfass.push({ x, z }); break;
    }
  }
  return aus;
}

// ---------------------------------------------------------------- Zeichnen je Kachel
export class Werbung {
  // daten: Weltdaten (meta, strassen, gelaende, kollision, innen, grund, hausInfo, autos); krieg(): Gefecht (verblasst, angerissen, Behördenaushänge)
  constructor({ scene, daten, sparsam = false, krieg = () => false, laternen = null, umgeknickt = () => null }) {   // umgeknickt(): Map Laternennummer → Winkel (client/nachtlicht.mjs umMap)
    this.scene = scene; this.daten = daten; this.sparsam = sparsam; this.krieg = krieg; this.umgeknickt = umgeknickt; this.gebaut = new Map(); this.je = new Map(); this.zahl = {};
    const { meta, strassen, gelaende, kollision, innen } = daten; if (!strassen?.strassen?.length) return;
    const R = rahmen(meta), haeuser = Raster.vonRingen(daten.grund ?? []), hindernisse = new Hindernisse(mitMassen(daten.autos ?? []));
    const frei = (x, z) => x > R.xw + 3 && x < R.xe - 3 && z > R.zn + 3 && z < R.zs - 3 && !kollision.blockiert(x, z, 0.4, 0, OHNE_KULISSE) && !((innen?.hausAn(x, z) ?? -1) >= 0)
      && !hindernisse.trifft(x, z, 0.8) && !haeuser.bei(x, z).some(r => imRing(r, x, z));
    const orte = werbeOrte({ strassen, zaeune: kollision.zaeune, hausInfo: daten.hausInfo, frei, laternen });
    for (const [art, l] of Object.entries(orte)) { this.zahl[art] = l.length; for (const o of l) { const k = kachelNr(meta, o.x, o.z); (this.je.get(k) ?? this.je.set(k, []).get(k)).push({ art, ...o }); } }
    this.gelaende = gelaende; this.zaeune = kollision.zaeune ?? null; this.zaunV = this.zaeune?.version;
    this.mat = null;
  }
  material() {
    if (this.mat) return this.mat;
    const A = atlas(this.sparsam), U = { uKrieg: { value: 0 } };
    const mat = new THREE.MeshLambertMaterial({ map: A.bild, emissive: 0xffffff, emissiveMap: A.bild, emissiveIntensity: 0.05 });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPapier; varying float vPapier; varying vec3 vWerbeP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPapier = aPapier; vWerbeP = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uKrieg; varying float vPapier; varying vec3 vWerbeP;
float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  if (uKrieg > 0.5 && vPapier > 0.5) {   // Gefecht: Fetzen fehlen (Rauschen in Weltlage), Farben verblasst und verschmutzt
    vec2 q = vWerbeP.xz * 1.7 + vWerbeP.y * 2.3; float r = wn(q * 2.0) * 0.65 + wn(q * 7.0) * 0.35;
    // 16.12. Gregor: „ich kann durch die Litfaßsäule durchsehen“ – nur Planen und Großflächen (dahinter Zaun bzw. Rückwand) bekommen Löcher, alles andere (Papier 2) zeigt den Untergrund
    bool weg = r > 0.74; if (weg && vPapier < 1.5) discard;
    float grau = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grau) * vec3(0.95, 0.9, 0.8), 0.45) * (0.75 + 0.25 * wn(q * 3.0));
    if (vPapier > 1.5 && r > 0.715) {   // gerissener Papierrand, darunter Beton/Pappe mit Leim- und Papierresten
      vec3 grund = mix(vec3(0.20, 0.19, 0.165), vec3(0.34, 0.325, 0.285), wn(q * 9.0)); grund = mix(grund, vec3(0.50, 0.48, 0.42), smoothstep(0.62, 0.72, wn(q * 23.0 + 5.0)) * 0.7);
      diffuseColor.rgb = weg ? grund * mix(0.62, 1.0, smoothstep(0.74, 0.765, r)) : mix(diffuseColor.rgb, vec3(0.62, 0.60, 0.54), 0.75);
    }
  }`);
    };
    mat.customProgramCacheKey = () => 'werbung';
    this.U = U; this.mat = schnittAnwenden(mat); return this.mat;
  }
  // Kachel k bauen (in Häppchen) → Eintrag oder null
  *bauen(k) {
    const orte = this.je.get(k); if (!orte?.length) return null;
    const A = atlas(this.sparsam), Z = A.zellen, krieg = !!this.krieg(), bau = new Bau(), y0 = (x, z) => this.gelaende.terrainAn(x, z);
    const wahl = (f, x, z, s) => { const l = A.motive(f); return Z.get(l[Math.floor(hash(x, z, s) * l.length) % l.length].id); };
    const aushang = (x, z, s) => krieg && hash(x, z, s + 9) < 0.45 ? wahl('k', x, z, s) : wahl('p', x, z, s);
    const grau = Z.get('grau'), weiss = Z.get('weiss'), gruen = Z.get('gruen'), holz = Z.get('holz'), dunkel = Z.get('dunkel');
    let n = 0; const lat = [], zl = [];   // [Laternennummer bzw. Zaunstück, erste Ecke, Ende] der Laternenplakate bzw. Zaunplanen
    for (const o of orte) {
      if (++n % 20 === 0) yield;
      const y = y0(o.x, o.z);
      if (o.art === 'plane') {   // 18.12. Gregor: „die Plakate an umgefahrenen Zäunen bleiben stehen“ – liegt das Zaunstück, fehlt die Plane
        if (o.zk != null && this.zaeune?.weg?.[o.zk]) continue;
        const v0 = bau.p.length / 3; bau.tafel([o.x, y + o.y0 + o.h / 2, o.z], o.nx, o.nz, o.b, o.h, wahl('b', o.x, o.z, 6), weiss, 0.045); if (o.zk != null) zl.push([o.zk, v0, bau.p.length / 3]);
      }
      else if (o.art === 'gross') {   // 18/1 auf zwei Stelzen, grauer Rahmen, Rückseite grau
        const tx = o.nz, tz = -o.nx, B = 3.56, H = 2.52, u = 1.1;
        for (const s of [-1.15, 1.15]) bau.quader([o.x + tx * s - o.nx * 0.18, y + (u + H) / 2, o.z + tz * s - o.nz * 0.12], 0.12, u + H, 0.12, grau);
        bau.tafel([o.x - o.nx * 0.05, y + u + H / 2, o.z - o.nz * 0.05], o.nx, o.nz, B + 0.16, H + 0.16, grau, grau, 0.0);   // Rahmen und Rückwand 5 cm hinter dem Plakat (sonst flimmern beide)
        bau.tafel([o.x, y + u + H / 2, o.z], o.nx, o.nz, B, H, wahl('g', o.x, o.z, 7), null, 0.0);
      } else if (o.art === 'laterne') {   // zwei Plakate Rücken an Rücken am Mast, mit Holzleisten
        if (o.li >= 0 && this.umgeknickt()?.has(o.li)) continue;   // Laterne liegt schon
        const v0 = bau.p.length / 3;
        const m = [o.x, y + 2.35, o.z];
        bau.tafel(m, o.nx, o.nz, 0.6, 0.85, aushang(o.x, o.z, 8), { ...aushang(o.x + 1, o.z, 8), papier: true }, 0.11, 2);
        for (const t of [-0.44, 0.44]) bau.quader([o.x, y + 2.35 + t, o.z], Math.abs(o.nz) * 0.64 + 0.04, 0.03, Math.abs(o.nx) * 0.64 + 0.04, holz);
        if (o.li >= 0) lat.push([o.li, v0, bau.p.length / 3]);
      } else if (o.art === 'aufsteller') {   // A-Ständer 0,6 × 1,0 m, Kreidetafel oder Plakat
        const f = hash(o.x, o.z, 10) < 0.5, zelle = f ? Z.get(hash(o.x, o.z, 11) < 0.5 ? 'mittag' : 'brezen') : wahl('p', o.x, o.z, 12), a = 0.22, H = 0.98;
        for (const s of [1, -1]) {
          const nx = o.nx * s, nz = o.nz * s, u = [o.x + nx * a, y + 0.02, o.z + nz * a], ob = [o.x + nx * 0.02, y + H, o.z + nz * 0.02], L = Math.hypot(a - 0.02, H), n3 = [nx * H / L, (a - 0.02) / L, nz * H / L];
          bau.schraeg(u, ob, n3, 0.6, s > 0 ? zelle : dunkel, s > 0 ? 2 : 0);
        }
      } else if (o.art === 'litfass') {   // Säule 2,7 m, Plakatrundum, Sockel und Kappe grün
        bau.saeule([o.x, y + 0.35, o.z], 0.62, 2.35, Z.get(krieg ? 'litfass_k' : 'litfass'), this.sparsam ? 8 : 12);
        const sz = this.sparsam ? 8 : 12, flach = { ...gruen, u1: gruen.u0 + 1e-4, v1: gruen.v0 + 1e-4 };   // einfarbig: Zelle auf einen Punkt
        bau.saeule([o.x, y, o.z], 0.7, 0.35, flach, sz, 0); bau.deckel([o.x, y + 0.35, o.z], 0.7, gruen, sz);   // Sockel
        bau.saeule([o.x, y + 2.7, o.z], 0.78, 0.22, flach, sz, 0); bau.deckel([o.x, y + 2.92, o.z], 0.78, gruen, sz); bau.deckel([o.x, y + 2.7, o.z], 0.78, gruen, sz, false);   // Gesims, auch von unten zu
        bau.saeule([o.x, y + 2.92, o.z], 0.35, 0.3, flach, sz, 0); bau.deckel([o.x, y + 3.22, o.z], 0.35, gruen, sz);   // Knauf
      }
    }
    if (!bau.i.length) return null;
    const mat = this.material(); this.U.uKrieg.value = krieg ? 1 : 0;
    const netz = bau.netz(mat); netz.name = 'werbung'; netz.castShadow = true; netz.receiveShadow = true; this.scene.add(netz);
    const e = { netz, dreiecke: bau.i.length / 3, orte: orte.length, lat, zl }; this.gebaut.set(k, e); return e;
  }
  // 13.12. Gregor: knickt ein Panzer eine Laterne um, verschwindet ihr Plakat (Ecken auf einen Punkt gelegt); beim nächsten Bau der Kachel fehlt es ganz
  laterneUm(li) {
    for (const e of this.gebaut.values()) for (const [l, a, b] of e.lat ?? []) {
      if (l !== li) continue;
      const pos = e.netz.geometry.attributes.position; for (let v = a; v < b; v++) pos.setXYZ(v, pos.getX(a), pos.getY(a), pos.getZ(a)); pos.needsUpdate = true;
    }
  }
  // 18.12. Zaunplanen: ist seit dem letzten Blick ein Zaunstück umgefallen, verschwindet seine Plane (wie laterneUm); jeden Bildschritt aufrufen (billig: nur bei neuer Zaunversion)
  zaeunePruefen() {
    const Z = this.zaeune; if (!Z || Z.version === this.zaunV) return; this.zaunV = Z.version;
    for (const e of this.gebaut.values()) {
      let neu = false; const pos = e.netz.geometry.attributes.position;
      for (const [zk, a, b] of e.zl ?? []) if (Z.weg?.[zk] && pos.getX(a + 1) !== pos.getX(a)) { for (let v = a; v < b; v++) pos.setXYZ(v, pos.getX(a), pos.getY(a), pos.getZ(a)); neu = true; }
      if (neu) pos.needsUpdate = true;
    }
  }
  entladen(k) { const e = this.gebaut.get(k); if (!e) return; this.gebaut.delete(k); this.scene.remove(e.netz); e.netz.geometry.dispose(); }
  get dreiecke() { return [...this.gebaut.values()].reduce((a, e) => a + e.dreiecke, 0); }
}
