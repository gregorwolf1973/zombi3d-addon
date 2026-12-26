// 24.12. Gregor: „im Superusermenü brauche ich mehr Sprungpunkte, mit Benennungen, die zum jeweiligen Level passen: Hafen, Hochhaus, Panzerhaubitzen usw.“
// Liste der Sprungpunkte des laufenden Levels fürs Testmenü: feste Orte je Level (LEVEL_ORTE) und dazu, was gerade läuft (GERADE, nur wenn es das jetzt gibt).
// Der Client fragt mit „sprungliste“ und zeichnet, was er bekommt – ein neues Level braucht nur einen Eintrag hier. Gesprungen wird mit „punkt“ (id) oder „pkt“ (vier Ziffern der Karte).
import { LANDEBAHN } from '../gemeinsam/transportflug.mjs';
import { schiffPunkt, SCHIFF } from '../gemeinsam/hafen.mjs';
import { HD_EB } from '../gemeinsam/hochdach.mjs';
import { LAGER } from '../gemeinsam/auffanglager.mjs';
import { TG, UF, UG, tgFuer } from '../gemeinsam/tiefgarage.mjs';
import { feldListe } from '../gemeinsam/felder.mjs';
import { imMeer } from '../gemeinsam/meer.mjs';
import { STUETZ } from './stuetzpunkt.mjs';
import { mitteVon, pktText, pktVon } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { STAND_ORT } from './schiessstand.mjs';
import { festOrt, SPRUNG_ZOMBIES } from './sprungziele.mjs';
import { sprungZiel, orte, platzDrinnen } from './superuser.mjs';

// ---- Bausteine: jeder Ort ist eine Funktion raum → { x, z, eb?, haus?, um? } oder null (gibt es hier gerade nicht). um: so weit (m) darf der freie Platz entfernt sein
const punkt = (x, z, um) => () => ({ x, z, um });
const markant = (art, x, z) => r => (r.welt.orte ?? []).filter(o => o.art === art).map(o => ({ x: o.x, z: o.z, um: 60, d: Math.hypot(o.x - x, o.z - z) })).sort((a, b) => a.d - b.d)[0] ?? null;   // nächstes markante Gebäude dieser Art
const halle = (art, i = 0) => r => { const h = orte(r.welt.innen)[art]?.[i]; return h ? { haus: h, x: (h.plan.bbox[0] + h.plan.bbox[2]) / 2, z: (h.plan.bbox[1] + h.plan.bbox[3]) / 2 } : null; };
const fest = art => r => festOrt(r, art);
const posten = i => r => { const p = r.welt.grenze?.posten?.[i]; return p ? { x: p.x, z: p.z } : null; };
const bahn = level => () => ({ x: LANDEBAHN[level].x, z: LANDEBAHN[level].z });
// 25.12. Häuser nach ihrer Kennung (OSM-Nummer), nicht nach der Stelle in der Liste: die verschiebt sich bei jedem Weltbau
const hausNr = (r, id) => r.welt.hausInfo?.findIndex(h => h.id === id) ?? -1;
const dach = id => r => { const D = r.welt.kollision.hoch?.nachNr.get(hausNr(r, id)); return D ? { x: D.oben.x, z: D.oben.z, eb: HD_EB, um: 8 } : null; };
const haustuer = id => r => { const t = r.welt.hausInfo?.[hausNr(r, id)]?.tuer; return t ? { x: t[0] + t[3] * 2.5, z: t[2] + t[4] * 2.5, um: 10 } : null; };
const feld = (art, k = 0) => r => { const f = feldListe(r.welt.meta)?.felder.filter(q => q.art === art)[k]; return f ? { x: f.x, z: f.z } : null; };
const anBord = (u, v) => r => { const h = r.welt.gelaende.schiff; if (!h || ['sinkt', 'gesunken', 'ausgelaufen'].includes(r.schiff?.phase)) return null; const [x, z] = schiffPunkt(h, u, v); return { x, z, um: Math.abs(v) < SCHIFF.breit / 2 ? 5 : 20 }; };
const vtg = f => r => { const v = r.welt.vtg; const o = v && f(v); return o ? { x: o.x ?? o[0], z: o.z ?? o[1], um: 40 } : null; };
const mitte = l => l?.length && [l.reduce((a, p) => a + p[0], 0) / l.length, l.reduce((a, p) => a + p[1], 0) / l.length];
const stuetzp = i => vtg(v => mitte((v.stuetzpunkte?.[i]?.staende ?? []).map(s => [s.x, s.z])));
const ufEnde = i => punkt(...UF.rampen[i].oben, 12);

// Gruppen je Level: [Überschrift, [[id, Name, Ort], …]] – Namen kurz, das Feld „Pkt“ kommt dazu
export const LEVEL_ORTE = {
  geretsried: [
    ['Stützpunkte', [
      ['safehouse', 'Safehouse (Kirche)', halle('safehouse')], ['stuetzpunkt', 'Stützpunkt am Kaufland', r => sprungZiel(r, { x: 0, z: 0 }, 'stuetzpunkt') ?? markant('markt', -787, -429)(r)],
      ['batterie', 'Panzerhaubitzen (Batterie)', r => { const S = r.stuetzpunkt, m = S?.aufgebaut ? S.batterieMitte?.() : null; return m ? { x: m.x, z: m.z } : null; }],
      ['wald', 'Wald: Versteck der Haubitzen', r => ({ ...mitteVon(STUETZ.wald, rahmen(r.welt.meta)), um: 60 })],
      ['posten_nord', 'Posten B 11 Nord', posten(2)], ['posten_sued', 'Posten B 11 Süd', posten(1)], ['posten_bw', 'Posten Böhmerwaldstraße', posten(0)], ['sanitaet', 'Sanitätsstelle', fest('verbandsplatz')],
    ]],
    ['Stadtmitte', [
      ['rathaus', 'Rathaus', markant('rathaus', -392, 527)], ['kaufhaus', 'Karl-Lederer-Platz', punkt(-350, 482)], ['tiefgarage', 'Tiefgarage, Treppe', fest('tiefgarage')], ['tg_unten', 'Tiefgarage, unten', () => ({ x: (TG.arme[0].a[0] + TG.arme[0].b[0]) / 2, z: (TG.arme[0].a[1] + TG.arme[0].b[1]) / 2, eb: UG, um: 20 })],
      ['unterfuehrung', 'Radweg-Unterführung B 11', ufEnde(0)], ['tank_mitte', 'Tankstelle Böhmerwaldstraße', markant('tankstelle', -3, 295)], ['heim', 'Seniorenheim', markant('heim', -96, 45)],
    ]],
    ['Norden und Gewerbe', [
      ['kaufmarkt', 'Kaufmarkt, Parkplatz', punkt(-717, -462)], ['bahnuebergang', 'Bahnübergang Blumenstraße', punkt(-875, -427)], ['baustelle', 'Baustelle Lorenzareal', fest('baustelle')], ['feuerwehr', 'Feuerwache', markant('feuerwehr', -312, -230)],
      ['hochregal', 'Hochregallager', markant('lager', 74, -209)], ['tank_west', 'Tankstelle West', markant('tankstelle', -724, -138)], ['tank_nord', 'Tankstelle Nord', markant('tankstelle', -875, -500)],
      ['werkstatt', 'Werkstatthalle der Bundeswehr', halle('gross', 0)], ['depot', 'Depot der Feindseite', halle('gross', 1)], ['lagerhalle', 'Große Lagerhalle', halle('gross', 2)],
    ]],
    ['Schule und Sport', [
      ['schule', 'Schule', markant('schule', 245, -404)], ['fussball', 'Fußballplatz', punkt(-625, 610)], ['dirtpark', 'Dirtpark', punkt(-712, 459)], ['schiessstand', 'Schießstand-Wiese', punkt(STAND_ORT.x, STAND_ORT.z)],
    ]],
  ],
  koenigsdorf: [
    ['Basis', [
      ['safehouse', 'Safehouse (Hangar)', halle('safehouse')], ['landebahn', 'Landebahn des A400M', bahn('koenigsdorf')], ['auffanglager', 'Auffanglager', punkt(LAGER.x, LAGER.z - LAGER.halbZ - 8)],
    ]],
    ['Unsere Linie', [
      ['sp1', 'Stützpunkt 1', stuetzp(0)], ['sp2', 'Stützpunkt 2', stuetzp(1)], ['sp3', 'Stützpunkt 3', stuetzp(2)], ['sp4', 'Stützpunkt 4', stuetzp(3)],
      ['panzer1', 'Panzerstellung Nord', vtg(v => v.panzerstellungen?.[0])], ['panzer2', 'Panzerstellung Mitte', vtg(v => v.panzerstellungen?.[1])], ['panzer3', 'Panzerstellung Süd', vtg(v => v.panzerstellungen?.[3])],
      ['zweite1', 'Zweite Linie Nord', vtg(v => v.zweite_linie?.[0]?.staende?.[0])], ['zweite2', 'Zweite Linie Süd', vtg(v => v.zweite_linie?.at(-1)?.staende?.[0])],
    ]],
    ['Vor der Linie', [
      ['graben_nord', 'Panzergraben Nord', vtg(v => { const l = v.panzergraben?.linien?.[0]; return l?.[l.length >> 1]; })], ['graben_sued', 'Panzergraben Süd', vtg(v => { const l = v.panzergraben?.linien?.at(-1); return l?.[l.length >> 1]; })],
      ['feindort', 'Feindort', vtg(v => v.feindort?.mitte)], ['feindgraben', 'Feindgraben', vtg(v => v.feindort?.graeben?.[0]?.[1])],
    ]],
    ['Landschaft', [
      ['wiesen', 'Weiler Wiesen', punkt(86, -113)], ['bibisee', 'Bibisee', punkt(-52, -388, 160)], ['egoldsee', 'Egoldsee', punkt(-406, -638, 90)], ['fiechtnersee', 'Fiechtnersee', punkt(485, -333, 220)],
    ]],
  ],
  kertsch: [
    ['Basis', [
      ['safehouse', 'Safehouse', halle('safehouse')], ['landebahn', 'Landestreifen des A400M', bahn('kertsch')],
    ]],
    ['Hafen', [
      ['kai', 'Frachter, am Kai', anBord(1, SCHIFF.breit / 2 + SCHIFF.gang.l + 5)], ['bord', 'Frachter, an Bord', anBord(10.7, 7)], ['heck', 'Frachter, Achterdeck', anBord(-28.4, 7.6)],
      ['container', 'Containerlager', punkt(240, 243)], ['kraene', 'Hafenkräne am Kai', punkt(292, 112, 30)], ['kraene_nord', 'Hafenkräne Nord', punkt(424, -204, 30)], ['tanklager', 'Tanklager', punkt(105, 320)], ['tanklager_ost', 'Tanklager Landspitze', punkt(712, 505, 60)],
    ]],
    ['Hochhäuser', [
      ['hh_tuer', 'Hochhaus Mitte, Haustür', haustuer('KRT_107107324')], ['hh_mitte', 'Dach Hochhaus Mitte', dach('KRT_107107324')], ['hh_hafen', 'Dach Hochhaus am Hafen', dach('KRT_114283852')], ['hh_hoch', 'Höchstes Dach (43 m)', dach('KRT_107107297')], ['hh_west', 'Dach Hochhaus West', dach('KRT_107107329')], ['hh_sued', 'Dach Hochhaus Süd', dach('KRT_110899598')],
    ]],
    ['Stadt', [
      ['bosporus', 'Bosporus-Platz', punkt(111, -308)], ['kirche', 'Kirche', markant('kirche', -641, -20)], ['markt', 'Markt', markant('markt', -240, 357)], ['schule', 'Schule West', markant('schule', -677, 305)],
      ['tank_mitte', 'Tankstelle Mitte', markant('tankstelle', 17, 50)], ['tank_nord', 'Tankstelle Nord', markant('tankstelle', 117, -201)], ['tank_sued', 'Tankstelle Süd', markant('tankstelle', -192, 588)], ['gewerbe', 'Gewerbehalle, innen', halle('gewerbe', 4)],
    ]],
    ['Felder', [
      ['weizen', 'Weizenfeld', feld('weizen')], ['raps', 'Rapsfeld', feld('raps')], ['acker', 'Acker', feld('acker')], ['vulkan', 'Schlammvulkane', feld('vulkan')],
    ]],
  ],
  wetrowsk: [
    ['Hafen', [
      ['safehouse', 'Safehouse', halle('safehouse')], ['vorplatz', 'Vorplatz der Basis', punkt(-70, 610, 20)], ['kai', 'Kai am Frachter', punkt(300, 575, 40)], ['kraene', 'Hafenkräne', punkt(-30, 565, 40)], ['gueter', 'Güterbahnhof', punkt(60, 250, 40)],
    ]],
    ['Hochhäuser', [
      ['hh_tuer', 'Hochhaus Mitte, Haustür', haustuer('WET_49151543')], ['hh_mitte', 'Dach Hochhaus Mitte', dach('WET_49151543')], ['hh_hang', 'Dach Hochhaus am Hang', dach('WET_49151545')], ['hh_hoch', 'Höchstes Dach', dach('WET_49151519')], ['hh_west', 'Dach Hochhaus West', dach('WET_529120127')], ['hh_unten', 'Dach Hochhaus unten', dach('WET_190097966')],
    ]],
    ['Stadt', [
      ['werk', 'Werksgelände', punkt(169, -280, 40)], ['gewerbe', 'Gewerbehalle, innen', halle('gewerbe', 2)], ['kirche', 'Kirche', markant('kirche', -352, -436)], ['kirche_ost', 'Kirche Ost', markant('kirche', 432, -66)], ['schule', 'Schule', markant('schule', -352, -411)], ['kinderhaus', 'Kindergarten', markant('kinderhaus', -532, -171)], ['markt', 'Supermarkt', markant('markt', -443, -338)],
      ['tank_ost', 'Tankstelle Ost', markant('tankstelle', 437, -1)], ['tank_rand', 'Tankstelle am Ortsrand', markant('tankstelle', 671, 116)], ['hangstrasse', 'Straße am Hang', punkt(330, -430)], ['gaerten', 'Gärten am Hang', punkt(210, -420, 30)],
    ]],
    ['Bunker', [
      ['stellung', 'Raketenstellung', punkt(427, -665)], ['zufahrt_w', 'Zufahrt West', punkt(384, -646)], ['zufahrt_o', 'Zufahrt Ost', punkt(456, -646)],
    ]],
  ],
};

// ---- Was gerade läuft: [Art für „springen“, Name]; gezeigt wird nur, was es im Augenblick gibt
export const GERADE = [
  ['pzh', 'Panzerhaubitze (eigene)'], ['gross_n', 'Großangriff N'], ['gross_bw', 'Gegenstoß BW'], ['angriff_n', 'Nächster Feindtrupp'], ['angriff_bw', 'BW im Kampf'], ['panzer_n', 'Feindpanzer'], ['artillerie_n', 'Feindliche Artillerie'], ['aufklaerung_n', 'Feindliche Aufklärungsdrohne'],
  ['dachschuetze', 'Schütze auf dem Dach'], ['einbruch', 'Einbruch'], ['heli', 'NH90'], ['a400', 'A400M'], ['vp_haus', 'Haus (Trupp Adler)'], ['vp_stuetzpunkt', 'Stützpunkt (Trupp Biber)'], ['vp_verband', 'Verbandsplatz (Trupp Dachs)'], ['vp_rampe', 'Drohnenrampe (Trupp Falke)'], ['lkw', 'Transport-Lkw'], ['bergung', 'Bergung der Toten'], ['haeuserkampf', 'Häuserkampf'], ['streife', 'Streife'], ['fahrzeugwache', 'Fahrzeugwache'], ['hinterland', 'Polizei/Feuerwehr'],
  ['bot_bw', 'Nächster BW-Bot'], ['mensch', 'Nächster Mitspieler'], ['horde', 'Horde'], ['boss', 'Boss'], ['evakuierung', 'Evakuierungspunkt'],
];
export const AUFTRAG_NAME = { zerstoeren: 'Zerstören', halten: 'Punkt halten', abholen: 'Abholpunkt', gefangene: 'Gefangene retten', halle: 'Halle einnehmen', beschuetzen: 'PzH beschützen', konvoi: 'Konvoi', bergen: 'Leopard bergen', drohnen: 'Drohnenschwarm abwehren', raeumen: 'Stellungen räumen', abschnitt: 'Abschnitt halten', verbandsplatz: 'Verbandsplatz sichern' };

const levelVon = raum => (LEVEL_ORTE[raum.einst?.level] ? raum.einst.level : 'geretsried');
const eintrag = (raum, id) => LEVEL_ORTE[levelVon(raum)].flatMap(([, l]) => l).find(e => e[0] === id) ?? null;
const auftraege = raum => (raum.aufgaben?.offene?.() ?? []).filter(a => a.ort && Number.isFinite(a.ort.x) && AUFTRAG_NAME[a.art]);

// Liste für das Menü: { level, gruppen: [[Überschrift, [[Befehl, Wert, Name, „0304“, m], …]], …] }
export function sprungListe(raum, l) {
  const r = rahmen(raum.welt.meta), krieg = raum.einst?.spielart === 'gefecht', zeile = (b, w, n, o) => [b, w, n, pktVon(o.x, o.z, r).text, Math.round(Math.hypot(o.x - l.x, o.z - l.z))];
  const jetzt = krieg ? auftraege(raum).map((a, i) => zeile('punkt', 'auftrag' + i, 'Auftrag: ' + AUFTRAG_NAME[a.art], a.ort)) : [];
  for (const [art, name] of GERADE) {
    if (krieg ? ['horde', 'boss', 'evakuierung'].includes(art) : !SPRUNG_ZOMBIES.includes(art)) continue;
    if (art === 'a400' && !raum.transportflug?.f) continue;   // ohne Flug steht die Landebahn unter den festen Orten
    const o = sprungZiel(raum, l, art); if (o) jetzt.push(zeile('springen', art, name, o));
  }
  const gruppen = LEVEL_ORTE[levelVon(raum)].map(([titel, liste]) => [titel, liste.map(([id, name, f]) => { const o = f(raum); return o && zeile('punkt', id, name, o); }).filter(Boolean)]);
  const n = orte(raum.welt.innen).gewerbe.length; if (n > 1 && levelVon(raum) === 'geretsried') gruppen.push(['Gewerbehallen', Array.from({ length: n }, (_, i) => zeile('punkt', 'gewerbe' + i, `Gewerbehalle ${i + 1}`, halle('gewerbe', i)(raum)))]);
  const ohne = [...(orte(raum.welt.innen).gross.length ? [] : ['auftrag:halle']), ...(tgFuer(raum.welt.meta) ? [] : ['auftrag:verbandsplatz']), ...(LANDEBAHN[levelVon(raum)] ? [] : ['a400'])];   // Knöpfe, die es in diesem Level nicht gibt
  return { level: levelVon(raum), ohne, gruppen: [['Gerade los', jetzt], ...gruppen].filter(g => g[1].length) };
}

// im See (Flächen aus strassen.json) oder im Meer?
function nass(raum, x, z) {
  const g = raum.welt.gelaende; if (g?.meer != null) return imMeer(g, x, z) || g.hoeheAn(x, z) < g.meer + 0.4;   // am Meer zählt die Höhe: Kai, Stege und Schiffsdeck liegen über der Wasserfläche
  return (raum.welt.wasser ?? []).some(w => { const p = w.flaeche; if (!p) return false; let drin = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) drin = !drin; return drin; });
}
// freier Platz so nah wie möglich am Ort: nicht im Haus, nicht im Wasser (auf dem Schiff und dem Dach zählt nur die Kollision)
export function freierPlatz(raum, o) {
  const k = raum.welt.kollision, eb = o.eb ?? 0;
  for (let r = 0; r <= (o.um ?? 45); r += r < 6 ? 1 : 2) for (let i = 0; i < (r ? 24 : 1); i++) {
    const w = i / 24 * Math.PI * 2, x = o.x + Math.sin(w) * r, z = o.z + Math.cos(w) * r;
    if (k.blockiert(x, z, 0.5, eb) || (!eb && ((raum.welt.innen?.hausAn(x, z) ?? -1) >= 0 || nass(raum, x, z)))) continue;
    return { x, z };
  }
  return null;
}
export const blickZu = (p, o) => (Math.hypot(o.x - p.x, o.z - p.z) > 1.5 ? Math.atan2(o.x - p.x, o.z - p.z) : null);   // Blick zum Ziel (nur, wenn man danebensteht)
// Sprung: art = id aus der Liste, „auftragN“, „gewerbeN“ oder vier Ziffern der Karte („Pkt 1008“). Rückgabe { p, eb, text, blick? } oder Text (geht nicht)
export function sprungPunkt(raum, l, art) {
  const r = rahmen(raum.welt.meta); let name, o;
  if (/^\d{4}$/.test(art)) { o = mitteVon(art, r); if (o.x > r.xw + r.g || o.z > r.zn + r.g) return 'Diesen Punkt gibt es auf der Karte nicht'; o.um = 60; name = null; }
  else if (/^auftrag\d$/.test(art)) { const a = auftraege(raum)[+art.slice(7)]; if (!a) return 'Nichts aktiv'; o = { x: a.ort.x, z: a.ort.z, eb: a.ort.e ?? 0 }; name = 'Auftrag: ' + AUFTRAG_NAME[a.art]; }
  else if (/^gewerbe\d+$/.test(art)) { o = halle('gewerbe', +art.slice(7))(raum); name = `Gewerbehalle ${+art.slice(7) + 1}`; }
  else { const e = eintrag(raum, art); o = e?.[2](raum); name = e?.[1]; }
  if (!o) return 'Diesen Ort gibt es nicht';
  const p = o.haus ? platzDrinnen(raum, o.haus) : freierPlatz(raum, o); if (!p) return 'Kein freier Platz dort';
  const pkt = pktText(p.x, p.z, r); return { p, eb: o.eb ?? 0, blick: blickZu(p, o), text: name ? `${name} (${pkt})` : pkt };
}
