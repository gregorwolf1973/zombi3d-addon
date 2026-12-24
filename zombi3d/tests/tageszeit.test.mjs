// Tag und Nacht (0.24.0): Zeitrechnung, Übergänge, Einstellungen (auch alte Datei), Serveruhr, Zombie-Sicht und Horden nachts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stundeNach, dunkel, sonnenstand, licht, zeitCfg, uhrText, nachtSicht, unbeleuchtetHell, ZEIT_VORGABE , nachtTiefe } from '../gemeinsam/tageszeit.mjs';
import { Tageszeit } from '../server/tageszeit.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen, bereinige, zeitUmstellen, grundwerte, laufzeit, GRUPPEN } from '../server/einstellungen.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

const C = zeitCfg();
const nah = (a, b, e = 1e-9, t = '') => assert.ok(Math.abs(a - b) <= e, `${t} ${a} ≠ ${b}`);


// 18.12.: die Nacht ist nicht mehr durchgehend gleich dunkel (nachtTiefe) – finsterster Augenblick der Nacht 1 (eine der ganz finsteren Nächte)
const finster = c => { let best = null; for (let h = 23.5; h < 27.5; h += 0.05) { const abs = 24 + h, l = licht(h % 24, c, undefined, abs); if (!best || l.nachtStaerke > best.s) best = { s: l.nachtStaerke, h: h % 24, abs }; } return best; };
const lichtFinster = (c, h, abs) => licht(h, c, undefined, abs);

test('Zeitrechnung: 45 min = 24 Spielstunden, Start 15:00, Umlauf um Mitternacht', () => {
  assert.deepEqual(C, { tagMinuten: 45, startStunde: 15, nachtBeginn: 23.5, nachtEnde: 3.5, nachtDunkel: 100 }); assert.deepEqual(C, ZEIT_VORGABE);
  nah(stundeNach(0, C), 15); nah(stundeNach(45 * 60 / 24, C), 16, 1e-9, '1 Spielstunde = 112,5 s');
  nah(stundeNach(45 * 60, C), 15, 1e-9, 'voller Tag'); nah(stundeNach(9 * 45 * 60 / 24, C), 0, 1e-9, '15:00 + 9 h = 0:00');
  assert.equal(uhrText(15), '15:00'); assert.equal(uhrText(21.5), '21:30'); assert.equal(uhrText(23.999), '23:59'); assert.equal(uhrText(24), '00:00'); assert.equal(uhrText(-1), '23:00');
  nah(stundeNach(60, zeitCfg({ tagMinuten: 24 * 60 })), 15 + 1 / 60, 1e-9, '24-h-Tag in Echtzeit');
});

test('Dunkelheit: Tag 0, Nacht 1, Dämmerung 3 Spielstunden davor/danach (24.12.), Übergang stetig', () => {
  for (const h of [9, 12, 15, 18, 20, 20.49]) assert.equal(dunkel(h, C), 0, h + ' Uhr hell');
  for (const h of [23.5, 23.9, 0, 2, 3, 3.49, 3.5]) assert.equal(dunkel(h, C), 1, h + ' Uhr Nacht');
  nah(dunkel(22, C), 0.5, 1e-9, 'Mitte der Abenddämmerung'); nah(dunkel(5, C), 0.5, 1e-9, 'Mitte der Morgendämmerung');
  assert.equal(dunkel(6.5, C), 0); assert.equal(dunkel(20.5, C), 0);
  let max = 0, vor = dunkel(0, C); for (let h = 0.001; h <= 24; h += 0.001) { const d = dunkel(h, C); max = Math.max(max, Math.abs(d - vor)); vor = d; }
  assert.ok(max < 0.01, 'kein Sprung (größte Stufe ' + max + ')');
  assert.equal(dunkel(5, zeitCfg({ nachtBeginn: 3, nachtEnde: 3 })), 0, 'Nachtbeginn = Nachtende: keine Nacht');
  assert.equal(dunkel(23, zeitCfg({ nachtBeginn: 2, nachtEnde: 4 })), 0, 'Nacht ohne Mitternacht (2–4 Uhr)'); assert.equal(dunkel(3, zeitCfg({ nachtBeginn: 2, nachtEnde: 4 })), 1);
});

test('Sonne: Ost → Süd → West, höchster Stand mittags, Licht ohne Sprünge; nachts Mond', () => {
  const morgens = sonnenstand(5.5, C), mittag = sonnenstand(13.5, C), abends = sonnenstand(21.5, C);
  assert.ok(morgens.richtung[0] > 0.8 && abends.richtung[0] < -0.8, 'Osten morgens, Westen abends'); assert.ok(mittag.hoehe > 1.0, 'mittags hoch');
  assert.ok(mittag.hoehe > morgens.hoehe && mittag.hoehe > abends.hoehe);
  let vor = licht(0, C), maxI = 0, maxF = 0;
  for (let h = 0.01; h <= 24; h += 0.01) {
    const l = licht(h, C); maxI = Math.max(maxI, Math.abs(l.sonnenI - vor.sonnenI), Math.abs(l.hemiI - vor.hemiI));
    for (let i = 0; i < 3; i++) maxF = Math.max(maxF, Math.abs(l.himmel[i] - vor.himmel[i]), Math.abs(l.hemiOben[i] - vor.hemiOben[i]));
    vor = l;
  }
  assert.ok(maxI < 0.08 && maxF < 0.03, `weicher Verlauf (Licht ${maxI}, Farbe ${maxF})`);
  const F = finster(C), tag = licht(15, C), nacht = lichtFinster(C, F.h, F.abs), abend = licht(21, C);
  assert.ok(tag.sonnenI > 1.5 && tag.hemiI > 1.3 && tag.nebelF === 1); assert.ok(nacht.sonnenI > 0.1 && nacht.sonnenI < 0.3, 'wenig Mondlicht'); assert.ok(nacht.hemiI > 0.2 && nacht.hemiI < 0.3 && nacht.nebelF <= 0.4 + 1e-9);
  assert.ok(nacht.himmel.every((v, i) => v < tag.himmel[i] / 3), 'Nachthimmel dunkel'); assert.ok(abend.himmel[0] > abend.himmel[2], 'Abendrot: rot vor blau');
  assert.ok(Math.abs(licht(22, C).sonnenI) < 0.7 && licht(2, C).richtung[1] > 0.5, 'Mond steht um 2 Uhr hoch (0.99.261 wandert er)');
  const kalt = licht(2, C); assert.ok(kalt.sonnenFarbe[2] > kalt.sonnenFarbe[0], 'Mond bläulich');
});

test('Nachtdunkelheit: Vorgabe dunkel, 0 % = helle Nacht wie bis 0.28, dazwischen stetig, am Tag ohne Wirkung', () => {
  const F = finster(C), bei = (p, h = F.h) => licht(h, zeitCfg({ nachtDunkel: p }), undefined, h === F.h ? F.abs : undefined);
  const alt = bei(0), halb = bei(50), neu = bei(100);
  nah(alt.sonnenI, 0.75); nah(alt.hemiI, 0.55); nah(alt.nebelF, 0.55); alt.himmel.forEach((v, i) => nah(v, [0.03, 0.045, 0.1][i]));
  nah(neu.sonnenI, 0.2); nah(neu.hemiI, 0.25); nah(neu.nebelF, 0.4); assert.ok(neu.himmel.every((v, i) => v < alt.himmel[i] / 2));
  for (const k of ['sonnenI', 'hemiI', 'nebelF']) assert.ok(halb[k] > neu[k] && halb[k] < alt[k], k);
  assert.deepEqual({ ...bei(0, 13), nachtStaerke: bei(100, 13).nachtStaerke }, bei(100, 13), 'am Tag gleich');
  assert.equal(zeitCfg({ nachtDunkel: 500 }).nachtDunkel, 100); assert.equal(zeitCfg({ nachtDunkel: -1 }).nachtDunkel, 0);
  assert.equal(unbeleuchtetHell(0, 1), 1); assert.equal(unbeleuchtetHell(1, 0), 1); nah(unbeleuchtetHell(1, 1), 0.25);
  // Verwaltung → Spielzeit: live an die Clients
  const e = ausOptionen(); const z = new Tageszeit(e, () => 0); assert.equal(z.nachricht().nd, 100);
  const vorher = e.zeit; e.zeit = { ...e.zeit, nachtDunkel: 20 }; assert.equal(z.geaendert(vorher), true); assert.equal(z.nachricht().nd, 20);
  assert.equal(laufzeit(bereinige({ zeit: { nachtDunkel: 35 } })).zeit.nachtDunkel, 35);
});

test('Einstellungen: Gruppe „zeit“, Grenzen, alte Datei ohne Zeit lädt mit Vorgaben, Laufzeitform', () => {
  assert.ok(GRUPPEN.some(g => g.id === 'zeit'));
  const g = grundwerte(); assert.deepEqual({ ...g.zeit }, { tagMinuten: 45, startStunde: 15, nachtBeginn: 23.5, nachtEnde: 3.5, nachtDunkel: 100, anhalten: false, wirkung: true, sichtOhne: 45, sichtLampe: 130, horde: 130 });
  const alt = { ...g }; delete alt.zeit; const geladen = bereinige(alt); assert.equal(geladen.zeit.tagMinuten, 45, 'alte Datei ohne zeit');
  assert.equal(bereinige({ zeit: { tagMinuten: 99999, startStunde: -4, nachtBeginn: 'x', sichtOhne: 1, anhalten: 'ja' } }).zeit.tagMinuten, 1440);
  const b = bereinige({ zeit: { tagMinuten: 0, startStunde: 30, nachtBeginn: 'x', sichtOhne: 1, anhalten: 'ja' } }).zeit;
  assert.equal(b.tagMinuten, 1); assert.equal(b.startStunde, 24); assert.equal(b.nachtBeginn, 23.5); assert.equal(b.sichtOhne, 10); assert.equal(b.anhalten, false);
  assert.equal(bereinige({ zeit: { tagMinuten: 30 } }, { zeit: { startStunde: 8 } }).zeit.startStunde, 8, 'Teiländerung behält alte Werte');
  const l = laufzeit(bereinige({ zeit: { sichtOhne: 50, horde: 200 } })); assert.equal(l.zeit.sichtOhne, 0.5); assert.equal(l.zeit.horde, 2); assert.equal(l.zeit.sichtLampe, 1.3);
  assert.equal(ausOptionen({ zeit_start: 2, zeit_anhalten: true }).zeit.anhalten, true);
});

test('Serveruhr: läuft nach Vorgabe, späte Beitretende bekommen denselben Stand, Änderungen ohne Sprung', () => {
  let t = 1000; const e = ausOptionen(); const z = new Tageszeit(e, () => t);
  nah(z.stunde(), 15); t += 112500; nah(z.stunde(), 16, 1e-9, 'nach 112,5 s'); t += 45 * 60000 - 112500; nah(z.stunde(), 15, 1e-9, 'nach 45 min wieder 15:00');
  const n = z.nachricht(); nah(n.h, 15); nah(n.r, 24 / 45 / 60, 1e-12); assert.equal(n.nb, 23.5); assert.equal(n.ne, 3.5);
  t += 3 * 60 * 1000; const h1 = z.stunde();   // 3 min = 1,6 Spielstunden
  const vorher = e.zeit; e.zeit = { ...e.zeit, tagMinuten: 90 }; assert.equal(z.geaendert(vorher), true);
  nah(z.stunde(), h1, 1e-9, 'Tempowechsel ohne Sprung'); t += 90 * 60000 / 24; nah((z.stunde() - h1 + 24) % 24, 1, 1e-9, 'jetzt 1 Spielstunde in 3,75 min');
  const h2 = z.stunde(), v2 = e.zeit; e.zeit = { ...e.zeit, anhalten: true }; z.geaendert(v2); t += 600000; nah(z.stunde(), h2, 1e-9, 'angehalten'); assert.equal(z.nachricht().r, 0);
  const v3 = e.zeit; e.zeit = { ...e.zeit, anhalten: false, startStunde: 2 }; z.geaendert(v3); nah(z.stunde(), 2, 1e-9, 'neue Startzeit stellt die Uhr'); assert.equal(z.dunkel(), 1);
  assert.equal(z.geaendert(e.zeit), false, 'nichts geändert'); z.neuStart(); nah(z.stunde(), 2, 1e-9, 'Neustart des Levels = Startzeit');
  z.stellen(15); t += 500; assert.equal(z.dunkel(), 0);
});

test('Zombie-Sicht nachts: ohne Licht kürzer, mit Lampe weiter, am Tag unverändert; Horden häufiger', () => {
  const w = { sichtOhne: 0.45, sichtLampe: 1.3 };
  assert.equal(nachtSicht(0, false, w), 1); nah(nachtSicht(1, false, w), 0.45); nah(nachtSicht(1, true, w), 1.3); nah(nachtSicht(0.5, false, w), 0.725);
  const e = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_anhalten: true, zeit_start: 15 });
  const s = new ZombieSystem({ welt, einst: e }); s.nachschubAn = false; s.tageszeit = new Tageszeit(e);
  const { x: x0, z: z0 } = offenerPlatz(14); e.zombieSichtM = 10;   // Sicht 10 m: tags 10, nachts ohne Licht 4,5, mit Lampe 13
  const zeige = (stunde, abstand, lampe) => {
    s.tageszeit.stellen(stunde); s.liste.clear();
    const zo = s.spawn(x0, z0, 0); zo.blick = 0; zo.steht = true; zo.wechsel = 99;
    s.schritt(0.05, new Map([['a', { x: x0, z: z0 + abstand, anim: 'gehen', ebene: 0, lampe }]]), () => {});
    return zo.ziel === 'a';
  };
  assert.equal(zeige(15, 8, false), true, 'tags 8 m: gesehen'); assert.equal(zeige(15, 12, false), false, 'tags 12 m: außer Sicht');
  assert.equal(zeige(2, 8, false), false, 'nachts ohne Licht 8 m: nicht gesehen (Sicht 4,5 m)');
  assert.equal(zeige(2, 4, false), true, 'nachts ohne Licht 4 m: gesehen');
  assert.equal(zeige(2, 12, true), true, 'nachts mit Lampe 12 m: gesehen (Sicht 13 m)'); assert.equal(zeige(15, 12, true), false, 'tags hilft die Lampe nicht');
  e.zeit = { ...e.zeit, wirkung: false }; assert.equal(zeige(2, 8, false), true, 'Wirkung aus: wie am Tag');
  e.zeit = { ...e.zeit, wirkung: true };
  s.tageszeit.stellen(15); nah(s.tageszeit.hordeFaktor(), 1); s.tageszeit.stellen(2); nah(s.tageszeit.hordeFaktor(), 1.3); s.tageszeit.stellen(22); nah(s.tageszeit.hordeFaktor(), 1.15, 1e-6);
  const e2 = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 5, zeit_anhalten: true, zeit_start: 2 }); const s2 = new ZombieSystem({ welt, einst: e2 }); s2.nachschubAn = false; s2.tageszeit = new Tageszeit(e2);
  s2.hordeT = 130; const st = new Map([['a', { x: x0, z: z0, anim: 'stehen', ebene: 0 }]]);
  for (let i = 0; i < 200; i++) s2.schritt(0.05, st, () => {});   // 10 s Spielzeit in voller Nacht
  nah(s2.hordeT, 130 - 13, 0.01, 'Horden-Wartezeit läuft nachts 1,3-mal schneller');
});

test('18.12. Nachtverlauf: abends dämmrig, finster nur kurz und nicht jede Nacht, langes Morgengrauen', () => {
  const c = zeitCfg(); let ganz = 0, halb = 0;
  for (let n = 0; n < 12; n++) {
    const werte = []; for (let h = 23.5; h < 27.5; h += 0.05) werte.push([h % 24, nachtTiefe(h % 24, c, n * 24 + h)]);
    const max = Math.max(...werte.map(w => w[1])), finsterH = werte.filter(w => w[1] > 0.9).length * 0.05;
    if (max > 0.95) { ganz++; assert.ok(finsterH <= 1.6, `Nacht ${n}: höchstens ~1,5 Spielstunden finster (${finsterH})`); } else { halb++; assert.ok(max >= 0.6 && max <= 0.85, `Nacht ${n}: Spitze ${max}`); }
    for (const [h, v] of werte) { if (h >= 22 && h < 23) assert.ok(v < 0.6, `Nacht ${n} ${h}: abends dämmrig`); if (h >= 3.5 && h < 5.5) assert.ok(v < 0.45, `Nacht ${n} ${h}: Morgengrauen`); }
  }
  assert.ok(ganz >= 3 && halb >= 3, `abwechselnd (${ganz} finster, ${halb} heller)`);
  assert.equal(nachtTiefe(13, c, 13), nachtTiefe(13, c, 37), 'am Tag ohne Bedeutung');
});

test('24.12. gespeicherte alte Vorgabe der Nacht wird einmal umgestellt, eigene Zeiten bleiben; die Sonne erlischt tief am Himmel', () => {
  const alt = zeitUmstellen({ zeit: { nachtBeginn: 22, nachtEnde: 5.5, tagMinuten: 60 } }); assert.deepEqual([alt.zeit.nachtBeginn, alt.zeit.nachtEnde, alt.zeit.tagMinuten], [23.5, 3.5, 60]);
  assert.equal(zeitUmstellen({ zeit: { nachtBeginn: 21, nachtEnde: 5.5 } }).zeit.nachtBeginn, 21); assert.equal(zeitUmstellen({ zeit: { nachtBeginn: 22, nachtEnde: 5.5 }, zeitStand: 1 }).zeit.nachtBeginn, 22, 'nur einmal');
  assert.equal(bereinige({}).zeitStand, 1);
  for (const h of [5.05, 21.95]) { const s = sonnenstand(h, C).hoehe * 180 / Math.PI; assert.ok(s > 3 && s < 11, `Sonnenhöhe beim Wechsel zum Mond ${s.toFixed(1)}°`); }
});
