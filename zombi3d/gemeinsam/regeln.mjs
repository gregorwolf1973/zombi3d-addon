// Spielregeln, die Server UND Client kennen müssen (Maße in Metern/Sekunden). Nur hier ändern, nie doppelt eintragen.
import { BOSS_ARTEN, BOSSE } from './boss.mjs';
import { GEGNER, GEGNER_ARTEN } from './gegner.mjs';
import { MENSCH_ARTEN } from './menschen.mjs';
import { TUN } from './soldatentun.mjs';
import { GESICHT_HELDEN } from './bwgesichter.mjs';
export const TEMPO_GEHEN = 1.8;      // m/s
export const TEMPO_SCHLEICHEN = 0.9;   // m/s, 0.99.80 Gregor: Schleichen (Alt halten, am Tablet den Stick wenig auslenken) – Soldaten und Zombies bemerken einen später
export const TEMPO_DUCKEN = 1.3;   // m/s, 24.12. Gregor „mich ducken können (auf einem Knie)“: Eingabe s = 4; im Stand kniet er
export const TEMPO_RENNEN = 6.5;     // m/s
export const TEMPO_KRIECHEN = 0.7;   // m/s (0.75.0: hingelegt, Eingabe s = 2)
export const KOERPER_RADIUS = 0.3;   // m, Kollisionskreis der Figur (0,3: passt mit Spielraum durch Türen von 1,1 m; vorher 0,4 = nur 15 cm Spiel je Seite)
export const FIGUR_HOEHE = 1.8;      // m
export const AUGENHOEHE = 1.65;      // m, Ego-Kamera
export const KARTEN_RAND = 3;        // m Abstand zum Kartenrand, der nicht betreten wird

export const TICK_MS = 50;           // Server-Schritt (20/s)
export const PATCH_MS = 100;         // Zustand an die Clients (10/s)
export const EINGABE_MAX_D = 0.1;    // s, längste Dauer eines Eingabestücks (länger wird gekürzt)
export const EINGABE_GUTHABEN_MAX = 0.5;   // s, so viel Rückstand holt der Server nach einem Netz-Hänger nach
export const INTERPOLATION_MS = 130; // Verzug beim Darstellen fremder Spieler
export const VERZUG_GRENZE = 900;     // 0.99.13 ms: so weit wächst der Vorrat bei schwankender Verbindung höchstens (client/netz.mjs)
// 0.99.17 (Messung bei Gregor über Cloudflare: alle paar Sekunden 0,5–1 s verspätete Zustände): der Vorrat baut sich langsam ab – die gemerkte Verspätung halbiert sich
// erst nach rund 35 s (vorher 10 s), der Vorrat sinkt höchstens 30 ms je Sekunde (vorher 120 ms) – sonst war er beim nächsten Schub schon wieder auf 0,2 s
export const VERZUG_ABKLANG = 0.998, VERZUG_RUNTER = 3;   // Faktor je Zustand (10/s), ms je Zustand
export const FIGUREN_VERZUG_MS = 200;  // dasselbe für Zombies und Menschen: genug Vorrat, damit sie bei verspäteten Paketen nicht stocken (der Server rechnet Treffer so weit zurück)
export const SICHT_RADIUS = 400;     // m, Sichtfilter (StateView); bei 500 m Karte noch fast alles sichtbar
export const MAX_SPIELER = 10;

export const ANIMATIONEN = ['stehen', 'gehen', 'rennen', 'schlagen', 'treffer', 'boden', 'aufstehen', 'helfen', 'durchsuchen', 'aufheben'];   // Spieler (Netz: Text); boden = Sterbe-Clip, letztes Bild liegt
export const TREFFER_DAUER = 0.6;       // s Treffer-Reaktion (Clip treffer)
export const AUFSTEHEN_DAUER = 2.0;     // s Aufstehen nach dem Wiederbeleben (Clip aufstehen, Spieler kann in der Zeit nicht laufen)

// ---- M1: Leben, Nahkampf, Wiederbeleben (Spieler) ----
export const SPIELER_LP = 100;
export const SCHLAG_REICHWEITE = 1.6;   // m (Mitte Spieler bis Mitte Zombie minus Zombie-Radius)
export const SCHLAG_HALBWINKEL = 0.9;   // rad (~52°): Kegel nach vorn
export const SCHLAG_ABKLING = 0.6;      // s
export const SCHLAG_DAUER = 0.45;       // s, so lange läuft der Faust-Clip bei den anderen
export const HELFEN_REICHWEITE = 2;     // m
export const HELFEN_DAUER = 4;          // s E halten
export const HELFEN_LP = 0.3;           // Anteil der LP nach dem Wiederbeleben
export const WIEDERBELEBEN_MIT = 'medikit';   // ohne großes Medikit kein Wiederbeleben; eines wird dabei verbraucht
export const UNTEN_MAX = 60;            // s am Boden, dann die Frage „Im Safehouse neu starten oder warten?“ (Bots und Vertretungen: Neustart ohne Frage)
export const ALLE_UNTEN = 10;           // s, wenn alle am Boden sind (auch allein spielend): Frage bzw. Neustart schon dann
export const FRAGE = { keine: 0, offen: 1, warten: 2 };   // Lauf.frage / Spieler.frage eines Liegenden
export const SCHUTZ_NEU = 5;            // s Unverwundbarkeit nach Neustart
export const SCHUTZ_BELEBT = 3;         // s nach dem Wiederbeleben

// ---- M1: Zombies (Werte aus dem 2D-Vorbild, 8 px = 1 m umgerechnet) ----
// Zombie-Arten: Index in ZOMBIE_TYPEN = Netz-Index (uint8). Seit 0.10.0 sind Standard die Comic-Zombies (zc_*: Nr. 4 Jungle Jim CC BY, Nr. 1 Quaternius CC0, Nr. 7 chaofrankj CC BY);
// davor zwei realistische (Sketchfab, CC BY 4.0, Clips Quaternius UAL CC0); seit 0.14.0 wählt die Verwaltung je Level, welche Arten der Server erzeugt.
export const ZOMBIE_TYPEN_REAL = ['z_farmer', 'z_walker'];   // 0.68.0: fünf Arten ohne saubere Rechte entfernt
export const ZOMBIE_TYPEN_COMIC = ['zc_mann1', 'zc_mann2', 'zc_mann3', 'zc_anzug', 'zc_polizist1', 'zc_polizist2', 'zc_dicker', 'zc_kappe', 'zc_quat', 'zc_mixamo', 'zc_kriecher'];
// 0.37.0: die zwölf Rocketbox-Menschen als Zombies (zr_<Figur>, Netz-Index 18–29): derselbe Körper wie der lebende Mensch (gemeinsam/menschen.mjs), aber mit Zombiegesicht
// (KI-Bild auf die Kopftextur gelegt), verdreckter, blutiger, zerrissener Kleidung und den Mixamo-Zombiebewegungen. Standard des Servers; die Comic-Zombies und die älteren
// realistischen bleiben in der Verwaltung zuschaltbar.
export const ZOMBIE_TYPEN_ZIVIL = MENSCH_ARTEN.filter(a => !a.soldat && !a.nur).map(a => 'zr_' + a.name);
// 0.48.0: gefallene Bundeswehrsoldaten in Flecktarn (Netz-Index 30–31), gleicher Aufbau wie die zivilen (Figur aus MENSCH_ARTEN mit `soldat`)
export const ZOMBIE_TYPEN_MILITAER = MENSCH_ARTEN.filter(a => a.soldat).map(a => 'zr_' + a.name);
export const ZOMBIE_NORMAL = [...ZOMBIE_TYPEN_REAL, ...ZOMBIE_TYPEN_COMIC, ...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER];   // je Level wählbare Arten
export const ZOMBIE_TYPEN = [...ZOMBIE_NORMAL, ...BOSS_ARTEN, ...GEGNER_ARTEN];   // 0.65.0: dahinter die Bosse (nur server/boss.mjs erzeugt sie)   // alle gültigen Arten (Netz-Index, Prüfung, Laden); neue Arten nur hinten anhängen
export const ZOMBIE_SPAWN = [...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER].map(n => ZOMBIE_TYPEN.indexOf(n));   // Vorgabe des Servers: die zwölf realistischen Zombies (zufällig, gleich verteilt). Je Level einstellbar (Verwaltung → Zombie-Arten, einst.zombieArten)
export const ZOMBIE_GRUPPEN = [{ id: 'zivil', titel: 'Realistische Zombies', liste: ZOMBIE_TYPEN_ZIVIL }, { id: 'militaer', titel: 'Bundeswehr (Flecktarn)', liste: ZOMBIE_TYPEN_MILITAER }, { id: 'comic', titel: 'Comic-Zombies', liste: ZOMBIE_TYPEN_COMIC }, { id: 'alt', titel: 'Ältere realistische Zombies', liste: ZOMBIE_TYPEN_REAL }];
export const zombieGruppe = n => ZOMBIE_GRUPPEN.find(g => g.liste.includes(n))?.id ?? 'zivil';
export const zivilFigur = typ => { const i = typ - ZOMBIE_TYPEN_REAL.length - ZOMBIE_TYPEN_COMIC.length; return i >= 0 && i < ZOMBIE_TYPEN_ZIVIL.length + ZOMBIE_TYPEN_MILITAER.length ? i : -1; };   // Netz-Index der Art → Index der Menschenfigur (MENSCH_ARTEN) oder −1
// Anzeigenamen der Arten (Verwaltung)
export const ZOMBIE_NAMEN = { z_farmer: 'Bauer', z_walker: 'Wanderer',
  zc_mann1: 'Mann 1', zc_mann2: 'Mann 2', zc_mann3: 'Mann 3', zc_anzug: 'Anzugträger', zc_polizist1: 'Polizist 1', zc_polizist2: 'Polizist 2', zc_dicker: 'Dicker', zc_kappe: 'Kappenträger', zc_quat: 'Klassiker', zc_mixamo: 'Bunter', zc_kriecher: 'Kriecher',
  zr_mann_polo: 'Mann im Polohemd', zr_mann_sakko: 'Mann im Sakko', zr_mann_weste: 'Mann mit Weste', zr_mann_shirt: 'Mann im Shirt', zr_mann_jeansjacke: 'Mann in Jeansjacke', zr_mann_pullunder: 'Mann im Pullunder',
  zr_frau_bluse: 'Frau in Bluse', zr_frau_pulli: 'Frau im Pulli', zr_frau_lederjacke: 'Frau in Lederjacke', zr_frau_strickjacke: 'Frau in Strickjacke', zr_frau_kapuze: 'Frau mit Kapuze', zr_frau_cardigan: 'Frau im Cardigan',
  zr_soldat_m5: 'Soldat (Flecktarn) 1', zr_soldat_m6: 'Soldat (Flecktarn) 2', ...Object.fromEntries(BOSS_ARTEN.map(n => [n, BOSSE[n].name])), ...Object.fromEntries(GEGNER_ARTEN.map(n => [n, GEGNER[n].name])) };
export const zombieAuswahl = (suche = '') => { const w = new URLSearchParams(suche).get('zombies'); return w === 'alt' ? ZOMBIE_TYPEN_REAL : w === 'comic' ? ZOMBIE_TYPEN_COMIC : w === 'real' ? ZOMBIE_TYPEN_ZIVIL : ZOMBIE_TYPEN_ZIVIL; };   // nur noch für ?zombies=real|comic|alt (Testen)
// Modellname je Netz-Index. Standard: jede Art zeigt ihr eigenes Modell (welche Arten vorkommen, stellt die Verwaltung je Level ein).
// Zum Testen erzwingt ?zombies=comic|real|alt eine Familie für ALLE Arten (reihum; die Kriecher-Arten bleiben Kriecher der Familie, falls es sie gibt); die Hitboxen bleiben die der Art, die der Server erzeugt hat.
//   comic = Comic-Zombies, real = die zwölf Rocketbox-Zombies, alt = die beiden älteren (Sketchfab)
export const zombieModellNamen = (suche = '') => {
  const wahl = new URLSearchParams(suche).get('zombies'), fam = { comic: ZOMBIE_TYPEN_COMIC, real: ZOMBIE_TYPEN_ZIVIL, alt: ZOMBIE_TYPEN_REAL }[wahl];
  if (!fam) return ZOMBIE_TYPEN.slice();
  const kr = wahl === 'comic' ? 'zc_kriecher' : undefined, ohne = fam.filter(n => n !== kr), kriecher = n => n === 'zc_kriecher';
  const eigene = [...ZOMBIE_TYPEN_REAL, ...ZOMBIE_TYPEN_COMIC.filter(n => n !== 'zc_kriecher'), ...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER];
  return ZOMBIE_TYPEN.map(n => fam.includes(n) || BOSSE[n] || GEGNER[n] ? n : kriecher(n) ? (kr ?? ohne[0]) : ohne[eigene.indexOf(n) % ohne.length]);
};
// Größe je Zombie (m, nur Darstellung und Trefferzonen): 1,6–1,9 m, bestimmt aus der Zombie-ID (gleich auf Server und Client); die Modelle sind für ZOMBIE_NENNHOEHE gebaut
export const ZOMBIE_NENNHOEHE = 1.8, ZOMBIE_GROESSE_MIN = 1.6, ZOMBIE_GROESSE_MAX = 1.9;
export function zombieZufall(id, salz = 0) {   // deterministisch 0..1 aus ID (Text oder Zahl) und Salz
  let h = (2166136261 ^ (salz * 0x9e3779b1)) >>> 0; const t = String(id);
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0; h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const bossArt = typ => BOSSE[ZOMBIE_TYPEN[typ]] ?? null;   // 0.65.0: Werte des Bosses dieser Art oder null
export const zombieHoehe = (id, typ) => (bossArt(typ) ? ZOMBIE_NENNHOEHE : zombieGroesse(id));   // Maßstab der Trefferzonen (Bosse: feste Maße)
export const zombieGroesse = id => ZOMBIE_GROESSE_MIN + (ZOMBIE_GROESSE_MAX - ZOMBIE_GROESSE_MIN) * zombieZufall(id, 1);
// Spielfiguren. Standard seit 0.12.1: die VRoid-Helden (normale Proportionen, Mixamo-Skelett → Mixamo-Waffenbewegungen): Susi und Ronny = eigene Figuren von Gregor (CC BY),
// Mia, Kai, Finn, Nora und Lea = Beispielfiguren des VRoid-Projekts (pixiv). Quellen und Lizenzen: CREDITS.md. Skelett auf Mixamo-Namen gebracht (tools/echt/basis.mjs).
// Die vier Comic-Helden (Quaternius Zombie Apocalypse Kit, CC0, Standard von 0.9.1 bis 0.12.0) bleiben im Repo und erscheinen nur mit ?helden=comic in Startseite und Werkstatt.
// Die realistischen Helden (HELDEN_REAL, Sketchfab, CC BY 4.0) stehen wieder in der Standardauswahl (seit die Haltung beim Figurenbau stimmt); ?helden=real zeigt nur sie.
// HELDEN = alle gültigen Namen, jeder einmal (Server, Prüfung der Daten, Laden); HELDEN[0] = Vorgabe des Servers (Susi).
export const HELDEN_COMIC = ['matt', 'lis', 'sam', 'shaun'];
export const HELDEN_REAL = ['soldat', 'lena', 'mara'];
export const HELDEN_VROID = ['susi', 'ronny', 'kai', 'finn', 'lea'];   // 0.99.2 mia/nora (pixiv AvatarSample A/B) für die Veröffentlichung entfernt
// Jana, Kim, Vera (0.19.0): Sketchfab-Heldinnen (CC BY 4.0), Mixamo-Skelett, ebenfalls in der Standardauswahl
export const HELDEN_HELDINNEN = ['jana', 'kim'];
// Romy, Greta (0.23.0): zwei Soldatinnen (Sketchfab, CC BY 4.0), Mixamo-Skelett; Greta kam ohne Skelett – Gewichte von Susi übertragen (tools/echt/soldatin_vorab.mjs)
export const HELDEN_SOLDATINNEN = ['romy', 'greta'];
// 0.68.0 Berufe: Rocketbox-Figuren (MIT): Polizei, Feuerwehr, Bau, Sanitätsdienst, Lieferdienst
export const HELDEN_BERUFE = ['rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin'];
// Bundeswehr (0.47): Rocketbox-Militärfiguren (MIT) in Flecktarn
export const HELDEN_BUND = ['bw_m5', 'bw_m6', 'bw_f1', 'bw_f2'];
// 1.0 (Gregor): die Soldaten mit anderen Gesichtern (gemeinsam/bwgesichter.mjs) auch als Helden – BW in beiden Spielarten, Seite N nur im Krieg
export const HELDEN_BUND_GESICHT = GESICHT_HELDEN.filter(n => n.startsWith('bw_'));
export const HELDEN_N_GESICHT = GESICHT_HELDEN.filter(n => n.startsWith('g_'));
export const HELDEN_STANDARD = [...HELDEN_VROID, ...HELDEN_HELDINNEN, ...HELDEN_SOLDATINNEN, ...HELDEN_BERUFE, ...HELDEN_REAL, ...HELDEN_BUND, ...HELDEN_BUND_GESICHT];
// Krieg/Gefecht: Heldenwahl mit drei Reitern BW / N / Zivil (gemeinsam, ohne Männer/Frauen). Die Zombie-Spielart behält HELDEN_STANDARD und ihre Gruppen unverändert.
// BW = alle Soldaten der Bundeswehr (seit 0.99.79 ohne bw_a2 „Lukas“ und „soldat“: beide unter Zivil); N = die Figuren g_s1–g_s5 (g_s6/g_s7 der KI nutzen g_s2/g_s4); Zivil = alle übrigen Helden plus die Zivilistenmodelle der Stadt (mz_*).
// 0.99.79 Gregor: „Lukas (bw_a2) und Soldat nie als Bots oder BW-Soldaten verwenden, beide zu Zivil“
export const HELDEN_BW = [...HELDEN_BUND, ...HELDEN_BUND_GESICHT, ...HELDEN_SOLDATINNEN];
export const HELDEN_NIE_BOT = ['soldat', 'bw_a2'];   // nur für Menschen wählbar (server/bots.mjs freieFigur)
export const HELDEN_N = ['g_s1', 'g_s2', 'g_s3', 'g_s4', 'g_s5', ...HELDEN_N_GESICHT];
export const HELDEN_MENSCHEN = ['mann_polo', 'mann_sakko', 'mann_weste', 'mann_shirt', 'mann_jeansjacke', 'mann_pullunder', 'frau_bluse', 'frau_pulli', 'frau_lederjacke', 'frau_strickjacke', 'frau_kapuze', 'frau_cardigan'].map(n => 'mz_' + n);
export const HELDEN_ZIVIL = [...HELDEN_VROID, ...HELDEN_HELDINNEN, ...HELDEN_BERUFE, ...HELDEN_REAL, 'bw_a2', ...HELDEN_MENSCHEN];
// 26.12. Gregor: „Erstelle neben BW, N, Zivil einen Reiter Comic. Verschiebe alle Comic-Figuren dort hinein“ – gezeichnet wirkende Figuren. Nur der Reiter: Seite (Bundeswehr), Bots und Zombie-Spielart bleiben, wie sie sind
export const HELDEN_GEZEICHNET = [...HELDEN_VROID, ...HELDEN_HELDINNEN, 'lena', 'romy'];
export const HELDEN_KRIEG = [...HELDEN_BW, ...HELDEN_N, ...HELDEN_ZIVIL];
export const HELDEN_KRIEG_NEU = HELDEN_KRIEG.filter(n => !HELDEN_STANDARD.includes(n));   // nur im Krieg wählbar (Server, Verwaltung)
export const HELDEN = [...HELDEN_STANDARD, ...HELDEN_COMIC, ...HELDEN_KRIEG_NEU];
// Seite im Gefecht nach Held: N-Soldaten spielen für N, alle anderen (BW, Zivil) für die Bundeswehr
export const heldSeite = n => (HELDEN_N.includes(n) ? 'n' : 'bw');
const gezeichnet = n => HELDEN_GEZEICHNET.includes(n);
export const HELDEN_KRIEG_GRUPPEN = [{ id: 'bw', titel: 'BW', passt: n => HELDEN_BW.includes(n) && !gezeichnet(n) }, { id: 'n', titel: 'N', passt: n => HELDEN_N.includes(n) }, { id: 'zivil', titel: 'Zivil', passt: n => !HELDEN_BW.includes(n) && !HELDEN_N.includes(n) && !gezeichnet(n) }, { id: 'comic', titel: 'Comic', passt: gezeichnet }];
// 1.0 Namen der Gesichtshelden in der Reihenfolge von GESICHT_HELDEN (bw_m5 ×3, bw_m6 ×2, bw_f1 ×3, bw_f2 ×2, g_s1–g_s3 je ×3, g_s4 ×2)
const GESICHT_NAMEN = ['Jonas', 'Felix', 'Sebastian', 'Daniel', 'Florian', 'Lisa', 'Katharina', 'Miriam', 'Nina', 'Carina', 'Simon', 'Oskar', 'Leon', 'Niklas', 'Bruno', 'Hugo', 'Anton', 'Emil', 'Theo', 'Gabriel', 'Oliver'];
export const HELDEN_NAMEN = { ...Object.fromEntries(GESICHT_HELDEN.map((n, i) => [n, GESICHT_NAMEN[i] ?? n])), g_s1: 'Adrian', g_s2: 'Marco', g_s3: 'Robert', g_s4: 'Martin', g_s5: 'Elias', bw_a2: 'Lukas', mz_mann_polo: 'Stefan', mz_mann_sakko: 'Thomas', mz_mann_weste: 'Peter', mz_mann_shirt: 'Michael', mz_mann_jeansjacke: 'Andreas', mz_mann_pullunder: 'Frank', mz_frau_bluse: 'Anna', mz_frau_pulli: 'Petra', mz_frau_lederjacke: 'Julia', mz_frau_strickjacke: 'Monika', mz_frau_kapuze: 'Laura', mz_frau_cardigan: 'Sabine', rb_polizist: 'Markus', rb_feuerwehr: 'Uwe', rb_bau: 'Klaus', rb_monteur: 'Ali', rb_sanitaeter: 'Jan', rb_lieferant: 'Piet', rb_polizistin: 'Sandra', bw_m5: 'Tobias', bw_m6: 'David', bw_f1: 'Hanna', bw_f2: 'Samira', matt: 'Matt', lis: 'Lis', sam: 'Sam', shaun: 'Shaun', susi: 'Susi', ronny: 'Ronny', kai: 'Kai', finn: 'Finn', lea: 'Lea', jana: 'Jana', kim: 'Kim', romy: 'Romy', greta: 'Greta', soldat: 'Soldat', lena: 'Lena', mara: 'Mara' };
// 0.60.0 In der Verwaltung abwählbar: `aus` = abgewählte Namen; wäre keiner mehr übrig, gelten alle
export function heldenErlaubt(aus, liste = HELDEN_STANDARD) { const l = liste.filter(n => !aus?.includes(n)); return l.length ? l : liste; }
// Heldinnen (Gruppen der Heldenwahl); alle anderen sind Männer
export const HELDEN_FRAUEN = ['susi', 'lea', ...HELDEN_HELDINNEN, ...HELDEN_SOLDATINNEN, 'bw_f1', 'bw_f2', ...GESICHT_HELDEN.filter(n => /^bw_f/.test(n)), 'rb_polizistin', 'lis', 'sam', 'lena', 'mara'];
export const HELDEN_GRUPPEN = [{ id: 'frauen', titel: 'Frauen', passt: n => HELDEN_FRAUEN.includes(n) }, { id: 'maenner', titel: 'Männer', passt: n => !HELDEN_FRAUEN.includes(n) }];
// Auswahlliste für die Oberfläche aus dem Suchteil der Adresse ("?helden=comic" → Comic-Helden, "?helden=real" → realistische Helden, sonst die Standardauswahl)
export const heldenAuswahl = (suche = '', krieg = false) => { const h = new URLSearchParams(suche).get('helden'); return h === 'real' ? HELDEN_REAL : h === 'comic' ? HELDEN_COMIC : krieg ? HELDEN_KRIEG : HELDEN_STANDARD; };
// Arten mit eigenem Körper (Index in ZOMBIE_TYPEN): der Kriecher ist nur ~0,5 m hoch und viel langsamer (tempo = Faktor auf alle Gehgeschwindigkeiten).
// koerper überschreibt KOERPER (gemeinsam/schuss.mjs) für Trefferzonen.
// Der Körper liegt flach (~1,5 m lang, Richtung wechselt beim Kriechen): Zonen als breite, flache Scheibe um die Mitte, damit Schüsse auf Kopf, Rumpf und Beine der liegenden Figur zählen.
const KRIECH_KOERPER = { kopfY: 0.5, kopfR: 0.3, rumpfR: 0.62, rumpfOben: 0.5, rumpfUnten: 0.1, beinR: 0.62 };
const DICK = { rumpfR: 0.42, beinR: 0.3, kopfR: 0.24 };   // dicke Comic-Zombies: breiterer Rumpf (übrige Werte wie KOERPER, gemeinsam/schuss.mjs)
const dick = { koerper: { kopfY: 1.5, kopfR: DICK.kopfR, rumpfR: DICK.rumpfR, rumpfOben: 1.4, rumpfUnten: 0.8, beinR: DICK.beinR, armAb: 0.31 } };
export const ZOMBIE_ART = {
  [ZOMBIE_TYPEN.indexOf('zc_kriecher')]: { tempo: 0.4, koerper: KRIECH_KOERPER },
  ...Object.fromEntries(BOSS_ARTEN.map(n => [ZOMBIE_TYPEN.indexOf(n), { koerper: BOSSE[n].koerper }])),
  [ZOMBIE_TYPEN.indexOf('zc_polizist1')]: dick, [ZOMBIE_TYPEN.indexOf('zc_polizist2')]: dick, [ZOMBIE_TYPEN.indexOf('zc_dicker')]: dick, [ZOMBIE_TYPEN.indexOf('zc_kappe')]: dick,
};
export const zombieTempoFaktor = typ => ZOMBIE_ART[typ]?.tempo ?? 1;
export const ZOMBIE_RADIUS = 0.35;       // m (Vorbild 9 px bei Held 7 px: hier Körperkreis)
export const ZOMBIE_ANIM = ['stehen', 'gehen', 'rennen', 'angreifen', 'sterben', 'treffer', 'liegen', 'aufstehen', 'ansatz', 'sprung', 'schrei'];   // Netz: Index (uint8)
export const ZA = Object.fromEntries(ZOMBIE_ANIM.map((n, i) => [n, i]));
// P6: Rollen (Netz: merkmal Bits 0–2) und Haltung (Bit 3 kriecht nach Beinschüssen, Bit 4 geduckt)
export const ZOMBIE_ROLLEN = ['normal', 'schleicher', 'kreischer', 'brecher', 'lauerer'];
export const ROLLE = Object.fromEntries(ZOMBIE_ROLLEN.map((n, i) => [n, i]));
// 21.12. Bit 32 bei Soldaten: MG mit ausgeklapptem Zweibein aufgelegt (Brustwehr, Wall) – nur Zombies trommeln, nur Soldaten legen auf
export const MERKMAL_AUFGELEGT = 32;
export const MERKMAL_KRIECHT = 8, MERKMAL_GEDUCKT = 16, MERKMAL_TROMMELT = 32, MERKMAL_SITZT = 64, MERKMAL_UNBEWAFFNET = 128;   // trommelt: an einer Fahrzeugscheibe (0.31.0); 0.98.8 Soldat ohne Waffe (Gefangener)
export const BRECHER_GROESSE = 1.14;
export const zombieRolle = merkmal => (merkmal ?? 0) & 7;
// 25.12. Soldaten: untere drei Bits = was er gerade tut bzw. beim Zucken die Trefferstelle (gemeinsam/soldatentun.mjs)
export const soldatTun = z => (z.anim === ZA.treffer ? z.stelle ?? 0 : (z.verwundet && !z.verwundet.auf) || (z.rettet && z.rettung?.phase !== 'hin') ? TUN.rettung : z.kletter ? TUN.klettert : z.laedtT > 0 ? TUN.laedt : z.anim === ZA.rennen && z.s?.feuerT > 0 ? TUN.gebueckt : z.humpelt > 0 ? TUN.humpelt : 0);
export const zombieMerkmal = z => (z.soldat ? soldatTun(z) : z.rolle ?? 0) | (z.kriecht || z.hingelegt ? MERKMAL_KRIECHT : 0) | (z.geduckt ? MERKMAL_GEDUCKT : 0) | (z.trommelt || (z.aufgelegt && (z.anim === ZA.stehen || (z.soldat && z.anim === ZA.angreifen))) ? MERKMAL_TROMMELT : 0) | (z.reiter ? MERKMAL_SITZT : 0) | (z.unbewaffnet ? MERKMAL_UNBEWAFFNET : 0);   // 0.97.0 sitzt auf einem Fahrzeug
// geduckt anlaufend (auch beim Ansetzen zum Sprung und halb aufgerichtet)
const DUCK_KOERPER = { kopfY: 1.22, kopfR: 0.21, rumpfR: 0.36, rumpfOben: 1.12, rumpfUnten: 0.6, beinR: 0.3, armAb: 0.25 };
// Trefferzonen eines Zombies nach Art, Netz-Animation und Merkmal: { koerper (undefined = Standard), faktor (Größenzuschlag) }
// 0.99.150 Paket E (Gregor 11.12.: „Treffer auf aufgesessene Soldaten sind ungenau“): Sitzende (client/soldatpose.mjs sitzPose: Becken auf dem Deck, Oberschenkel waagerecht nach vorn,
// Füße 0,5 m vor dem Becken auf dem Deck) – Kopf und Rumpf wie im Stand (der Fuß liegt um SITZ_TIEF tiefer, gemeinsam/vorruecken.mjs sitzFuss), die Beine sind kein senkrechter
// Zylinder bis tief in die Wanne mehr, sondern ein kurzer Stumpf am Becken und zwei Kugeln über den Oberschenkeln/Knien vor dem Körper: knie [vor, Höhe über dem Fuß, Radius]
const SITZ_KOERPER = { kopfY: 1.62, kopfR: 0.2, rumpfR: 0.3, rumpfOben: 1.5, rumpfUnten: 0.85, beinR: 0.2, armAb: 0.2, beinUnten: 0.72, knie: [[0.24, 0.93, 0.2], [0.47, 0.92, 0.17]] };
export function zombieForm(typ, anim = 0, merkmal = 0) {
  const boss = bossArt(typ); if (boss) return { koerper: boss.koerper, faktor: 1 };
  const faktor = zombieRolle(merkmal) === ROLLE.brecher ? BRECHER_GROESSE : 1;
  if (merkmal & MERKMAL_SITZT) return { koerper: SITZ_KOERPER, faktor };
  if (anim === ZA.liegen || merkmal & MERKMAL_KRIECHT) return { koerper: KRIECH_KOERPER, faktor };
  const art = ZOMBIE_ART[typ]?.koerper;
  if (!art && (anim === ZA.ansatz || anim === ZA.aufstehen || merkmal & MERKMAL_GEDUCKT)) return { koerper: DUCK_KOERPER, faktor };
  return { koerper: art, faktor };
}
export const BAUM_RADIUS = 0.35;         // m, Kollisionskreis am Stamm ohne eigenen Wert (sonst je Baum: gemeinsam/baeume.mjs)
export const ZOMBIE_SICHT_RADIUS = 160;  // m, Sichtfilter (StateView) für Zombies
export const MAX_ZOMBIES_GEZEICHNET = 60;
export const ZOMBIE_TEMPO_WANDERN = 0.8;   // m/s (Vorbild 4 km/h, hier etwas langsamer passend zum Gehen-Clip)
export const ZOMBIE_TEMPO_JAGEN = 15 / 3.6;  // m/s (Vorbild 15 km/h; Spieler: Gehen 1,8, Rennen 6,5)
// Schema speichert Meter als ganze Zentimeter und Winkel in 256 Stufen
export const zuCm = m => Math.round(m * 100);
// 24.12. Flugrichtung eines Treffers von (vx, vz) nach (x, z) in 1/100 rad (letzter Wert von 'zt'): dorthin spritzt das Blut
export const flugRichtung = (vx, vz, x, z) => Math.round(Math.atan2(x - vx, z - vz) * 100);
export const vonCm = cm => cm / 100;
export const winkelZuStufe = w => ((Math.round(w / (2 * Math.PI) * 256) % 256) + 256) % 256;
export const stufeZuWinkel = s => s / 256 * 2 * Math.PI;
