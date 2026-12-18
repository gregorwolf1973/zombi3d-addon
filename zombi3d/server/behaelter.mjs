// Durchsuchbare Behälter in der Welt: Zustand je Behälter (ungesucht → durchsucht, Inhalt bleibt für alle bis geleert → nach Nachfüllzeit wieder ungesucht).
// Die Orte stehen in client/welt/behaelter.json (tools/behaelter_vorbereiten.py) + die Safehouse-Kiste (Art safekiste, Platz kistePlatz). Ids sind fest,
// damit M4 Behälter in Innenräume verlegen kann (nur x/z ändern). Inhalt wird beim ersten Durchsuchen aus der Fundtabelle gewürfelt (Zufall aus Id + Füllnummer:
// reproduzierbar). Nachrichten: 'oeffne' id → (ungesucht: Aktion durchsuchen, sonst gleich) 'fund'; 'nimm' [id, index, itemId, n?]; Server → Client 'fund'
// { id, art, name, inhalt: [[id, n, mag?]] } an den Spieler, 'bz' [id, zustand] an alle (0 ungesucht, 1 leer, 2 mit Rest), beim Beitritt 'bzAlle'.
import { BEHAELTER_ARTEN, GEGENSTAENDE, stapelMax, GEFECHT_OHNE } from '../gemeinsam/gegenstaende.mjs';
import { fuellen, mulberry32, hashText } from './fundtabellen.mjs';
import { aktionStarten } from './aktionen.mjs';
import { amPosten } from '../gemeinsam/postenpanzer.mjs';

export const POSTEN_KNAPP = 80;   // m um die Bundeswehrposten: dort nur der eingestellte Anteil Munition (Verwaltung „Munition in Behältern nahe den Posten“)

export const SAFEKISTE_PLAETZE = 24;   // Platzgrenze der Waffenkiste beim Hineinlegen (2D-Vorbild: 24)
export const SAFEKISTE_NACHFUELLEN = 90;   // s: die Grundausstattung am Safehouse liegt nach dem Leeren bald wieder drin

// 0.99.60 Gregor („Garage im Safehouse?“): wer in einem Haus steht, erreicht keinen Außen-Fundort (Rolltor, Haustür, Tonne, Kofferraum) eines anderen Orts durch die Wand
export const durchWand = (innen, l, b) => { const hk = innen?.hausAn(l.x, l.z) ?? -1; return hk >= 0 && !BEHAELTER_ARTEN[b.art]?.innen && innen.hausAn(b.x, b.z) !== hk; };

export class BehaelterSystem {
  constructor(raum, orte) {
    this.raum = raum; this.liste = new Map(); this.gefuellt = new Set();   // gefuellt: Behälter mit Inhalt (nur die brauchen den Takt, die Liste der Karte ist lang)
    for (const o of orte) this.liste.set(o.id, { ...o, inhalt: null, fuellung: 0, t: 0 });
  }
  zustand(b) { return b.inhalt === null ? 0 : b.inhalt.length ? 2 : 1; }
  nachfuellen(b) { return b.art === 'safekiste' ? SAFEKISTE_NACHFUELLEN : b.art === 'geheimvorrat' ? 0 : this.raum.einst.nachfuellzeit; }
  alleZustaende() { const a = []; for (const b of this.liste.values()) if (b.inhalt !== null) a.push([b.id, this.zustand(b)]); return a; }
  melde(b) { this.raum.broadcast('bz', [b.id, this.zustand(b)]); }

  // Behälter in Reichweite (Abstand ≤ Reichweite der Art), der nächste zuerst
  naechster(x, z, zuschlag = 0) {
    let best = null, bd = 1e9;
    for (const b of this.liste.values()) {
      const d = Math.hypot(b.x - x, b.z - z), r = BEHAELTER_ARTEN[b.art].reichweite + zuschlag;
      if (d <= r && d < bd) { bd = d; best = b; }
    }
    return best;
  }

  oeffnen(sid, id) {
    const l = this.raum.lauf.get(sid), b = this.liste.get(id);
    if (!l || !b || l.unten || l.aktion || l.aufT > 0 || this.raum.fahr?.zivilKofferraum(id)) return false;
    if (Math.hypot(b.x - l.x, b.z - l.z) > BEHAELTER_ARTEN[b.art].reichweite + 0.4) return false;   // kleine Toleranz für Netzverzug
    if (BEHAELTER_ARTEN[b.art].innen && !this.raum.welt.kollision.sichtfrei(l.x, l.z, b.x, b.z, l.ebene ?? 0, b.ebene ?? 0)) return false;   // Möbel im Haus: keine Wand dazwischen
    if ((b.ebene ?? 0) !== (l.ebene ?? 0)) return false;   // anderes Geschoss
    if (durchWand(this.raum.welt.innen, l, b)) return false;   // 0.99.60 von drinnen nichts draußen durch die Wand
    if (b.inhalt !== null) { this.deckel(b, 2); this.fundSenden(sid, b); return true; }
    const dauer = BEHAELTER_ARTEN[b.art].dauer, los = aktionStarten(this.raum, sid, 'durchsuchen', dauer, { id: b.id });
    if (los && b.art === 'kiste') this.raum.broadcast('ks', [b.id, Math.round(dauer * 1000)]);   // alle sehen die Kiste wackeln
    if (los) this.deckel(b, dauer + 1.8);
    return los;
  }
  // 16.12. Kofferraum a<Index>: alle sehen den Deckel aufgehen (s Sekunden), client/autotueren.mjs; Bit 16 = kofferraum
  deckel(b, s) { if (b.art === 'auto' && b.id[0] === 'a') this.raum.broadcast('at', [Number(b.id.slice(1)), 16, Math.round(s * 1000)]); }

  // Durchsuchen fertig: Inhalt auswürfeln, dem Spieler zeigen. Bei einem frischen Behälter kann zuerst eine Quizfrage kommen (server/quiz.mjs):
  // dann wird der Inhalt erst nach der Antwort gewürfelt (richtig = Zusatzfunde).
  durchsucht(sid, id) {
    const b = this.liste.get(id); if (!b) return;
    if (b.inhalt === null) {
      if (!b.rest && this.raum.quiz?.stellen(sid, b)) return;   // (wieder durchsuchbar wegen eines Medikit-Verstecks: keine neue Frage)
      this.fuelle(b, sid);
    }
    this.fundSenden(sid, b);
  }

  // An den Posten ist Munition knapp: Munitionsstapel nur mit der eingestellten Chance (gleicher Zufall wie die Füllung: wiederholbar)
  knapp(b) {
    const anteil = (this.raum.einst.militaer?.munition ?? 100) / 100; if (anteil >= 1 || b.art === 'safekiste' || !amPosten(this.raum.welt.grenze, b.x, b.z, POSTEN_KNAPP, this.raum.militaer?.gefallen)) return;
    const rnd = mulberry32(hashText(b.id) ^ 0x51ab ^ b.fuellung);
    b.inhalt = b.inhalt.filter(e => GEGENSTAENDE[e.id]?.typ !== 'munition' || rnd() < anteil);
  }
  // Inhalt eines ungesuchten Behälters auswürfeln (zählt für die Aufgaben, server/aufgaben.mjs); zusatz = weitere Funde [{ id, n, mag? }] (Quiz richtig beantwortet)
  fuelle(b, sid = null, zusatz = []) {
    if (b.inhalt === null) {
      if (b.rest) { b.inhalt = b.rest; b.rest = null; }   // wieder durchsuchbar gemacht (server/medikit.mjs): der alte Rest, nichts neu gewürfelt
      else {
        b.inhalt = fuellen(b.art, mulberry32(hashText(b.id) ^ Math.imul(b.fuellung + 1, 0x9e3779b1)), this.raum.einst.fundFaktor, this.raum.einst.fahr?.schluesselFund ?? 1, this.raum.einst.vorrat, this.raum.einst.barrikaden?.kiste ?? null, this.raum.einst.spielart === 'gefecht'); b.fuellung++;
        if (this.raum.einst.spielart === 'gefecht') b.inhalt = b.inhalt.filter(f => !GEFECHT_OHNE.has(f.id));   // 0.99.22 keine Baseballschläger im Gefecht
        this.knapp(b);
        this.raum.aufgaben?.durchsucht(sid, b);
      }
      b.t = 0; this.gefuellt.add(b);
      if (b.extra) { zusatz = [...b.extra, ...zusatz]; b.extra = null; }   // versteckte Medikits
    }
    for (const f of zusatz) { const s = f.mag === undefined && b.inhalt.find(e => e.id === f.id && e.mag === undefined); if (s) s.n += f.n; else b.inhalt.push({ ...f }); }
    this.melde(b);
  }

  // In die Waffenkiste legen (nur Art safekiste, nur offen = schon durchsucht): i = Platz im Inventar, n = Menge. Stapel füllen erst vorhandene, sonst neuer Platz bis SAFEKISTE_PLAETZE.
  // Eigener Inhalt der Kiste bleibt, bis sie leer ist (kein Zufalls-Neuaufbau, solange etwas drinliegt).
  legen(sid, id, i, n = Infinity) {
    const l = this.raum.lauf.get(sid), b = this.liste.get(id);
    if (!l || !b || b.art !== 'safekiste' || l.unten || l.fz != null || b.inhalt === null) return false;
    if (Math.hypot(b.x - l.x, b.z - l.z) > BEHAELTER_ARTEN[b.art].reichweite + 1.5) return false;
    const p = l.inv.plaetze[i]; if (!p) return false;
    const m = stapelMax(p.id), wollen = Math.min(p.n, Number.isFinite(n) ? Math.max(1, n | 0) : p.n);
    let platz = p.mag === undefined ? b.inhalt.filter(e => e.id === p.id && e.mag === undefined).reduce((a, e) => a + (m - e.n), 0) : 0;
    platz += Math.max(0, SAFEKISTE_PLAETZE - b.inhalt.length) * (p.mag === undefined ? m : 1);
    const k = Math.min(wollen, platz);
    if (k < 1) { this.raum.clientSenden(sid, 'meldung', 'Die Kiste ist voll'); return false; }
    const item = l.inv.nimm(i, k); if (!item) return false;
    let rest = item.n;
    if (item.mag === undefined) for (const e of b.inhalt) { if (e.id !== item.id || e.mag !== undefined || rest <= 0) continue; const z = Math.min(m - e.n, rest); e.n += z; rest -= z; }
    while (rest > 0) { const z = Math.min(m, rest); b.inhalt.push(item.mag === undefined ? { id: item.id, n: z } : { id: item.id, n: 1, mag: item.mag }); rest -= z; }
    b.eigen = true; b.t = 0; l.w.aenderung = true;
    this.melde(b); this.raum.clientSenden(sid, 'meldung', `${GEGENSTAENDE[item.id].name}${item.n > 1 ? ' × ' + item.n : ''} in die Kiste gelegt`);
    this.fundSenden(sid, b, true); return true;
  }

  fundSenden(sid, b, still = false) {
    // nicht = Arten, die dieser Spieler nicht nehmen soll (ein zweites Funkgerät bleibt für Mitspieler liegen); r = Funde, die er noch nehmen kann
    const l = this.raum.lauf.get(sid), nicht = (l?.inv.zaehle('funkgeraet') ?? 0) > 0 && b.inhalt.some(p => p.id === 'funkgeraet') ? ['funkgeraet'] : [];
    this.raum.clientSenden(sid, 'fund', { id: b.id, art: b.art, name: BEHAELTER_ARTEN[b.art].name, inhalt: b.inhalt.map(p => (p.mag === undefined ? [p.id, p.n] : [p.id, p.n, p.mag])), r: b.inhalt.filter(p => !nicht.includes(p.id)).length, ...(nicht.length ? { nicht } : {}), ...(still ? { s: 1, max: b.art === 'safekiste' ? SAFEKISTE_PLAETZE : undefined } : {}) });
  }

  // Aus Behälter nehmen: index = Platz im Fund (itemId zur Sicherheit), n = Menge (Standard alles); passt nicht alles, bleibt der Rest drin
  nehmen(sid, id, index, itemId, n = Infinity) {
    const l = this.raum.lauf.get(sid), b = this.liste.get(id);
    if (!l || !b || l.unten || b.inhalt === null) return false;
    if (Math.hypot(b.x - l.x, b.z - l.z) > BEHAELTER_ARTEN[b.art].reichweite + 1.5) return false;
    const p = b.inhalt[index];
    if (!p || p.id !== itemId) { this.fundSenden(sid, b); return false; }   // Fensterstand veraltet (ein anderer war schneller)
    const wollen = Math.min(p.n, Number.isFinite(n) ? Math.max(1, n | 0) : p.n), k = l.inv.hinzu(p.id, wollen, p.mag);
    if (k < 1) { this.raum.clientSenden(sid, 'meldung', 'Kein Platz im Inventar'); return false; }
    p.n -= k; if (p.n <= 0) b.inhalt.splice(index, 1);
    const z = this.zustand(b); if (z !== 2) this.melde(b);
    this.fundSenden(sid, b); return true;
  }
  // „Alles nehmen“: Wichtiges zuerst, damit es nicht am vollen Inventar scheitert (0.14.0: die Funkgeräte der Safehouse-Kiste standen hinten und blieben liegen) –
  // erst ein Funkgerät (nur eins, und nur wer noch keins trägt: das zweite bleibt für den Mitspieler), dann der Rucksack (wer keinen trägt, legt ihn gleich an:
  // er braucht dann keinen Platz und schafft acht neue), dann der Rest in der Reihenfolge der Kiste.
  // Was nicht passt, wird übersprungen und bleibt liegen (kleinere Dinge dahinter passen vielleicht noch auf einen Stapel).
  alleNehmen(sid, id) {
    const b = this.liste.get(id), l = this.raum.lauf.get(sid); if (!b?.inhalt?.length || !l) return;
    const rang = p => (p.id === 'funkgeraet' ? 0 : p.id === 'rucksack' ? 1 : 2);
    const plan = b.inhalt.map((p, i) => ({ p, i })).sort((x, y) => rang(x.p) - rang(y.p) || x.i - y.i).map(x => x.p);
    for (const p of plan) {
      const i = b.inhalt.indexOf(p); if (i < 0) continue;
      if (p.id === 'funkgeraet') { if (l.inv.zaehle('funkgeraet') > 0) continue; if (l.inv.platzFuer(p.id) < 1) continue; this.nehmen(sid, id, i, p.id, 1); continue; }
      if (p.id === 'rucksack' && !l.inv.rucksack && Math.hypot(b.x - l.x, b.z - l.z) <= BEHAELTER_ARTEN[b.art].reichweite + 1.5 && !l.unten) {   // gleich anlegen
        if (--p.n <= 0) b.inhalt.splice(i, 1);
        l.inv.rucksack = true; l.inv.geaendert = true; this.raum.clientSenden(sid, 'meldung', `Rucksack angelegt: ${l.inv.max} Plätze`);
        if (this.zustand(b) !== 2) this.melde(b);
        this.fundSenden(sid, b); continue;
      }
      if (l.inv.platzFuer(p.id) < 1) continue;   // voll für diese Art: liegen lassen, ohne Meldung je Gegenstand
      this.nehmen(sid, id, i, p.id);
    }
    if (b.inhalt.some(p => !(p.id === 'funkgeraet' && l.inv.zaehle('funkgeraet') > 0))) this.raum.clientSenden(sid, 'meldung', 'Inventar voll – der Rest bleibt liegen');
  }

  schritt(dt) {
    for (const b of this.gefuellt) {
      if (b.inhalt === null) { this.gefuellt.delete(b); continue; }
      const nf = this.nachfuellen(b); if (!(nf > 0)) continue;   // Option nachfuellzeit 0 = nie nachfüllen
      b.t += dt;
      if ((b.inhalt.length === 0 && b.t >= nf) || (b.t >= 2 * nf && !b.eigen)) { b.inhalt = null; b.eigen = false; b.t = 0; this.melde(b); }
    }
  }
}
