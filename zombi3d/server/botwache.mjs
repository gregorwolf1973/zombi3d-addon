// Wache (server/bots.mjs): Solange ein Spieler ein Fenster offen hat (Inventar, Menü, Fund, Chat-Eingabe, Quiz, Punkte, Zettel …), sichert ein Bot seine Figur und
// gibt sie beim Schließen sofort zurück. Der Client meldet nur „Fenster offen/zu“ (Nachricht 'fenster' 1/0), alles Weitere prüft der Server. Anders als die
// Abwesend-Vertretung (lauf.afkBot) gilt der Spieler als anwesend: lauf.wache, seine Aktionen aus den Fenstern wirken wie immer.
// Der Bot bleibt stehen, dreht sich, schießt (etwas ungenauer und langsamer als die Mitspieler-Bots) und schlägt bei Nähe zu. Unter der Lebensschwelle nimmt er
// zuerst einen Verband; reicht das nicht oder ist alle Munition verschossen, läuft er bei Gefahr zu einem Mitspieler bzw. zum Safehouse und bleibt dort.
// Er sammelt und durchsucht nichts, folgt niemandem, hebt niemanden auf und rührt das große Medikit nie an.
// Server → Client: 'wache' 0 aus | 1 sichert | 2 flieht | 3 weggelaufen.
import { lage, zielWahl, waffeWaehlen, nahkampfWerte, hatFernwaffe, NAH_ANGRIFF } from './botkampf.mjs';
import { neuerBot, handeln, fluchtpunkt, DENK_TAKT } from './bots.mjs';
import { anhalten } from './botweg.mjs';
import { aktionStarten, aktionAbbrechen } from './aktionen.mjs';
import { benutzen } from './ausruestung.mjs';
import { waffeWechseln, aktiveWaffe } from './waffen.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { SPIELER_LP } from '../gemeinsam/regeln.mjs';

export const WACHE = {
  fehler: 0.03,                 // rad Zielfehler (Mitspieler-Bots: 0,014)
  traege: 0.15,                 // s zusätzliche Pause zwischen zwei Schüssen
  reaktion: 0.35, streu: 0.35,  // s bis zum ersten Schuss auf ein neues Ziel (+ Zufall)
  bedrohtJagd: 5, bedrohtNah: 3,   // m: ab hier wird eine laufende Aktion abgebrochen
  gefahr: 25,                   // m: nur wenn ein Jäger so nah ist (oder ein Zombie sichtbar nahe), läuft er weg
  weitMit: 90, nahMit: 3, nahSafe: 1.5,   // m: Fluchtziel Mitspieler (höchstens so weit) bzw. Safehouse; so nah heran
};
export const STAND = { aus: 0, sichert: 1, flieht: 2, weg: 3 };
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const wacheDarf = (raum, l) => !!raum.einst.bots?.wache && !!l.fenster && !l.bot && !l.afkBot && !l.verwaist && !l.unten && !(l.aufT > 0) && l.fz == null && !l.versteckt && !l.anBord;

// Übernehmen bzw. zurückgeben, je nach Lage; wird bei jeder Meldung und jeden Tick gerufen
export function wachePruefen(raum, sid, l) {
  const soll = wacheDarf(raum, l);
  if (soll === !!l.wache) return;
  if (!soll) return wacheEnde(raum, sid, l);
  l.afkSeq = l.queue.length ? l.queue[l.queue.length - 1].n : raum.state.spieler.get(sid)?.seq ?? 0; l.queue.length = 0; l.helfenT = 0;
  const w = l.wache = Object.assign(neuerBot(-2, true), { fehler: WACHE.fehler, traege: WACHE.traege, verband: false, flucht: null, stand: STAND.sichert, waffeVor: l.w.aktiv });
  w.ein.b = l.blick;
  raum.clientSenden(sid, 'wache', w.stand);
}

export function wacheEnde(raum, sid, l) {
  const w = l.wache; if (!w) return;
  l.wache = null; l.queue.length = 0; l.guthaben = 0; l.zielt = 0; l.helfenT = 0;
  if (w.waffeVor !== l.w.aktiv) waffeWechseln(l, w.waffeVor);   // dieselbe Waffe in der Hand wie vor dem Fenster
  raum.clientSenden(sid, 'wache', STAND.aus);
}

export function wacheSchritt(raum, sid, l, dt, jetzt) {
  const sys = raum.bots, w = l.wache;
  if (w.ort && abstand(w.ort, l) > 4) { w.pfad = null; w.wp = null; w.tun = null; w.flucht = null; w.denkBis = 0; }   // versetzt (Neustart, neues Spiel)
  (w.ort ??= {}).x = l.x; w.ort.z = l.z;
  if (w.aktion !== l.aktion) { w.aktion = l.aktion; w.denkBis = 0; }   // neue oder beendete Aktion: sofort neu entscheiden (der Spieler hat z. B. selbst „Benutzen“ gewählt)
  if (sys.zeit >= w.denkBis) { w.denkBis = sys.zeit + DENK_TAKT; denken(raum, sid, l, w); w.aktion = l.aktion; }
  handeln(raum, sid, l, w, dt, jetzt);
  const stand = !w.flucht ? STAND.sichert : w.flucht.da ? STAND.weg : STAND.flieht;
  if (stand !== w.stand) { w.stand = stand; raum.clientSenden(sid, 'wache', stand); }
}

// Fluchtziel: der nächste Mitspieler, bei dem keine Zombie-Traube steht; sonst der eigene Platz im Safehouse
function mitspielerZiel(raum, sid, l, zs) {
  let best = null;
  for (const [s, m] of raum.lauf) {
    if (s === sid || m.unten || m.verwaist || m.afkBot || m.wache?.flucht || m.fz != null || m.versteckt || m.anBord) continue;
    const d = abstand(l, m); if (d < 6 || d > WACHE.weitMit || zs.filter(e => abstand(e.z, m) < 8 && e.jagt).length >= 3) continue;
    if (!best || d < best.d) best = { d, ziel: { x: m.x, z: m.z, ebene: m.ebene ?? 0 } };
  }
  return best && { ziel: best.ziel, halt: WACHE.nahMit, safe: false, da: false };
}
function safeZiel(raum, l) { const p = raum.welt.start[(l.platz ?? 0) % raum.welt.start.length]; return { ziel: { x: p.x, z: p.z, ebene: 0 }, halt: WACHE.nahSafe, safe: true, da: false }; }

function denken(raum, sid, l, w) {
  const sys = raum.bots, jetzt = sys.zeit, eb = l.ebene ?? 0;
  w.tun = null; w.feuer = null; w.schlag = null; anhalten(w);
  const zs = lage(raum, l), jaeger = zs.filter(e => e.jagt);
  const bedroht = (jaeger[0]?.d ?? 99) < WACHE.bedrohtJagd || zs.some(e => e.sicht && !e.liegt && e.d < WACHE.bedrohtNah);
  const gefahr = (jaeger[0]?.d ?? 99) < WACHE.gefahr || zs.some(e => e.sicht && !e.lauert && e.d < NAH_ANGRIFF);
  const schwach = l.lp < SPIELER_LP * (raum.einst.bots.wacheLp ?? 30) / 100;
  if (!schwach) w.verband = false;
  // laufende Aktion (eigene oder Verband der Wache): stillhalten, solange kein Zombie bedroht; Hinüberklettern nie abbrechen
  if (l.aktion) { if (!bedroht || l.aktion.art === 'klettern') return; aktionAbbrechen(raum, sid); }
  // 1. Verband im Stehen (nur der Verband, nie das große Medikit)
  const verband = w.verband ? -1 : l.inv.plaetze.findIndex(p => p.id === 'verband');
  if (schwach && !w.flucht && verband >= 0 && !bedroht) {
    const r = benutzen(l, verband);
    if (r.aktion && aktionStarten(raum, sid, r.aktion.art, r.aktion.dauer, { id: r.aktion.id, wache: true })) { w.verband = true; return; }
  }
  // 2. weglaufen: alle Munition verschossen, oder trotz Verband (bzw. ohne oder umzingelt) unter der Schwelle
  const umzingelt = jaeger.filter(e => e.d < WACHE.bedrohtJagd).length >= 2;
  if (!w.flucht && gefahr && (!hatFernwaffe(l) || (schwach && (verband < 0 || umzingelt)))) w.flucht = mitspielerZiel(raum, sid, l, zs) ?? safeZiel(raum, l);
  const f = w.flucht;
  if (f && !f.da) {
    if (w.erg?.key === 'wflucht' && w.erg.r === 'fest') { w.erg = null; if (f.safe) f.da = true; else Object.assign(f, safeZiel(raum, l)); }   // kein Weg: zum Safehouse, sonst stehen bleiben
    if (!f.da && eb === f.ziel.ebene && abstand(l, f.ziel) <= f.halt) f.da = true;
    if (!f.da) {
      const z = jaeger.find(e => e.d < 8)?.z;   // steht ein Jäger in Laufrichtung, erst von ihm weg
      const imWeg = z && (z.x - l.x) * (f.ziel.x - l.x) + (z.z - l.z) * (f.ziel.z - l.z) > 0.35 * abstand(l, z) * abstand(l, f.ziel);
      const aus = imWeg ? fluchtpunkt(raum, l, jaeger, { l: f.ziel }) : null;
      w.tun = { key: 'wflucht', ziel: aus ?? f.ziel, halt: aus ? 0.5 : f.halt - 0.2, rennen: true };
      return;
    }
  }
  // 3. stehen und sich wehren
  const reich = waffeWaehlen(raum, l, w, zs.find(e => e.sicht && (e.jagt || e.d < NAH_ANGRIFF))?.d ?? 20), nk = nahkampfWerte(l);
  const ziel = zielWahl(sid, zs, reich ? reich * 0.95 : nk.reichweite, id => (w.zu?.get(id) ?? 0) > jetzt);
  const nah = zs.find(e => e.sicht && !e.lauert && e.d <= nk.reichweite - 0.2 && (e.z.ebene ?? 0) === eb);
  if (nah && (!reich || l.w.nachladenT > 0 || nah.d < 1.2)) w.schlag = nah.z.id;
  else if (ziel && reich) { w.feuer = ziel.z.id; if (w.zielId !== ziel.z.id) { w.zielId = ziel.z.id; w.feuerAb = jetzt + WACHE.reaktion + Math.random() * WACHE.streu; } }
  else {
    const blickZu = ziel ?? jaeger[0]; if (blickZu) w.ein.b = Math.atan2(blickZu.z.x - l.x, blickZu.z.z - l.z);
    const a = aktiveWaffe(l); if (a && !((jaeger[0]?.d ?? 99) < 12) && a.mag < WAFFEN[a.art].magazin * 0.5) raum.nachladen(sid);   // Ruhe: nachladen
  }
}
