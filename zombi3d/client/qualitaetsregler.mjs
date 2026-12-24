// E8: automatische Grafikstufe – reine Logik ohne three.js (im Test ohne Browser prüfbar, tests/qualitaet.test.mjs).
// Die Stufen sind so gewählt, dass ein Wechsel keinen Shader neu baut: nur Zahlen ändern sich (Pixelverhältnis, Nebel/Sichtweite, Größe und Takt der Schattenkarte,
// Zahl der Gras-Instanzen, Pflanzenradius, Partikelzahl, Animations-Detail). „Schatten aus“ heißt in der Automatik: die Schattenkarte wird einmal leer gezeichnet und
// ruht dann (client/szene.mjs) – das Licht bleibt Schattenwerfer, die Programme bleiben dieselben.

// Stufe 0 = beste. schattenTakt: Schattenkarte jedes n-te Bild neu (0 = ruht leer); gras = Anteil der Gras-Instanzen; radius = Faktor auf den Nahbereich von Bäumen/Pflanzen;
// nach = Nachbearbeitung (0 keine, 1 Bloom nur bei sichtbarem Feuer, 2 GTAO + Bloom + Vignette; client/nachbild.mjs – ab Stufe 2 der Automatik aus); effekte = Faktor auf Partikel und Blutspritzer; wolken: false = Himmel ohne Wolken; anim = Faktor auf die Entfernungen der Zombie-Animation; vollN = so viele Zombies mit voller Bildrate; schattenN = Zombies mit Schatten
export const AUTO_STUFEN = [
  { nach: 2, pixel: 2, sicht: 720, schattenKarte: 2048, schattenTakt: 1, gras: 1, radius: 1, effekte: 1, anim: 1, vollN: 14, schattenN: 14, fenster: 2 },
  { nach: 1, pixel: 1.5, sicht: 480, schattenKarte: 1024, schattenTakt: 1, gras: 1, radius: 1, effekte: 1, anim: 1, vollN: 14, schattenN: 14, fenster: 2 },   // entspricht „mittel“
  { pixel: 1.25, sicht: 400, schattenKarte: 1024, schattenTakt: 2, gras: 0.7, radius: 0.9, effekte: 0.8, anim: 0.85, vollN: 12, schattenN: 10, fenster: 2 },
  { pixel: 1, sicht: 330, schattenKarte: 1024, schattenTakt: 2, gras: 0.45, radius: 0.75, effekte: 0.6, anim: 0.7, vollN: 10, schattenN: 8, fenster: 2 },
  { pixel: 1, sicht: 260, schattenKarte: 1024, schattenTakt: 0, gras: 0.25, radius: 0.6, effekte: 0.45, anim: 0.6, vollN: 8, schattenN: 0, lodAb: 14, fenster: 1 },
  { pixel: 0.75, sicht: 200, schattenKarte: 1024, schattenTakt: 0, gras: 0, radius: 0.5, effekte: 0.3, anim: 0.5, vollN: 6, schattenN: 0, wolken: false, lodAb: 10, fenster: 1 },
];
export const AUTO_START = 1;
// 0.99.78 Tablet/Handy (Gregor: „Touch reagiert verzögert“ – jede lange Bildzeit verzögert jede Eingabe): ohne gemerkte Stufe bei Pixel 1 beginnen, früher und schon unter 45 Bildern/s herunterschalten
export const AUTO_START_TOUCH = 3, REGLER_TOUCH = { runterFps: 45, runterNach: 1.5 };
const FEST_ZUSATZ = { fenster: 2, schattenTakt: 1, gras: 1, radius: 1, effekte: 1, anim: 1, vollN: 14, schattenN: 14 };
// feste Stufe (einstellungen.mjs QUALITAET) um die neuen Werte ergänzt
// fenster (0.99.0): Blick durch die Fenster – 2 Schein-Zimmer mit Vorhängen/Möbeln und durchsichtiges Glas bis 30 m, 1 nur Raumkasten und Glas bis 20 m (Tablet), 0 aus (client/fensterzimmer.mjs)
// feste Stufe „niedrig“ (Schatten aus, Tablet): wie die schwächeren Stufen der Automatik – weniger voll animierte Zombies, früher die Fernstufe, weniger Gras/Effekte/Kacheln (0.46.0)
const NIEDRIG_ZUSATZ = { fenster: 1, gras: 0.45, radius: 0.75, effekte: 0.6, anim: 0.6, vollN: 6, lodAb: 10 };   // lodAb (0.53.0): ab so vielen m die vereinfachten Zombies
export const festStufe = q => ({ ...FEST_ZUSATZ, ...(q.schatten === false ? NIEDRIG_ZUSATZ : null), ...q, schattenTakt: q.schatten === false ? 0 : 1, schattenN: q.schatten === false ? 0 : 14 });

export const REGLER_VORGABE = {
  runterFps: 40, hochFps: 55,   // unter 40 Bilder/s herunter, über 55 vorsichtig wieder hoch
  glaettung: 1.0,               // s: Zeitkonstante des gleitenden Mittels der Bildzeit
  runterNach: 3, hochNach: 12,  // s: so lange muss die Bedingung ununterbrochen gelten
  ruhe: 2.5,                    // s nach einem Wechsel nicht messen (Ruckler durch den Wechsel selbst)
  rueckfallZeit: 40,            // s: fällt die Stufe so bald nach einem Hochschalten wieder, war das Hochschalten falsch → länger warten
  hochMax: 300,                 // s: Obergrenze der verlängerten Wartezeit
  aussetzer: 0.4,               // s: längere Bilder zählen nicht (Tab im Hintergrund, Nachladen)
};

export class QualitaetsRegler {
  constructor(anzahl = AUTO_STUFEN.length, start = AUTO_START, vorgabe = {}) {
    this.o = { ...REGLER_VORGABE, ...vorgabe }; this.anzahl = anzahl; this.basis = { runterFps: this.o.runterFps, hochFps: this.o.hochFps };
    this.stufe = Math.min(anzahl - 1, Math.max(0, Math.round(Number(start)) || 0));
    this.ms = 0; this.ruheT = this.o.ruhe; this.unterT = 0; this.ueberT = 0; this.seitHoch = Infinity; this.hochNach = this.o.hochNach;
  }
  get fps() { return this.ms > 0 ? 1000 / this.ms : 0; }
  // 0.99.35 Bildbegrenzung (Gregor 7.12.): mit Grenze g Bilder/s hält die Automatik die Grenze mit der besten Stufe – höher, solange g fast erreicht wird
  // (95 %), herunter unter 80 % von g; ohne Grenze (0) die Vorgabe
  grenze(g) { const V = this.basis; this.o.runterFps = g > 0 ? Math.min(V.runterFps, g * 0.8) : V.runterFps; this.o.hochFps = g > 0 ? Math.min(V.hochFps, g * 0.95) : V.hochFps; this.unterT = 0; this.ueberT = 0; }
  // dt = echte Dauer des letzten Bildes in s. Rückgabe: neue Stufe (Zahl), wenn gewechselt werden soll, sonst null
  messen(dt) {
    const o = this.o;
    if (!(dt > 0) || dt > o.aussetzer) { this.unterT = 0; this.ueberT = 0; return null; }
    this.seitHoch += dt;
    if (this.ruheT > 0) { this.ruheT -= dt; this.ms = 0; return null; }
    const ms = dt * 1000; this.ms = this.ms ? this.ms + (ms - this.ms) * Math.min(1, dt / o.glaettung) : ms;
    const fps = 1000 / this.ms;
    this.unterT = fps < o.runterFps ? this.unterT + dt : 0;
    this.ueberT = fps > o.hochFps ? this.ueberT + dt : 0;
    if (this.unterT >= o.runterNach && this.stufe < this.anzahl - 1) {
      if (this.seitHoch < o.rueckfallZeit) this.hochNach = Math.min(o.hochMax, this.hochNach * 2);   // Pendeln dämpfen
      return this.wechsel(this.stufe + 1);
    }
    if (this.ueberT >= this.hochNach && this.stufe > 0) { this.seitHoch = 0; return this.wechsel(this.stufe - 1); }
    return null;
  }
  wechsel(n) { this.stufe = n; this.ruheT = this.o.ruhe; this.unterT = 0; this.ueberT = 0; this.ms = 0; return n; }
}

// Anzeige in der FPS-Zeile
export const stufenText = (name, auto, anzahl = AUTO_STUFEN.length) => (name === 'auto' ? `Auto ${anzahl - auto}/${anzahl}` : name === 'eigene' ? 'Eigene Einstellung' : name[0].toUpperCase() + name.slice(1));

// ---- Animations-Detailstufe der Zombies (client/zombiefiguren.mjs) ----
export const ANIM_LOD = [[25, 1], [60, 2], [120, 4]];   // [bis Meter, jedes n-te Bild]; darüber keine Animation (Entfernungen mal Detailfaktor)
export const VOLL_N = 14;                               // nur so viele nächste Zombies bewegen sich mit jedem Bild; weitere im Nahbereich jedes 2.
// Bildrate der Animation eines Zombies (jedes n-te Bild, 0 = ruht). rang = Platz in der Entfernungsreihe (0 = nächster), d = Entfernung zur Kamera in m,
// imBild = im Sichtkegel, wirft = wirft Schatten (dann auch außerhalb des Bildes langsam weiter, der Schatten kann im Bild liegen), faktor = Detailfaktor der Grafikstufe
export function animRate(rang, d, imBild, wirft, faktor = 1, vollN = VOLL_N) {
  if (!imBild) return wirft ? 4 : 0;
  const n = (ANIM_LOD.find(([bis]) => d < bis * faktor) ?? [0, 0])[1];
  return n === 1 && rang >= vollN ? 2 : n;
}
