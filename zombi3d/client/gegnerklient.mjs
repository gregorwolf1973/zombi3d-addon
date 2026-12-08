// 0.70.0 Gefecht: die feindlichen Soldaten im Bild (Server: server/gegner.mjs, server/gegner_ki.mjs). Sie kommen im Netz wie Zombies an (Arten g_s1–g_s5),
// werden aber wie Helden gezeichnet: Figur mit Gewehr bzw. MG, Schüsse ('gs') mit Mündungsfeuer, Leuchtspur und Knall.
import * as THREE from 'three';
import { ScheibenBruch } from './scheibenbruch.mjs';
import { Figur } from './figur.mjs';
import { anlegen, teileSichtbar, AUS_SICHT, AM_KOERPER } from './ausruestung.mjs';
import { lageWechsel, lageWechselAnwenden, lageWechselAbbrechen } from './lagewechsel.mjs';
import { lageGewichte, weicheLage, duckGehen, handAufSchulter, schulterPunkt, vordermann, naeher, sitzPose, DUCK, SCHULTER } from './soldatpose.mjs';
import { lokalZuWelt } from '../gemeinsam/fahrzeuge.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { gesichtAnlegen } from './bwgesichter.mjs';
import { ZOMBIE_TYPEN, ZA, ZOMBIE_NENNHOEHE, zombieGroesse, vonCm, MERKMAL_GEDUCKT, MERKMAL_KRIECHT, MERKMAL_SITZT, MERKMAL_UNBEWAFFNET } from '../gemeinsam/regeln.mjs';

const SICHT = 170, SICHT_SPAREN = 110, KNALL_JE_BILD = 2, FERN_HOEREN = 260, FERN_ANTEIL = 0.3;   // 0.90.1 (Gregor: „ständig Schüsse zu hören“): ferne, ungesehene Schützen nur bis 260 m und nur jeder dritte Schuss   // m: so weit werden sie gezeichnet; höchstens so viele Knalle je Paket
const LEUCHTSPUR_WAFFEN = new Set(['pkm', 'mg3']);
export const istGegner = z => !!GEGNER[ZOMBIE_TYPEN[z.typ]];

export class GegnerKlient {
  // k: { netz, szene, gelaende, sfx, waffenModelle, heldDaten(name) → Daten, null (fehlt) oder undefined (noch nicht geladen), heldHolen(name), waffen: () => WaffenKlient, sparen }
  constructor(k) {
    Object.assign(this, k);
    this.figuren = new Map(); this.angefragt = new Set(); this.schuesse = 0; this.v = new THREE.Vector3(); this.ziel = new THREE.Vector3();
    this.netz.ereignis.gs = l => this.feuern(l);
    this.sitze = new Map(); this.sitzT = 0;   // 0.97.0 Aufgesessene: Zombie-Nr → [Nr, Fahrzeug, längs cm, quer cm, Deck cm, Drehung 1/100 rad] ('vs', server/vorruecken.mjs)
    this.netz.ereignis.vs = l => { this.sitze = new Map(l.map(e => [e[0], e])); this.sitzT = performance.now(); };
  }
  // Waffenmodelle für eine Soldatenfigur: statt des Sturmgewehrs die eigene Waffe
  waffenFuer(art) {
    const datei = GEGNER[art].waffe, wm = this.waffenModelle;
    return { ...wm, erzeuge: (a, ...rest) => (a === 'gewehr' && wm.erzeugeFeind(datei)) || wm.erzeuge(a, ...rest) };
  }
  bauen(art, id) {
    const figur = GEGNER[art].figur ?? art, daten = this.heldDaten(figur);
    if (!daten || !this.waffenModelle.feindBereit(GEGNER[art].waffe)) {
      if (!this.angefragt.has(art)) { this.angefragt.add(art); this.heldHolen(figur); this.waffenModelle.feindLaden(GEGNER[art].waffe); }
      return null;
    }
    const fig = new Figur(daten, '', this.waffenFuer(art)); fig.lageExtern = true; fig.waffeSetzen('gewehr'); this.szene.scene.add(fig.gruppe);
    gesichtAnlegen(fig, figur, id);   // 0.99.7 BW, 1.0 Seite N: manche Soldaten tragen ein anderes Rocketbox-Gesicht (client/bwgesichter.mjs; g_s7 mit den Varianten von g_s4)
    return fig;
  }
  // 0.92.0 lebende Soldaten der anderen Seite (Zielerfassung im Panzer, client/fahrklient.mjs)
  feinde(seite) {
    const aus = [];
    for (const e of this.figuren.values()) { const z = e.z; if (!z || z.anim === ZA.sterben || (GEGNER[e.art]?.seite ?? 'n') === seite) continue; aus.push({ id: z.id, x: z.x, z: z.z }); }
    return aus;
  }
  // liste: alle Netz-Zombies; gezeichnet werden hier nur die Soldaten
  aktualisieren(dt, liste) {
    const kam = this.szene.kamera, weit = this.sparen ? SICHT_SPAREN : SICHT, da = new Set();
    if (this.sitze.size && performance.now() - this.sitzT > 6000) this.sitze = new Map();
    // 0.91.0 wer geht, je Seite (Hand auf die Schulter des Vordermanns)
    const geher = { bw: [], n: [] }; for (const z of liste) if (istGegner(z) && z.anim === ZA.gehen) geher[GEGNER[ZOMBIE_TYPEN[z.typ]].seite ?? 'n']?.push(z);
    for (const z of liste) {
      if (!istGegner(z)) continue;
      da.add(z.id);
      let e = this.figuren.get(z.id);
      if (!e) this.figuren.set(z.id, e = { fig: null, art: ZOMBIE_TYPEN[z.typ], z, y: 0 });
      e.z = z;
      const ab = Math.hypot(kam.position.x - z.x, kam.position.z - z.z), nah = ab < weit;
      if (!e.fig) { if (!nah || !(e.fig = this.bauen(e.art, z.id))) continue; e.fig.gruppe.scale.multiplyScalar(zombieGroesse(z.id) / ZOMBIE_NENNHOEHE); }
      e.fig.sichtbar(nah); if (!nah) continue;
      if (AM_KOERPER && !e.aus) e.aus = anlegen(e.fig, e.art, GEGNER[e.art].figur ?? e.art, z.id, GEGNER[e.art].seite ?? 'n', this.heldDaten(GEGNER[e.art].figur ?? e.art)?.szene);   // 0.91.0 Helm, Weste, Funk (client/ausruestung.mjs)
      if (AM_KOERPER) teileSichtbar(e.fig, ab < AUS_SICHT);
      const sd = z.merkmal & MERKMAL_SITZT ? this.sitze.get(Number(z.id)) : null, fz = sd && this.fahrK?.liste?.find(q => q.k === sd[1]);   // 0.97.0 auf dem Fahrzeug: Ort, Höhe und Blick vom gezeichneten Fahrzeug
      let px = z.x, pz = z.z, blick = z.blick, y = this.gelaende.hoeheAn(z.x, z.z, z.ebene);
      if (sd && fz) { [px, pz] = lokalZuWelt(fz, sd[2] / 100, sd[3] / 100); blick = fz.w + sd[5] / 100; y = (this.fahrK.dar.objekt(fz.k)?.y ?? this.gelaende.hoeheAn(fz.x, fz.z, 0)) + sd[4] / 100; }
      e.y = y; e.sitzt = !!(sd && fz);
      const zielt = z.anim === ZA.angreifen && !e.sitzt;
      const anim = e.sitzt ? 'stehen' : z.anim === ZA.sterben ? 'boden' : z.anim === ZA.treffer ? 'treffer' : z.anim === ZA.rennen ? 'rennen' : z.anim === ZA.gehen ? 'gehen' : 'stehen';
      if (anim === 'boden') { if ((e.totT = (e.totT ?? 0) + dt) > 4) continue; } else e.totT = 0;   // liegt still: nichts mehr rechnen
      const still = anim === 'stehen', lage = !still ? 0 : z.merkmal & MERKMAL_KRIECHT ? 2 : z.merkmal & MERKMAL_GEDUCKT ? 1 : 0;   // 0.72.1: liegt bzw. kniet
      const hockt = lage === 1 && !zielt;   // in Deckung ohne zu feuern: Hocke
      const ohne = !!(z.merkmal & MERKMAL_UNBEWAFFNET);   // 0.98.8 Gefangener ohne Waffe: kein Gewehr, freie Hände (bis er sich nach der Befreiung eine nimmt, server/waffeholen.mjs)
      e.fig.setzeAnim(hockt ? 'durchsuchen' : anim, { waffe: ohne ? 'faust' : 'gewehr', zielt: !ohne && (zielt || lage === 2), richtung: 'vor' });
      if (e.fig.waffenObjekt) e.fig.waffenObjekt.visible = anim !== 'boden';   // dem Gefallenen entgleitet die Waffe
      e.fig.setzePose(px, y, pz, blick); e.fig.aktualisieren(dt);
      if (anim !== 'boden') e.fig.haltungAnwenden(dt, this.ziel.set(px + Math.sin(blick) * 30, y + 1.4, pz + Math.cos(blick) * 30), !ohne && (zielt || lage === 2));
      // 0.91.0 Übergänge (Knien/Liegen), geduckt gehen, Hand auf der Schulter des Vordermanns (client/soldatpose.mjs)
      const lw = e.lw ??= { k: 0, l: 0 }; if (anim === 'boden') lw.k = lw.l = 0;
      if (anim === 'boden') lageWechselAbbrechen(e.fig);
      const soll = anim === 'boden' ? 0 : lageWechsel(e.fig, lw, hockt ? 0 : lage, dt);   // 0.97 Hinlegen/Aufstehen als Bewegungsaufnahme (client/lagewechsel.mjs)
      const { k: wk, l: wl } = lageGewichte(lw, soll, dt, !still);
      weicheLage(e.fig, wk, wl, y, blick);
      if (anim !== 'boden') lageWechselAnwenden(e.fig, px, y, pz, blick, wl);
      e.dw = naeher(e.dw ?? 0, anim === 'gehen' && z.merkmal & MERKMAL_GEDUCKT ? 1 : 0, dt, DUCK.zeit);
      duckGehen(e.fig, e.dw * (1 - Math.max(wk, wl)), y, blick);
      e.sw2 = naeher(e.sw2 ?? 0, e.sitzt ? 1 : 0, dt, 0.4); if (e.sw2 > 0) sitzPose(e.fig, y, blick, e.sw2);
      const vm = anim === 'gehen' ? vordermann(z, geher[GEGNER[e.art].seite ?? 'n'] ?? []) : null, vf = vm && this.figuren.get(vm.id);
      e.sw = naeher(e.sw ?? 0, vf?.schulter ? 1 : 0, dt, SCHULTER.zeit);
      if (e.sw > 0 && (vf?.schulter ?? e.schulterZiel)) { if (vf?.schulter) (e.schulterZiel ??= new THREE.Vector3()).copy(vf.schulter); handAufSchulter(e.fig, e.schulterZiel, e.sw, z.blick); }
      if (anim !== 'boden') e.schulter = schulterPunkt(e.fig, blick, e.schulter ?? new THREE.Vector3()); else e.schulter = null;
    }
    for (const [id, e] of this.figuren) if (!da.has(id)) { e.fig?.gruppe.removeFromParent(); this.figuren.delete(id); }
  }
  // [Nr, Ziel x, Ziel z (cm), getroffen]
  feuern(l) {
    const kam = this.szene.kamera; let knalle = 0;
    for (const [nr, zx, zz, trifft, sx, sz] of l) {
      const e = this.figuren.get(String(nr));
      if (!e) {   // 0.84.0 außer Sichtweite: Gefechtslärm bleibt hörbar (Knall am Ort des Schützen)
        if (sx !== undefined && knalle < 1 && Math.random() < FERN_ANTEIL) { const x = vonCm(sx), z = vonCm(sz); if (Math.hypot(kam.position.x - x, kam.position.z - z) > FERN_HOEREN) continue; knalle++; this.waffen()?.schussTon('ak', new THREE.Vector3(x, this.gelaende.hoeheAn(x, z, 0) + 1.4, z), 0.9, false, false); }
        continue;
      }
      const q = e.z, x = vonCm(zx), z = vonCm(zz), blick = Math.atan2(x - q.x, z - q.z); this.schuesse++;
      const y = this.gelaende.hoeheAn(q.x, q.z, q.ebene), mp = (e.fig?.gruppe.visible && e.fig.muendungWelt(this.v)?.clone()) || new THREE.Vector3(q.x, y + 1.4, q.z);
      e.fig?.feuern();
      const quer = trifft ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 1.5);
      const punkt = [x + quer * Math.cos(blick), this.gelaende.hoeheAn(x, z, 0) + 0.6 + Math.random() * 1.1, z - quer * Math.sin(blick)];
      this.sfx.leuchtspur(mp, punkt); ScheibenBruch.aktiv?.schuss(mp.toArray(), punkt); if (Math.hypot(kam.position.x - q.x, kam.position.z - q.z) < (this.sfx.nacht?.() > 0.3 ? 320 : 90)) this.sfx.muendungsblitz(mp, 0.55, 8, true);
      if (LEUCHTSPUR_WAFFEN.has(GEGNER[e.art].waffe) && (e.kugeln = (e.kugeln ?? 0) + 1) % 4 === 0) this.sfx.feindSpur(mp, punkt, !!trifft);   // 0.95.0 Gregor: MG: jede 4. Kugel Leuchtspur, auch ohne Nachtsicht sichtbar   // nachts sieht man das Mündungsfeuer weit
      if (knalle++ < KNALL_JE_BILD) this.waffen()?.schussTon(GEGNER[e.art].waffe, mp, GEGNER[e.art].waffe === 'ak' ? 0.8 : 1, false, false);
    }
  }
}
