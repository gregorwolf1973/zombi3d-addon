// Befehle an die Bots, zweiter Teil (Erkennen und Zuweisen der übrigen stehen in server/botplan.mjs): Sätze aus mehreren Wörtern (deutsch und englisch), „Deck mich“
// (dicht bleiben und sichern), „Nicht schießen“/„Feuer frei“ (b.ruhig: nur Notwehr im Nahkampf), „Dorthin“ (Punkt unter dem Fadenkreuz, hier geprüft: Reichweite,
// freier Platz, erreichbar), „Hilf mir“ (aufheben mit dem großen Medikit bzw. Verband bringen, beides nur aus dem eigenen Vorrat) und der Stand je Bot für die
// Befehlsleiste (client/befehlsleiste.mjs; Nachricht 'botstand').
import { WIEDERBELEBEN_MIT, SPIELER_LP } from '../gemeinsam/regeln.mjs';
import { belebenMit } from './leben.mjs';
import { nahkampfWerte } from './botkampf.mjs';
import { auftragEnde, tx } from './botplan.mjs';

// 0.99.113 Marschbefehle (server/botmarsch.mjs): Reichweite des Ziels, Blickrichtung ohne Ziel, Abstand nebeneinander, Umweg beim Flankieren …
export const MARSCH = { weit: 120, blick: 40, neben: 4, seite: 28, mind: 25, nachziehen: 20, da: 2.5, vorFeind: 15, beiFeind: 15, nah: 12, leiseNah: 15, takt: 5, beschuss: 1.5 };
export const DORTHIN = { weit: 80, nah: 1.5, neben: 1.2 };   // m: so weit vom Sprecher darf der Punkt liegen; so nah muss der Weg heranführen; Abstand der weiteren Bots
export const DECK = { r: 1.7, rDrin: 1.3, nach: 4.5, wahl: 7 };   // m: Platz neben dem Gedeckten (draußen/drinnen); weiter weg läuft der Bot auch beim Schießen nach; Zombies so nah beim Gedeckten zuerst
export const HILFE = { weit: 100, verbinden: 25 };   // m: weiter weg lohnt „Hilf mir“ nicht; unter so viel LP gibt ein Bot auch sein großes Medikit zum Verbinden her
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------- Erkennen: satz = ' wort wort ' (klein, ohne Satzzeichen, ohne Anrede) ----------
const SAETZE = [
  ['auftrag', [/ (zum|zu dem) (auftrag|einsatzziel|ziel) /, / (to|for) (the )?(mission|objective) /]],   // 24.12. server/botauftrag.mjs
  ['ruhig', [/ (nicht|nichts) (mehr )?(schießen|schiessen|schießt|schiesst|schieß|schiess|feuern|feuert) /, / (schießt|schiesst|schieß|schiess|feuert) (bitte )?nicht /, / feuer (einstellen|halt) /, / (stell|stellt) das feuer ein /,
    / (halt|haltet) das feuer /, / feuerpause /, / hold (your |the )?fire /, / (don't|dont|do not) (shoot|fire) /, / stop (shooting|firing) /, / cease ?fire /]],
  ['feuerfrei', [/ feuer ?frei /, / (schießen|schiessen|feuern) (wieder )?erlaubt /, / (ihr dürft|du darfst) (wieder )?(schießen|schiessen|feuern) /, / fire at will /, / weapons free /, / open fire /, / free fire /]],
  ['deck', [/ (deck|decke|deckt|decken) (mich|uns) /, / (mich|uns) decken /, / (gib|gebt) (mir|uns) (deckung|feuerschutz) /, / (beschütz|beschütze|beschützt|beschuetz|beschuetze|beschuetzt) (mich|uns) /,
    / cover (me|us) /, / watch my back /, / protect (me|us) /]],
  ['hilf', [/ (hilf|helft|helf) (mir|uns) /, / (mir|uns) helfen /, / help (me|us) /]],
  // 0.89.0 Gefechtsbefehle (server/botgefecht.mjs)
  ['vor', [/ (vorrücken|vorruecken|rückt vor|rueckt vor|rück vor|rueck vor|vorgehen|geht vor|sprungweise|greift an|angriff|advance|move up|bound|attack) /]],
  ['flanke', [/ (flankieren|flankiert|flankier|flanke|umgehen|umgeht|umgeh|flank) /]],
  ['einsickern', [/ (einsickern|sickert ein|sicker ein|schleichen|schleicht|schleich|infiltrate|infiltrieren|sneak) /]],
  ['halten', [/ (stellung halten|haltet die stellung|halt die stellung|in deckung|geht in deckung|geh in deckung|hold position|take cover|hold the line) /]],
  ['pzf', [/ (panzerabwehr|panzerfaust|panzerfäuste|panzerfaeuste|pzf|rpg|panzerfaustmunition) /, / (panzerabwehr|panzerfaust|pzf)[- ]?(munition|muni|geschosse|geschoss|rakete|raketen|waffe) /, / anti-?tank /, / (at|rpg|rocket) (ammo|rounds|rockets) /]],
  ['dorthin', [/ (dorthin|dort hin) /, /^ (dahin|da hin) $/, / (geh|geht|gehe|lauf|lauft|laufe) (mal )?(dahin|da hin) /, / (go|move|run) (over )?there /]],
];
export const satzBefehl = satz => SAETZE.find(([, res]) => res.some(re => re.test(satz)))?.[0] ?? null;

// ---------- gemeinsam: alten Auftrag ablegen ----------
export function frisch(raum, sid, l, b) { if (l.fz != null) raum.fahr.aussteigen(sid); auftragEnde(raum, b); befehlWeg(b); b.erg = null; b.tun = null; b.pfad = null; b.wp = null; raum.bots.planBis = 0; }
// 0.99.113 immer nur ein Befehl: der neue ersetzt den alten vollständig (auch Angriffsart und Marschziel)
// 0.99.152 Paket F „Abschnitt halten“ (server/auftraege.mjs): Bot in eine Stellung schicken wie mit „Dorthin“ (meldet „In Stellung!“, wenn er dort ist)
export function inStellung(raum, bid, l, b, ort, text = null) {
  if (l.unten || l.fz != null) return false;
  frisch(raum, bid, l, b); b.befehl = { art: 'dorthin', ort }; b.plan.auftrag = { art: 'posten', dorthin: true, ...ort };
  if (text) raum.bots.sagen(bid, tx(b, ...text), true);
  return true;
}
export function befehlWeg(b) { b.befehl = null; b.taktik = null; b.marsch = null; b.gf = null; b.flankeS = null; }
function deckSetzen(raum, sid, l, b, fuer) { frisch(raum, sid, l, b); b.befehl = { art: 'deck', fuer }; }

// ---------- Nicht schießen / Feuer frei: gilt neben dem übrigen Auftrag, bis es aufgehoben wird ----------
export function feuerBefehl(raum, ziele, art, en) {
  for (const [bid, , b] of ziele) {
    b.en = en; b.ruhig = art === 'ruhig'; b.feuer = null; b.wechselBis = 0;
    raum.bots.sagen(bid, b.ruhig ? tx(b, 'Verstanden, ich schieße nicht.', 'Copy, holding fire.') : tx(b, 'Feuer frei!', 'Weapons free!'), true);
  }
  return art;
}
// Notwehr bei „Nicht schießen“: der nächste Zombie in Nahkampfreichweite, der angreift oder schon auf Tuchfühlung ist
export function notwehr(l, zs) {
  const r = nahkampfWerte(l).reichweite, eb = l.ebene ?? 0;
  return zs.find(e => e.sicht && !e.lauert && (e.z.ebene ?? 0) === eb && e.d <= r && (e.jagt || e.d < 1.2)) ?? null;
}

// ---------- Deck mich ----------
// wen deckt der Bot? { sid, l, d } oder null (der Mensch ist weg: Befehl erledigt)
export function deckPerson(raum, l, b) {
  if (b.befehl?.art !== 'deck') return null;
  const m = raum.lauf.get(b.befehl.fuer); if (!m) { b.befehl = null; return null; }
  return { sid: b.befehl.fuer, l: m, d: abstand(l, m) };
}
const PLAETZE = [-0.8, 0.8, -1.7, 1.7, 0, -2.5, 2.5, Math.PI];   // Winkel hinter dem Gedeckten (0 = genau hinter ihm)
// dicht dabeibleiben (fester Platz schräg hinter ihm), im Stehen nach außen sichern (bzw. zum nächsten Jäger)
export function deckSchritt(raum, sid, l, b, m, jaeger) {
  const k = raum.welt.kollision, an = m.l, ae = an.ebene ?? 0, drin = (raum.welt.innen?.hausAn(an.x, an.z) ?? -1) >= 0;
  const nr = Math.max(0, raum.bots.botListe().filter(([, , c]) => c.befehl?.art === 'deck' && c.befehl.fuer === m.sid).findIndex(([s]) => s === sid));
  const w = (an.blick ?? 0) + Math.PI + PLAETZE[nr % PLAETZE.length], r = drin ? DECK.rDrin : DECK.r;
  let ziel = { x: an.x + Math.sin(w) * r, z: an.z + Math.cos(w) * r, ebene: ae }, halt = 0.5;
  if (k.blockiert(ziel.x, ziel.z, 0.4, ae) || !k.sichtfrei(an.x, an.z, ziel.x, ziel.z, ae)) { ziel = { x: an.x, z: an.z, ebene: ae }; halt = 1.4; }
  const d = abstand(l, ziel);
  if ((l.ebene ?? 0) !== ae || d > (b.deckt ? halt + 0.6 : halt)) { b.deckt = false; b.tun = { key: 'deck', ziel, halt, rennen: abstand(l, an) > 3.5 || an.anim === 'rennen' }; return; }
  b.deckt = true; b.tun = null;
  const z = jaeger[0]?.z;
  if (!b.feuer && !b.schlag && abstand(l, an) > 0.3) b.ein.b = z ? Math.atan2(z.x - l.x, z.z - l.z) : Math.atan2(l.x - an.x, l.z - an.z);
}

// ---------- Dorthin ----------
// Kommt man vom Sprecher aus hin? (draußen: Wegfeld; im Haus: Hausraster ab dem Sprecher bzw. ab der Haustür; Obergeschoss nur, wenn der Sprecher dort ist)
function erreichbar(raum, von, p) {
  const welt = raum.welt, innen = welt.innen, weg = raum.bots.weg, eb = p.ebene, ve = von.ebene ?? 0;
  const hz = innen ? innen.hausAn(p.x, p.z) : -1, hv = innen ? innen.hausAn(von.x, von.z) : -1;
  // 0.99.118 Das Hausraster entsteht sonst in 6-ms-Scheiben: ein Befehl in ein noch nicht gerastertes Haus galt als unerreichbar – hier sofort fertig bauen
  if (hz >= 0) weg.hausGitter(welt, hz, eb, true);
  if (hz >= 0 && hz === hv && eb === ve) return !!weg.hausPfad(welt, hz, eb, von.x, von.z, p.x, p.z);
  if (eb !== 0) return false;
  const tuer = hv >= 0 ? innen.haeuser[hv].haustuer : null, start = tuer ? { x: tuer.x + tuer.nx * 1.4, z: tuer.z + tuer.nz * 1.4 } : von;
  const draussen = q => { const w = weg.pfad(start.x, start.z, q.x, q.z, 1.0); return !!w && w.rest <= DORTHIN.nah; };
  if (hz < 0) return draussen(p);
  const d = innen.haeuser[hz].haustuer; if (!d) return false;
  return !!weg.hausPfad(welt, hz, 0, d.x - d.nx * 0.8, d.z - d.nz * 0.8, p.x, p.z) && (hz === hv || draussen({ x: d.x + d.nx * 1.4, z: d.z + d.nz * 1.4 }));
}
function platzOk(raum, x, z, eb) {
  const innen = raum.welt.innen;
  return !raum.welt.kollision.blockiert(x, z, 0.35, eb) && !(eb && !(innen?.hausAn(x, z) >= 0)) && !innen?.verschlossen(x, z, eb);
}
// ziel = [x, z, ebene] vom Client (nichts davon wird ungeprüft übernommen): { ort } oder { fehler: 'kein' | 'weit' | 'weg' }
export function zielPruefen(raum, von, ziel, weit = DORTHIN.weit) {
  if (!Array.isArray(ziel)) return { fehler: 'kein' };
  const [x, z] = ziel, eb = ziel[2] ?? 0;
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z) || (eb !== 0 && eb !== 1)) return { fehler: 'kein' };
  if (Math.hypot(x - von.x, z - von.z) > weit) return { fehler: 'weit' };
  let vergeblich = 0; for (const r of [0, 0.5, 1]) for (let i = 0; i < (r ? 8 : 1) && vergeblich < 4; i++) {   // steht dort etwas: dicht daneben
    const p = { x: x + Math.sin(i * Math.PI / 4) * r, z: z + Math.cos(i * Math.PI / 4) * r, ebene: eb };
    if (platzOk(raum, p.x, p.z, eb)) { if (erreichbar(raum, von, p)) return { ort: p }; vergeblich++; }   // 26.12. höchstens vier Suchen: 1 m daneben ist es dieselbe Insel
  }
  return { fehler: 'weg' };
}
// der i-te Bot: der erste auf den Punkt, die weiteren im Kreis darum (freier Platz in Sicht des Punkts, sonst auf den Punkt)
function nebenPlatz(raum, ort, i) {
  if (!i) return ort;
  const k = raum.welt.kollision;
  for (let j = 0; j < 8; j++) {
    const w = (i - 1 + j) * Math.PI * 0.75, p = { x: ort.x + Math.sin(w) * DORTHIN.neben, z: ort.z + Math.cos(w) * DORTHIN.neben, ebene: ort.ebene };
    if (platzOk(raum, p.x, p.z, p.ebene) && k.sichtfrei(ort.x, ort.z, p.x, p.z, ort.ebene)) return p;
  }
  return ort;
}
export function dorthinBefehl(raum, sid, ziele, ziel, en) {
  const sys = raum.bots, r = zielPruefen(raum, raum.lauf.get(sid), ziel);
  if (r.fehler) {   // nur einer antwortet, an den Aufträgen ändert sich nichts
    const [bid, , b] = ziele[0]; b.en = en;
    sys.sagen(bid, { kein: tx(b, 'Wohin? Ziel mit der Bildmitte auf eine Stelle am Boden.', 'Where? Aim at a spot on the ground.'), weit: tx(b, 'Das ist zu weit weg.', "That's too far."), weg: tx(b, 'Da komme ich nicht hin.', "I can't get there.") }[r.fehler], true);
    return 'dorthin';
  }
  ziele.forEach(([bid, l, b], i) => {
    b.en = en; if (l.unten) return;
    frisch(raum, bid, l, b); const ort = nebenPlatz(raum, r.ort, i);
    b.befehl = { art: 'dorthin', ort }; b.plan.auftrag = { art: 'posten', dorthin: true, ...ort };
    sys.sagen(bid, tx(b, 'Bin unterwegs!', 'On my way!'), true);
  });
  raum.clientSenden(sid, 'bm', [r.ort.x, r.ort.z]);
  return 'dorthin';
}

// ---------- Hilf mir ----------
const womit = (raum, l, an) => (l.inv.zaehle('verband') ? 'verband' : an.lp < HILFE.verbinden && l.inv.zaehle(WIEDERBELEBEN_MIT) && ![...raum.lauf.values()].some(q => q.unten) ? WIEDERBELEBEN_MIT : null);
// Einer hilft (der nächste mit dem Nötigen), die anderen angesprochenen decken
export function hilfBefehl(raum, sid, ziele, en) {
  const sys = raum.bots, an = raum.lauf.get(sid), da = ziele.filter(([, l]) => !l.unten);
  if (!da.length) return 'hilf';
  const noetig = an.unten ? 'medikit' : an.lp < SPIELER_LP ? 'verband' : null;
  const helfer = noetig && da.filter(([, l]) => (an.unten ? belebenMit(l, an) : !!womit(raum, l, an)) && abstand(l, an) <= HILFE.weit).sort((p, q) => abstand(p[1], an) - abstand(q[1], an))[0];
  const nah = [...da].sort((p, q) => abstand(p[1], an) - abstand(q[1], an))[0];
  for (const [bid, l, b] of da) {
    b.en = en;
    if (helfer && bid === helfer[0]) {
      frisch(raum, bid, l, b); b.befehl = { art: 'hilf', fuer: sid }; b.plan.auftrag = { art: 'hilf', fuer: sid };
      sys.sagen(bid, an.unten ? tx(b, 'Halte durch, ich komme!', "Hold on, I'm coming!") : tx(b, 'Ich bringe dir Verbandszeug.', 'Bringing you a bandage.'), true);
      continue;
    }
    deckSetzen(raum, bid, l, b, sid);
    if (!helfer && bid === nah[0]) sys.sagen(bid, noetig === 'medikit' ? tx(b, 'Ich habe kein großes Medikit – ich decke dich.', "No big medkit – I'll cover you.")
      : noetig ? tx(b, 'Ich habe keinen Verband – ich decke dich.', "I'm out of bandages – I'll cover you.") : tx(b, 'Dir fehlt nichts – ich decke dich.', "You're fine – I'll cover you."), true);
    else sys.sagen(bid, tx(b, 'Ich decke dich.', 'Covering you.'), true);
  }
  return 'hilf';
}
// Auftrag „hilf“ (das Aufheben selbst läuft in server/bots.mjs wie sonst): liegt der Mensch noch, hin zu ihm; steht er und ist verletzt, Verband vor die Füße legen
export function hilfSchritt(raum, sid, l, b, a) {
  const sys = raum.bots, an = raum.lauf.get(a.fuer);
  const ende = text => { if (text) sys.sagen(sid, text, true); b.befehl = null; auftragEnde(raum, b, 5); b.tun = null; return false; };
  if (!an) return ende();
  const hin = halt => { if (b.erg?.key === 'hilf' && b.erg.r === 'fest') { b.erg = null; return ende(tx(b, 'Ich komme nicht hin.', "I can't get there.")); } b.tun = { key: 'hilf', ziel: { x: an.x, z: an.z, ebene: an.ebene ?? 0 }, halt, rennen: true }; return true; };
  if (an.unten) return belebenMit(l, an) ? hin(1.3) : ende(tx(b, 'Ich habe kein großes Medikit mehr.', "I'm out of big medkits."));
  if (an.lp >= SPIELER_LP) return ende();
  const id = womit(raum, l, an); if (!id) return ende(tx(b, 'Ich habe keinen Verband mehr.', "I'm out of bandages."));
  if (l.aktion) { b.tun = null; return true; }
  if (abstand(l, an) > 2.4 || (l.ebene ?? 0) !== (an.ebene ?? 0)) return hin(2);
  const item = l.inv.nimm(l.inv.plaetze.findIndex(p => p.id === id), 1), w = Math.atan2(an.x - l.x, an.z - l.z);
  let x = l.x + Math.sin(w) * 0.9, z = l.z + Math.cos(w) * 0.9; if (raum.welt.kollision.blockiert(x, z, 0.2, l.ebene ?? 0)) { x = l.x; z = l.z; }
  raum.boden.legeHin(item, x, z, l.ebene ?? 0);
  return ende(tx(b, 'Hier, verbinde dich!', 'Here, patch yourself up!'));
}

// ---------- Stand je Bot: [id, Name, Tun, Merkmale (1 schießt nicht, 2 am Boden, 4 im Fahrzeug), LP] ----------
export function botStand(raum) {
  return raum.bots.botListe().map(([sid, l, b]) => {
    const a = b.plan.auftrag, tun = b.marsch?.art ?? b.befehl?.art ?? (a && !a.gelegenheit ? a.art : b.zug ? 'auftrag' : 'komm');
    return [sid, raum.state.spieler.get(sid)?.name ?? '', tun, (b.ruhig ? 1 : 0) | (l.unten ? 2 : 0) | (l.fz != null ? 4 : 0), Math.round(l.lp)];
  });
}
