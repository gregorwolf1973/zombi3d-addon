// 0.84.2 Waffen von selbst anlegen (Gregors Wunsch): Aufgehobene Waffen kommen sofort auf ihren Platz, wenn er frei ist oder die neue Waffe stärker ist
// (Panzerfaust/RPG verdrängen keine Schusswaffe). Ein freier Waffenplatz wird immer mit der stärksten Waffe aus dem Inventar gefüllt, die Munition hat.
// Von Hand Abgelegtes kommt nicht gleich wieder zurück (w.abgelegt, bis etwas Neues aufgehoben wird). Bots haben ihre eigene Regel (server/botkampf.mjs).
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN, waffenPlatz } from '../gemeinsam/waffen.mjs';
import { ausruesten, westeAnziehen, helmAufsetzen } from './ausruestung.mjs';
import { waffeWechseln } from './waffen.mjs';

export const RANG = { pistole: 1, armbrust: 1, schrot: 2, gewehr: 3, rpg7: 3.4, panzerfaust: 3.5, scharf: 4, g28: 4.5, ak: 5, akgp: 5.2, pkm: 6, mg3: 6.5, mg5: 6.6 };
const platzFuer = waffenPlatz;
const munition = (l, id, mag) => (mag ?? 0) + (l.w.munition[WAFFEN[id]?.munition] ?? 0);

const GEZAEHLT = new Set(['waffe', 'weste', 'helm']);   // 0.99.44: auch Westen und Helme – Neues davon wird angelegt, wenn man keins trägt
export function waffenZaehlen(l) { const z = {}; for (const p of l.inv.plaetze) if (GEZAEHLT.has(GEGENSTAENDE[p.id]?.typ)) z[p.id] = (z[p.id] ?? 0) + (p.n ?? 1); return z; }
// nach einem Griff von Hand (ausrüsten/abrüsten): das zählt nicht als „aufgehoben“
export function merken(l, abgelegt = undefined) { l.w.invWaffen = waffenZaehlen(l); if (abgelegt !== undefined) l.w.abgelegt = abgelegt; }

// Rückgabe: Meldungstext oder ''
export function autoWaffen(l) {
  if (!l.inv || !l.w || l.unten || l.aktion) return '';
  const z = waffenZaehlen(l), vorher = l.w.invWaffen ?? z, neu = new Set(Object.keys(z).filter(id => z[id] > (vorher[id] ?? 0)));
  l.w.invWaffen = z; if (neu.size) l.w.abgelegt = null;
  const texte = [];
  for (const platz of [0, 1]) {
    const alt = l.w.plaetze[platz];
    let best = -1, rang = -Infinity;
    l.inv.plaetze.forEach((p, i) => {
      if (GEGENSTAENDE[p.id]?.typ !== 'waffe' || platzFuer(p.id) !== platz || p.id === l.w.abgelegt) return;
      if (alt && !(neu.has(p.id) && (RANG[p.id] ?? 0) > (RANG[alt.art] ?? 0))) return;   // besetzt: nur neu Aufgehobenes, das stärker ist (Panzerfaust/RPG verdrängen die Pistole)
      // 12.12. Gregor: „Ich will das G22 ausrüsten, aber es verschwindet wieder und das MG3 wird genommen“ – eine von Hand gewählte Waffe mit Munition bleibt,
      // und im Schießstand (unerschöpfliche Kiste: jedes Nehmen zählt als neu) wird ein besetzter Platz nie von selbst getauscht
      if (alt && (l.stand || (alt.art === l.w.handwahl && munition(l, alt.art, alt.mag) > 0))) return;
      const r = (RANG[p.id] ?? 0) + (munition(l, p.id, p.mag) > 0 ? 100 : 0);   // mit Munition vor ohne
      if (r > rang) { rang = r; best = i; }
    });
    if (best < 0) continue;
    const id = l.inv.plaetze[best].id, r = ausruesten(l, best); if (!r.ok) continue;
    // mit leeren Händen: gleich in die Hand; 0.99.44 Gregor: „Wenn ich ein Gewehr aufnehme, das sofort als aktuelle Waffe einstellen“
    if (!l.w.aktiv || (platz === 1 && neu.has(id))) waffeWechseln(l, platz + 1);
    texte.push(r.text);
  }
  // 0.99.44 Gregor: „Gefundene oder genommene Ausrüstung, die ich nicht trage, sofort anlegen“ – Weste und Helm (die beste der neu aufgenommenen)
  for (const [typ, getragen, anlegen] of [['weste', 'weste', westeAnziehen], ['helm', 'helm', helmAufsetzen]]) {
    if (l.w[getragen]) continue;
    let best = -1, halt = -Infinity;
    l.inv.plaetze.forEach((p, i) => { if (GEGENSTAENDE[p.id]?.typ === typ && neu.has(p.id) && p.id !== l.w.abgelegt && (p.mag ?? 1e9) > halt) { halt = p.mag ?? 1e9; best = i; } });
    if (best >= 0 && halt > 0) { const r = anlegen(l, best); if (r.ok) texte.push(r.text); }
  }
  if (texte.length) l.w.invWaffen = waffenZaehlen(l);   // die abgelegte alte Waffe ist nicht „neu“
  return texte.join(' · ');
}

// 0.99.25 Gregor 7.12.: „wenn die Munition aus ist, die nächste Waffe automatisch wählen“ – Panzerfaust/RPG leer und kein Geschoss mehr im Vorrat:
// nach der Feuerpause auf Platz 2 wechseln; ist der leer, die beste Pistole mit Munition aus dem Inventar auf Platz 1 legen; sonst Faust. Rückgabe: Meldungstext oder ''
export function werferLeer(l) {
  const w = l.w, a = w?.aktiv ? w.plaetze[w.aktiv - 1] : null;
  if (!a || !WAFFEN[a.art]?.rakete || a.mag > 0 || (w.munition.rakete ?? 0) > 0 || w.feuerT > 0 || w.nachladenT > 0 || l.unten || l.aktion) return '';
  const p2 = w.plaetze[1];
  if (p2) { waffeWechseln(l, 2); return `${WAFFEN[p2.art]?.name ?? p2.art} gezogen`; }
  let best = -1, rang = -Infinity;
  (l.inv?.plaetze ?? []).forEach((p, i) => { if (GEGENSTAENDE[p.id]?.typ === 'waffe' && platzFuer(p.id) === 0 && !WAFFEN[p.id]?.rakete && munition(l, p.id, p.mag) > 0 && (RANG[p.id] ?? 0) > rang) { rang = RANG[p.id] ?? 0; best = i; } });
  if (best >= 0) { const r = ausruesten(l, best); if (r.ok) { merken(l, a.art); w.aktiv = 0; waffeWechseln(l, 1); return r.text; } }
  waffeWechseln(l, 0); return '';
}
