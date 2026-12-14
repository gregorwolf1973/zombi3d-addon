// Ausrüsten und Benutzen von Gegenständen aus dem Inventar (Platznummer i). Rückgabe immer { ok, text } für die Meldung an den Spieler.
// Plätze: Pistole → Waffenplatz 1, Gewehr/Schrotflinte → Platz 2, Messer/Schläger → Platz 3 (Nahkampf, sonst Faust), Schalldämpfer auf die Pistole,
// Rucksack vergrößert die Tragegrenze (wird verbraucht), Taschenlampe an/aus (L). Das alte Stück kommt zurück ins Inventar.
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN, waffenPlatz } from '../gemeinsam/waffen.mjs';
import { wirkung } from '../gemeinsam/faehigkeiten.mjs';
import { verzehren } from './versorgung.mjs';
import { infiziert, heilen } from '../gemeinsam/ansteckung.mjs';
import { HALT_MAX } from '../gemeinsam/westen.mjs';

const fertig = (l, ok, text) => { l.w.aenderung = true; return { ok, text }; };

// 12.12. Gregor: „Ich kann nicht wählen, welche Waffe auf 1 und welche auf 2“ – wunsch (0/1) = Wunschplatz; ohne Angabe der gewohnte Platz (waffenPlatz).
// Die dort liegende Waffe geht ins Inventar zurück (zwei Langwaffen = keine Pistole mehr, so gewollt).
export function ausruesten(l, i, wunsch) {
  const p = l.inv.plaetze[i]; if (!p) return { ok: false, text: '' };
  const g = GEGENSTAENDE[p.id], w = l.w;
  if (g.typ === 'waffe') {
    const platz = wunsch === 0 || wunsch === 1 ? wunsch : waffenPlatz(p.id), alt = w.plaetze[platz], neu = l.inv.nimm(i, 1);
    w.plaetze[platz] = { art: neu.id, mag: neu.mag ?? 0 };
    if (alt) l.inv.hinzu(alt.art, 1, alt.mag);   // der freigewordene Platz reicht
    if (w.aktiv === platz + 1) w.nachladenT = 0;
    return fertig(l, true, `${g.name} auf Platz ${platz + 1}`);
  }
  if (g.typ === 'nahkampf') {
    const alt = w.nahkampf, neu = l.inv.nimm(i, 1); w.nahkampf = neu.id;
    if (alt) l.inv.hinzu(alt, 1);
    return fertig(l, true, `${g.name} auf Platz 3`);
  }
  if (p.id === 'schalldaempfer') {
    if (w.daempfer) return { ok: false, text: 'Die Pistole hat schon einen Schalldämpfer' };
    l.inv.nimm(i, 1); w.daempfer = true; return fertig(l, true, 'Schalldämpfer auf der Pistole: halber Lärmradius');
  }
  return { ok: false, text: '' };
}

// Weste anziehen (Platz i); eine gleichzeitig, die alte kommt zurück ins Inventar (mit ihrer Haltbarkeit). Haltbarkeit: mag des Gegenstands, sonst voll
export function westeAnziehen(l, i, haltMax = HALT_MAX) {
  const p = l.inv.plaetze[i]; if (!p) return { ok: false, text: '' };
  const g = GEGENSTAENDE[p.id], neu = l.inv.nimm(i, 1), alt = l.w.weste;
  l.w.weste = { id: neu.id, halt: Math.min(neu.mag ?? haltMax, haltMax) };
  if (alt) l.inv.hinzu(alt.id, 1, Math.round(alt.halt));   // der freigewordene Platz reicht
  return fertig(l, true, `${g.name} angezogen${l.w.weste.halt <= 0 ? ' – sie ist kaputt und schützt nicht mehr' : ''}`);
}
// 0.93.0 Helm aufsetzen (Platz i); der alte kommt zurück ins Inventar
export function helmAufsetzen(l, i) {
  const p = l.inv.plaetze[i]; if (!p) return { ok: false, text: '' };
  const neu = l.inv.nimm(i, 1), alt = l.w.helm; l.w.helm = { id: neu.id, halt: Math.min(neu.mag ?? 100, 100) };
  if (alt) l.inv.hinzu(alt.id, 1, Math.round(alt.halt));
  return fertig(l, true, `${GEGENSTAENDE[neu.id].name} aufgesetzt${l.w.helm.halt <= 0 ? ' – er ist zerbeult und schützt nicht mehr' : ''}`);
}
// ziel 0/1 = Waffenplatz 1/2, 2 = Nahkampf, 3 = Schalldämpfer, 4 = Weste, 5 = Helm (0.93.0): zurück ins Inventar (voll → bleibt ausgerüstet)
export function abruesten(l, ziel) {
  const w = l.w;
  if (ziel === 0 || ziel === 1) {
    const a = w.plaetze[ziel]; if (!a) return { ok: false, text: '' };
    if (l.inv.hinzu(a.art, 1, a.mag) < 1) return { ok: false, text: 'Inventar voll' };
    w.plaetze[ziel] = null; if (w.aktiv === ziel + 1) { w.aktiv = 0; w.nachladenT = 0; }
    return fertig(l, true, `${WAFFEN[a.art].name} abgelegt`);
  }
  if (ziel === 2) { if (!w.nahkampf) return { ok: false, text: '' }; if (l.inv.hinzu(w.nahkampf, 1) < 1) return { ok: false, text: 'Inventar voll' }; w.nahkampf = null; return fertig(l, true, 'Nahkampfwaffe abgelegt'); }
  if (ziel === 3) { if (!w.daempfer) return { ok: false, text: '' }; if (l.inv.hinzu('schalldaempfer', 1) < 1) return { ok: false, text: 'Inventar voll' }; w.daempfer = false; return fertig(l, true, 'Schalldämpfer abgenommen'); }
  if (ziel === 5) { const h = w.helm; if (!h) return { ok: false, text: '' }; if (l.inv.hinzu(h.id, 1, Math.round(h.halt)) < 1) return { ok: false, text: 'Inventar voll' }; w.helm = null; return fertig(l, true, `${GEGENSTAENDE[h.id].name} abgesetzt`); }
  if (ziel === 4) { const we = w.weste; if (!we) return { ok: false, text: '' }; if (l.inv.hinzu(we.id, 1, Math.round(we.halt)) < 1) return { ok: false, text: 'Inventar voll' }; w.weste = null; return fertig(l, true, `${GEGENSTAENDE[we.id].name} ausgezogen`); }
  return { ok: false, text: '' };
}

// Benutzen: liefert { ok, text, aktion? } – aktion = { art: 'heilen', dauer, id } wenn eine Dauer läuft (server/aktionen.mjs führt sie aus)
export function benutzen(l, i, opt = {}) {
  const p = l.inv.plaetze[i]; if (!p) return { ok: false, text: '' };
  const g = GEGENSTAENDE[p.id];
  switch (g.typ) {
    case 'heil':
      if (g.gegen === 'infektion') return infiziert(l) ? { ok: true, text: '', aktion: { art: 'heilen', dauer: g.dauer, id: p.id } } : { ok: false, text: 'Du bist nicht infiziert' };   // Spritze
      return l.lp >= 100 ? { ok: false, text: 'Du bist nicht verletzt' } : { ok: true, text: '', aktion: { art: 'heilen', dauer: g.dauer * (l.ehGold ? 0.8 : 1), id: p.id } };   // 3a: Erste Hilfe Gold verbindet 20 % schneller
    case 'tasche':
      if (l.inv.rucksack) return { ok: false, text: 'Du trägst schon einen Rucksack' };
      l.inv.nimm(i, 1); l.inv.rucksack = true; return { ok: true, text: `Rucksack angelegt: ${l.inv.max} Plätze` };
    case 'weste': return westeAnziehen(l, i, opt.westeMax);
    case 'helm': return helmAufsetzen(l, i);
    case 'licht': l.lampe = !l.lampe; return { ok: true, text: l.lampe ? 'Taschenlampe an' : 'Taschenlampe aus' };
    case 'waffe': case 'nahkampf': case 'aufsatz': return ausruesten(l, i);
    case 'trinken': case 'essen': return verzehren(l, i);
    case 'material': return { ok: true, text: 'Bretter: Damit lassen sich später Barrikaden bauen – behalte sie im Inventar' };
    case 'funk': {   // 0.99.147 anlegen: nur eines der beiden Funkgeräte wirkt
      const war = l.funk === p.id; l.funk = p.id; l.w.aenderung = true; const anderes = l.inv.zaehle(p.id === 'kampfheadset' ? 'funkgeraet' : 'kampfheadset') > 0;
      if (p.id === 'kampfheadset') return { ok: true, text: (war ? 'Kampf-Headset ist angelegt' : 'Kampf-Headset angelegt') + ': schützt vor Knalltrauma und funkt' + (anderes ? ' – das Funkgerät ruht' : '') };
      return { ok: true, text: (war ? 'Funkgerät ist angelegt' : 'Funkgerät angelegt') + ': Mitspieler mit Funk hörst du über jede Entfernung' + (anderes ? ' – das Kampf-Headset ruht (kein Gehörschutz)' : '') };
    }
    case 'munition': return { ok: false, text: 'Munition wird beim Nachladen verbraucht' };
    default: return { ok: false, text: g.name + ': noch ohne Funktion' };
  }
}

// Heilen abgeschlossen (die Aktion hat den Gegenstand noch nicht verbraucht): true, wenn er da war
export function heilenFertig(l, id) {
  const g = GEGENSTAENDE[id]; if (!g || l.inv.entferne(id, 1) < 1 || l.unten) return false;
  if (g.gegen === 'infektion') { heilen(l); return true; }   // Spritze: Infektion weg, keine Lebenspunkte
  l.lp = Math.min(100, l.lp + g.heilen * wirkung.heilen(l.st) * (1 + vt(l.vt, 'eh', 'heilen'))); return true;   // Stärke „Sanitäter“
}
