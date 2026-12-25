// Ausrüstungswahl beim Start im Gefecht (Gregor 8.12.: „Jeder Spieler kann 4 Ausrüstungsgegenstände auswählen aus allen Waffen, Munition, Schutzwesten, Helme,
// Rucksack, Lampe usw. Außer er ist schon im Spiel.“). Die Wahl ERSETZT die bisherige Startausrüstung (Pistole + Reserve-Magazine): wer nichts ändert, bekommt die
// Vorgabe (Sturmgewehr seiner Seite, Munition, Splitterschutzweste, Helm). Regeln, von Gregor mit dem Vorschlag gutgeheißen:
//  – 4 Plätze; schwere Waffen (MG, Panzerabwehr, Scharfschützengewehr) belegen 2
//  – je Waffenplatz höchstens eine Waffe (Platz 1: Pistole ODER Panzerabwehr, Platz 2: eine Langwaffe) – also höchstens zwei Waffen
//  – jede Waffe kommt geladen und mit etwas Reserve; der Eintrag „Munition“ gibt für jede gewählte Waffe noch einmal dieselbe Reserve dazu
//  – Sturmgewehr, MG und Panzerabwehr folgen der Seite (Bundeswehr: G95, MG3 oder MG5, Panzerfaust 3; N: AK-74, PKM, RPG-7)
// Client (Startseite) und Server (Prüfung beim Beitritt) rechnen mit denselben Regeln.
import { WAFFEN, UNTERLAUF, waffenPlatz } from './waffen.mjs';

export const START_PLAETZE = 4;

// id = Gegenstand (gemeinsam/gegenstaende.mjs), außer 'munition'. p = belegte Plätze, seite = nur für diese Seite, n = Stück, reserve = Schuss Reserve zur Waffe,
// mehrfach = darf mehr als einmal gewählt werden, gruppe = Überschrift auf der Startseite
export const START_KATALOG = [
  { id: 'gewehr', gruppe: 'waffen', p: 1, seite: 'bw', reserve: 60 },
  { id: 'ak', gruppe: 'waffen', p: 1, seite: 'n', reserve: 60 },
  { id: 'akgp', gruppe: 'waffen', p: 2, seite: 'n', reserve: 60 },   // 25.12. AK-74 mit GP-30, dazu 4 VOG-25 (startDinge)
  { id: 'pistole', gruppe: 'waffen', p: 1, reserve: 30 },
  { id: 'schrot', gruppe: 'waffen', p: 1, reserve: 12 },
  { id: 'mg3', gruppe: 'waffen', p: 2, seite: 'bw', reserve: 120 },   // 21.12. „mir geht immer wieder die Munition aus“: MGs mit einem Gurt Reserve (vorher keiner), Sturmgewehre 60 statt 30 Schuss Reserve
  { id: 'mg5', gruppe: 'waffen', p: 2, seite: 'bw', reserve: 100 },   // 21.12. Gregor: „Wir brauchen das MG5“
  { id: 'pkm', gruppe: 'waffen', p: 2, seite: 'n', reserve: 100 },
  { id: 'g28', gruppe: 'waffen', p: 2, seite: 'bw', reserve: 40 },   // 25.12.
  { id: 'scharf', gruppe: 'waffen', p: 2, reserve: 10 },
  { id: 'panzerfaust', gruppe: 'waffen', p: 2, seite: 'bw', reserve: 2 },
  { id: 'rpg7', gruppe: 'waffen', p: 2, seite: 'n', reserve: 2 },
  { id: 'gl40', gruppe: 'waffen', p: 1, seite: 'bw', reserve: 5 },   // 21.12. Granatwerfer GL40: Platz der Pistole, 1 Granate im Rohr + 5 Reserve
  { id: 'munition', gruppe: 'waffen', p: 1, mehrfach: true },
  { id: 'granate', gruppe: 'waffen', p: 1, n: 2, mehrfach: true },
  { id: 'splitterweste', gruppe: 'schutz', p: 1 },
  { id: 'schutzweste', gruppe: 'schutz', p: 1 },
  { id: 'helm', gruppe: 'schutz', p: 1 },
  { id: 'rucksack', gruppe: 'sonst', p: 1 },
  { id: 'taschenlampe', gruppe: 'sonst', p: 1 },
  { id: 'funkgeraet', gruppe: 'sonst', p: 1 },
  { id: 'kampfheadset', gruppe: 'sonst', p: 1 },   // 0.99.150 Gregor 11.12.: Kampf-Headset (Funk + Gehörschutz); ein Funk-Platz gilt für Headset ODER Funkgerät
  { id: 'verband', gruppe: 'sonst', p: 1, n: 3, mehrfach: true },
  { id: 'medikit', gruppe: 'sonst', p: 1, n: 1 },
];
export const START_GRUPPEN = [{ id: 'waffen', titel: 'Waffen' }, { id: 'schutz', titel: 'Schutz' }, { id: 'sonst', titel: 'Sonstiges' }];
const NACH_ID = new Map(START_KATALOG.map(e => [e.id, e]));
export const startEintrag = id => NACH_ID.get(id) ?? null;
const istWaffe = id => !!WAFFEN[id];
const FUNK_START = ['funkgeraet', 'kampfheadset'];
const istWeste = id => id === 'splitterweste' || id === 'schutzweste';

// Was eine Seite wählen darf (aus = in der Verwaltung abgewählte Einträge)
export const startAngebot = (seite, aus = []) => START_KATALOG.filter(e => (!e.seite || e.seite === seite) && !aus.includes(e.id));
// Reserve, die „Munition“ für eine Waffe dazugibt (ohne Eintrag: ein halbes Magazin)
export const munitionFuer = id => { const e = NACH_ID.get(id), w = WAFFEN[id]; return !e || !w ? 0 : e.reserve || Math.round(w.magazin / 2); };

export function startVorgabe(seite, aus = []) {
  const darf = new Set(startAngebot(seite, aus).map(e => e.id));
  // 0.99.261 Gregor 14.12.: Kampf-Headset ist ein Gegenstand wie jeder andere, beim ersten Einwählen aber vorausgewählt (statt „Munition“: das Gewehr bringt 30 Schuss Reserve mit)
  return [seite === 'n' ? 'ak' : 'gewehr', 'kampfheadset', 'splitterweste', 'helm'].filter(id => darf.has(id));
}

// Darf `id` zur bisherigen Wahl dazu? → '' oder der Grund (deutscher Text für die Startseite)
export function startHindernis(wahl, id, seite, aus = []) {
  const e = NACH_ID.get(id);
  if (!e || (e.seite && e.seite !== seite) || aus.includes(id)) return 'Nicht verfügbar';
  if (startBelegt(wahl) + e.p > START_PLAETZE) return e.p > 1 ? 'Braucht 2 freie Plätze' : 'Alle Plätze belegt';
  if (wahl.includes(id) && !e.mehrfach) return 'Schon gewählt';
  if (istWaffe(id) && wahl.some(a => istWaffe(a) && waffenPlatz(a) === waffenPlatz(id))) return waffenPlatz(id) === 0 ? 'Pistole oder Panzerabwehr – nur eins von beiden' : 'Nur eine Langwaffe';
  if (istWeste(id) && wahl.some(istWeste)) return 'Nur eine Weste';
  if (FUNK_START.includes(id) && wahl.some(a => FUNK_START.includes(a))) return 'Nur ein Funkgerät – Headset oder Funkgerät';   // 0.99.150: ein Funk-Platz (gemeinsam/sprache_regeln.mjs)
  return '';
}
export const startBelegt = wahl => wahl.reduce((s, id) => s + (NACH_ID.get(id)?.p ?? 0), 0);

// Beliebige Eingabe (vom Client, aus dem Browser-Speicher) → gültige Wahl: Unzulässiges fällt weg, die Reihenfolge bleibt. Keine Liste → Vorgabe; eine leere Liste bleibt leer.
export function startPruefen(roh, seite, aus = []) {
  if (!Array.isArray(roh)) return startVorgabe(seite, aus);
  const wahl = [];
  for (const id of roh.slice(0, 12)) if (typeof id === 'string' && !startHindernis(wahl, id, seite, aus)) wahl.push(id);
  return wahl;
}

// Wahl → Gegenstände in der Reihenfolge des Einpackens: [{ id, n, mag? }] (Rucksack zuerst: er schafft Platz; mag = geladenes Magazin der Waffe)
// 0.99.79 Gregor: Bots starten im Gefecht mit Rucksack, Sturmgewehr ihrer Seite und 80 Schuss Reserve, Panzerfaust (N: RPG-7) mit 2 Geschossen, großem Medikit,
// Splitterschutzweste und Helm – nicht an die 4 Plätze der Spieler gebunden; in der Verwaltung abgewählte Einträge (aus) fehlen auch bei ihnen
export const BOT_START = { reserve: 80, geschosse: 2 };
export function botStartDinge(seite, aus = []) {
  const g = seite === 'n' ? 'ak' : 'gewehr', pz = seite === 'n' ? 'rpg7' : 'panzerfaust', darf = id => !aus.includes(id), dinge = [];
  for (const id of ['rucksack', g, pz, 'medikit', 'splitterweste', 'helm']) if (darf(id)) dinge.push(WAFFEN[id] ? { id, n: 1, mag: WAFFEN[id].magazin } : { id, n: 1 });
  if (darf(g)) dinge.push({ id: 'mun_' + WAFFEN[g].munition, n: BOT_START.reserve });
  if (darf(pz)) dinge.push({ id: 'mun_' + WAFFEN[pz].munition, n: BOT_START.geschosse });
  return dinge;
}
export function startDinge(wahl) {
  const dinge = [], mun = {}, waffen = wahl.filter(istWaffe), munMal = wahl.filter(id => id === 'munition').length;
  if (wahl.includes('rucksack')) dinge.push({ id: 'rucksack', n: 1 });
  for (const id of wahl) {
    const e = NACH_ID.get(id); if (!e || id === 'rucksack' || id === 'munition') continue;
    if (istWaffe(id)) { dinge.push({ id, n: 1, mag: WAFFEN[id].magazin }); if (e.reserve) mun[WAFFEN[id].munition] = (mun[WAFFEN[id].munition] ?? 0) + e.reserve; if (UNTERLAUF[id]) mun[WAFFEN[UNTERLAUF[id]].munition] = 4; }
    else dinge.push({ id, n: e.n ?? 1 });
  }
  for (const id of waffen) mun[WAFFEN[id].munition] = (mun[WAFFEN[id].munition] ?? 0) + munMal * munitionFuer(id);
  if (munMal && !waffen.length) mun.gewehr = (mun.gewehr ?? 0) + munMal * 30;   // Munition ohne Waffe: für das Gewehr, das man findet
  for (const [art, n] of Object.entries(mun)) if (n > 0) dinge.push({ id: 'mun_' + art, n });
  return dinge;
}
