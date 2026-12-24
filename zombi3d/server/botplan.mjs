// Team-Planer der Bots (Vorbild: zombies-addon server/botplan.mjs). Alle ~2 s verteilt er Rollen und Aufträge: Begleiter (mindestens einer je Mensch, folgt und
// durchsucht nebenbei, was am Weg liegt), Sucher (durchsucht die Häuser und Behälter im Umkreis der Menschen). Chat-Befehle der Menschen (befehl): folgen,
// hier bleiben/Wache, durchsuchen, zum Safehouse, etwas holen, frei – deutsch und englisch (Deck mich, Nicht schießen/Feuer frei, Dorthin, Hilf mir: server/botbefehle.mjs).
// planSchritt führt den Auftrag eines Bots aus (setzt b.tun); liefert es false, folgt der Bot seinem Menschen (server/bots.mjs). Kämpfen, Wiederbeleben und Rückzug haben dort Vorrang vor jedem Auftrag.
import { BEHAELTER_ARTEN, GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { willNehmen, hatFernwaffe } from './botkampf.mjs';
import { einsteigenSchritt, fahrzeugFuer, freiePlaetze, EINSTEIG_WEITE } from './botfahrt.mjs';
import { satzBefehl, feuerBefehl, dorthinBefehl, hilfBefehl, hilfSchritt, befehlWeg, frisch } from './botbefehle.mjs';
import { pzfBefehl, pzfSchritt } from './pzfnachschub.mjs';
import { taktikBefehl } from './botgefecht.mjs';
import { auftragBefehl } from './botauftrag.mjs';
import { stellungsPosten } from './gegner_stellung.mjs';
import { SAFE_R } from './stuetzpunkt.mjs';
import { NORDOST } from '../gemeinsam/front.mjs';

export const BOTPLAN = {
  takt: 2,            // s zwischen zwei Planungen
  umkreis: 70,        // m um die Menschen, in dem Sucher bleiben (Vorbild 350 m auf einer viel größeren Karte)
  gelegenheit: 14,    // m: so nah am Menschen durchsucht auch ein Begleiter
  chatPause: 45,      // s zwischen zwei unaufgeforderten Chat-Nachrichten eines Bots
  sperrzeit: 300,     // s, die ein nicht erreichtes Ziel gesperrt bleibt
  zielZeit: 40,       // s höchstens für den Weg zu einem Behälter
  hpRueckkehr: 45,    // darunter kehren Sucher zur Gruppe zurück
};
// Sprache der Bot-Antworten: englisch, sobald der letzte Befehl an diesen Bot englisch war (b.en), sonst deutsch
// 0.99.77 „kommt“: so lange (s) hat das Kommen Vorrang vor Deckung, Beobachten und Absetzen (nur unter direktem Beschuss kurz in Deckung, server/bots.mjs denken)
export const KOMMEN = { vorrang: 60, beschuss: 2, da: 4, daFeind: 12 };
export const tx = (b, de, en) => (b?.en ? en : de);
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------- Planer ----------
export function planen(raum) {
  const sys = raum.bots, jetzt = sys.zeit, bots = sys.botListe(), menschen = sys.menschen();
  sys.planBis = jetzt + BOTPLAN.takt;
  for (const [id, wer] of sys.vergeben) if (!raum.lauf.get(wer)?.bot) sys.vergeben.delete(id);
  if (!menschen.length) {   // auch wenn alle Menschen liegen: neu bewaffnen. 0.99.77: ist gar kein Mensch da (abwesend, getrennt, unsichtbar), verteidigen sie das Safehouse
    if ([...raum.lauf.values()].some(l => !l.bot && !l.afkBot && !l.verwaist && !l.suUnsichtbar)) { for (const [, l, b] of bots) if (!b.befehl && !waffeHolen(raum, l, b)) b.plan.auftrag = null; return; }
    if ([...raum.lauf.values()].some(l => l.botModus && !l.unten && !l.suUnsichtbar)) { zumAuftrag(raum, bots); return; }
    verteidigen(raum, bots); return;
  }
  for (const [, , b] of bots) { if (b.plan.auftrag?.verteidigen || b.plan.auftrag?.mission) b.plan.auftrag = null; b.verteidigt = false; }
  const fest = new Set(['wache', 'safe', 'suchen', 'holen', 'ein', 'bau', 'dorthin', 'hilf', 'pzf', 'auftrag']);
  bauVergeben(raum, bots, menschen);
  const begleiter = new Set(bots.filter(([, , b]) => b.befehl?.art === 'komm' || b.befehl?.art === 'deck').map(([sid]) => sid));
  const frei = bots.filter(([sid, , b]) => !begleiter.has(sid) && !fest.has(b.befehl?.art));
  let offen = Math.max(0, menschen.length - begleiter.size);
  for (const [, m] of menschen) {
    if (!offen || !frei.length) break;
    frei.sort((p, q) => (abstand(p[1], m) - (p[2].plan.rolle === 'begleiter' ? 12 : 0)) - (abstand(q[1], m) - (q[2].plan.rolle === 'begleiter' ? 12 : 0)));
    begleiter.add(frei.shift()[0]); offen--;
  }
  for (const [sid, l, b] of bots) {
    const pl = b.plan, bf = b.befehl, a = pl.auftrag;
    let rolle = begleiter.has(sid) ? 'begleiter' : 'sucher';
    const schwach = l.lp < BOTPLAN.hpRueckkehr || (!hatFernwaffe(l) && !l.w.nahkampf);
    if (rolle === 'sucher' && !bf && (schwach || sys.abstandMenschen(l) > BOTPLAN.umkreis * 1.3 || raum.einst.spielart === 'gefecht')) rolle = 'begleiter';   // 0.99.106 Gregor: im Gefecht keine Sucher, alle bleiben bei der Gruppe
    pl.rolle = rolle;
    if (!bf && waffeHolen(raum, l, b)) continue;
    if (bf?.art === 'auftrag') { if (a) { freigeben(sys, a); pl.auftrag = null; } continue; }   // 24.12. „Zum Auftrag“ (server/botauftrag.mjs)
    if (bf?.art === 'bau') { if (a?.art !== 'bau') { freigeben(sys, a); pl.auftrag = { art: 'bau', befehl: true }; } continue; }
    if (a?.art === 'bau' && !bf) continue;
    if (bf?.art === 'ein') { if (a?.art !== 'ein' || a.k !== bf.k) { freigeben(sys, a); pl.auftrag = { art: 'ein', k: bf.k }; } continue; }
    if (bf?.art === 'wache' || bf?.art === 'safe' || bf?.art === 'dorthin') { pl.auftrag = { art: 'posten', dorthin: bf.art === 'dorthin', ...bf.ort }; continue; }
    if (bf?.art === 'hilf') { if (a?.art !== 'hilf') pl.auftrag = { art: 'hilf', fuer: bf.fuer }; continue; }
    if (bf?.art === 'pzf') { if (a?.art !== 'pzf') pl.auftrag = { art: 'pzf', fuer: bf.fuer }; continue; }
    if (bf?.art === 'holen') { if (a?.art !== 'holen') pl.auftrag = { art: 'holen', was: bf.was, fuer: bf.fuer, radius: 90 }; continue; }
    if (bf?.art === 'suchen') { if (a?.art !== 'suchen' || a.gelegenheit) pl.auftrag = { art: 'suchen', anker: bf.ort, radius: 90, befehl: true }; continue; }
    if (rolle === 'sucher') {
      if (jetzt < (pl.pause ?? 0)) { if (a?.gelegenheit) pl.auftrag = null; continue; }
      if (a?.art !== 'suchen' || a.gelegenheit) { freigeben(sys, a); pl.auftrag = { art: 'suchen', radius: BOTPLAN.umkreis }; sys.sagen(sid, tx(b, 'Ich durchsuche die Häuser in der Nähe.', 'Searching the houses nearby.')); }
      continue;
    }
    if (a && !a.gelegenheit) { freigeben(sys, a); pl.auftrag = null; }   // Begleiter: nur, was am Weg liegt
    if (!pl.auftrag && bf?.art !== 'komm' && bf?.art !== 'deck' && jetzt >= (pl.pause ?? 0) && (raum.einst.spielart !== 'gefecht' || brauchtKiste(l))) pl.auftrag = { art: 'suchen', gelegenheit: true, radius: BOTPLAN.gelegenheit };
  }
}
// 0.99.128 Gregor: spielt der Mensch nur per Bot-Modus, bleibt sein Held stehen (server/bots.mjs), und die anderen Bots gehen ohne ihn zum offenen Auftrag
// (kein Rückzug ins Safehouse). Ohne offenen Auftrag halten sie, wo sie gerade sind.
export const MISSION = { ring: 5, nach: 6 };
function zumAuftrag(raum, bots) {
  const sys = raum.bots, offen = (raum.aufgaben?.offene() ?? []).filter(a => a.ort);
  const mx = bots.reduce((s, [, l]) => s + l.x, 0) / (bots.length || 1), mz = bots.reduce((s, [, l]) => s + l.z, 0) / (bots.length || 1);
  const ziel = offen.find(a => a.id === sys.missionId) ?? offen.sort((a, b) => Math.hypot(a.ort.x - mx, a.ort.z - mz) - Math.hypot(b.ort.x - mx, b.ort.z - mz))[0];
  const neu = ziel && ziel.id !== sys.missionId; sys.missionId = ziel?.id;
  let nr = 0;
  for (const [sid, l, b] of bots) {
    const w = (nr++ / Math.max(1, bots.length)) * Math.PI * 2, a = b.plan.auftrag;
    b.verteidigt = false;
    if (b.befehl || waffeHolen(raum, l, b)) continue;
    if (!ziel) { if (a?.mission !== 'halt') { freigeben(sys, a); b.plan.auftrag = { art: 'posten', mission: 'halt', x: l.x, z: l.z, ebene: l.ebene ?? 0 }; } continue; }
    let x = ziel.ort.x + Math.sin(w) * MISSION.ring, z = ziel.ort.z + Math.cos(w) * MISSION.ring;
    if (raum.welt.kollision.blockiert(x, z, 0.4, 0)) { x = ziel.ort.x; z = ziel.ort.z; }
    if (a?.mission === ziel.id && Math.hypot(a.x - x, a.z - z) <= MISSION.nach) continue;   // wandernde Ziele (Konvoi): erst nachziehen, wenn es sich lohnt
    freigeben(sys, a); b.plan.auftrag = { art: 'posten', mission: ziel.id, x, z, ebene: 0 };
    if (neu) sys.sagen(sid, tx(b, 'Wir gehen zum Auftrag.', 'Heading for the objective.'));
  }
}
// 0.99.77 Gregor: „Die Bots bleiben im Safehouse, wenn ich nicht da bin. Sie sollen es zumindest verteidigen. An den Fenstern rausschießen.“ Ohne Menschen zum
// Folgen (alle abwesend, am Boden oder keiner da) geht jeder freie Bot zum nächsten Safehouse: in der Kirche an ein Fenster (Posten wie die verschanzten Soldaten,
// server/gegner_stellung.mjs), im Kaufland-Lager auf einen Ring am Rand. Im Gefecht bekommt jeder eine Panzerfaust (Gregor: „dann bekommen sie eine PzF“).
export const VERTEIDIGEN = { abstand: 3, ringRand: 2.5, pzfPause: 180 };
const werfer = l => l.w.plaetze.some(p => p && WAFFEN[p.art]?.rakete) || l.inv.plaetze.some(p => WAFFEN[p.id]?.rakete);
export function verteidigungsOrte(raum) {
  const sys = raum.bots, orte = [];
  const k = raum.chat?.safeHaus ?? -1, innen = raum.welt.innen, h = k >= 0 ? innen?.haeuser.find(q => q.k === k) ?? innen?.haeuser[k] : null;
  if (h) {
    if (!sys.kirchePosten) {
      const alle = [0, 1].flatMap(eb => (eb && !h.plan?.og ? [] : stellungsPosten(innen, h, eb, raum.welt.kollision, 'bw', true))), wahl = [];
      for (const p of alle) if (wahl.every(q => q.e !== p.e || Math.hypot(q.x - p.x, q.z - p.z) >= VERTEIDIGEN.abstand)) wahl.push(p);
      wahl.sort((a, b) => a.e - b.e);   // Erdgeschoss zuerst (von dort geht auch die Panzerfaust)
      sys.kirchePosten = wahl.map(p => ({ x: p.x, z: p.z, ebene: p.e, blick: p.blick }));
    }
    if (sys.kirchePosten.length) orte.push({ art: 'kirche', x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2, posten: sys.kirchePosten });
  }
  const m = raum.stuetzpunkt?.safe;
  if (m) {
    const r = SAFE_R - VERTEIDIGEN.ringRand, w0 = Math.atan2(NORDOST.x, NORDOST.z), posten = [];
    for (let i = 0; i < 12; i++) {
      const w = w0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6), x = m.x + Math.sin(w) * r, z = m.z + Math.cos(w) * r;   // vom Feind (Nordosten) aus abwechselnd links und rechts herum
      if (raum.welt.kollision.blockiert(x, z, 0.4, 0) || (raum.stuetzpunkt.frei && !raum.stuetzpunkt.frei(x, z, 0.6))) continue;
      posten.push({ x, z, ebene: 0, blick: w });
    }
    if (posten.length) orte.push({ art: 'lager', x: m.x, z: m.z, posten });
  }
  return orte;
}
function verteidigen(raum, bots) {
  const sys = raum.bots, orte = verteidigungsOrte(raum), belegt = new Map();
  const pzf = raum.einst.spielart === 'gefecht' && !!raum.kriegswaffen?.an;
  for (const [sid, l, b] of [...bots].sort((p, q) => String(p[0]).localeCompare(String(q[0])))) {
    if (b.befehl || waffeHolen(raum, l, b)) continue;
    if (pzf && !werfer(l) && sys.zeit >= (b.pzfAb ?? 0) && l.inv.hinzu('panzerfaust', 1, 1) > 0) { b.pzfAb = sys.zeit + VERTEIDIGEN.pzfPause; l.inv.hinzu('mun_rakete', 2); l.w.aenderung = true; }
    let o = null, od = Infinity; for (const q of orte) { const d = abstand(l, q); if (d < od) { od = d; o = q; } }
    if (!o) { b.plan.auftrag = null; continue; }
    const i = belegt.get(o) ?? 0; belegt.set(o, i + 1);
    const p = o.posten[i % o.posten.length], a = b.plan.auftrag;
    if (!(a?.verteidigen && a.x === p.x && a.z === p.z)) { freigeben(sys, a); b.plan.auftrag = { art: 'posten', verteidigen: true, ...p }; }
    if (!b.verteidigt) { b.verteidigt = true; sys.sagen(sid, o.art === 'kirche' ? tx(b, 'Ich halte das Safehouse – ich gehe ans Fenster.', 'Holding the safehouse – taking a window.') : tx(b, 'Ich sichere das Lager.', 'Securing the camp.'), true); }
  }
}
// Ohne Schusswaffe (nach dem Neustart nur ein Messer): liegt in der Safehouse-Kiste in der Nähe eine, holt er sie sich; sonst sucht er sich draußen eine
export const WAFFE_HOLEN = { weit: 30, pause: 30 };
function waffeHolen(raum, l, b) {
  const sys = raum.bots, a = b.plan.auftrag, c = raum.behaelter.liste.get('safe');
  if (a?.bewaffnen) return true;   // unterwegs (beendet sich selbst, suchenSchritt)
  if (!c || l.unten || hatFernwaffe(l) || (l.ebene ?? 0) !== 0 || abstand(l, c) > WAFFE_HOLEN.weit || sys.zeit < (b.waffePause ?? 0)) return false;
  if (c.inhalt !== null && !c.inhalt.some(p => GEGENSTAENDE[p.id].typ === 'waffe')) return false;
  freigeben(sys, a); b.plan.auftrag = { art: 'suchen', bewaffnen: true, ziel: c.id, seit: sys.zeit, radius: WAFFE_HOLEN.weit };
  return true;
}
// P3: Barrikaden am Safehouse – freie Bots in der Nähe (höchstens BAUEN.zugleich, je an einem anderen Zugang) reparieren, solange ein Mensch dort ist
// (nachts schon bei kleinen Schäden). Dringend zuerst: zerbrochene oder offene Zugänge ohne Bretter, dann beschädigte Barrikaden, dann die Haustür;
// heile, geschlossene Seitentüren und Fenster erst nachts oder wenn Zombies davor stehen.
export const BAUEN = { weit: 40, tag: 70, nacht: 99, zugleich: 2, gefahr: 12 };
export function bauZiele(raum, menschen) {
  const B = raum.barrikaden; if (!B || !B.einst.an) return [];
  const nacht = (raum.zeit?.dunkel() ?? 0) > 0.5, grenze = nacht ? BAUEN.nacht : BAUEN.tag, aus = [];
  const zombieDavor = t => [...raum.zombies.liste.values()].some(z => !z.tot && Math.hypot(z.x - t.x - t.nx * 2, z.z - t.z - t.nz * 2) < BAUEN.gefahr && (z.x - t.x) * t.nx + (z.z - t.z) * t.nz > 0);
  for (const t of B.tueren) {
    const w = B.wert(t); if (w >= grenze) continue;
    const d = Math.min(1e9, ...menschen.map(([, m]) => abstand(m, t))); if (d > BAUEN.weit) continue;
    let rang;
    if (t.kaputt || (t.zugang && t.offen && !(w > 0))) rang = 0;
    else if (w > 0) rang = 1 + w / 100;
    else if (!t.zugang) rang = 2;
    else if (zombieDavor(t)) rang = 1;
    else if (nacht) rang = 3;
    else continue;
    aus.push({ t, rang: rang + d / 200 });
  }
  return aus.sort((a, b) => a.rang - b.rang).map(e => e.t);
}
// Platz zum Nageln: 1 m hinter dem Zugang
export const bauPlatz = t => ({ x: t.x - t.nx * 1.0, z: t.z - t.nz * 1.0, ebene: 0 });
function bretterDa(raum, l) { const c = raum.behaelter.liste.get('safe'); return l.inv.zaehle('bretter') > 0 || (!!c && (c.inhalt === null || c.inhalt.some(p => p.id === 'bretter'))); }
function bauVergeben(raum, bots, menschen) {
  const B = raum.barrikaden; if (!B || !B.einst.an || !B.einst.bots) return;
  const bauend = bots.filter(([, , b]) => b.plan.auftrag?.art === 'bau' || b.befehl?.art === 'bau');
  if (bauend.some(([, , b]) => b.befehl?.art === 'bau') || bauend.length >= Math.min(BAUEN.zugleich, Math.max(1, bots.length - 1))) return;
  const vergeben = new Set(bauend.map(([, , b]) => b.plan.auftrag?.tuer)), t = bauZiele(raum, menschen).find(q => !vergeben.has(q.id)); if (!t) return;
  const kand = bots.filter(([, l, b]) => !b.befehl && b.plan.auftrag?.art !== 'bau' && !l.unten && l.fz == null && raum.bots.zeit >= (b.bauPause ?? 0) && abstand(l, t) <= BAUEN.weit && bretterDa(raum, l))
    .sort((p, q) => abstand(p[1], t) - abstand(q[1], t));
  if (!kand.length) return;
  const b = kand[0][2]; freigeben(raum.bots, b.plan.auftrag); b.plan.auftrag = { art: 'bau', tuer: t.id, seit: raum.bots.zeit };
}
function bauSchritt(raum, sid, l, b, a) {
  const sys = raum.bots, B = raum.barrikaden;
  // Befehl „verbarrikadieren“ ohne festen Zugang: den dringendsten, den kein anderer Bot bearbeitet
  const belegt = new Set(sys.botListe().filter(([s, , c]) => s !== sid && c.plan.auftrag?.art === 'bau').map(([, , c]) => c.plan.auftrag.tuer));
  let t = B?.tueren.find(q => q.id === a.tuer);
  if (B && (!t || (a.befehl && B.wert(t) >= 100))) {
    const alle = a.befehl ? [...bauZiele(raum, sys.menschen()), ...B.tueren.filter(q => B.wert(q) < 100).sort((p, q) => abstand(l, p) - abstand(l, q))] : [];
    t = alle.find(q => !belegt.has(q.id) && !a.zu?.has(q.id)) ?? (a.befehl ? null : t); a.tuer = t?.id ?? null; if (t) a.seit = sys.zeit;
    if (!t && a.befehl) return endeBau(raum, sid, b, a, 8, tx(b, 'Die Barrikaden stehen.', 'The barricades are up.'));
  }
  const ende = (pause, text) => endeBau(raum, sid, b, a, pause, text);
  if (!t || !B.einst.an) return ende(60);
  if (B.wert(t) >= 100) return ende(2);
  a.seit ??= sys.zeit; if (sys.zeit - a.seit > 60) return ende(30);
  if (l.aktion) { b.tun = null; return true; }
  if (!l.inv.zaehle('bretter')) {
    const c = raum.behaelter.liste.get('safe');
    if (!c || !bretterDa(raum, l)) return ende(60, tx(b, 'Wir haben keine Bretter mehr.', "We're out of planks."));
    if (abstand(l, c) > BEHAELTER_ARTEN[c.art].reichweite - 0.1 || (l.ebene ?? 0) !== 0) {
      if (b.erg?.key === 'bauk' && b.erg.r === 'fest') return ende(30);
      b.tun = { key: 'bauk', ziel: { x: c.x, z: c.z, ebene: 0 }, halt: 1.8, rennen: true }; return true;
    }
    b.tun = null;
    if (c.inhalt === null) return raum.behaelter.oeffnen(sid, c.id) ? true : ende(20);
    const i = c.inhalt.findIndex(p => p.id === 'bretter'); if (i >= 0) raum.behaelter.nehmen(sid, c.id, i, 'bretter', 3);
    return l.inv.zaehle('bretter') ? true : ende(30);
  }
  const p = bauPlatz(t), key = 'bau' + t.id;
  if (abstand(l, p) > 0.6 || (l.ebene ?? 0) !== 0) {
    if (b.erg?.key === key && b.erg.r === 'fest') { b.erg = null; if (!a.befehl) return ende(30); (a.zu ??= new Set()).add(t.id); a.tuer = null; return true; }
    b.tun = { key, ziel: p, halt: 0.4, rennen: abstand(l, p) > 5 }; return true;
  }
  b.tun = null;
  return B.bauen(sid) ? true : ende(5);
}
function endeBau(raum, sid, b, a, pause, text) {
  const sys = raum.bots;
  if (text && (a.befehl || !b.afk)) sys.sagen(sid, text, !!a.befehl);
  if (b.befehl?.art === 'bau') b.befehl = null;
  b.bauPause = sys.zeit + pause; auftragEnde(raum, b, 2); b.tun = null; return false;
}
function freigeben(sys, a) { if (a?.ziel) { sys.vergeben.delete(a.ziel); a.ziel = null; } }
export function auftragEnde(raum, b, pause = 0) { freigeben(raum.bots, b.plan.auftrag); b.plan.auftrag = null; b.plan.pause = raum.bots.zeit + pause; }

// ---------- Behälter ----------
const lohnt = (raum, l, c, wunsch) => c.inhalt.some(p => willNehmen(raum, l, p.id, c.art, wunsch, p.n) > 0);
function brauchtKiste(l) {
  if (!hatFernwaffe(l) || (!l.inv.zaehle('verband') && !l.inv.zaehle('medikit'))) return true;
  return l.w.plaetze.some(p => p && (l.w.munition[WAFFEN[p.art].munition] ?? 0) < WAFFEN[p.art].magazin);
}
export const HAUS_BOTS = 2;   // 13.12. höchstens so viele Bots durchsuchen gleichzeitig ein Haus
function waehle(raum, sid, l, a, wunsch) {
  const sys = raum.bots, jetzt = sys.zeit, innen = raum.welt.innen;
  const anker = a.anker ?? sys.naechsterMensch(l)?.l ?? l, haus = innen ? innen.hausAn(l.x, l.z) : -1;
  let best = null, bw = 1e9;
  // 13.12. Gregor: nicht so viele Bots in einem Haus – Behälter in Häusern, in denen schon HAUS_BOTS andere Bots sind oder suchen, bleiben liegen
  const voll = new Map();
  if (innen) for (const [s2, l2, b2] of sys.botListe()) {
    if (s2 === sid) continue; const i2 = innen.hausAn(l2.x, l2.z), z2 = b2.plan?.auftrag?.art === 'suchen' && b2.plan.auftrag.ziel ? raum.behaelter.liste.get(b2.plan.auftrag.ziel) : null;
    for (const nr of new Set([i2 >= 0 ? innen.haeuser[i2].nr : null, z2?.haus ?? null])) if (nr != null) voll.set(nr, (voll.get(nr) ?? 0) + 1);
  }
  for (const c of raum.behaelter.liste.values()) {
    const d = abstand(l, c); if (d > a.radius + 20 || (a.gelegenheit && d > 12)) continue;
    if (c.haus != null && (voll.get(c.haus) ?? 0) >= HAUS_BOTS) continue;
    if (c.art === 'geheimvorrat' || innen?.verschlossen(c.x, c.z, c.ebene ?? 0)) continue;   // P7: Geheimvorräte lassen Bots den Menschen; abgeschlossene Zimmer sind zu
    if (raum.fahr?.zivilKofferraum(c.id)) continue;
    if (c.quiz || (sys.vergeben.has(c.id) && sys.vergeben.get(c.id) !== sid) || (sys.gesperrt.get(c.id) ?? 0) > jetzt) continue;
    if (c.art === 'safekiste' ? d > 15 || (c.inhalt === null && !brauchtKiste(l)) : abstand(anker, c) > a.radius) continue;
    if (c.inhalt !== null && !lohnt(raum, l, c, wunsch)) continue;
    const w = d + ((c.ebene ?? 0) !== (l.ebene ?? 0) ? 6 : 0) + (haus >= 0 && c.haus === innen.haeuser[haus].nr ? -6 : 0) + (c.inhalt !== null ? -3 : 0);
    if (w < bw) { bw = w; best = c; }
  }
  return best;
}
function nimmAus(raum, sid, l, c, wunsch) {
  for (const waffen of [true, false]) for (let i = c.inhalt.length - 1; i >= 0; i--) {   // erst Waffen, dann der Rest (die passende Munition will nur, wer die Waffe hat)
    const p = c.inhalt[i]; if (!p || (GEGENSTAENDE[p.id]?.typ === 'waffe') !== waffen) continue;
    const n = willNehmen(raum, l, p.id, c.art, wunsch, p.n);
    if (n > 0) raum.behaelter.nehmen(sid, c.id, i, p.id, Math.min(n, p.n));
  }
}

// Auftrag „suchen“: nächsten Behälter wählen, hingehen (Türen, Treppe), durchsuchen, Brauchbares nehmen. false = nichts (mehr) zu tun
function suchenSchritt(raum, sid, l, b, a, wunsch = null) {
  const sys = raum.bots, jetzt = sys.zeit, bs = raum.behaelter, m = sys.naechsterMensch(l);
  if (a.gelegenheit && (!m || m.d > 22 || (m.l.anim === 'rennen' && m.d > 9))) { auftragEnde(raum, b, 3); return false; }
  if (l.aktion) { b.tun = null; return true; }   // durchsucht gerade
  const bewaffnet = () => { b.waffePause = jetzt + WAFFE_HOLEN.pause; auftragEnde(raum, b, 1); b.tun = null; return true; };
  if (a.offen) {
    const c = bs.liste.get(a.offen); a.offen = null;
    if (c?.inhalt) nimmAus(raum, sid, l, c, wunsch);
    freigeben(sys, a);
    if (a.bewaffnen) return bewaffnet();
  }
  if (!a.ziel) {
    if (l.inv.plaetze.length >= l.inv.max && !wunsch) { auftragEnde(raum, b, 30); return false; }
    const c = waehle(raum, sid, l, a, wunsch);
    if (!c) { if (!a.gelegenheit) sys.sagen(sid, tx(b, 'Hier gibt es nichts mehr zu durchsuchen.', 'Nothing left to search here.')); auftragEnde(raum, b, a.gelegenheit ? 4 : 25); if (a.befehl) b.befehl = null; return false; }
    a.ziel = c.id; a.seit = jetzt; sys.vergeben.set(c.id, sid);
  }
  const c = bs.liste.get(a.ziel), art = c && BEHAELTER_ARTEN[c.art];
  const sperren = () => { if (a.bewaffnen) return bewaffnet(); sys.gesperrt.set(a.ziel, jetzt + BOTPLAN.sperrzeit); freigeben(sys, a); b.tun = null; return true; };
  if (!c || jetzt - a.seit > BOTPLAN.zielZeit) return sperren();
  if (c.inhalt !== null && !lohnt(raum, l, c, wunsch)) { if (a.bewaffnen) return bewaffnet(); freigeben(sys, a); b.tun = null; return true; }   // inzwischen von jemand anderem geleert
  const d = abstand(l, c), eb = l.ebene ?? 0;
  const nah = d <= art.reichweite - 0.05 && (c.ebene ?? 0) === eb && (!art.innen || raum.welt.kollision.sichtfrei(l.x, l.z, c.x, c.z, eb));
  if (nah) {
    b.tun = null;
    if (c.inhalt !== null) { nimmAus(raum, sid, l, c, wunsch); freigeben(sys, a); return a.bewaffnen ? bewaffnet() : true; }
    if (bs.oeffnen(sid, c.id)) a.offen = c.id; else return sperren();
    return true;
  }
  if (b.erg?.key === c.id && b.erg.r !== 'unterwegs') return sperren();   // angekommen, aber nicht in Reichweite/Sicht – oder festgehangen
  b.tun = { key: c.id, ziel: { x: c.x, z: c.z, ebene: c.ebene ?? 0 }, halt: art.innen ? 0.3 : art.reichweite - 0.4, rennen: !a.gelegenheit || d > 8 };
  return true;
}

// Auftrag „holen“ (Befehl „Resi, hol Verband“): hat der Bot so etwas, bringt er es dem Menschen und legt es ihm vor die Füße; sonst sucht er danach
const WAS = { verband: ['verband', 'medikit'], munition: ['mun_pistole', 'mun_gewehr', 'mun_schrot'] };
const WAS_NAME = { verband: 'Verbandszeug', munition: 'Munition' }, WAS_NAME_EN = { verband: 'bandages', munition: 'ammo' };
function holenSchritt(raum, sid, l, b, a) {
  const sys = raum.bots, an = raum.lauf.get(a.fuer);
  if (!an) { b.befehl = null; auftragEnde(raum, b); return false; }
  let ids = WAS[a.was];
  if (a.was === 'munition') { const arten = an.w.plaetze.filter(Boolean).map(p => 'mun_' + WAFFEN[p.art].munition); ids = arten.length ? arten : ids; }
  let i = -1; for (const id of ids) { i = l.inv.plaetze.findIndex(p => p.id === id); if (i >= 0) break; }   // 0.99.79 in der Reihenfolge von WAS: erst Verbände, das große Medikit nur, wenn keiner da ist
  if (i < 0) { if (suchenSchritt(raum, sid, l, b, a, id => ids.includes(id))) return true; b.befehl = null; return false; }
  if (l.aktion) { b.tun = null; return true; }
  freigeben(sys, a);
  if (abstand(l, an) > 2.4 || (l.ebene ?? 0) !== (an.ebene ?? 0)) { b.tun = { key: 'holen', ziel: { x: an.x, z: an.z, ebene: an.ebene ?? 0 }, halt: 2, rennen: true }; return true; }
  const p = l.inv.plaetze[i], n = GEGENSTAENDE[p.id].typ === 'munition' ? Math.max(Math.min(p.n, 12), Math.floor(p.n / 2)) : Math.min(p.n, 2);
  const item = l.inv.nimm(i, n), w = Math.atan2(an.x - l.x, an.z - l.z);
  raum.boden.legeHin(item, l.x + Math.sin(w) * 0.9, l.z + Math.cos(w) * 0.9, l.ebene ?? 0);
  sys.sagen(sid, tx(b, `Hier, ${raum.state.spieler.get(a.fuer)?.name ?? ''}: ${item.n}× ${GEGENSTAENDE[item.id].name}.`, `Here, ${raum.state.spieler.get(a.fuer)?.name ?? ''}: ${item.n}× ${GEGENSTAENDE[item.id].name}.`), true);
  b.befehl = null; auftragEnde(raum, b, 5); b.tun = null;
  return true;
}

// ---------- Einstieg aus botSchritt: true = der Auftrag bestimmt diesen Schritt (b.tun gesetzt), false = folgen ----------
export function planSchritt(raum, sid, l, b) {
  const sys = raum.bots;
  if (sys.zeit >= (sys.planBis ?? 0)) planen(raum);
  const a = b.plan.auftrag; if (!a) return false;
  switch (a.art) {
    case 'posten': {
      if (a.dorthin && b.erg?.key === 'posten' && b.erg.r === 'fest') {   // doch kein Weg: dort stehen bleiben
        b.erg = null; b.tun = null; const ort = { x: l.x, z: l.z, ebene: l.ebene ?? 0 };
        b.befehl = { art: 'wache', ort }; b.plan.auftrag = { art: 'posten', ...ort }; sys.sagen(sid, tx(b, 'Da komme ich nicht hin.', "I can't get there."), true); return true;
      }
      if (a.verteidigen && b.erg?.key === 'posten' && b.erg.r === 'fest') {   // 0.99.77 Fenster nicht erreichbar: aus der Liste nehmen, beim nächsten Planen gibt es ein anderes
        b.erg = null; b.tun = null; const L = sys.kirchePosten; if (L) { const i = L.findIndex(p => p.x === a.x && p.z === a.z); if (i >= 0 && L.length > 1) L.splice(i, 1); }
        b.plan.auftrag = null; return false;
      }
      const weit = abstand(l, a) > 1.2 || (l.ebene ?? 0) !== (a.ebene ?? 0);
      b.tun = weit ? { key: 'posten', ziel: a, halt: 0.8, rennen: abstand(l, a) > 6 } : null;
      if (!weit && a.blick != null && !b.feuer) b.ein.b = a.blick;   // 13.12. am Fenster hinaus zum Feind schauen (Abschnitt, Safehouse)
      return true;
    }
    case 'ein': return einsteigenSchritt(raum, sid, l, b, a);
    case 'suchen': return suchenSchritt(raum, sid, l, b, a);
    case 'holen': return holenSchritt(raum, sid, l, b, a);
    case 'bau': return bauSchritt(raum, sid, l, b, a);
    case 'hilf': return hilfSchritt(raum, sid, l, b, a);
    case 'pzf': return pzfSchritt(raum, sid, l, b, a, auftragEnde, tx);
    default: return false;
  }
}

// ---------- Chat-Befehle ----------
// „Resi, komm“, „alle bleibt hier“, „folgt mir“, „Sepp durchsuch die Häuser“, „bots zum Safehouse“, „Vroni hol Verband“, „everyone follow me“, „stay here“ …
// Anrede: Name eines Bots oder alle/bots/all/everyone in den ersten zwei Wörtern; ohne Anrede gilt ein kurzer Befehl (höchstens 4 Wörter) für alle Bots.
const VERB = [
  ['komm', /^(komm|kommt|folg|folge|folgt|folgen|mitkommen|come|follow)$/],
  ['wache', /^(bleib|bleibt|bleiben|warte|wartet|warten|wache|halt|haltet|stay|wait|guard|hold)$/],
  ['suchen', /^(durchsuch|durchsuche|durchsucht|durchsuchen|such|suche|sucht|suchen|plündert?|plündern|search|loot|scavenge)$/],
  ['safe', /^(safehouse|safe|kirche|basis|zurück|zurueck|heim|rückzug|base|home|retreat)$/],
  ['holen', /^(hol|holt|hole|holen|bring|bringt|bringe|get|fetch)$/],
  ['bau', /^(verbarrikadier(e|t|en)?|barrikadier(e|t|en)?|vernagelt?|vernageln|reparier(e|t|en)?|barricade|repair)$/],
  ['frei', /^(frei|selbst|selbständig|selbstaendig|free|yourself)$/],
];
const WAS_WORT = { verband: 'verband', verbände: 'verband', verbandszeug: 'verband', medizin: 'verband', medikit: 'verband', bandage: 'verband', bandages: 'verband', medicine: 'verband', medkit: 'verband',
  munition: 'munition', muni: 'munition', patronen: 'munition', ammo: 'munition', ammunition: 'munition', bullets: 'munition' };
const ANTWORT = { deck: 'Ich decke dich.', komm: 'Komme!', wache: 'Ich bleibe hier und halte Wache.', suchen: 'Ich durchsuche die Gegend.', safe: 'Ich gehe zum Safehouse und halte dort die Stellung.', bau: 'Ich kümmere mich um die Barrikade.', frei: 'Alles klar, ich entscheide selbst.' };
const ANTWORT_EN = { deck: 'Covering you.', komm: 'Coming!', wache: "I'll stay here and keep watch.", suchen: "I'll search the area.", safe: "Heading to the safehouse to hold it.", bau: "I'll take care of the barricade.", frei: "Got it, I'll decide for myself." };
// Englisch erkannt an Wörtern, die es im Deutschen nicht gibt (Name des Bots und Anrede sind schon heraus)
const ENG = new Set(['advance', 'flank', 'infiltrate', 'position', 'barricade', 'repair', 'come', 'follow', 'stay', 'wait', 'guard', 'hold', 'search', 'loot', 'scavenge', 'base', 'home', 'retreat', 'get', 'fetch', 'free', 'yourself', 'here', 'me', 'out', 'board', 'hop', 'back', 'bandage', 'bandages', 'medicine', 'medkit', 'ammo', 'ammunition', 'bullets', 'houses', 'please', 'the', 'up',
  'anti-tank', 'antitank', 'cover', 'fire', 'there', 'help', 'shoot', 'shooting', 'firing', 'protect', 'watch', 'my', 'cease', 'ceasefire', 'weapons', 'open', "don't", 'dont', 'go', 'move', 'into', 'car', 'vehicle']);

export function befehl(raum, sid, text, ziel = null) {   // ziel: Punkt unter dem Fadenkreuz des Sprechers (nur für „Dorthin“)
  const sys = raum.bots, bots = sys.botListe(), von = raum.lauf.get(sid);
  if (!bots.length || !von || von.bot) return null;
  const t = String(text ?? '').toLowerCase().replace(/’/g, "'").replace(/[.,!?:;]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!t.length) return null;
  const name = s => raum.state.spieler.get(s)?.name.replace(/\s*🤖\s*/, '').toLowerCase();
  const alle = w => w === 'alle' || w === 'bots' || w === 'all' || w === 'everyone';
  const i = t.slice(0, 2).findIndex(w => alle(w) || bots.some(([s]) => name(s) === w));
  let ziele = bots, rest = t;
  if (i >= 0) { if (!alle(t[i])) ziele = bots.filter(([s]) => name(s) === t[i]); rest = t.filter((_, j) => j !== i); }
  else if (t.length > 4) return null;
  let art = null, k = -1;
  const satz = ` ${rest.join(' ')} `;
  art = satzBefehl(satz);   // mehrteilige Befehle zuerst: „Halt das Feuer“ ist nicht „halt“, „Feuer frei“ nicht „frei“
  // Fahrzeug: „einsteigen“, „steig ein“, „rein“, „ins Auto“, „get in“ / „aussteigen“, „raus“, „aus dem Auto“, „get out“
  if (art) ; else if (/ (aussteigen|steigt? aus|raus|aus dem (auto|fahrzeug|wagen|panzer)|get out|hop out) /.test(satz)) art = 'aus';
  else if (/ (einsteigen|steigt? ein|rein|(ins|in das|in den) (auto|fahrzeug|wagen|panzer)|get in|hop in|(in|into) (the )?(car|vehicle|tank)|board) /.test(satz)) art = 'ein';
  for (let j = 0; j < rest.length && !art; j++) { const v = VERB.find(([, re]) => re.test(rest[j])); if (v) { art = v[0]; k = j; } }
  if (!art) return null;
  const en = rest.some(w => ENG.has(w)) || / (get out|hop out|get in|hop in|board) /.test(satz);
  if (art === 'ruhig' || art === 'feuerfrei') return feuerBefehl(raum, ziele, art, en);
  if (['vor', 'flanke', 'einsickern', 'halten'].includes(art)) return taktikBefehl(raum, sid, ziele, art, satz, en, ziel);   // 0.89.0
  if (art === 'auftrag') return auftragBefehl(raum, sid, ziele, en, frisch);
  if (art === 'dorthin') return dorthinBefehl(raum, sid, ziele, ziel, en);
  if (art === 'hilf') return hilfBefehl(raum, sid, ziele, en);
  if (art === 'pzf') return pzfBefehl(raum, sid, ziele, en, frisch, tx);
  if (art === 'komm' && rest.slice(k + 1).some(w => /^(zurück|zurueck|back)$/.test(w)) && rest.some(w => /^(safehouse|safe|kirche|basis|base)$/.test(w))) art = 'safe';
  const was = art === 'holen' ? rest.slice(k + 1).map(w => WAS_WORT[w]).find(Boolean) : null;
  if (art === 'holen' && !was) return null;
  const fz = art === 'ein' ? fahrzeugFuer(raum, sid) : null; let plaetze = fz ? freiePlaetze(fz) - bots.filter(([, q, c]) => q.fz == null && c.befehl?.art === 'ein' && c.befehl.k === fz.k && !ziele.some(([, , z]) => z === c)).length : 0;
  if (fz) ziele = [...ziele].sort((p, q) => Math.hypot(p[1].x - fz.x, p[1].z - fz.z) - Math.hypot(q[1].x - fz.x, q[1].z - fz.z));   // die nächsten bekommen die Plätze
  for (const [bid, l, b] of ziele) {
    b.en = en;
    if (art === 'ein') {
      if (fz && l.fz === fz.k) { sys.sagen(bid, tx(b, 'Bin schon drin.', "I'm already in."), true); continue; }
      const nein = !fz ? tx(b, 'Ich sehe kein Fahrzeug, in dem jemand sitzt.', "I don't see a vehicle with anyone in it.") : Math.hypot(l.x - fz.x, l.z - fz.z) > EINSTEIG_WEITE ? tx(b, 'Zu weit weg.', 'Too far away.') : plaetze <= 0 ? tx(b, 'Kein Platz mehr.', 'No room left.') : null;
      if (nein) { sys.sagen(bid, nein, true); continue; }
      if (l.fz != null) raum.fahr.aussteigen(bid);
      auftragEnde(raum, b); befehlWeg(b); b.befehl = { art: 'ein', k: fz.k }; plaetze--; sys.sagen(bid, tx(b, 'Steige ein!', 'Getting in!'), true); continue;
    }
    if (art === 'aus') {
      b.taktik = null; b.marsch = null; b.gf = null;
      if (l.fz != null) { raum.fahr.aussteigen(bid); sys.sagen(bid, tx(b, 'Steige aus!', 'Getting out!'), true); }
      if (b.befehl?.art === 'ein') { auftragEnde(raum, b); b.befehl = null; }
      continue;
    }
    if (l.fz != null) { if (art === 'komm' || art === 'deck') { sys.sagen(bid, tx(b, 'Ich bleibe im Fahrzeug.', "I'm staying in the vehicle."), true); continue; } raum.fahr.aussteigen(bid); }   // folgen im Fahrzeug = drinbleiben
    auftragEnde(raum, b); befehlWeg(b); b.erg = null;
    if (art === 'frei') b.ruhig = false;
    if (art === 'komm') { b.befehl = { art, fuer: sid }; b.kommBis = sys.zeit + KOMMEN.vorrang; b.kommDa = false; b.kommWeg = false; b.kommFest = 0; b.kommDirekt = false; }   // 0.99.77 Gregor: „sie antworten ‚ich komme' und dann kommt keiner“
    else if (art === 'bau') b.befehl = { art };
    else if (art === 'deck') b.befehl = { art, fuer: sid };
    else if (art === 'wache') b.befehl = { art, ort: { x: l.x, z: l.z, ebene: l.ebene ?? 0 } };
    else if (art === 'suchen') b.befehl = { art, ort: { x: l.x, z: l.z } };
    else if (art === 'safe') { const p = raum.welt.start[(l.platz ?? 0) % raum.welt.start.length]; b.befehl = { art, ort: { x: p.x, z: p.z, ebene: 0 } }; }
    else if (art === 'holen') b.befehl = { art, was, fuer: sid };
    else b.befehl = null;
    sys.sagen(bid, art === 'holen' ? tx(b, `Ich besorge ${WAS_NAME[was]}.`, `I'll get some ${WAS_NAME_EN[was]}.`) : (en ? ANTWORT_EN : ANTWORT)[art], true);
  }
  sys.planBis = 0;
  return art;
}
