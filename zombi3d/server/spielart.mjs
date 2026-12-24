// 0.69.0 Zwei Spielarten, ein Schalter (Verwaltung, Kopfzeile): „Zombieapokalypse“ und „Krieg“. Hier steht, was es im Krieg in der Verwaltung nicht gibt
// und was dort anders heißt. Ausgeblendetes bleibt gespeichert und ist beim Zurückschalten wieder da.
const LEVEL_AUS = ['grund', 'jeSpieler', 'hoechstens', 'lp', 'schaden', 'tempo', 'sicht', 'horde', 'hordeStart', 'hordeAbstand', 'hordeDauer',
  'aufgaben', 'aufgabenBelohnung', 'aufgabenUmfang', 'aufgabenPause', 'ansteckung', 'ansteckChance', 'ansteckMinuten', 'ansteckFolge', 'verwandlung',
  'bogen', 'bogenTage', 'bogenMenschen', 'bogenBenzin', 'tagruhe', 'tagDraussen', 'milRuhe', 'milFall', 'milAngriff'];
const GRUPPEN_AUS = ['spielart', 'gegner', 'barrikaden', 'evakuierung', 'geheimnisse', 'boss'];
const FELDER_AUS = {
  kampf: ['rumpfTeiler'],
  punkte: ['aufgabe', 'brett', 'zettel', 'andenken', 'fund', 'evak'], funde: ['bretter'], fahrzeuge: ['laerm', 'scheibe'],
  zeit: ['wirkung', 'sichtOhne', 'sichtLampe', 'horde'], sprache: ['redenLockt'], ton: ['zombies', 'stoehnen', 'zombieSchritte', 'stimmenMax'],
};
const TOENE_AUS = ['tuerSchlag', 'brettSchlag', 'scheibeSchlag', 'menschGebissen', 'annageln', 'durchsage'];   // dazu die ganze Gruppe „Zombies“
// neue Namen und Erklärungen für alles, was in beiden Spielarten gebraucht wird
const ANDERS = {
  'level.milPanzer': { name: 'Panzer an den Posten feuern auf den Gegner', hilfe: 'sobald feindliche Truppen in der Nähe sind' },
  'level.milSterblich': { name: 'Der Gegner kann die Wachen töten', hilfe: 'ist keine Wache mehr da, ist der Posten gefallen' },
  'level.milVor': { name: 'Panzer fahren dem Gegner entgegen', hilfe: 'danach fahren sie zurück' },
  'level.menschen': { hilfe: 'Zivilisten in der Nähe des Startplatzes; sie fliehen vor Einschlägen; 0 = keine' },
  'level.autoFlucht': { name: 'Autos werden verlassen', hilfe: 'Chance, dass Insassen anhalten und weglaufen; 0 = nie' },
  'kampf.nurKopf': { name: 'Kopfschuss tötet sofort', hilfe: 'Schüsse in Rumpf und Beine zählen voll' },
  'punkte.zombie': { name: 'Gegner ausgeschaltet' },
  'zufallsfunde.zombie': { name: 'Fund bei einem ausgeschalteten Gegner', hilfe: 'Munition oder Verband liegt beim Körper; 0 = aus' },
  'zufallsfunde.daempfer': { hilfe: 'Anteil an den Funden in Fahrzeugen und Verstecken' },
  'fahrzeuge.walzen': { name: 'Panzer walzt Autos platt', hilfe: 'aus: der Panzer lässt Autos ganz' },
  'fahrzeuge.ueberfahren': { hilfe: 'Autos und Unimog; Wirkung beim Überfahren von Gegnern' },
  'fahrzeuge.wandLoecher': { name: 'Granaten reißen Löcher in Hauswände', hilfe: 'begehbare Häuser: man kann hindurchgehen und -schießen; nie am Safehouse' },
  'bots.wache': { hilfe: 'solange Inventar, Menü oder Chat offen sind, bleibt die Figur stehen und ein Bot sichert sie; beim Schließen übernimmt der Spieler sofort wieder' },
  'ton.schritteLaut': { hilfe: 'Mitspieler (beim Rennen lauter), die eigenen leise' },
  'waffe.laerm': { hilfe: 'so weit sind die Schüsse zu hören; 0 = unhörbar' },
};
const TON_ANDERS = { holzBruch: { name: 'Holz bricht' } };
const anders = (bereich, f) => ({ ...f, ...ANDERS[`${bereich}.${f.k}`] });
// Felder filtern; Zwischenüberschriften (titel) wandern zum ersten Feld, das vom Abschnitt übrig bleibt
function felder(liste, aus, bereich) {
  const neu = []; let titel = null, gezeigt = null;
  for (const f of liste) {
    if (f.titel) titel = f.titel;
    if (aus.includes(f.k)) continue;
    const g = anders(bereich, f); delete g.titel; if (titel && titel !== gezeigt) g.titel = gezeigt = titel;
    neu.push(g);
  }
  return neu;
}
// Beschreibung für die Verwaltungsseite (server/einstellungen.mjs beschreibung) passend zur Spielart
export function fuerSpielart(b, art) {
  if (art !== 'gefecht') return { ...b, spielart: 'zombies', gruppen: b.gruppen.filter(g => g.id !== 'spielart' && g.id !== 'truppen') };
  return { ...b, spielart: 'gefecht',
    levelFelder: felder(b.levelFelder, LEVEL_AUS, 'level'),
    gruppen: b.gruppen.filter(g => !GRUPPEN_AUS.includes(g.id)).map(g => ({ ...g, felder: felder(g.felder, FELDER_AUS[g.id] ?? [], g.id) })),
    waffenListe: b.waffenListe.map(w => ({ ...w, felder: w.felder.map(f => anders('waffe', f)) })),
    schussTonAuswahl: b.schussTonAuswahl.filter(t => !TOENE_AUS.includes(t.id) && !/zombie|barrikade/i.test(t.name)).map(t => ({ ...t, ...TON_ANDERS[t.id] })),
    tonKatalog: b.tonKatalog.filter(t => t.gruppe !== 'Zombies' && !TOENE_AUS.includes(t.id)).map(t => ({ ...t, ...TON_ANDERS[t.id] })) };
}
// Laufzeitwerte: im Krieg ist alles aus, was Zombies voraussetzt (unabhängig von den gespeicherten Werten)
export function kriegLaufzeit(r) {
  return { ...r, spielart: 'gefecht', zombiesGrund: 0, zombiesJeSpieler: 0, hordeJeSpieler: 0, aufgabenAnzahl: 0, quizChance: r.quizChance,
    boss: { ...r.boss, an: false }, evak: { ...r.evak, an: false }, bogen: { ...r.bogen, an: false }, ansteckung: { ...r.ansteckung, an: false }, tagruhe: { ...r.tagruhe, an: false },
    barrikaden: { ...r.barrikaden, an: false, bots: false, kiste: 0 }, geheim: { ...r.geheim, an: false }, vorrat: r.vorrat && { ...r.vorrat, bretter: 0 },
    militaer: { ...r.militaer, angriff: 0, fall: false, ruhe: 0 },
    ton: { ...r.ton, radio: { ...r.ton.radio, ansagenAn: false } } };   // die Eilmeldungen handeln von der Zombieapokalypse
}
