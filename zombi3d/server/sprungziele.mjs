// 14.12. Testmenü (Superuser): weitere Sprungziele (Gregor: „alle, die möglich bzw. sinnvoll sind“).
// dynZiel: bewegliche Ziele des Spiels (nächstgelegenes Objekt, null = „Nichts aktiv“); festOrt: feste Orte der Karte (Zeit und Orte).
// Das Springen selbst (freier Platz daneben, „Erst aussteigen“) macht server/superuser.mjs.
import { WACHART, fahrzeugSeite } from './fahrzeugwache.mjs';
import { flugLage } from '../gemeinsam/transportflug.mjs';
import { STAND_ORT } from './schiessstand.mjs';
import { BS as BAUSTELLE, bsFuer } from '../gemeinsam/baustelle.mjs';
import { TG, UG, tgFuer } from '../gemeinsam/tiefgarage.mjs';
import { sanMitte } from '../gemeinsam/sanitaet.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';

// Krieg: alles, was nur dort läuft; Zombies: nur das, was es dort gibt (Mitspieler gehen in beiden Spielarten)
export const SPRUNG_KRIEG = ['panzer_n', 'artillerie_n', 'aufklaerung_n', 'einbruch', 'heli', 'a400', 'vp_haus', 'vp_stuetzpunkt', 'vp_verband', 'vp_rampe', 'lkw', 'bergung', 'haeuserkampf', 'streife', 'fahrzeugwache', 'konvoi', 'bergen', 'gefangene', 'hinterland', 'batterie', 'pzh', 'dachschuetze', 'bot_bw', 'mensch'];
export const SPRUNG_ZOMBIES = ['horde', 'boss', 'evakuierung', 'mensch'];
export const SPRUNG_DYN = [...SPRUNG_KRIEG, ...SPRUNG_ZOMBIES];
const ARTILLERIE = new Set(['grad', 'smerch', 'haubitze', 'iskander', 'pzh', 'p15']);   // Werfer und Geschütze (Kolonnen, Hinterland)
const MILITAER = new Set([...WACHART, ...ARTILLERIE, 'buk', 'panzir']);   // alles Militärische (Zivilfahrzeuge nie)
const ok = p => p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) < 1e5 ? { x: p.x, z: p.z } : null;
const seiteVon = l => (l.seite === 'n' ? 'n' : 'bw');
const echt = q => !q.bot && !q.afkBot && !q.verwaist;
const nah = (l, liste) => liste.reduce((b, o) => { const d = Math.hypot(o.x - l.x, o.z - l.z); return !b || d < b.d ? { ...o, d } : b; }, null);

// Feindfahrzeuge (Seite ungleich der des Spielers) einer Art-Auswahl: raum.fahr.liste (Kolonnen, Ziele, Wachen)
function feindFz(raum, l, wahl) {
  const mein = seiteVon(l);
  return (raum.fahr?.liste ?? []).filter(f => !f.platt && ok(f) && MILITAER.has(f.art) && fahrzeugSeite(f) !== mein && wahl(f)).map(f => ({ x: f.x, z: f.z }));
}

// { x, z, text, nah? } oder null; art ist eine von SPRUNG_DYN. nah: der Spieler landet dicht daneben statt 25–45 m entfernt.
export function dynZiel(raum, l, art) {
  const krieg = raum.einst?.spielart === 'gefecht';
  if (!(krieg ? SPRUNG_KRIEG : SPRUNG_ZOMBIES).includes(art)) return null;
  const mit = (o, text, extra = {}) => o && { x: o.x, z: o.z, text, ...extra };
  const pkt = o => pktText(o.x, o.z, rahmen(raum.welt.meta));
  switch (art) {
    case 'panzer_n': { const o = nah(l, feindFz(raum, l, f => !ARTILLERIE.has(f.art))); return mit(o, o && `Beim Feindpanzer/-fahrzeug (${pkt(o)})`); }
    case 'artillerie_n': { const o = nah(l, feindFz(raum, l, f => ARTILLERIE.has(f.art))); return mit(o, o && `Bei der feindlichen Artillerie (${pkt(o)})`); }
    case 'aufklaerung_n': { const mein = seiteVon(l), o = nah(l, (raum.aufklaerung?.liste ?? []).filter(d => d.seite !== mein && ok(d)).map(d => ({ x: d.x, z: d.z }))); return mit(o, o && `Unter der Aufklärungsdrohne (${pkt(o)})`); }
    case 'einbruch': { const L = raum.grossangriff?.lauf, o = ok(L?.mitte); return mit(o, `Am Einbruch (${L?.pkt ?? ''})`); }
    case 'heli': { const h = raum.heli?.h, o = ok(h?.ziel) ?? ok(h); return mit(o, h && `Beim NH90 (${h.abhol ? 'Abholung' : 'Landung'}${h.pkt ? ', ' + h.pkt : ''})`); }
    case 'vp_haus': case 'vp_stuetzpunkt': case 'vp_verband': case 'vp_rampe': { const v = raum.vorposten?.liste.find(q => 'vp_' + q.art === art), o = v && ok(v); return mit(o, v && `Bei Trupp ${v.name} (${pkt(v)})`); }   // 24.12. Trupps des A400M
    case 'a400': { const T = raum.transportflug, h = T?.bahn && flugLage(T.Z.oeffnen, T.bahn, T.boden), o = h && ok({ x: h.x + Math.cos(h.w) * 30, z: h.z - Math.sin(h.w) * 30 }); return mit(o, h && `Neben der A400M-Landebahn (${pkt(h)})`); }   // 19.12. neben dem Halteplatz
    case 'lkw': { const t = raum.lkw?.t, o = ok(t?.ziel) ?? ok(t && raum.fahr?.liste?.[t.k]) ?? ok(t?.end); return mit(o, t && `Beim Transport-Lkw (${t.abhol ? 'Abholung' : 'Einbruch'}${t.pkt ? ', ' + t.pkt : ''})`); }
    case 'bergung': {
      const o = nah(l, (raum.bergung?.auftraege ?? []).map(a => ok(a.leiche)).filter(Boolean));
      return mit(o, o && `Bei der Bergung (${pkt(o)})`);
    }
    case 'haeuserkampf': {
      const o = nah(l, (raum.haeuserkampf?.liste ?? []).map(s => s.h?.bbox && { x: (s.h.bbox[0] + s.h.bbox[2]) / 2, z: (s.h.bbox[1] + s.h.bbox[3]) / 2 }).filter(Boolean));
      return mit(o, o && `Beim Häuserkampf (${pkt(o)})`);
    }
    case 'streife': {
      const o = nah(l, (raum.streifen?.liste ?? []).map(s => ok(s.mann?.find(z => !z.tot)) ?? ok(s.pos)).filter(Boolean));
      return mit(o, o && `Bei der Streife (${pkt(o)})`);
    }
    case 'fahrzeugwache': {
      const o = nah(l, (raum.fahrzeugwache?.liste ?? []).map(w => ok(w.f)).filter(Boolean));
      return mit(o, o && `Bei der Fahrzeugwache (${pkt(o)})`);
    }
    case 'konvoi': {
      const a = raum.aufgaben?.offene?.().find(q => q.art === 'konvoi'), K = a?.d?.K, o = ok(K?.glieder?.find(g => !g.platt)) ?? ok(K) ?? ok(a?.d?.ort);
      return mit(o, o && `Beim Konvoi (${pkt(o)})`);
    }
    case 'bergen': {
      const a = raum.aufgaben?.offene?.().find(q => q.art === 'bergen'), o = ok(a?.d?.ort);
      return mit(o, o && `Beim Bergepanzer (${pkt(o)})`);
    }
    case 'gefangene': {
      const a = raum.aufgaben?.offene?.().find(q => q.art === 'gefangene'), o = ok(a?.d?.ort);
      return mit(o, o && `Bei den Gefangenen (${pkt(o)})`);
    }
    case 'hinterland': {
      const H = raum.hinterland, o = nah(l, [...(H?.sperren ?? []).map(s => ok(s)), ok(H?.einsatz?.pose)].filter(Boolean));
      return mit(o, o && `Im Hinterland: Polizei/Feuerwehr (${pkt(o)})`);
    }
    case 'batterie': { const S = raum.stuetzpunkt, o = ok(S?.aufgebaut ? S.batterieMitte?.() : null); return mit(o, o && `Bei den Geschützen der PzH-Batterie (${pkt(o)})`, { nah: true }); }
    case 'pzh': {   // 24.12. nächste eigene Panzerhaubitze (Batterie, Auftrag „PzH beschützen“, Kolonne) – in Kertsch gibt es keine feste Batterie
      const mein = seiteVon(l), o = nah(l, (raum.fahr?.liste ?? []).filter(f => f.art === 'pzh' && !f.platt && ok(f) && fahrzeugSeite(f) === mein).map(f => ({ x: f.x, z: f.z }))); return mit(o, o && `Bei der Panzerhaubitze (${pkt(o)})`, { nah: true });
    }
    case 'dachschuetze': { const o = nah(l, [...raum.zombies.liste.values()].filter(z => z.dachP && !z.tot && ok(z)).map(z => ({ x: z.x, z: z.z }))); return mit(o, o && `Vor dem Haus mit dem Dachschützen (${pkt(o)})`); }
    case 'bot_bw': { const o = nah(l, [...raum.lauf.values()].filter(q => q !== l && q.bot && !q.unten && q.fz == null && (q.seite ?? 'bw') === 'bw' && ok(q)).map(q => ({ x: q.x, z: q.z }))); return mit(o, o && `Beim nächsten BW-Bot (${pkt(o)})`, { nah: true }); }
    case 'mensch': {
      const alle = [...raum.lauf].filter(([, q]) => q !== l && echt(q) && ok(q)).map(([id, q]) => ({ x: q.x, z: q.z, name: raum.state?.spieler?.get?.(id)?.name ?? '' }));
      const o = nah(l, alle); return mit(o, o && `Bei Mitspieler ${o.name} (${pkt(o)})`, { nah: true });
    }
    case 'horde': {
      const o = nah(l, [...raum.zombies.liste.values()].filter(z => !z.tot && !z.boss && z.horde && ok(z)).map(z => ({ x: z.x, z: z.z })));
      return mit(o, o && `Bei der Horde (${pkt(o)})`);
    }
    case 'boss': { const z = raum.boss?.lebt?.(), o = ok(z); return mit(o, o && `Beim Boss (${pkt(o)})`); }
    case 'evakuierung': { const E = raum.evak, o = ok(E?.fahrt) ?? ok(E?.ort); return mit(o, o && `Am Evakuierungspunkt (${pkt(o)})`); }
  }
  return null;
}

// Feste Orte (ort:<art>): { x, z, text, eb?, nah? } oder null (gibt es in dieser Welt nicht). Hallen/Gebäude bleiben bei orte()/platzDrinnen.
export const FEST_ORTE = ['schiessstand', 'tiefgarage', 'verbandsplatz', 'baustelle'];
export function festOrt(raum, art) {
  const meta = raum.welt.meta, pkt = o => pktText(o.x, o.z, rahmen(meta));
  if (art === 'schiessstand') return { x: STAND_ORT.x, z: STAND_ORT.z, nah: true, text: `Schießstand-Wiese (${pkt(STAND_ORT)})` };
  if (art === 'tiefgarage') {   // Oberfläche: Kopf der Treppe F1 auf dem Karl-Lederer-Platz
    if (!tgFuer(meta)) return null; const [x, z] = TG.treppen[0].oben; return { x, z, nah: true, text: `Tiefgarage, Treppe F1 (${pkt({ x, z })})` };
  }
  if (art === 'verbandsplatz') {   // Sanitätsstelle: liegt sie in der Tiefgarage (Auftrag), ins UG; sonst an der Straße
    const p = raum.sanitaet?.platz; if (!p) return null; const m = sanMitte(p);
    return { x: m.x, z: m.z, eb: p.eb ?? 0, nah: true, text: `Sanitätsstelle${p.eb === UG ? ' in der Tiefgarage' : ''} (${pkt(m)})` };
  }
  if (art === 'baustelle') {   // Lorenzareal: Mitte der Rohbauten
    if (!bsFuer(meta) || !BAUSTELLE.bloecke?.length) return null;
    const pts = BAUSTELLE.bloecke.flatMap(b => b.ring), x = pts.reduce((a, p) => a + p[0], 0) / pts.length, z = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    return { x, z, text: `Baustelle Lorenzareal (${pkt({ x, z })})` };
  }
  return null;
}
