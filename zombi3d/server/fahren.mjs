// Fahrzeuge fahren (0.16.0): Ein-/Aussteigen, Fahren (server-autoritativ, Eingaben des Fahrers in Echtzeit wie bei den Figuren), Turm und Turmwaffen,
// Scheiben (0.31.0): stehende, ungepanzerte Fahrzeuge sind angreifbar (server/ki_auto.mjs); Schadenszustand `glas`/`seiten` je Fahrzeug, 'fzt' [k, seite, bruch] je Schlag.
// Wirkung (Zombies überfahren/walzen, Autos plattwalzen bzw. mit der Kanone sprengen, Mitspieler beiseiteschieben, Fahrlärm, Unfall), Blaulicht/Radio/Licht.
// Vorbild: zombies/server/fahrbar.mjs, ueberrollen.mjs, leopard.mjs, panzercrash.mjs, pkw.mjs. Der Fahrschritt selbst steht in gemeinsam/fahren.mjs (auch Client-Vorhersage).
// Client → Server: 'einsteigen' k, 'aussteigen', 'f' [n, gas, lenk, bremse, d, stufe, langsam, turmZiel, rohrZiel] (Fahrer), 'ft' [turmZiel, rohrZiel] (Schütze),
// 'kanone', 'fzs' 'blaulicht'|'radio'|'licht'. Server → Client: Zustand `fahrzeuge` (server/fahrschema.mjs), 'fzEinst' (Werte für Vorhersage und Hinweise),
// 'kn' [k, waffe, mx, my, mz, ix, iy, iz, art] (Schuss: Mündung, Einschlag in cm), 'fzc' [k, art, x, z, alter]
// (art 0 plattgewalzt, 1 Unfall, 2 gesprengt und brennt; alter in 1/10 s nur für später Beigetretene).
import { schleppVor, schleppSchritt, trennen, loesen, teilUmschalten, schildSchieben } from './schleppen.mjs';
import { TEIL } from '../gemeinsam/schleppen.mjs';
import { Fahrzeug, FZ_PLATT, FZ_BLAULICHT, FZ_RADIO, FZ_LICHT, FZ_BRAND, FZ_ZIVIL, FZ_GESPERRT, FZ_RUSS, winkelZu16 } from './fahrschema.mjs';
import { lichtAn, lichtSchalten, FZ_LICHT_AUS } from '../gemeinsam/fahrlicht.mjs';
import { mitMassen, FAHRKLASSE, FAHRNAME, PLAETZE, TURM, wrackHoehe, wrackWeich, rauchDauer, TURMWURF, turmFliegt, SCHLUESSEL_KLASSE, BLAULICHT, FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { BAUM_STOSS, baumStufe, baumBremse, baumSchaden } from '../gemeinsam/baumstoss.mjs';
import { fahrHoehe, fahrSchritt, weicheUnter, turmDrehen, tempoStufe, TEMPO_STUFE_MAX } from '../gemeinsam/fahren.mjs';
import { SCHEIBEN } from '../gemeinsam/scheiben.mjs';
import { autosMitPosten, WEG } from '../gemeinsam/postenpanzer.mjs';
import { muendung, schussBahn, flaechenSchaden, turmPause, WAFFEN_TURM, TURM_TEMPO, ROHR_TEMPO } from '../gemeinsam/kanone.mjs';
import { KANONE_WUCHT } from '../gemeinsam/panzertreffer.mjs';
import { PANZERUNG } from './kriegswaffen.mjs';
import { turmKreis, flugDauer } from '../gemeinsam/turmlage.mjs';
import { LUFTZ, munitionWahl, zuendpunkt, imKegel } from '../gemeinsam/luftzuendung.mjs';
import { EINGABE_MAX_D, EINGABE_GUTHABEN_MAX, KOERPER_RADIUS, ZOMBIE_RADIUS, zuCm, zombieTempoFaktor, flugRichtung } from '../gemeinsam/regeln.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { laermHoeren } from './zombie_ki.mjs';
import { zumKriecher } from './ki_treffer.mjs';
import { STELLE_RAND } from './ki_auto.mjs';
import { aktionAbbrechen } from './aktionen.mjs';
import { munNeu } from '../gemeinsam/fahrzeugmunition.mjs';
import { schussPruefen, munTakt } from './fahrzeugmun.mjs';
import { bordMgFeuern } from './bordmg.mjs';

export const EINSTIEG = 1.8;          // m Abstand zur Wanne, aus dem man einsteigt
const WALZ_TEMPO = 0.75;              // m/s: ab da walzt ein Panzer (Vorbild 6 px/s)
// Abstand eines Punkts zum Fahrzeugkasten (0 = darin)
export const abstandZurHuelle = (g, x, z) => { const ux = Math.sin(g.w), uz = Math.cos(g.w), dx = x - g.x - ux * (g.kv ?? 0), dz = z - g.z - uz * (g.kv ?? 0); return Math.hypot(Math.max(0, Math.abs(dx * ux + dz * uz) - (g.kl ?? g.l) / 2), Math.max(0, Math.abs(dx * uz - dz * ux) - g.b / 2)); };
const UEBERFAHR_TEMPO = 2;            // m/s: ab da verletzt ein Auto Zombies
const UEBERFAHR_SCHADEN = 12;         // LP je m/s (30 km/h ≈ 100 LP)
// 0.66.0: bis KRIECH_BIS bleibt ein Angefahrener als Kriecher liegen; wäre er tot, überlebt er so mit KRIECH_ANTEIL (mit KRIECH_REST der LP)
const KRIECH_BIS = 12.5, KRIECH_ANTEIL = 0.6, KRIECH_REST = 0.25;   // m/s (45 km/h)
const UNFALL_AB = 6, UNFALL_SCHADEN = 4;   // m/s Aufprall, LP je m/s darüber (nicht im Panzer)
const LAERM_TAKT = 1.5;               // s
const SCHUTZ_AUSSTIEG = 2;            // s, in denen Zombies den Ausgestiegenen nicht verletzen (Vorbild 3 s)
export const STEHT_TEMPO = 1.5;       // m/s: darunter steht das Fahrzeug – Zombies kommen an die Scheiben; ab da ist man geschützt, wer trommelt, fliegt ab
export const TROMMLER_MAX = 4;        // so viele Zombies zählen höchstens gleichzeitig
const BEDRAENGT_S = 1.5, MELDE_PAUSE = 8, KLOPF_LAERM = 18, KLOPF_LAERM_TAKT = 2, ABSCHUETTELN_WEIT = STELLE_RAND + 1;
const LEER = { g: 0, l: 0, b: 0, st: TEMPO_STUFE_MAX, la: 0 };

const VERKEHR_NAH = 150, VERKEHR_FERN_TAKT = 0.5;   // m: näher als das an einer Figur fährt ein Zivilauto jeden Takt; sonst grob (Server-Last auf dem langsamen HA-Host)
export class FahrSystem {
  constructor(raum) {
    this.raum = raum; const welt = raum.welt;
    const autos = this.autos = autosMitPosten(welt.autos, welt.grenze);   // hinten: die Postenpanzer, noch weit weg
    welt.kollision.setzeAutos(autos);   // Ausgangslage (ein Raum je Welt, wie bei den Türen)
    this.liste = mitMassen(autos).map((a, k) => ({ k, art: a.art, nr: a.nr, auftragPool: !!a.auftragPool, wrack: !!a.wrack, klasse: a.nr === undefined && !a.wrack ? FAHRKLASSE[a.art] ?? null : null, x: a.x, z: a.z, w: norm(a.w), v: 0, lenk: 0, turm: norm(a.w), rohr: 0, turmZiel: null, rohrZiel: 0,
      glas: 0, seiten: 0, angriffBis: 0, meldeAb: 0, laermAb: 0, trZeit: -1, trN: 0, insassen: [], queue: [], guthaben: 0, letzte: 0, seq: 0, flags: a.wrack ? FZ_PLATT : 0, platt: !!a.wrack, kuehl: 0, mun: munNeu(a.art), laermT: 0, schema: null, feld: { x: a.x, z: a.z, w: a.w }, l: a.l, b: a.b, kl: a.kl, kv: a.kv }));
    this.aktiv = new Set();
    raum.onMessage('einsteigen', (c, k) => this.einsteigen(c.sessionId, Number(k)));
    raum.onMessage('aussteigen', c => this.aussteigen(c.sessionId));
    raum.onMessage('f', (c, a) => this.eingabe(c.sessionId, a));
    raum.onMessage('ft', (c, a) => this.turmEingabe(c.sessionId, a));
    raum.onMessage('kanone', c => this.feuern(c.sessionId)); raum.onMessage('bordmg', c => bordMgFeuern(this, c.sessionId));   // 25.12. Bord-MG (server/bordmg.mjs)
    raum.onMessage('fzs', (c, was) => this.schalten(c.sessionId, String(was)));
  }
  get einst() { return this.raum.einst.fahr; }
  // Werte für die Clients: was fahrbar ist, Höchsttempo je Klasse (Vorhersage), Pausen der Turmwaffen
  ausgabe() { const e = this.einst; return { an: e.an, vmax: e.vmax, schluessel: e.schluessel, baumWalzen: !!e.baumWalzen, pause: { kanone: e.kanone.pause, mk: e.mk.pause } }; }
  beitritt(client) {
    client.send('fzEinst', this.ausgabe());
    for (const f of this.aktiv) {   // E11: noch brennende oder rauchende Wracks
      const alter = (performance.now() - f.brandAb) / 1000;
      if (f.flags & FZ_BRAND && alter < rauchDauer(f.art)) client.send('fzc', [f.k, 2, zuCm(f.x), zuCm(f.z), Math.max(1, Math.round(alter * 10))]);
    }
  }
  einstellungenGeaendert() { this.raum.broadcast('fzEinst', this.ausgabe()); }
  von(sid) { const l = this.raum.lauf.get(sid); return l && l.fz != null ? this.liste[l.fz] : null; }
  fahrbar(f) { return !!f && !!f.klasse && !f.platt && !!this.einst.an[f.klasse]; }
  // Abstand eines Punkts zur Wanne (0 = darin)
  abstand(f, x, z) {
    const ux = Math.sin(f.w), uz = Math.cos(f.w), dx = x - f.x - ux * f.kv, dz = z - f.z - uz * f.kv;
    return Math.hypot(Math.max(Math.abs(dx * ux + dz * uz) - f.kl / 2, 0), Math.max(Math.abs(dx * uz - dz * ux) - f.b / 2, 0));
  }
  melde(sid, text) { this.raum.clientSenden(sid, 'meldung', text); }
  aktivieren(f) {
    if (f.schema) return;
    f.schema = new Fahrzeug(); this.kopieren(f); this.raum.state.fahrzeuge.set(String(f.k), f.schema); this.aktiv.add(f);
  }
  // 0.69.1 Der Posten ist gefallen: sein Panzer steht verlassen bei (x, z) und lässt sich fahren (nr: Netzkennung des Postenpanzers)
  postenFreigeben(nr, x, z, w, turm) {
    const f = this.liste.find(g => g.nr === nr); if (!f || f.schema) return null;
    Object.assign(f, { x, z, w: norm(w), turm: norm(turm), rohr: 0, v: 0, klasse: FAHRKLASSE[f.art], feld: { x, z, w: norm(w) } });
    const h = this.raum.welt.kollision.hind; h?.versetze(f.k, f.x, f.z, f.w);
    const a = h?.liste[f.k]; if (a && !f.platt) Object.assign(a, { platt: false, weich: wrackWeich(f.art), h: FAHRZEUGE[f.art].h });
    this.aktivieren(f);
    return f;
  }
  // 0.87.0 Testmenü: Fahrzeug f nach (x, z) stellen, fahrbar (Postenfahrzeuge freigeben, andere versetzen)
  hinstellen(f, x, z, w) {
    if (f.nr !== undefined && !f.schema) { const g = this.postenFreigeben(f.nr, x, z, w, w); if (g && !FAHRKLASSE[g.art]) g.klasse = null; return g; }
    const alt = { x: f.x, z: f.z, r: Math.hypot(f.l, f.b) / 2 + 1.5 };
    Object.assign(f, { x, z, w: norm(w), turm: norm(w), v: 0, feld: { x, z, w: norm(w) } });
    this.raum.welt.kollision.hind?.versetze(f.k, x, z, f.w); this.raum.welt.wegfeld?.neuBerechnen?.(alt.x, alt.z, alt.r);
    if (f.schema) this.kopieren(f); else this.aktivieren(f);
    return f;
  }
  // Spielneustart: alle freigegebenen Postenpanzer wieder weg
  postenZurueck(nur = () => true) {
    for (const f of [...this.aktiv]) {
      if (f.nr === undefined || !nur(f)) continue;
      for (const sid of [...f.insassen]) this.aussteigen(sid, true);
      trennen(f);
      if (f.platt && !this.schliesst && f.x < 1e5) this.wrackAblegen(f);
      const alt = { x: f.x, z: f.z, r: Math.hypot(f.l, f.b) / 2 + 1.5 };
      this.raum.state?.fahrzeuge.delete(String(f.k)); this.aktiv.delete(f);
      Object.assign(f, { mun: munNeu(f.art), munKey: null, schema: null, klasse: null, x: WEG, z: WEG, v: 0, platt: false, flags: 0, insassen: [], queue: [], feld: { x: WEG, z: WEG, w: f.w } });
      this.raum.welt.kollision.hind?.versetze(f.k, WEG, WEG, f.w);
      this.raum.welt.wegfeld?.neuBerechnen?.(alt.x, alt.z, alt.r);
    }
  }
  // Wrack in einen Reserveplatz derselben Art umbuchen (der Platz des Fahrzeugs wird wieder frei)
  wrackAblegen(f) {
    const plaetze = this.liste.filter(g => g.wrack && g.art === f.art);
    const g = plaetze.find(q => !q.schema) ?? plaetze.sort((a, b) => (a.seit ?? 0) - (b.seit ?? 0))[0];
    if (g) this.wrackStellen(g, f.x, f.z, f.w, f.flags);
  }
  // Fahrzeug g als Wrack an (x, z): Hindernis und Wegfeld nachführen
  wrackStellen(g, x, z, w, flags = 0) {
    const welt = this.raum.welt, r = Math.hypot(g.l, g.b) / 2 + 1.5, alt = { x: g.x, z: g.z }, brand = !!(flags & FZ_BRAND);
    Object.assign(g, { x, z, w: norm(w), turm: norm(w), v: 0, platt: true, flags: (flags & (FZ_BRAND | FZ_RUSS)) | FZ_PLATT, seit: (this.wrackNr = (this.wrackNr ?? 0) + 1), feld: { x, z, w: norm(w) } });
    welt.kollision.hind?.versetze(g.k, x, z, g.w);
    const a = welt.kollision.hind?.liste[g.k]; if (a) { a.platt = true; a.h = wrackHoehe(g.art, g.k, brand); a.weich = wrackWeich(g.art, true, brand); }
    if (alt.x < 1e5) welt.wegfeld?.neuBerechnen?.(alt.x, alt.z, r);
    welt.wegfeld?.neuBerechnen?.(x, z, r);
    if (g.schema) this.kopieren(g); else this.aktivieren(g);
  }
  // 19.12. Ein Panzer schiebt das Wrack g (server/kolonne.mjs schieben): Lage, Hindernis und Anzeige nachführen; das Wegfeld der Zombies höchstens zweimal je Sekunde
  wrackSchieben(g, x, z, w) {
    const welt = this.raum.welt, dw = norm(w) - g.w; Object.assign(g, { x, z, w: norm(w), feld: { x, z, w: norm(w) } }); if (Number.isFinite(g.turm)) g.turm = norm(g.turm + dw);
    welt.kollision.hind?.versetze(g.k, x, z, g.w);
    const t = performance.now(); if (!(t - (g.feldT ?? -1e9) < 500)) { g.feldT = t; welt.wegfeld?.neuBerechnen?.(x, z, Math.hypot(g.l, g.b) / 2 + 3); }
    if (g.schema) this.kopieren(g);
  }
  // Turmbediener: der zweite Insasse, allein der Fahrer
  schuetze(f) { return TURM[f.art] ? (f.insassen[1] ?? f.insassen[0] ?? null) : null; }

  einsteigen(sid, k) {
    const l = this.raum.lauf.get(sid), f = this.liste[k];
    if (!l || !f || l.unten || l.aufT > 0 || l.fz != null || (l.ebene ?? 0) !== (f.eb ?? 0)) return false;   // 13.12. f.eb: Fahrzeug in der Tiefgarage
    if (!f.klasse) { if (f.hinterland) this.melde(sid, 'Im Einsatz: Polizei und Feuerwehr im Hinterland'); return false; }   // 0.97.0
    if (f.platt) { this.melde(sid, 'Das ist nur noch ein Wrack'); return false; }
    if (f.kolonne?.K.einzel && f.kolonne.K.seite !== (l.seite ?? 'bw')) { this.melde(sid, 'Feindliche Besatzung'); return false; }
    if (f.kolonne?.K.einzel && this.abstand(f, l.x, l.z) <= EINSTIEG + 0.4) { this.raum.kolonnen?.absteigen(f); this.melde(sid, 'Die Besatzung übergibt dir das Fahrzeug'); }   // 0.88.0
    if (f.zivil) { this.melde(sid, 'Da sitzt jemand am Steuer'); return false; }
    if (!this.einst.an[f.klasse]) { this.melde(sid, `${FAHRNAME[f.art]}: in diesem Level nicht fahrbar`); return false; }
    if (this.abstand(f, l.x, l.z) > EINSTIEG + 0.4) return false;   // kleine Toleranz für Netzverzug
    if (f.insassen.length >= PLAETZE[f.klasse]) { this.melde(sid, 'Kein Platz mehr frei'); return false; }
    if (!f.insassen.length && this.einst.schluessel && SCHLUESSEL_KLASSE[f.klasse] && !l.inv.zaehle('autoschluessel')) { this.melde(sid, 'Du brauchst einen Autoschlüssel (beim Durchsuchen zu finden)'); return false; }
    aktionAbbrechen(this.raum, sid);
    this.aktivieren(f);
    const vorher = { x: l.x, z: l.z, e: 0 };
    f.insassen.push(sid); f.munKey = null; l.fz = k; l.x = f.x; l.z = f.z; l.queue.length = 0; l.anim = 'stehen'; l.zielt = 0;
    if (f.insassen.length === 1) { f.queue.length = 0; f.guthaben = 0; f.letzte = performance.now(); f.turmZiel = null; }
    const n = FAHRNAME[f.art], turm = !!TURM[f.art], platz = f.insassen.length;
    const text = platz === 1 ? `Du fährst: ${n}${turm ? ' – allein bedienst du auch den Turm' : ''}` : platz === 2 && turm ? `${n}: du bedienst Turm und ${WAFFEN_TURM[TURM[f.art].waffe].name}` : `Du fährst mit: ${n}`;
    this.tuer(f, platz - 1);
    const fund = this.raum.zufallsfunde?.fahrzeug(sid, f, vorher);   // erstes Einsteigen eines Menschen: vielleicht liegt etwas darin
    this.melde(sid, fund ? `${fund} · ${text}` : text);
    if (platz === 2 && turm) this.melde(f.insassen[0], 'Ein Schütze bedient jetzt den Turm');
    return true;
  }

  // Aussteigen (auch in der Fahrt); ohne Fahrer rollt das Fahrzeug aus. erzwungen: am Boden, Verbindung weg, Neustart
  aussteigen(sid, erzwungen = false) {
    const l = this.raum.lauf.get(sid), f = this.von(sid) ?? this.liste.find(g => g.insassen.includes(sid));
    if (!f) return false;
    const warFahrer = f.insassen[0] === sid; if (l && !erzwungen) this.tuer(f, f.insassen.indexOf(sid));
    f.insassen = f.insassen.filter(i => i !== sid);
    if (warFahrer) { f.queue.length = 0; f.guthaben = 0; f.letzte = performance.now(); if (f.insassen[0]) this.melde(f.insassen[0], `Du fährst jetzt: ${FAHRNAME[f.art]}`); }
    f.turmZiel = null; if (TURM[f.art]) f.turmBleibt = true;   // 26.12. Gregor: „Die Panzer sollen so stehen bleiben, wie ich sie verlasse, also mit gedrehtem Turm“
    if (!f.insassen.length) f.flags &= ~(FZ_BLAULICHT | FZ_LICHT_AUS);   // „von Hand aus“ gilt nur für diese Fahrt
    if (!l) return true;
    l.fz = null;
    if (!erzwungen || l.unten) { const p = this.platzNeben(f); l.x = p.x; l.z = p.z; }
    l.ebene = f.eb ?? 0; l.queue.length = 0; l.schutzT = Math.max(l.schutzT, SCHUTZ_AUSSTIEG);
    return true;
  }
  // 16.12. Autotür des Platzes geht auf und wieder zu (vorn links, vorn rechts, hinten links, hinten rechts), client/autotueren.mjs
  tuer(f, platz) { if (f.klasse === 'pkw' && !f.platt && platz >= 0 && platz < 4 && Math.abs(f.v) < 3) this.raum.broadcast('at', [f.k, 1 << platz, 1100]); }
  // freier Platz neben der Wanne (rechts, dann links, dann ringsum)
  platzNeben(f) {
    const k = this.raum.welt.kollision, ux = Math.sin(f.w), uz = Math.cos(f.w), r = f.b / 2 + KOERPER_RADIUS + 0.45;
    const an = (lang, quer) => ({ x: f.x + ux * (lang + f.kv) + uz * quer, z: f.z + uz * (lang + f.kv) - ux * quer });
    for (const u of [0, 1.5, -1.5, 3, -3]) for (const seite of [1, -1]) { const p = an(u, seite * r); if (!k.blockiert(p.x, p.z, KOERPER_RADIUS + 0.05, f.eb ?? 0)) return p; }
    for (let rad = f.kl / 2 + 1; rad <= 30; rad += 1.5) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, p = { x: f.x + Math.sin(a) * rad, z: f.z + Math.cos(a) * rad }; if (!k.blockiert(p.x, p.z, KOERPER_RADIUS + 0.05, f.eb ?? 0)) return p; }
    return an(0, r);
  }

  // Fahreingabe [n, gas, lenk, bremse, d, stufe, langsam, turmZiel, rohrZiel] – hart geprüft
  eingabe(sid, a) {
    const f = this.von(sid); if (!f || f.insassen[0] !== sid || !Array.isArray(a) || a.length < 5) return false;
    const [n, g, le, b, d, st, la, tz, rz] = a.map(Number);
    if (![n, g, le, d].every(Number.isFinite)) return false;
    f.queue.push({ n: n >>> 0, g: Math.max(-1, Math.min(1, g)), l: Math.max(-1, Math.min(1, le)), b: b ? 1 : 0, d: Math.min(Math.max(d, 0), EINGABE_MAX_D), st: tempoStufe(st), la: la ? 1 : 0 });
    if (f.queue.length > 60) f.queue.splice(0, f.queue.length - 60);
    f.letzte = performance.now();
    if (this.schuetze(f) === sid) this.turmZielSetzen(f, tz, rz);
    return true;
  }
  turmEingabe(sid, a) { const f = this.von(sid); if (f && Array.isArray(a) && this.schuetze(f) === sid) this.turmZielSetzen(f, Number(a[0]), Number(a[1])); }
  turmZielSetzen(f, tz, rz) {
    const T = TURM[f.art]; if (!T || !Number.isFinite(tz)) return;
    f.turmZiel = norm(tz); f.rohrZiel = Number.isFinite(rz) ? Math.max(T.rohrMin, Math.min(T.rohrMax, rz)) : 0;
  }
  schalten(sid, was) {
    const f = this.von(sid); if (!f) return;
    if (was === 'blaulicht' && BLAULICHT[f.art] && f.insassen[0] === sid) f.flags ^= FZ_BLAULICHT;
    else if (was === 'radio' && !TURM[f.art]) f.flags ^= FZ_RADIO;
    else if ((was === 'schild' || was === 'kran') && f.art === 'bueffel' && f.insassen[0] === sid) teilUmschalten(f, was === 'schild' ? TEIL.SCHILD : TEIL.KRAN);
    else if (was === 'schlepp' && f.insassen[0] === sid) loesen(f);
    else if (was === 'licht' && f.insassen[0] === sid) f.flags = lichtSchalten(f.flags, lichtAn(f.flags, f.insassen.length, f.v, this.raum.zeit?.dunkel() ?? 0, this.raum.einst?.spielart === 'gefecht'));   // nachts brennt es von selbst
  }

  // ---- Scheiben (0.31.0) ----
  // Insassen, an die Zombies herankönnen: ungepanzertes Fahrzeug, das steht
  ausgesetzt() {
    const m = new Map();
    for (const [sid, l] of this.raum.lauf) { if (l.fz == null || l.unten || l.anBord) continue; const f = this.liste[l.fz]; if (this.angreifbar(f)) m.set(sid, l); }
    for (const f of this.aktiv) if (f.zivil && this.angreifbar(f)) m.set(f.zivil.id, f.zivil);   // Fahrer eines stehenden Zivilautos (server/verkehr.mjs)
    return m;
  }
  zivilKofferraum(id) { if (!/^a\d+$/.test(id)) return false; const f = this.liste[Number(id.slice(1))]; return !!f && (!!f.zivil || !!f.platt); }   // Kofferraum eines besetzten Zivilautos: tabu; 9.12. Gregor: ebenso der eines Wracks (zerstört, ausgebrannt, plattgewalzt)
  angreifbar(f) { return !!SCHEIBEN[f.art] && !f.platt && Math.abs(f.v) < STEHT_TEMPO; }
  bedraengt(f) { return f.angriffBis > this.raum.zombies.zeit; }
  // ein Zombie trommelt dt s an die Scheibe `seite`: der Schaden zählt für das ganze Fahrzeug (glas 0..1; 1 = zerbrochen)
  trommeln(f, seite, dt) {
    const zeit = this.raum.zombies.zeit;
    if (!this.bedraengt(f) && zeit >= f.meldeAb) { f.meldeAb = zeit + MELDE_PAUSE; this.meldeAlle(f, f.glas >= 1 ? 'Zombies greifen durch die kaputte Scheibe – Gas geben oder raus!' : 'Zombies trommeln gegen die Scheiben – Gas geben oder aussteigen!'); }
    f.angriffBis = zeit + BEDRAENGT_S;
    if (f.trZeit !== zeit) { f.trZeit = zeit; f.trN = 0; }
    if (++f.trN > TROMMLER_MAX) return;
    f.seiten |= 1 << seite;
    if (f.glas >= 1) return;
    f.glas += dt / this.einst.scheibe;
    if (f.glas < 1 - 1e-9) return;
    f.glas = 1; this.raum.broadcast('fzt', [f.k, seite, 1]); this.meldeAlle(f, 'Eine Scheibe ist zerbrochen – die Zombies kommen herein!');
  }
  // 0.86.1 Schuss durch eine Scheibe (gemeinsam/schuss.mjs): sie zerspringt – wie nach dem Trommeln kommen Zombies dann hinein
  scheibeZerschiessen(k, seite) {
    const f = this.liste[k]; if (!f || !SCHEIBEN[f.art] || f.platt) return;
    const bit = 1 << seite; if (f.glas >= 1 && (f.seiten & bit)) return;
    f.seiten |= bit; f.glas = 1; this.raum.broadcast('fzt', [f.k, seite, 1]);
  }
  meldeAlle(f, text) { for (const sid of f.insassen) this.melde(sid, text); }
  // hörbarer Schlag; das Getrommel lockt weitere Zombies in der Nähe
  klopfen(f, seite) {
    this.raum.broadcast('fzt', [f.k, seite, 0]);
    const zs = this.raum.zombies; if (zs.zeit < f.laermAb) return;
    f.laermAb = zs.zeit + KLOPF_LAERM_TAKT; laermHoeren([...zs.liste.values()], f.x, f.z, KLOPF_LAERM, zs.rnd);
  }
  // Anfahren: wer an der Karosserie hängt, wird weggestoßen und taumelt
  abschuetteln(f) {
    f.angriffBis = 0; const k = this.raum.welt.kollision;
    for (const z of this.raum.zombies.liste.values()) {
      if (z.tot || z.auto?.k !== f.k || this.abstand(f, z.x, z.z) > ABSCHUETTELN_WEIT) continue;
      const dx = z.x - f.x - Math.sin(f.w) * f.kv, dz = z.z - f.z - Math.cos(f.w) * f.kv, d = Math.hypot(dx, dz) || 1;
      for (let i = 0; i < 4; i++) [z.x, z.z] = k.bewege(z.x, z.z, z.x + dx / d * 0.2, z.z + dz / d * 0.2, ZOMBIE_RADIUS, z.ebene ?? 0);
      z.taumelT = 0.9; z.anim = 5; z.angriffT = z.wirkT = 0; z.trommelt = false; z.auto = null;
    }
  }
  // neues Spiel: alle Scheiben wieder heil
  neuStart() { for (const f of this.liste) { f.glas = f.seiten = f.angriffBis = f.meldeAb = f.laermAb = 0; f.mun = munNeu(f.art); f.munKey = null; } }

  figurNah(f) { for (const l of this.raum.lauf.values()) if (Math.abs(l.x - f.x) < VERKEHR_NAH && Math.abs(l.z - f.z) < VERKEHR_NAH && Math.hypot(l.x - f.x, l.z - f.z) < VERKEHR_NAH) return true; return false; }
  // ein Takt
  schritt(dt) {
    const tf = this.raum.welt.tarnfelder; if (tf && (this.walzT = (this.walzT ?? 0) + dt) > 0.2) { this.walzT = 0; for (const f of this.liste) if (Math.abs(f.v ?? 0) > 0.3 && !(f.eb > 0)) tf.walzen(f.x, f.z, (FAHRZEUGE[f.art]?.b ?? 2) / 2); }   // 26.12. Fahrzeuge walzen Weizen und hohes Gras nieder, wie im Bild (client/felderbild.mjs)
    this.raum.verkehr?.schritt(); this.raum.zerst?.zaeuneMelden(); this.raum.zerst?.moebelMelden();
    const r = this.raum, welt = r.welt, jetzt = performance.now(), werte = this.einst;
    schleppVor(this);
    for (const f of this.aktiv) {
      for (const sid of [...f.insassen]) { const l = r.lauf.get(sid); if (!l || l.fz !== f.k) f.insassen = f.insassen.filter(i => i !== sid); else if (l.unten) this.aussteigen(sid, true); }
      const x0 = f.x, z0 = f.z, w0 = f.w; let anstoss = 0;
      if (f.zivil) {   // Zivilverkehr: fährt seine Bahn (ohne Fahrphysik, ohne Unfälle); fern aller Figuren (> VERKEHR_NAH) nur alle VERKEHR_FERN_TAKT s, dann mit dem gesammelten dt (und einer Vorausschau)
        f.fernT = (f.fernT ?? Math.random() * VERKEHR_FERN_TAKT) + dt;
        if (f.fernT >= VERKEHR_FERN_TAKT || this.figurNah(f)) { const d = f.fernT; f.fernT = 0; this.raum.verkehr.fahre(f, d); }
      }
      else if (f.gezogenVon) f.queue.length = 0;   // am Haken: server/schleppen.mjs bewegt es
      else if (f.liegt) { f.v = 0; f.queue.length = 0; }
      else if (f.stuetz) this.raum.stuetzpunkt?.fahre(f);   // 0.96.0 Stützpunkt: Haubitzen, Skyranger, Lkw (server/stuetzpunkt.mjs)
      else if (f.hinterland) this.raum.hinterland?.fahre(f);   // 0.97.0 Polizeisperre / Löschfahrzeug im Hinterland (server/hinterland.mjs): keine Fahrphysik
      else if (f.transport) (f.transport === 'mun' ? this.raum.munLkw : this.raum.lkw)?.fahre(f);   // 13.12. Transport-Unimog zum Einbruch (server/lkwtransport.mjs)
      else if (f.raeumt) this.raum.raeumer?.fahre(f, dt);   // 23.12. Büffel räumt Wracks für den Vorstoß (server/strassenraeumer.mjs)
      else if (f.kolonne) this.raum.kolonnen?.fahre(f);   // 0.82.0 Panzerkolonne (server/kolonne.mjs)
      else if (f.insassen.length && !f.platt) {
        f.guthaben = Math.min(EINGABE_GUTHABEN_MAX, f.guthaben + dt);
        while (f.queue.length && f.guthaben + 1e-9 >= f.queue[0].d) { const e = f.queue.shift(); f.guthaben -= e.d; if (f.art === 'bueffel') schildSchieben(this, f, e); fahrSchritt(f, e, welt.kollision, werte, welt.gelaende); f.seq = e.n; f.stufe = e.st; anstoss = Math.max(anstoss, f.anstoss); }
        if (!f.queue.length && jetzt - f.letzte > 300 && f.v) { fahrSchritt(f, LEER, welt.kollision, werte, welt.gelaende, Math.min(dt, EINGABE_MAX_D)); anstoss = Math.max(anstoss, f.anstoss); }   // Fahrer schweigt: ausrollen
      } else if (f.v) { fahrSchritt(f, LEER, welt.kollision, werte, welt.gelaende, Math.min(dt, EINGABE_MAX_D)); anstoss = Math.max(anstoss, f.anstoss); }
      const bewegt = f.x !== x0 || f.z !== z0 || f.w !== w0;
      if (bewegt) {
        welt.kollision.hind?.versetze(f.k, f.x, f.z, f.w, f.eb ?? 0);
        const b = r.behaelter?.liste.get('a' + f.k); if (b) { b.x = f.x; b.z = f.z; }   // der Kofferraum fährt mit
        this.wirkung(f);
      }
      if (this.bedraengt(f) && Math.abs(f.v) >= STEHT_TEMPO) this.abschuetteln(f);
      if (anstoss > UNFALL_AB) this.unfall(f, anstoss);
      for (const sid of f.insassen) { const l = r.lauf.get(sid); if (l) { l.x = f.x; l.z = f.z; l.blick = f.w; l.ebene = f.eb ?? 0; } }
      // Turm: folgt dem Ziel des Schützen; ohne Bediener dreht er nach vorn, nach dem Aussteigen bleibt er stehen (turmBleibt) und dreht sich nur mit der Wanne
      if (TURM[f.art] && !f.gezogenVon) {
        const hat = (f.insassen.length || f.flak) && f.turmZiel != null;   // 0.89.0 f.flak: der Skyranger richtet sich selbst auf Drohnen (server/flak.mjs)
        if (!hat && f.turmBleibt && !f.flak && !f.stuetz && !f.kolonne && !f.transport) { if (f.w !== w0) f.turm = norm(f.turm + f.w - w0); }
        else { f.turm = norm(turmDrehen(f.turm, hat ? f.turmZiel : f.w, dt, TURM_TEMPO)); f.rohr = turmDrehen(f.rohr, hat ? f.rohrZiel : 0, dt, ROHR_TEMPO); }
      }
      f.kuehl -= dt; if (f.mun) munTakt(r, f, dt);   // begrenzte Munition bei menschlichem Schützen (server/fahrzeugmun.mjs)
      // Fahrlärm lockt Zombies (alle 1,5 s; je schneller, desto weiter; Panzer und Martinshorn lauter)
      f.laermT -= dt;
      const horn = !!(f.flags & FZ_BLAULICHT);
      if (f.laermT <= 0 && (Math.abs(f.v) > 1.25 || horn) && werte.laerm > 0) {
        f.laermT = LAERM_TAKT;
        const weite = Math.max(Math.abs(f.v) > 1.25 ? (20 + Math.abs(f.v) * 1.5) * (f.klasse === 'panzer' ? 1.5 : 1) : 0, horn ? 80 : 0) * werte.laerm;
        if (f.zivil) laermHoeren([...r.zombies.liste.values()], f.x, f.z, weite, r.zombies.rnd, null, true);   // Verkehr lockt an, ruft aber keine Horden
        else this.laerm(f.x, f.z, weite);
      }
      // Stillstand an neuer Stelle: Wegfeld der Zombies an alter und neuer Stelle nachziehen
      if (!f.v && (f.feld.x !== f.x || f.feld.z !== f.z || f.feld.w !== f.w)) {
        const rad = Math.hypot(f.l, f.b) / 2 + 1.5;
        welt.wegfeld?.neuBerechnen?.(f.feld.x, f.feld.z, rad); welt.wegfeld?.neuBerechnen?.(f.x, f.z, rad); f.feld = { x: f.x, z: f.z, w: f.w };
      }
    }
    schleppSchritt(this, dt);
  }
  laerm(x, z, weite) { if (weite > 0) laermHoeren([...this.raum.zombies.liste.values()], x, z, weite, this.raum.zombies.rnd, null, true, 0, this.raum.zombies); }

  // Wirkung der Bewegung: Zombies überfahren/walzen, Autos plattwalzen, Spieler und langsame Zombies aus dem Weg schieben
  wirkung(f) {
    const r = this.raum, k = r.welt.kollision, e = this.einst, panzer = f.klasse === 'panzer', tempo = Math.abs(f.v);
    const ux = Math.sin(f.w), uz = Math.cos(f.w), cx = f.x + ux * f.kv, cz = f.z + uz * f.kv, hl = f.kl / 2, hb = f.b / 2, weit = hl + 2;
    const lage = (x, z) => { const dx = x - cx, dz = z - cz; return [dx * ux + dz * uz, dx * uz - dz * ux]; };
    const schieben = (o, rad, eb, hopt = null) => {   // quer aus der Wanne schieben (zur näheren Seite)
      const [, quer] = lage(o.x, o.z), s = quer >= 0 ? 1 : -1, weg = hb + rad + 0.08 - Math.abs(quer);
      for (let i = 0; i < 4; i++) [o.x, o.z] = k.bewege(o.x, o.z, o.x + uz * s * weg / 4, o.z - ux * s * weg / 4, rad, eb, hopt);
    };
    const fahrer = f.insassen[0] ?? null, eigene = fahrer != null ? (r.lauf.get(fahrer)?.seite ?? SEITE.BW) : f.kolonne?.K.seite ?? null;
    for (const z of r.zombies.liste.values()) {
      if (z.tot || z.reiter || (z.ebene ?? 0) !== (f.eb ?? 0) || Math.abs(z.x - cx) > weit || Math.abs(z.z - cz) > weit) continue;
      const [lang, quer] = lage(z.x, z.z); if (Math.abs(lang) > hl + ZOMBIE_RADIUS || Math.abs(quer) > hb + ZOMBIE_RADIUS) continue;
      if (eigene != null && z.seite === eigene) { schieben(z, ZOMBIE_RADIUS, f.eb ?? 0); continue; }   // 9.12. Gregor: eigene Soldaten werden nie überfahren, nur beiseitegeschoben (N-Soldaten weiter)
      if (panzer && e.walzen && tempo > WALZ_TEMPO) { r.zombies.treffer(z, z.lp + 1, f.x, f.z, fahrer); r.broadcast('zt', [zuCm(z.x), zuCm(z.z), 1, 30, 0, Number(z.id), flugRichtung(f.x, f.z, z.x, z.z)]); continue; }
      if (tempo > UEBERFAHR_TEMPO && e.ueberfahren > 0 && !(z.fzT > r.zombies.zeit)) {
        z.fzT = r.zombies.zeit + 0.5;
        const kann = !!r.einst.ki?.trefferfolgen && !z.boss && !z.kriecht && zombieTempoFaktor(z.typ) >= 1 && tempo <= KRIECH_BIS;
        let schaden = tempo * UEBERFAHR_SCHADEN * e.ueberfahren;
        if (z.kriecht && !z.boss) schaden = z.lp + 1;   // ein Kriecher übersteht kein zweites Mal
        else if (kann && schaden >= z.lp && r.zombies.rnd() < KRIECH_ANTEIL) schaden = Math.max(0, z.lp - z.lpMax * KRIECH_REST);
        const tot = r.zombies.treffer(z, schaden, f.x - ux * Math.sign(f.v) * 3, f.z - uz * Math.sign(f.v) * 3, fahrer, { rueck: 1.6, taumel: 0.9 });
        r.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0, 90, 0, Number(z.id), flugRichtung(f.x, f.z, z.x, z.z)]);
        if (!panzer) f.v *= 0.88;   // jeder Aufprall bremst
        if (!tot && kann) { zumKriecher(z); z.fzT = r.zombies.zeit + 1.5; }
        if (tot) continue;
      }
      schieben(z, ZOMBIE_RADIUS, f.eb ?? 0);
    }
    for (const [sid, l] of r.lauf) {
      if (l.fz != null || (l.ebene ?? 0) !== (f.eb ?? 0) || Math.abs(l.x - cx) > weit || Math.abs(l.z - cz) > weit) continue;
      const [lang, quer] = lage(l.x, l.z); if (Math.abs(lang) > hl + KOERPER_RADIUS || Math.abs(quer) > hb + KOERPER_RADIUS) continue;
      schieben(l, KOERPER_RADIUS, f.eb ?? 0); l.queue.length = 0; void sid;
    }
    const ohne = { ohne: f.k };
    for (const m of r.menschen?.liste.values() ?? []) {   // Menschen: beiseite, nie verletzt
      if (Math.abs(m.x - cx) > weit || Math.abs(m.z - cz) > weit) continue;
      const [lang, quer] = lage(m.x, m.z); if (Math.abs(lang) <= hl + KOERPER_RADIUS && Math.abs(quer) <= hb + KOERPER_RADIUS) schieben(m, KOERPER_RADIUS, 0, ohne);
    }
    if (panzer && e.walzen) for (const a of weicheUnter(k, f.art, f.k, f.x, f.z, f.w)) this.plattmachen(this.liste[a.k], 0);
    if (panzer && e.baumWalzen) { const B = {}; r.zerst?.walzen(cx, cz, ux, uz, hl, hb, f.v < 0 ? f.w + Math.PI : f.w, B); if (B.r || B.rl) this.baumStoss(f, B); }
    else if (panzer) r.zerst?.drahtWalzen?.(cx, cz, ux, uz, hl, hb);   // 20.12. Stacheldraht auch ohne Bäumewalzen platt   // Bäume unter der Wanne fallen in Fahrtrichtung (E6)
    else if (Math.abs(f.v ?? 0) > 0.3) r.zerst?.haselWalzen(cx, cz, ux, uz, hl, hb, f.v < 0 ? f.w + Math.PI : f.w);   // 12.12. jedes Fahrzeug drückt Haselsträucher um
  }
  // 21.12. Gregor: dicke Bäume bremsen kurz, bei hohem Tempo leidet die Panzerung (gemeinsam/baumstoss.mjs); liegende Stämme bremsen höchstens wie ein mittlerer Baum
  baumStoss(f, { r = 0, rl = 0 }) {
    const jetzt = performance.now(), schaden = baumSchaden(f.v, r); if (schaden) this.raum.kriegswaffen?.baumStoss(f, schaden);
    const dick = Math.max(r, Math.min(rl, BAUM_STOSS.dick - 0.01)); if (!baumStufe(dick) || jetzt < (f.baumBis ?? 0)) return;
    f.baumBis = jetzt + BAUM_STOSS.pause * 1000; f.v = baumBremse(f.v, dick);
  }
  // Auto wird zum Wrack: Insassen steigen aus, niemand kann mehr einsteigen. art 0 = vom Panzer plattgewalzt; art 2 = von der Kanone getroffen: es explodiert,
  // brennt und bleibt ausgebrannt stehen (E11, FZ_BRAND). Ein ausgebranntes Wrack kann ein Panzer noch plattwalzen.
  plattmachen(g, art = 0, einzeln = false) {   // einzeln: zählt bei Auftrags-Lkw nur als ein Treffer (RPG-7, Explosion daneben)
    if (!g || (g.zivil && !(art >= 2 && this.raum.einst.spielart === 'gefecht')) || (g.platt && !(art === 0 && g.flags & FZ_BRAND && !TURMWURF[g.art]))) return false;   // 0.85.0 über eine Panzerwanne fährt man, man walzt sie nicht
    if (g.aushalten && !g.platt) {   // 10.12. Gregor „5-10 Treffer je LKW“: Lkw eines Auftrags (server/auftraege.mjs) hält 5–10 RPG-7 aus; Panzerfaust, Kanone,
      if (art === 0) return false;   // Artillerie und Drohne zerstören ihn sofort („na klar, ist doch logisch“). Überrollen gibt es nicht
      if (einzeln && ++g.aushalten.n < g.aushalten.max) { this.raum.broadcast('meldung', `⚠ Lkw getroffen – hält noch ${g.aushalten.max - g.aushalten.n} Treffer aus`); this.laerm(g.x, g.z, 20 * this.einst.laerm); return false; }
    }
    if (g.zivil) this.raum.verkehr?.gesprengt(g);
    for (const sid of [...g.insassen]) this.aussteigen(sid);
    const brand = art >= 2;   // 3 = von Artillerie getroffen: riesiger Feuerball (0.92.1)
    const kohle = art === 0 && g.flags & FZ_BRAND ? FZ_RUSS : 0;   // 26.12. ein ausgebranntes Wrack bleibt auch platt verkohlt
    g.platt = true; g.v = 0; g.flags = (g.flags & ~(FZ_BLAULICHT | FZ_RADIO | FZ_LICHT | FZ_BRAND | FZ_RUSS)) | FZ_PLATT | (brand ? FZ_BRAND : kohle);
    if (brand) { g.brandAb = performance.now(); this.raum.kriegsschaden?.baeume.brand(g); }   // 26.12. Bäume daneben verlieren ihr Laub und verkohlen
    const a = this.raum.welt.kollision.hind?.liste[g.k]; if (a) { a.platt = true; a.h = wrackHoehe(g.art, g.k, brand); a.weich = wrackWeich(g.art, true, brand); }
    if (brand && turmFliegt(g.art)) { this.raum.welt.kollision.setzeTurm(g.k, turmKreis(g.art, g.k, g.x, g.z)); this.turmFaellt(g); }   // 0.96.0 abgesprengter Turm: niedriges, übersteigbares Hindernis
    this.aktivieren(g);
    this.raum.broadcast('fzc', [g.k, art, zuCm(g.x), zuCm(g.z)]); this.laerm(g.x, g.z, 40 * this.einst.laerm);
    return true;
  }
  // 20.12. Gregor: der herabfallende Turm (gemeinsam/turmlage.mjs FLUG) trifft, wer nach der Flugzeit an der Landestelle steht – Spieler, Bots, Soldaten, Zombies
  turmFaellt(g) {
    const kr = turmKreis(g.art, g.k, g.x, g.z), r = kr.r + 0.6, raum = this.raum;
    const t = setTimeout(() => { try { raum.granaten?.flaeche({ x: kr.x, z: kr.z, y: 0, ebene: 0, feind: false, von: null, ursache: 'herabfallender Panzerturm' }, r, d => flaechenSchaden(600, r, d), d => flaechenSchaden(160, r, d)); } catch { /* Raum schon beendet */ } }, flugDauer(g.art) * 1000);
    t.unref?.();
  }
  unfall(f, anstoss) {
    this.raum.broadcast('fzc', [f.k, 1, zuCm(f.x), zuCm(f.z)]); this.laerm(f.x, f.z, 45 * this.einst.laerm);
    if (f.klasse === 'panzer') return;
    for (const sid of [...f.insassen]) this.raum.spielerGetroffen(sid, (anstoss - UNFALL_AB) * UNFALL_SCHADEN, false, undefined, 'rumpf', 'Unfall (Fahrzeug)');
  }

  // Turmwaffe abfeuern (Schütze; allein der Fahrer): gerade Bahn ab der Mündung, Flächenschaden am Einschlag, Lärm an Panzer und Einschlag
  feuern(sid) {
    const f = this.von(sid), T = f && TURM[f.art]; if (!T || this.schuetze(f) !== sid || f.kuehl > 0 || f.platt) return null;
    if (!schussPruefen(this.raum, f, sid, (s, t) => this.melde(s, t))) return null;   // Munition: nur Menschen zählen
    const r = this.raum, welt = r.welt, e = this.einst, wd = WAFFEN_TURM[T.waffe], w = e[T.waffe];
    f.kuehl = turmPause(f.art, w.pause) - (r.seitTakt?.() ?? 0);
    const mu = muendung(f, fahrHoehe(welt.gelaende, f));
    const zombies = []; for (const z of r.zombies.liste.values()) if (!z.tot && (z.ebene ?? 0) === 0) zombies.push(z);
    const b = schussBahn({ m: mu.m, d: mu.d, reichweite: wd.reichweite, kollision: welt.kollision, gelaende: welt.gelaende, zombies, k: f.k, zaun: 'hart' }), [ix, iy, iz] = b.punkt;
    if (T.waffe === 'mk' && b.art === 'auto') { this.mkAufAuto(f, ix, iz); r.kriegswaffen?.mkTreffer(ix, iz, mu.d, sid, f); }   // 0.99.150 Gregor 11.12.: Bordwaffe auf ein Auto – nach 6–8 Treffern brennt es
    if (T.waffe === 'mk' && munitionWahl(f.art, b.art) === 'luft') return this.luftzuenden(sid, f, mu, b, zombies);   // 0.96.0 Airburst (Skyranger immer, Puma außer gegen Fahrzeuge)
    let tote = 0, getroffen = 0;
    if (b.art !== 'luft') {
      const oben = b.art === 'haus' ? welt.innen?.ebeneBei?.(ix, iy, iz) ?? 0 : 0;   // 24.12. Treffer im Obergeschoss: es trifft, wer dort ist
      for (const z of oben ? [...r.zombies.liste.values()].filter(q => !q.tot && (q.ebene ?? 0) === oben) : zombies) {
        const d = Math.hypot(z.x - ix, z.z - iz); if (d > w.radius || (!oben && Math.abs(welt.gelaende.terrainAn(z.x, z.z) - iy) > w.radius + 2)) continue;
        const tot = r.zombies.treffer(z, flaechenSchaden(w.schaden, w.radius, b.id === z.id ? 0 : d), ix, iz, sid, { rueck: 1.5, taumel: 0.8 }); getroffen++; if (tot) tote++;
        if (getroffen <= 12) r.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0, 100, 0, Number(z.id), flugRichtung(ix, iz, z.x, z.z)]);
      }
      if (r.einst.friendlyFire) for (const [pid, l] of r.lauf) { const d = Math.hypot(l.x - ix, l.z - iz); if (l.fz == null && (l.ebene ?? 0) === oben && d <= w.radius) r.spielerGetroffen(pid, flaechenSchaden(w.schaden * 0.15, w.radius, d), false, 'splitter', 'rumpf', 'Panzerkanone (' + f.art + ')'); }
      if (wd.wrackRadius) for (const g of this.liste) if (g !== f && !g.platt && FAHRKLASSE[g.art] !== 'panzer' && !PANZERUNG[g.art] && abstandZurHuelle(g, ix, iz) <= wd.wrackRadius) this.plattmachen(g, 2, true);   // 0.71.0: die Kanone zerstört jedes ungepanzerte Fahrzeug, auch Bus, Lkw und fahrenden Verkehr
      // 25.12. Gregor: gepanzerte Fahrzeuge fallen auch der Kanone des Spielers nicht mehr auf einen Schlag – Panzerung und Seite zählen wie bei der KI (gemeinsam/panzertreffer.mjs KANONE_WUCHT)
      if (wd.wrackRadius) { const g = this.liste.find(q => q !== f && !q.platt && PANZERUNG[q.art] && abstandZurHuelle(q, ix, iz) <= 0.8); if (g) { if (r.kriegswaffen) { r.kriegswaffen.gewarntVon({ g, f: g }, sid, f); r.kriegswaffen.panzerTreffer({ g, f: g }, KANONE_WUCHT, mu.d, sid); } else this.plattmachen(g, 2, true); } }
      this.laerm(ix, iz, wd.laermEinschlag * e.laerm); r.menschen?.schuss(ix, iz, 100);
      r.endziel?.treffer(ix, iy, iz, T.waffe, sid);   // LVL3 Frachter, LVL4 Raketenstellung
      r.zerst?.einschlag(b, T.waffe, mu.d, mu.m);   // Bäume fällen, Loch in die Hauswand (E6, server/zerstoerung.mjs)
    }
    this.laerm(f.x, f.z, wd.laerm * e.laerm); r.menschen?.schuss(f.x, f.z, 100);
    if (getroffen) r.clientSenden(sid, 'marker', [0, tote ? 1 : 0]);
    r.broadcast('kn', [f.k, T.waffe === 'kanone' ? 0 : 1, ...mu.m.map(zuCm), zuCm(ix), zuCm(iy), zuCm(iz), ['luft', 'boden', 'haus', 'baum', 'auto', 'zombie'].indexOf(b.art)]);
    return { bahn: b, tote, getroffen };
  }

  // 0.99.150 Gregor 11.12.: Maschinenkanone (Marder, Puma, Skyranger) auf ein ungepanzertes Auto: je Treffer zählt eins, nach 6–8 wird es wie von der Kanone gesprengt (brennt)
  // Bordkanone der KI-Fahrzeuge (server/kolonne.mjs) trifft ein geparktes Auto: kein Brand, aber die Löcher bleiben
  mkLoch(ix, iz) { const g = this.liste.find(q => !q.schema && !q.platt && q.x < 1e5 && Math.abs(q.x - ix) < 8 && Math.abs(q.z - iz) < 8 && abstandZurHuelle(q, ix, iz) <= 1.5); if (g) this.aktivieren(g); }
  mkAufAuto(von, ix, iz) {
    for (const g of this.liste) {
      if (g === von || g.platt || g.x > 1e5 || FAHRKLASSE[g.art] === 'panzer' || abstandZurHuelle(g, ix, iz) > 1.5) continue;
      this.aktivieren(g);   // 16.12. ab jetzt ein eigenes Objekt: nur daran können die Einschusslöcher hängen (client/mkspuren.mjs auto)
      g.mkTreffer = (g.mkTreffer ?? 0) + 1; g.mkMax ??= 6 + Math.floor(Math.random() * 3);
      if (g.mkTreffer >= g.mkMax) this.plattmachen(g, 2, true);
      return;
    }
  }

  // 0.96.0 Airburst (gemeinsam/luftzuendung.mjs): zündet kurz vor dem Ziel bzw. mit Annäherungszünder an einer feindlichen Drohne; Splitterkegel nach vorn gegen Soldaten, Zombies und Drohnen.
  // Meldungen: 'kn' (Leuchtspur bis zum Zündpunkt, „Luft“) und 'luftz' [x, y, z (cm), Richtung ×100 x, y, z]
  luftzuenden(sid, f, mu, b, zombies) {
    const r = this.raum, e = this.einst, welt = r.welt, l = r.lauf.get(sid), seite = l?.seite ?? 'bw';
    const weit = Math.hypot(b.punkt[0] - mu.m[0], b.punkt[1] - mu.m[1], b.punkt[2] - mu.m[2]);
    const drohnen = r.flak?.drohnen(seite) ?? [], zp = zuendpunkt(mu.m, mu.d, weit, drohnen), p = zp.p;
    let getroffen = 0, tote = 0, drohnenWeg = 0;
    if (zp.drohne) {   // der Zünder löst in der Nähe der Drohne aus: sie fällt (Aufklärer nach Treffern wie bei Skyranger-Abschuss)
      const d = zp.drohne;
      if (d.art === 'aufkl') { if (r.aufklaerung.beschuss({ seite }, mu.m, mu.d, zp.t + 8) === 2) drohnenWeg++; }
      else { r.einschlaege.ausloesen(d.x, d.y, d.z, 1); r.drohnen.ende(d.sid, 'abgeschossen'); drohnenWeg++; }
    }
    for (const q of drohnen) if (q !== zp.drohne && q.art === 'aufkl' && Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) <= LUFTZ.drohne * 0.6 && r.aufklaerung.beschuss({ seite }, p, [q.x - p[0], q.y - p[1], q.z - p[2]].map(c => c / (Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) || 1)), 2 * LUFTZ.drohne) === 2) drohnenWeg++;
    for (const z of zombies) {
      if (z.soldat && z.seite === seite) continue;   // eigene Soldaten bleiben heil
      const a = imKegel(p, mu.d, [z.x, welt.gelaende.terrainAn(z.x, z.z) + 1.0, z.z]); if (a === null) continue;
      const tot = r.zombies.treffer(z, flaechenSchaden(LUFTZ.schaden, LUFTZ.kegel, a), p[0] - mu.d[0], p[2] - mu.d[2], sid, { rueck: 0.6, taumel: 0.5 }); getroffen++; if (tot) tote++;
      if (getroffen <= 12) r.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0, 100, 0, Number(z.id), flugRichtung(p[0], p[2], z.x, z.z)]);
    }
    if (r.einst.friendlyFire) for (const [pid, q] of r.lauf) if (q.fz == null && (q.ebene ?? 0) === 0 && imKegel(p, mu.d, [q.x, welt.gelaende.terrainAn(q.x, q.z) + 1, q.z]) !== null) r.spielerGetroffen(pid, LUFTZ.schaden * 0.1, false, 'splitter', 'rumpf', 'Bordwaffe (' + f.art + ')');
    const wd = WAFFEN_TURM.mk; this.laerm(p[0], p[2], wd.laermEinschlag * e.laerm); r.menschen?.schuss(f.x, f.z, 100); this.laerm(f.x, f.z, wd.laerm * e.laerm);
    if (getroffen || drohnenWeg) r.clientSenden(sid, 'marker', [0, tote || drohnenWeg ? 1 : 0]);
    r.broadcast('kn', [f.k, 1, ...mu.m.map(zuCm), ...p.map(zuCm), 0]);
    r.broadcast('luftz', [...p.map(zuCm), ...mu.d.map(c => Math.round(c * 100))]);
    return { bahn: b, tote, getroffen, luftz: true, drohnen: drohnenWeg, punkt: p };
  }

  // Raum endet: Fahrzeuge zurück auf ihre Plätze (Hindernisse und Wegfeld gehören der Welt, nicht dem Raum)
  aufraeumen() {
    this.schliesst = true; this.postenZurueck();
    const welt = this.raum.welt; welt.kollision.setzeAutos(this.autos);
    for (const f of this.aktiv) { const a = welt.autos[f.k], rad = Math.hypot(f.l, f.b) / 2 + 1.5; if (!a) { welt.wegfeld?.neuBerechnen?.(f.x, f.z, rad); continue; } if (f.feld.x === a.x && f.feld.z === a.z) continue; welt.wegfeld?.neuBerechnen?.(f.feld.x, f.feld.z, rad); welt.wegfeld?.neuBerechnen?.(a.x, a.z, rad); }
    this.aktiv.clear();
  }
  // genaue Werte → Schema (gerundet, nur bei Änderung); einmal je Patch
  kopieren(f) {
    const s = f.schema, setze = (n, v) => { if (s[n] !== v) s[n] = v; };
    setze('x', zuCm(f.x)); setze('z', zuCm(f.z)); setze('w', winkelZu16(f.w)); setze('v', Math.max(-32000, Math.min(32000, Math.round(f.v * 100)))); setze('lenk', Math.round((f.lenk ?? 0) * 100)); setze('eb', f.eb ?? 0);
    setze('turm', winkelZu16(f.turm)); setze('rohr', Math.round(f.rohr * 100)); this.raum.welt.kollision.hind?.turmSetzen(f.k, s.turm / 65536 * 2 * Math.PI, s.rohr / 100);   // 21.12. Kanonenrohr als Hindernis, mit denselben gerundeten Werten wie der Client (gemeinsam/rohr.mjs)
    setze('seq', f.seq >>> 0); setze('flags', f.flags | (f.platt ? FZ_PLATT : 0) | (f.zivil ? FZ_ZIVIL : 0) | (!f.klasse ? FZ_GESPERRT : 0)); setze('insassen', f.insassen.join(',')); setze('glas', Math.floor(f.glas * 100)); setze('seiten', f.seiten);
    setze('teile', (f.teile ?? 0) | (f.liegt ? TEIL.LIEGT : 0)); setze('zug', f.gezogenVon ? f.gezogenVon.k + 1 : 0);
  }
  abgleich() { for (const f of this.aktiv) this.kopieren(f); }
}
function norm(w) { w %= 2 * Math.PI; return w < 0 ? w + 2 * Math.PI : w; }
