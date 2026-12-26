// 0.70.0 Gefecht: die feindlichen Soldaten im Bild (Server: server/gegner.mjs, server/gegner_ki.mjs). Sie kommen im Netz wie Zombies an (Arten g_s1–g_s5),
// werden aber wie Helden gezeichnet: Figur mit Gewehr bzw. MG, Schüsse ('gs') mit Mündungsfeuer, Leuchtspur und Knall.
import { TRAEGER_AUS } from '../gemeinsam/nachschub.mjs';
import { haltungTakt, weichDrehen, kopfSoll, kopfNach, KOPF } from './soldatlogik.mjs';
import { kopfDrehen } from './soldatpose.mjs';
import * as THREE from 'three';
import { todArt, todFall, todLiegen, TOD } from './todpose.mjs';
import { LiegeSchatten } from './liegeschatten.mjs';
import { knochenStd } from './sockets.mjs';   // 20.12. Sturzarten, Zusammensacken
import { ScheibenBruch } from './scheibenbruch.mjs';
import { Figur } from './figur.mjs';
import { patchesSetzen } from './patches.mjs';
import { SPAREN } from './sparen.mjs';
import { anlegen, teileSichtbar, AUS_SICHT, AM_KOERPER } from './ausruestung.mjs';
import { lageWechsel, lageWechselAnwenden, lageWechselAbbrechen } from './lagewechsel.mjs';
import { lageGewichte, weicheLage, duckGehen, handAufSchulter, schulterPunkt, vordermann, naeher, sitzPose, animDarstellung, DUCK, SCHULTER } from './soldatpose.mjs';
import { SCHRITT, ZUCKEN, LUGEN, FUSS_NAH, ZEICHEN, schrittZiel, schrittRichtung, standDrehen, gebueckt, zucken, lugen, eckeAn, fuesseAufBoden, verwundetPose, schultern, ziehPose, waffeAufRuecken, handzeichen } from './soldatenbewegung.mjs';   // 25.12.
import { TUN, MAGAZINE, VERWUNDET } from '../gemeinsam/soldatentun.mjs';
import { lokalZuWelt } from '../gemeinsam/fahrzeuge.mjs';
import { sitzTief, baumeln } from '../gemeinsam/vorruecken.mjs';
import { aufstehRueck, hinlegVor } from '../gemeinsam/lagezeiten.mjs';
import { GEGNER, ZWEITWAFFE, waffeVon } from '../gemeinsam/gegner.mjs';
import { flammenForm } from './blitztextur.mjs';
import { vorbeiflug, FEIND_NAH } from './tonlogik.mjs';
import { gesichtAnlegen, uniformAnlegen, uniformBereit } from './bwgesichter.mjs';
import { AUFSTEHEN_DAUER, ZOMBIE_TYPEN, ZA, ZOMBIE_NENNHOEHE, zombieGroesse, vonCm, TEMPO_GEHEN, TEMPO_RENNEN, MERKMAL_GEDUCKT, MERKMAL_KRIECHT, MERKMAL_SITZT, MERKMAL_UNBEWAFFNET, MERKMAL_AUFGELEGT } from '../gemeinsam/regeln.mjs';

const SICHT = 170, SICHT_SPAREN = 110, KNALL_JE_BILD = 2, FERN_HOEREN = 600, FERN_ANTEIL = 0.3;   // 14.12. 260 → 600 m (client/tonlogik.mjs SCHUSS_WEITE)   // 0.90.1 (Gregor: „ständig Schüsse zu hören“): ferne, ungesehene Schützen nur bis 260 m und nur jeder dritte Schuss   // m: so weit werden sie gezeichnet; höchstens so viele Knalle je Paket
const LEUCHTSPUR_WAFFEN = new Set(['pkm', 'mg3', 'mg5']);
const TAKT_GLAETTEN = 0.35;   // s: Glättung des gemessenen Tempos für den Schritttakt
export const istGegner = z => !!GEGNER[ZOMBIE_TYPEN[z.typ]];

const FENSTER_VOR = 0.3;
export const FUEHRER = { nah: 15, trupp: 3, weit: 70 };   // 13.12. rote Lampe des Truppführers: Trupp = Soldaten einer Seite in nah m, ab trupp Mann; gezeigt bis weit m
export const LIEG_DREH = 15 * Math.PI / 180;   // rad/s: Drehung des Körpers im Liegen
export class GegnerKlient {
  // k: { netz, szene, gelaende, sfx, schmerz (client/schmerzlaute.mjs), waffenModelle, heldDaten(name) → Daten, null (fehlt) oder undefined (noch nicht geladen), heldHolen(name), waffen: () => WaffenKlient, sparen }
  constructor(k) {
    Object.assign(this, k);
    this.figuren = new Map(); this.angefragt = new Set(); this.schuesse = 0; this.v = new THREE.Vector3(); this.ziel = new THREE.Vector3();
    this.netz.ereignis.gs = l => this.feuern(l);
    this.sitze = new Map(); this.sitzT = 0;   // 0.97.0 Aufgesessene: Zombie-Nr → [Nr, Fahrzeug, längs cm, quer cm, Deck cm, Drehung 1/100 rad] ('vs', server/vorruecken.mjs)
    this.netz.ereignis.vs = l => { this.sitze = new Map(l.map(e => [e[0], e])); this.sitzT = performance.now(); };
  }
  // Waffenmodelle für eine Soldatenfigur: statt des Sturmgewehrs die eigene Waffe
  waffenFuer(art, datei = GEGNER[art].waffe) {
    const wm = this.waffenModelle;
    return { ...wm, erzeuge: (a, ...rest) => (a === 'gewehr' && wm.erzeugeFeind(datei)) || wm.erzeuge(a, ...rest) };
  }
  bauen(art, id) {
    const figur = GEGNER[art].figur ?? art, daten = this.heldDaten(figur), datei = waffeVon(art, id);   // 25.12. jeder vierte Schütze der Seite N: AK mit GP-30
    if (!uniformBereit(art) || !daten || !this.waffenModelle.feindBereit(datei)) {
      if (!this.angefragt.has(art)) { this.angefragt.add(art); this.heldHolen(figur); }
      if (!this.angefragt.has(datei)) { this.angefragt.add(datei); this.waffenModelle.feindLaden(datei); }
      return null;
    }
    const fig = new Figur(daten, '', this.waffenFuer(art, datei), { mixamo: false });   // 25.12. Gregor: „Warum ist das beim N-Soldaten besser?“ – die Mixamo-Clips der BW sind schon gebückt, mit den Bewegungen unten war alles doppelt
    fig.lageExtern = true; fig.griffH?.kennungSetzen('g' + id); fig.waffeSetzen('gewehr'); this.szene.scene.add(fig.gruppe);
    if (GEGNER[art].land === 'ua') { uniformAnlegen(fig, art, id); fig.patchesFertig = true; } else gesichtAnlegen(fig, figur, id);   // 0.99.7 BW, 1.0 Seite N: manche Soldaten tragen ein anderes Rocketbox-Gesicht (client/bwgesichter.mjs; g_s7 mit den Varianten von g_s4)
    return fig;
  }
  // 0.92.0 lebende Soldaten der anderen Seite (Zielerfassung im Panzer, client/fahrklient.mjs)
  feinde(seite) {
    const aus = [];
    for (const e of this.figuren.values()) { const z = e.z; if (!z || z.anim === ZA.sterben || (GEGNER[e.art]?.seite ?? 'n') === seite) continue; aus.push({ id: z.id, x: z.x, z: z.z }); }
    return aus;
  }
  // 13.12. Gregor: „Gib dem Truppführer der Soldaten eine rote Taschenlampe mit wenig Helligkeit (Truppführer 1 + 4 Soldaten)“. Ohne eigenes Netzfeld: im Trupp entsteht
  // der Führer zuerst (server/gegner.mjs trupp, n = 0), also führt der Lebende mit der kleinsten Nummer unter den Soldaten seiner Seite in FUEHRER.nah m – fällt er, übernimmt der
  // nächste. Einzelne Posten und Paare haben keine Lampe (mindestens FUEHRER.trupp Mann beisammen). → die n nächsten bis `weit` m: [{ d, x, y, z, blick }]
  fuehrer(x, z, n = 2, weit = FUEHRER.weit) {
    const leb = [], aus = [], N2 = FUEHRER.nah ** 2;
    for (const e of this.figuren.values()) { const q = e.z; if (!q || !e.fig?.gruppe.visible || e.sitzt || q.anim === ZA.sterben || q.merkmal & MERKMAL_UNBEWAFFNET) continue; leb.push({ e, q, id: Number(q.id), s: GEGNER[e.art]?.seite ?? 'n' }); }
    for (const a of leb) {
      const d = Math.hypot(a.q.x - x, a.q.z - z); if (d > weit) continue;
      let mit = 0, hoeher = false;
      for (const b of leb) if (b !== a && b.s === a.s && (b.q.x - a.q.x) ** 2 + (b.q.z - a.q.z) ** 2 < N2) { mit++; if (b.id < a.id) { hoeher = true; break; } }
      if (!hoeher && mit + 1 >= FUEHRER.trupp) aus.push({ d, x: a.q.x, y: (a.e.y ?? this.gelaende.hoeheAn(a.q.x, a.q.z, a.q.ebene)) + 1.25, z: a.q.z, blick: a.q.blick });
    }
    return aus.sort((p, q) => p.d - q.d).slice(0, n);
  }
  // 13.12. Gregor: „Wenn ein Feindsoldat durch eine Zeitung am Fenster schießt, muss ich das Mündungsfeuer und den Rauch sehen“ – die Mündung liegt hinter dem Papier bzw. den
  // Brettern (client/kriegsschaden.mjs brettOrte: Mitte, yaw = Wandnormale, b × hoch). Kreuzt der Schuss so ein Fenster, erscheinen Blitz und Rauch knapp davor (FENSTER_VOR m).
  vorFenster(mp, punkt) {
    const orte = this.fenster?.(); if (!orte?.length) return mp;
    const dx = punkt[0] - mp.x, dy = punkt[1] - mp.y, dz = punkt[2] - mp.z;
    for (const o of orte) {
      if (Math.abs(o.x - mp.x) > 3 || Math.abs(o.z - mp.z) > 3) continue;
      const nx = Math.sin(o.yaw), nz = Math.cos(o.yaw), den = dx * nx + dz * nz; if (Math.abs(den) < 1e-6) continue;
      const t = -((mp.x - o.x) * nx + (mp.z - o.z) * nz) / den; if (t <= 0 || t >= 1) continue;
      const x = mp.x + dx * t, y = mp.y + dy * t, z = mp.z + dz * t;
      if (Math.abs((x - o.x) * nz - (z - o.z) * nx) > o.b / 2 + 0.2 || Math.abs(y - o.y) > o.hoch / 2 + 0.3) continue;
      o.wegnehmen?.([Math.sign(den) * nx, Math.sign(den) * nz]);   // 13.12. der Schütze schlägt Bretter/Zeitung heraus (client/kriegsschaden.mjs brettWeg), danach sieht und trifft man ihn
      const s = Math.sign(den) * FENSTER_VOR; return new THREE.Vector3(x + nx * s, y, z + nz * s);
    }
    return mp;
  }
  // 0.97.0 Aufgesessene: Ort, Höhe und Blick vom gezeichneten Fahrzeug → { x, z, y (Deck), blick } oder null
  sitzLage(z) {
    const sd = z.merkmal & MERKMAL_SITZT ? this.sitze.get(Number(z.id)) : null, fz = sd && this.fahrK?.liste?.find(q => q.k === sd[1]); if (!fz) return null;
    const [x, zz] = lokalZuWelt(fz, sd[2] / 100, sd[3] / 100);
    return { x, z: zz, y: (this.fahrK.dar.objekt(fz.k)?.y ?? this.gelaende.hoeheAn(fz.x, fz.z, 0)) + sd[4] / 100, blick: fz.w + sd[5] / 100, baumeln: baumeln(fz.art, sd[2] / 100, sd[3] / 100) };
  }
  // 0.99.150 Paket E (Gregor 11.12.: „Treffer auf aufgesessene Soldaten sind ungenau“): Ziel für die eigene Schussdarstellung (client/waffenklient.mjs) – Aufgesessene dort,
  // wo sie gezeichnet werden: auf dem Deck des gezeichneten Fahrzeugs (vorher stand ihre Trefferform am Boden neben dem Panzer und 70 ms hinter ihm)
  zielLage(z) {
    const l = this.sitzLage(z); if (!l) return z;
    return { ...z, x: l.x, z: l.z, blick: l.blick, hoch: l.y - sitzTief(z) - this.gelaende.hoeheAn(l.x, l.z, 0) };
  }
  // liste: alle Netz-Zombies; gezeichnet werden hier nur die Soldaten
  aktualisieren(dtBild, liste) {
    this.bildNr = (this.bildNr ?? 0) + 1; const vor = this.szene.kamera.getWorldDirection?.(this.vor ??= new THREE.Vector3());
    const kam = this.szene.kamera, weit = this.sparen ? SICHT_SPAREN : SICHT, da = new Set();
    const wk = this.waffen?.(); if (wk && !wk.zielLage) wk.zielLage = z => this.zielLage(z);   // 0.99.150
    if (this.sitze.size && performance.now() - this.sitzT > 20000) this.sitze = new Map();   // 18.12. Sicherheitsnetz: der Server schickt jede Änderung sofort (auch die leere Liste) und alle 2 s neu; 6 s waren bei Rucklern (Tablet, Software-Zeichnen) zu knapp – die Soldaten sprangen kurz vom Panzer
    // 0.91.0 wer geht, je Seite (Hand auf die Schulter des Vordermanns)
    const geher = { bw: [], n: [] }; for (const z of liste) if (istGegner(z) && z.anim === ZA.gehen) geher[GEGNER[ZOMBIE_TYPEN[z.typ]].seite ?? 'n']?.push(z);
    const leben = { bw: [], n: [] }; for (const z of liste) if (istGegner(z) && z.anim !== ZA.sterben) leben[GEGNER[ZOMBIE_TYPEN[z.typ]].seite ?? 'n']?.push(z);
    const zieher = liste.filter(z => istGegner(z) && this.ziehtGerade(z));   // 25.12. wer gerade einen Verwundeten zieht
    for (const z of liste) {
      if (!istGegner(z)) continue;
      da.add(z.id);
      let e = this.figuren.get(z.id);
      if (!e) this.figuren.set(z.id, e = { fig: null, art: ZOMBIE_TYPEN[z.typ], z, y: 0 });
      e.z = z;
      const ab = Math.hypot(kam.position.x - z.x, kam.position.z - z.z), nah = ab < weit;
      if (!e.fig) { if (!nah || !(e.fig = this.bauen(e.art, z.id))) continue; e.fig.gruppe.scale.multiplyScalar(zombieGroesse(z.id) / ZOMBIE_NENNHOEHE); e.fig.aufstehRueck = aufstehRueck(zombieGroesse(z.id)); e.fig.hinlegVor = hinlegVor(zombieGroesse(z.id)); }   // 0.99.150 so weit rückt der Server beim Aufstehen zurück
      e.fig.sichtbar(nah); if (!nah) { e.alt = null; if (e.schatten !== undefined) this.liegeSchatten?.aus(e.schatten); continue; }
      if (e.fig && !e.fig.patchesFertig) patchesSetzen(e.fig, GEGNER[e.art].figur ?? e.art, z.id, this.heldDaten(GEGNER[e.art].figur ?? e.art)?.szene, SPAREN);   // 12.12. Sparmodus: nur Flaggen
      if (AM_KOERPER && !e.aus) e.aus = anlegen(e.fig, e.art, GEGNER[e.art].figur ?? e.art, z.id, GEGNER[e.art].seite ?? 'n', this.heldDaten(GEGNER[e.art].figur ?? e.art)?.szene);   // 0.91.0 Helm, Weste, Funk (client/ausruestung.mjs)
      if (AM_KOERPER) teileSichtbar(e.fig, ab < AUS_SICHT);
      if (z.aus === TRAEGER_AUS && !e.ruck) e.ruck = anlegen(e.fig, e.art, GEGNER[e.art].figur ?? e.art, z.id, GEGNER[e.art].seite ?? 'n', this.heldDaten(GEGNER[e.art].figur ?? e.art)?.szene, [{ t: 'b9_rucksack' }], 'nsTeile');   // 22.12. Nachschub-Träger mit Rucksack (server/nachschub.mjs)
      const sl = this.sitzLage(z);   // 0.97.0 auf dem Fahrzeug: Ort, Höhe und Blick vom gezeichneten Fahrzeug (sitzLage, auch für die Schussdarstellung)
      let px = z.x, pz = z.z, blick = z.blick, y = this.gelaende.hoeheAn(z.x, z.z, z.ebene);
      if (sl) { px = sl.x; pz = sl.z; blick = sl.blick; y = sl.y; }
      e.y = y; e.sitzt = !!sl;
      // 16.12. schneller: ferne Soldaten stellen ihre Körperhaltung jedes zweite Bild, solche hinter dem Betrachter jedes vierte; der Ort läuft jedes Bild mit (client/soldatlogik.mjs haltungTakt)
      const ruhe = vor ? haltungTakt(ab, (z.x - kam.position.x) * vor.x + (z.z - kam.position.z) * vor.z, kam.fov) : 1;
      if (ruhe > 1 && e.gez && e.gez.anim === z.anim && e.gez.mm === z.merkmal && !sl && (e.ausgelassen ?? 0) < ruhe - 1 && (this.bildNr + (Number(z.id) || 0)) % ruhe) {
        const steht = (e.lw?.k ?? 0) + (e.lw?.l ?? 0) + (e.dw ?? 0) + (e.zw ?? 0) + (e.gw ?? 0) + (e.vwT ?? 0) < 0.001, weg = px !== e.gez.x || pz !== e.gez.z;
        if (steht || !weg) { e.ausgelassen = (e.ausgelassen ?? 0) + 1; e.dtPlus = (e.dtPlus ?? 0) + dtBild; if (steht && weg) { e.fig.setzePose(px, y, pz, e.gez.blick); e.gez.x = px; e.gez.z = pz; } continue; }
      }
      const dt = dtBild + (e.dtPlus ?? 0); e.dtPlus = e.ausgelassen = 0;
      const zielt = z.anim === ZA.angreifen && !e.sitzt;
      const tun = e.sitzt || z.anim === ZA.sterben ? 0 : z.merkmal & 7, zuckt = z.anim === ZA.treffer, wund = !zuckt && tun === TUN.rettung && !!(z.merkmal & MERKMAL_KRIECHT), verbindet = !zuckt && !wund && tun === TUN.rettung && !!(z.merkmal & MERKMAL_GEDUCKT);   // 25.12. gemeinsam/soldatentun.mjs
      let anim = e.sitzt ? 'stehen' : z.anim === ZA.sterben ? 'boden' : z.anim === ZA.treffer ? 'treffer' : z.anim === ZA.rennen ? 'rennen' : z.anim === ZA.gehen ? 'gehen' : 'stehen';
      // 20.12. Gregor: „Soldaten, die am Boden liegen, sollen zum Sterben nicht aufstehen“ – wer liegend fällt, sackt aus der Liegehaltung in die Endlage des Sterbe-Clips
      if (anim === 'boden') { if (!e.totAnim) { e.totAnim = true; e.liegendTot = (e.lw?.l ?? 0) > 0.5 && !e.fig.neu; e.todArt = e.liegendTot ? 'liegt' : todArt(z.id, this.vonHinten(e, px, pz, blick)); e.fig.todRolle = undefined; if (e.fig.neu) e.totT = 3; } }
      else if (e.totAnim) { e.totAnim = false; e.liegendTot = false; e.todArt = null; }
      const sturz = anim === 'boden' && (e.todArt === 'vorn' || e.todArt === 'links' || e.todArt === 'rechts');   // 20.12. Gregor „auch mal aufs Gesicht oder seitlich“: client/todpose.mjs
      this.schmerz?.soldat(e.laut, anim, [px, y + 1.5, pz], ab, (GEGNER[e.art].figur ?? '').startsWith('bw_f')); e.laut = anim;   // 0.99.42 getroffen / gefallen: Schmerz- bzw. Sterbelaut
      if (anim === 'boden' && e.vwAuf > 0.3) e.vwT = undefined;   // im Aufstehen gefallen: gewöhnlicher Sturz
      if (wund || e.vwT !== undefined) { this.verwundetZeigen(e, wund, anim === 'boden', px, y, pz, blick, dt, zieher); continue; }   // 25.12. verwundet, wird gezogen, steht wieder auf (server/verwundete.mjs)
      // 25.12. Treffer: statt eines Clips für alles zuckt er dort, wo es ihn getroffen hat, und läuft bzw. steht dabei weiter
      if (zuckt) { if (!e.zuckt) { e.zuckT = 0; e.zuckS = z.merkmal & 7; } if (!e.sitzt) anim = e.gang ?? 'stehen'; } else e.gang = anim === 'gehen' || anim === 'rennen' ? anim : 'stehen';
      e.zuckt = zuckt; if (e.zuckT !== undefined && (e.zuckT += dt) > ZUCKEN.dauer) e.zuckT = undefined;
      if (anim === 'boden') { if ((e.totT = (e.totT ?? 0) + dt) > 4) continue; } else e.totT = 0;   // liegt still: nichts mehr rechnen
      // Gregor 8.12.: „Liegende Soldaten drehen sich zu schnell“ – im Liegen dreht der Körper höchstens 15°/s nach (nur die Darstellung; gezielt und geschossen wird wie bisher)
      if (anim === 'stehen' && z.merkmal & MERKMAL_KRIECHT && !sl && e.lb !== undefined) { let d = blick - e.lb; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; const g = LIEG_DREH * dt; e.lb += Math.max(-g, Math.min(g, d)); blick = e.lb; e.dv = 0; } else if (sl) { e.lb = blick; e.dv = 0; } else blick = weichDrehen(e, blick, dt);   // aufgesessen: mit dem Fahrzeug
      const still = anim === 'stehen', robbt = !still && (anim === 'gehen' || anim === 'rennen') && !!(z.merkmal & MERKMAL_KRIECHT), klettert = tun === TUN.klettert, laedt = !zuckt && tun === TUN.laedt, lage = robbt ? 2 : !still || verbindet || klettert ? 0 : z.merkmal & MERKMAL_KRIECHT ? 2 : z.merkmal & MERKMAL_GEDUCKT ? 1 : 0;   // 0.72.1: liegt bzw. kniet; 20.12. robbt (Stacheldraht): liegt und bewegt sich (client/robben.mjs)
      const hockt = lage === 1 && !zielt && !laedt;   // 25.12. geladen wird im Knien, die Hände frei   // in Deckung ohne zu feuern: Hocke
      const ohne = !!(z.merkmal & MERKMAL_UNBEWAFFNET);   // 0.98.8 Gefangener ohne Waffe: kein Gewehr, freie Hände (bis er sich nach der Befreiung eine nimmt, server/waffeholen.mjs)
      const zeige = e.liegendTot || sturz || robbt ? 'stehen' : verbindet ? 'helfen' : hockt ? 'durchsuchen' : animDarstellung(anim, e.vg);   // 20.12. liegend gefallen: kein Sterbe-Clip (der fiele aus dem Stand)   // Paket 3a: kein Schritt auf der Stelle (client/soldatlogik.mjs)
      // 25.12. Tempo und Richtung der Bewegung messen: die Beine laufen dorthin, wohin er geht, der Oberkörper bleibt beim Ziel (client/soldatenbewegung.mjs)
      const vIst = e.alt && dt > 0 ? Math.min(12, Math.hypot(px - e.alt[0], pz - e.alt[1]) / dt) : 0;
      if (e.alt && dt > 0) { const g = Math.min(1, dt / 0.12); e.wx = (e.wx ?? 0) + ((px - e.alt[0]) / dt - (e.wx ?? 0)) * g; e.wz = (e.wz ?? 0) + ((pz - e.alt[1]) / dt - (e.wz ?? 0)) * g; } e.alt = [px, pz];
      e.vg = e.vg === undefined ? vIst : e.vg + (vIst - e.vg) * Math.min(1, dt / TAKT_GLAETTEN);
      const frei = lage === 0 && !e.sitzt && !klettert && !verbindet && anim !== 'boden', geht = frei && (zeige === 'gehen' || zeige === 'rennen');
      if (geht && Math.hypot(e.wx ?? 0, e.wz ?? 0) > SCHRITT.ab) {
        const r = schrittZiel(Math.atan2(e.wx, e.wz) - blick, e.rueck), d = r.bein - (e.bein ?? 0), g = SCHRITT.tempo * dt; e.rueck = r.rueck; e.bein = (e.bein ?? 0) + Math.max(-g, Math.min(g, d)); e.fb = blick + e.bein; e.fu = false;
      } else if (frei && zeige === 'stehen') { e.bein = standDrehen(e, blick, dt); e.rueck = false; } else { e.bein = naeher(e.bein ?? 0, 0, dt, 0.4); e.fb = undefined; if (!geht) e.rueck = false; }
      e.fig.humpelt = tun === TUN.humpelt || (zuckt && e.fig.humpelt) ? ((Number(z.id) || 0) % 2 ? 'Left' : 'Right') : null;
      if (laedt && !e.laedt) e.fig.ueberlagern('nachladen', MAGAZINE[waffeVon(e.art, z.id)]?.[1] ?? 3); else if (!laedt && e.laedt) e.fig.ueberAus(); e.laedt = laedt;
      if (klettert) { if ((e.klT = (e.klT ?? 0) + dt) > 0.4 && !e.klettert) { e.klettert = true; e.fig.geste('klettern', { dauer: 1.4, hoch: true }); } } else { e.klT = 0; if (e.klettert) { e.klettert = false; e.fig.gesteAus('klettern'); } }
      this.zeichenGeben(e, z, geht, zielt, dt, leben);
      e.fig.setzeAnim(zeige, { waffe: ohne ? 'faust' : 'gewehr', zielt: !ohne && (zielt || lage === 2 || !!e.liegendTot || sturz), richtung: e.rueck ? 'rueck' : 'vor' });
      if (e.fig.waffenObjekt) e.fig.waffenObjekt.userData.zweibeinSoll = still && !robbt && anim !== 'boden' && (lage === 2 || !!(z.merkmal & MERKMAL_AUFGELEGT));   // 21.12. Gregor: MG liegend und aufgelegt mit ausgeklapptem Zweibein (client/zweibein.mjs)
      // 0.99.40 Schritttakt nach dem gemessenen Tempo (geglättet), nicht nach dem Spieler-Tempo: sonst trippeln langsam gehende Soldaten (client/figur.mjs tempoSetzen)
      if (zeige === 'gehen' || zeige === 'rennen') e.fig.tempoSetzen(Math.max(0.3, Math.min(1.6, e.vg / (anim === 'rennen' ? TEMPO_RENNEN : TEMPO_GEHEN))));
      if (e.fig.waffenObjekt) e.fig.waffenObjekt.visible = anim !== 'boden';   // dem Gefallenen entgleitet die Waffe
      (e.gez ??= {}).x = px; e.gez.z = pz; e.gez.blick = blick; e.gez.anim = z.anim; e.gez.mm = z.merkmal;
      e.fig.setzePose(px, y, pz, blick); e.fig.aktualisieren(dt); schrittRichtung(e.fig, frei ? e.bein : 0);
      // 11.12. geduckt gehen vor der Haltung: Gewehr und Hände folgen so den gesenkten Schultern (danach griff die linke Hand 23 cm ins Leere)
      e.dw = naeher(e.dw ?? 0, anim === 'gehen' && z.merkmal & MERKMAL_GEDUCKT && !klettert ? 1 : 0, dt, DUCK.zeit);
      duckGehen(e.fig, e.dw * (1 - Math.max(e.lw?.k ?? 0, e.lw?.l ?? 0)), y, blick);
      // 25.12. gebückt rennen unter Beschuss, um die Ecke lugen, zucken – vor der Waffenhaltung, damit Gewehr und Hände folgen
      e.gw = naeher(e.gw ?? 0, geht && anim === 'rennen' && tun === TUN.gebueckt ? 1 : 0, dt, 0.35); gebueckt(e.fig, e.gw, blick);
      if (frei && zielt && zeige === 'stehen' && ab < 80 && this.kollision) { if ((e.lugT = (e.lugT ?? 0) - dt) <= 0) { e.lugT = LUGEN.suche; const eb = z.ebene ?? 0, s = eckeAn(px, pz, blick, (a, b, c, d) => this.kollision.sichtfrei(a, b, c, d, eb, eb)); e.lugAn = s !== 0 && (!e.lugS || e.lugS === s || (e.lug ?? 0) < 0.05); if (e.lugAn) e.lugS = s; } } else e.lugAn = false;
      e.lug = naeher(e.lug ?? 0, e.lugAn ? 1 : 0, dt, LUGEN.zeit); if (e.lug > 0) lugen(e.fig, e.lugS, e.lug, blick);
      if (e.zuckT !== undefined && !e.sitzt && anim !== 'boden' && (e.lw?.l ?? 0) < 0.3) zucken(e.fig, e.zuckS, e.zuckT, blick);
      if (anim !== 'boden') e.fig.haltungAnwenden(dt, this.ziel.set(px + Math.sin(blick) * 30, y + 1.4, pz + Math.cos(blick) * 30), !ohne && (zielt || lage === 2));
      // 0.91.0 Übergänge (Knien/Liegen), geduckt gehen, Hand auf der Schulter des Vordermanns (client/soldatpose.mjs)
      const lw = e.lw ??= { k: 0, l: 0 }; if (anim === 'boden') { lw.k = 0; lw.l = e.liegendTot ? 1 : 0; }
      if (anim === 'boden') lageWechselAbbrechen(e.fig);
      const soll = anim === 'boden' ? 0 : lageWechsel(e.fig, lw, hockt ? 0 : lage, dt);   // 0.97 Hinlegen/Aufstehen als Bewegungsaufnahme (client/lagewechsel.mjs)
      const { k: wk, l: wl } = anim === 'boden' && e.liegendTot ? { k: 0, l: 1 } : lageGewichte(lw, soll, dt, !still);
      const wange = (Number(z.id) || 0) % 2 ? 1 : -1;
      let koerperRichtung = blick;
      if (sturz) { const f = todFall(e.fig, e.todArt, e.totT ?? 0, px, y, pz, blick); todLiegen(e.fig, y, f.fb, ((e.totT ?? 0) - TOD.knick - TOD.fall * 0.6) / TOD.sacken, { flanke: e.todArt !== 'vorn', wange }); koerperRichtung = f.fb; }
      else {
        weicheLage(e.fig, wk, wl, y, blick);
        if (anim !== 'boden' || e.liegendTot) lageWechselAnwenden(e.fig, px, y, pz, blick, wl);   // 20.12. liegend gefallen: Liegehaltung wie lebend
        if (anim === 'boden' && e.liegendTot) todLiegen(e.fig, y, blick, (e.totT ?? 0) / TOD.sacken, { wange });   // 20.12. Gregor: „liegende Tote sollen den Kopf fallen lassen“
      }
      // 25.12. nach der Waffenhaltung: Füße auf Treppe und Hang, einen Verwundeten ziehen bzw. verbinden (Gewehr auf dem Rücken), Handzeichen
      if (!this.sparen && ab < FUSS_NAH && frei && wk < 0.01 && wl < 0.01) fuesseAufBoden(e.fig, y, blick, (x, zz) => this.gelaende.hoeheAn(x, zz, z.ebene), e, dt); else e.fh = null;
      e.zw = naeher(e.zw ?? 0, !zuckt && this.ziehtGerade(z) ? 1 : 0, dt, 0.45); if (e.zw > 0) ziehPose(e.fig, this.griffe(px, pz), e.zw, blick);
      if (anim !== 'boden' && (e.zw > 0.5 || verbindet)) waffeAufRuecken(e.fig, blick);
      if (e.zeichen && (e.zeichenT += dt) >= ZEICHEN[e.zeichen]) e.zeichen = null; if (e.zeichen && frei) handzeichen(e.fig, e.zeichen, e.zeichenT, blick);
      this.schattenSetzen(e, anim === 'boden' ? Math.min(1, (e.liegendTot ? 1 : 0) + (e.totT ?? 0) / 1.2) : wl, y, koerperRichtung);
      // 11.12. Kopf drehen: nicht im Anschlag, im Liegen oder am Boden
      const kopfFrei = anim !== 'boden' && !zielt && wl < 0.05 && !sl;
      let feind = null;
      if (kopfFrei) { let best = KOPF.sicht; for (const f of leben[(GEGNER[e.art].seite ?? 'n') === 'n' ? 'bw' : 'n'] ?? []) { const d = Math.hypot(f.x - px, f.z - pz); if (d < best) { best = d; feind = Math.atan2(f.x - px, f.z - pz); } } }
      kopfDrehen(e.fig, kopfNach(e, kopfFrei ? kopfSoll({ koerper: blick, ziel: z.blick, feind, schaut: anim === 'stehen', zeit: performance.now() / 1000, saat: Number(z.id) % 97 || 0 }) : 0, dt));
      e.sw2 = naeher(e.sw2 ?? 0, e.sitzt ? 1 : 0, dt, 0.4); if (e.sw2 > 0) sitzPose(e.fig, y, blick, e.sw2, sl?.baumeln ? { vor: sl.baumeln, fussY: y - 0.3 } : null);
      // 9.12. Gregor: Hand auf der Schulter nur im Häuserkampf (Warteplatz vor Tür/Hausecke: der Server meldet „geht“, die Figur steht aber – server/haeuserkampf.mjs anstellen),
      // nicht mehr beim Marsch hinter dem Panzer oder in der Reihe: also nur, wenn er sich kaum bewegt
      const tw = e.ox === undefined || !(dt > 0) ? 0 : Math.hypot(z.x - e.ox, z.z - e.oz) / dt; e.ox = z.x; e.oz = z.z; e.tempo = naeher(e.tempo ?? 0, Math.min(tw, 6), dt, 0.4);
      const vm = anim === 'gehen' && e.tempo < SCHULTER.still ? vordermann(z, geher[GEGNER[e.art].seite ?? 'n'] ?? []) : null, vf = vm && this.figuren.get(vm.id);
      e.sw = naeher(e.sw ?? 0, vf?.schulter ? 1 : 0, dt, SCHULTER.zeit);
      if (e.sw > 0 && (vf?.schulter ?? e.schulterZiel)) { if (vf?.schulter) (e.schulterZiel ??= new THREE.Vector3()).copy(vf.schulter); handAufSchulter(e.fig, e.schulterZiel, e.sw, z.blick); }
      if (anim !== 'boden') e.schulter = schulterPunkt(e.fig, blick, e.schulter ?? new THREE.Vector3()); else e.schulter = null;
    }
    for (const [id, e] of this.figuren) if (!da.has(id)) { e.fig?.entsorgen(); if (e.schatten !== undefined) this.liegeSchatten?.freigeben(e.schatten); this.figuren.delete(id); }
  }
  // ---- 25.12. Verwundete, Kameraden, Handzeichen (server/verwundete.mjs, client/soldatenbewegung.mjs) ----
  ziehtGerade(z) { return z.anim !== ZA.sterben && z.anim !== ZA.treffer && (z.merkmal & 7) === TUN.rettung && !(z.merkmal & (MERKMAL_KRIECHT | MERKMAL_GEDUCKT | MERKMAL_SITZT)); }
  // Schulterpunkte des nächsten Verwundeten (dort greift der Kamerad zu)
  griffe(x, z) { let best = null, bd = 2.2; for (const e of this.figuren.values()) if (e.griffe && e.vwT !== undefined) { const d = Math.hypot(e.z.x - x, e.z.z - z); if (d < bd) { bd = d; best = e.griffe; } } return best; }
  // liegt = noch verwundet am Boden; sonst steht er auf bzw. ist gestorben (tot). Grundlage: der Sterbe-Clip (fällt auf den Rücken), rückwärts beim Aufstehen
  verwundetZeigen(e, liegt, tot, px, y, pz, blick, dt, zieher) {
    const f = e.fig, glatt = u => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };
    if (e.vwT === undefined) { e.vwT = f.neu ? 3 : 0; e.vwAuf = 0; e.vwVon = !f.neu && e.gez ? [e.gez.x, e.gez.z] : null; e.vwB = e.gez?.blick ?? blick; e.vwH = 0; lageWechselAbbrechen(f); e.lw = { k: 0, l: 0 }; e.bein = e.lug = e.zw = e.gw = e.dw = 0; e.zuckT = e.fb = undefined; f.gesteAus(); f.ueberAus(); }
    e.vwT += dt; if (!liegt && !tot) e.vwAuf += dt;
    let d = blick - e.vwB; d = Math.atan2(Math.sin(d), Math.cos(d)); e.vwB += Math.max(-1.6 * dt, Math.min(1.6 * dt, d));
    const b = e.vwB, weg = liegt || tot ? VERWUNDET.rueck : 0, zx = px + Math.sin(b) * weg, zz = pz + Math.cos(b) * weg;   // Netz-Ort = Körpermitte, die Figur dreht sich um ihre Füße
    if (!liegt && !tot && e.vwAuf <= dt) { e.vwVon = e.vwFuss; e.vwZeit = 0; } e.vwZeit = (e.vwZeit ?? 0) + dt;
    const u = e.vwVon ? glatt(e.vwZeit / 0.6) : 1, fx = e.vwVon ? e.vwVon[0] + (zx - e.vwVon[0]) * u : zx, fz = e.vwVon ? e.vwVon[1] + (zz - e.vwVon[1]) * u : zz; e.vwFuss = [fx, fz];
    f.humpelt = null; f.setzeAnim(liegt || tot ? 'boden' : 'aufstehen', { waffe: 'gewehr', zielt: false, richtung: 'vor' }); if (f.waffenObjekt) f.waffenObjekt.visible = !liegt && !tot && e.vwAuf > AUFSTEHEN_DAUER * 0.6;
    f.setzePose(fx, y, fz, b); f.aktualisieren(dt);
    e.vwH = naeher(e.vwH, liegt && zieher.some(q => Math.hypot(q.x - px, q.z - pz) < 1.8) ? 1 : 0, dt, 0.45);
    const w = liegt || tot ? glatt((e.vwT - 0.9) / 0.7) : 1 - glatt(e.vwAuf / 0.5); verwundetPose(f, y, b, w, glatt(e.vwH), tot ? 0 : performance.now() / 1000 + (Number(e.z.id) || 0)); e.griffe = liegt ? schultern(f) : null;
    if (!liegt && !tot) f.haltungAnwenden(dt, null, false);
    this.schattenSetzen(e, liegt || tot ? Math.min(1, e.vwT / 1.2) : 1 - Math.min(1, e.vwAuf / 1.2), y, b); e.schulter = null;
    (e.gez ??= {}).x = fx; e.gez.z = fz; e.gez.blick = b; e.gez.anim = e.z.anim; e.gez.mm = e.z.merkmal; e.alt = [px, pz]; e.lb = b; e.dv = 0; e.wx = e.wz = e.vg = 0;
    if (!liegt && !tot && e.vwAuf >= AUFSTEHEN_DAUER) { e.vwT = undefined; e.vwFuss = e.vwVon = null; }
  }
  // Truppführer (kleinste Nummer seiner Seite in FUEHRER.nah m, mindestens FUEHRER.trupp Mann): winkt vor, wenn er losgeht, hebt die Faust, wenn er hält – nie im Feuerkampf, mit Pause
  zeichenGeben(e, z, geht, zielt, dt, leben) {
    e.zpT = Math.max(0, (e.zpT ?? 3) - dt); if (zielt) e.zpT = Math.max(e.zpT, 5);
    if (geht !== e.zGeht) { const vorher = e.zGangT ?? 0; e.zGeht = geht; e.zGangT = 0; if (!e.zeichen && !e.zpT && vorher > (geht ? 2 : 3) && this.fuehrt(z, leben)) { e.zeichen = geht ? 'vor' : 'halt'; e.zeichenT = 0; e.zpT = 14; } } else e.zGangT = (e.zGangT ?? 0) + dt;
  }
  fuehrt(z, leben) { let mit = 1; for (const q of leben[GEGNER[ZOMBIE_TYPEN[z.typ]].seite ?? 'n'] ?? []) if (q !== z && Math.hypot(q.x - z.x, q.z - z.z) < FUEHRER.nah) { if (Number(q.id) < Number(z.id)) return false; mit++; } return mit >= FUEHRER.trupp; }
  // [Nr, Ziel x, Ziel z (cm), getroffen]
  // 14.12. Gregor „woher schießen sie?“: Kugel nah vorbei → Geschossknall (client/ton.mjs zack); Treffer auf mich → client/schuetzenmarke.mjs
  ortung(mp, punkt, trifft, x, z, sx, sz, waffe) {
    const ton = this.waffen()?.ton, h = ton?.bereit ? ton.hoererOrt() : null; if (!h) return;
    if (trifft && Math.hypot(x - h[0], z - h[2]) < 1.5) return;
    ton.zack(vorbeiflug({ x: mp.x ?? mp[0], y: mp.y ?? mp[1], z: mp.z ?? mp[2] }, { x: punkt[0], y: punkt[1], z: punkt[2] }, { x: h[0], y: h[1], z: h[2] }, waffe === 'scharf' ? 900 : undefined));
  }
  // 20.12. Bodenschatten unter Liegenden und Gefallenen (client/liegeschatten.mjs), mittig unter dem Rumpf
  schattenSetzen(e, w, y, richtung) {
    if (!(w > 0.05) && e.schatten === undefined) return;
    const ls = this.liegeSchatten ??= this.szene?.scene ? new LiegeSchatten(this.szene.scene) : null; if (!ls) return;
    if (e.schatten === undefined) e.schatten = ls.platz();
    if (e.rumpfFig !== e.fig) { e.rumpfFig = e.fig; e.rumpf = knochenStd(e.fig.gruppe, 'Spine'); }
    const p = e.rumpf ? e.rumpf.getWorldPosition(this.v) : e.fig.gruppe.position;
    ls.setzen(e.schatten, p.x, y, p.z, richtung, Math.min(1, w));
  }
  // 20.12. wer zuletzt von wo getroffen wurde (Sturz nach vorn eher von hinten); sonst zählt der Betrachter als Schütze
  trefferMerken(x, z, sx, sz) { const t = performance.now(); for (const e of this.figuren.values()) { const q = e.z; if (q && Math.hypot(q.x - x, q.z - z) < 1.5) e.trefferVon = [sx, sz, t]; } }
  vonHinten(e, px, pz, blick) {
    const tv = e.trefferVon && performance.now() - e.trefferVon[2] < 1500 ? e.trefferVon : null, c = this.szene.kamera.position, sx = tv ? tv[0] : c.x, sz = tv ? tv[1] : c.z;
    return (sx - px) * Math.sin(blick) + (sz - pz) * Math.cos(blick) < 0;
  }
  gefallen(nr) { const e = this.figuren.get(String(nr)); return !!e?.z && e.z.anim === ZA.sterben; }
  feuern(l) {
    const kam = this.szene.kamera, ich = this.netz.vor, mir = e => !!ich && Math.hypot(vonCm(e[1]) - ich.x, vonCm(e[2]) - ich.z) < FEIND_NAH.r; let knalle = 0;
    if (l.length > 1) l = [...l].sort((a, b) => mir(b) - mir(a));   // 26.12. was mir gilt zuerst: je Bild knallen höchstens KNALL_JE_BILD
    for (const ev of l) {
      const [nr, zx, zz, trifft, sx, sz] = ev, aufMich = mir(ev);
      const e = this.figuren.get(String(nr));
      if (!e) {
        if (sx !== undefined) { const x0 = vonCm(sx), z0 = vonCm(sz), x = vonCm(zx), z = vonCm(zz), y0 = this.gelaende.hoeheAn(x0, z0, 0) + 1.4; this.ortung([x0, y0, z0], [x, this.gelaende.hoeheAn(x, z, 0) + 1.2, z], trifft, x, z, x0, z0); }   // 0.84.0 außer Sichtweite: Gefechtslärm bleibt hörbar (Knall am Ort des Schützen)
        if (sx !== undefined && aufMich) this.beiSchuss?.(nr, vonCm(sx), vonCm(sz), undefined);
        if (sx !== undefined && knalle < (aufMich ? KNALL_JE_BILD : 1) && (aufMich || Math.random() < FERN_ANTEIL)) { const x = vonCm(sx), z = vonCm(sz); if (Math.hypot(kam.position.x - x, kam.position.z - z) > FERN_HOEREN) continue; knalle++; this.waffen()?.schussTon('ak', new THREE.Vector3(x, this.gelaende.hoeheAn(x, z, 0) + 1.4, z), aufMich ? FEIND_NAH.laut : 0.9, false, false, undefined, aufMich ? 1 : 0); }
        continue;
      }
      const q = e.z, x = vonCm(zx), z = vonCm(zz), blick = Math.atan2(x - q.x, z - q.z); this.schuesse++;
      if (trifft) this.trefferMerken(x, z, q.x, q.z);   // 20.12. Sturzrichtung (todpose.mjs)
      const y = this.gelaende.hoeheAn(q.x, q.z, q.ebene), mp = (e.fig?.gruppe.visible && e.fig.muendungWelt(this.v)?.clone()) || new THREE.Vector3(q.x, y + 1.4, q.z);
      e.fig?.feuern();
      const quer = trifft ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 1.5);
      const punkt = [x + quer * Math.cos(blick), this.gelaende.hoeheAn(x, z, 0) + 0.6 + Math.random() * 1.1, z - quer * Math.sin(blick)];
      const mf = this.vorFenster(mp, punkt);   // 13.12. hinter Zeitung/Brettern: Blitz und Rauch vor der Verkleidung
      this.sfx.nvStern?.(mf, 1);   // 12.12. Nachtsicht: Mündungsfeuer als Stern, auf jede Entfernung
      this.sfx.kugelSpur(e, mf, punkt); ScheibenBruch.aktiv?.schuss(mp.toArray(), punkt); if (Math.hypot(kam.position.x - q.x, kam.position.z - q.z) < (this.sfx.nacht?.() > 0.3 ? 320 : 90)) this.sfx.muendungsblitz(mf, 0.55, 8, true, new THREE.Vector3(punkt[0] - mp.x, punkt[1] - mp.y, punkt[2] - mp.z).normalize(), flammenForm(GEGNER[e.art]?.waffe) ?? 'alt');   // 0.99.264 Form je Waffe
      if (LEUCHTSPUR_WAFFEN.has(GEGNER[e.art].waffe) && (e.kugeln = (e.kugeln ?? 0) + 1) % 4 === 0) this.sfx.feindSpur(mp, punkt, !!trifft);   // 0.95.0 Gregor: MG: jede 4. Kugel Leuchtspur, auch ohne Nachtsicht sichtbar   // nachts sieht man das Mündungsfeuer weit
      this.ortung(mp, punkt, trifft, x, z, q.x, q.z, GEGNER[e.art].waffe);
      const feind = (GEGNER[e.art].seite ?? 'n') !== (this.seite?.() ?? 'bw'); if (feind && aufMich) this.beiSchuss?.(nr, q.x, q.z, q.ebene);
      if (knalle++ < KNALL_JE_BILD) { const ton = ZWEITWAFFE[GEGNER[e.art].waffe]?.art ?? GEGNER[e.art].waffe; this.waffen()?.schussTon(ton, mp, feind ? (aufMich ? FEIND_NAH.laut : 0.95) : ton === 'ak' ? 0.8 : 1, false, false, undefined, feind ? (aufMich ? 1 : FEIND_NAH.sonst) : 0); }   // 10.12. Panzerschützen schießen Kugeln mit der Zweitwaffe (die Rakete tönt in raketenklient.mjs)
    }
  }
}

