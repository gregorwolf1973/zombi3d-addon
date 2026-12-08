// Abwechslung in den Räumen (P7): Möbelvarianten je Haus, zusätzliche Möbel, Kleinkram auf Möbeln, Trümmer nach Hauszustand.
// Läuft NACH der Grundaufstellung (innenmoebel.mjs) mit eigenem Zufall: Behälter und Grundmöbel bleiben, wo sie waren. Neue Möbel mit Kollision werden nur
// übernommen, wenn danach noch alle Ziele erreichbar sind.
import { MOEBEL } from './moebelkatalog.mjs';
import { stueckAus, stueck, stueckeUeberlappen, kreisTrifft } from './innenstuecke.mjs';
import { zustandAnwenden } from './innenzustand.mjs';
import { mulberry32, hashText } from './zufall.mjs';

// je Raumtyp: [Möbelart, Wahrscheinlichkeit]
const ZUSATZ = {
  flur: [['versteckschrank', 0.45], ['geheimregal', 0.3], ['bank', 0.4], ['werkbank', 0.25]],
  wohnzimmer: [['versteckschrank', 0.25], ['geheimregal', 0.35], ['stehlampe', 0.7], ['schreibtisch', 0.3], ['lautsprecher', 0.35], ['sessel', 0.3]],
  wohnkueche: [['geheimregal', 0.3], ['stehlampe', 0.4], ['hocker', 0.5]],
  kueche: [['hocker', 0.5], ['eimer', 0.25], ['kiste_offen', 0.2]],
  schlafzimmer: [['versteckschrank', 0.4], ['geheimregal', 0.25], ['stehlampe', 0.35], ['schreibtisch', 0.35], ['truhe', 0.4]],
  kinderzimmer: [['versteckschrank', 0.5], ['schreibtisch', 0.55], ['truhe', 0.5], ['karton', 0.3]],
  bad: [['dusche', 0.6], ['eimer', 0.4]],
  abstell: [['werkbank', 0.55], ['truhe', 0.4], ['eimer', 0.5], ['kiste_offen', 0.6]],
};
// Kleinkram auf Möbeln: Möbelart → [Wahrscheinlichkeit, Auswahl]
const AUF = {
  nachttisch: [0.7, ['tischlampe', 'tischlampe', 'buecher']], kommode: [0.7, ['tischlampe', 'radio', 'buecher', 'teddy']], couchtisch: [0.7, ['buecher', 'laptop', 'flasche']],
  schreibtisch: [0.95, ['laptop', 'bildschirm', 'buecher']], kschrank: [0.65, ['toaster', 'kaffeemaschine', 'mikrowelle', 'flasche']], esstisch: [0.45, ['flasche', 'buecher', 'radio']], werkbank: [0.7, ['flasche', 'radio', 'buecher']],
};
// Trümmer am Boden je Zustand: Stücke je Raum (Mittelwert), Auswahl
const TRUEMMER = { gepluendert: [0.9, ['bretter', 'flasche', 'karton_leer', 'buecher']], ausgebrannt: [1.1, ['bretter', 'bretter', 'karton_leer']], verbarrikadiert: [0.5, ['bretter', 'flasche']] };

const r3 = v => Math.round(v * 1000) / 1000;

// Barrieren (Deckung): je Zustand Wahrscheinlichkeit je Zimmertür und an der Haustür (innen), höchstens so viele je Geschoss. Seit 0.35.2 keine Zäune mehr
// (Barrikaden, Absperrungen), nur noch Kistenstapel, umgestürzte Tische und Fässer – und zwar mit dem Rücken an einer Wand, nie im Vorfeld einer Tür
// (2,2 m breit, 1,9 m tief), nie in der Bedienfläche eines Behälters (gueltig) und mit mindestens 0,6 m Abstand zu anderen Möbeln (kein enger Spalt).
export const ENGSTELLEN = { gepluendert: { tuer: 0.45, haustuer: 0.15, max: 3 }, ausgebrannt: { tuer: 0.35, haustuer: 0, max: 2 }, verbarrikadiert: { tuer: 0.75, haustuer: 0.9, max: 5 } };
const BARRIEREN = ['kistenstapel', 'kistenstapel', 'esstisch', 'fass', 'fass'];
export const BARRIERE_ABSTAND = 0.6, TUER_VORFELD = [1.1, 1.9];
function engstellen({ plan, rnd, gestellt, gueltig, eintragen, fehlende, kandidaten, wandNah }) {
  const e = ENGSTELLEN[plan.zustand]; if (!e) return;
  let zahl = 0;
  // Anlaufpunkte der Zombies bleiben frei: gerade vor und hinter jeder Tür sowie vor beiden Treppenenden (gemeinsam/innenwelt.mjs anlauf)
  const wege = [];
  for (const t of plan.tueren) for (const s of [-1, 1]) for (const d of [0.5, 0.9, 1.3]) wege.push([t.x + s * t.nx * d, t.z + s * t.nz * d]);
  const T = plan.treppe; if (T) for (const s of [-1, 1]) for (const d of [0.5, 0.9, 1.3, 1.7]) wege.push([T.x + s * T.ux * (T.L / 2 + d), T.z + s * T.uz * (T.L / 2 + d)]);
  const vorfelder = plan.tueren.map(t => stueck(t.x, t.z, -t.nz, t.nx, TUER_VORFELD[0], TUER_VORFELD[1]));
  const zwischen = new Map();   // Kandidaten je Art und Raum (einmal berechnet, jeder Treffer wird vor dem Stellen noch einmal geprüft)
  const liste = (art, ri) => { const k = art + '#' + ri; if (!zwischen.has(k)) zwischen.set(k, kandidaten(art, ri, true).filter(c => wandNah(art, c.x, c.z, c.w) && !vorfelder.some(v => stueckeUeberlappen(c.st, v, 0)))); return zwischen.get(k); };
  const tueren = [...plan.tueren].sort((a, b) => (b.haus ? 1 : 0) - (a.haus ? 1 : 0));
  for (const t of tueren) {
    if (zahl >= e.max || rnd() >= (t.haus ? e.haustuer : e.tuer)) continue;
    const raeumeDa = [t.r1, t.r2].filter(r => r >= 0 && r < plan.raeume.length);
    let da = false;
    for (let v = 0; v < 40 && !da; v++) {
      const art = BARRIEREN[Math.floor(rnd() * BARRIEREN.length)], ri = raeumeDa[Math.floor(rnd() * raeumeDa.length)];
      const nah = liste(art, ri).filter(c => Math.hypot(c.x - t.x, c.z - t.z) < 7); if (!nah.length) continue;
      const c = nah[Math.floor(rnd() * nah.length)];
      if (!gueltig(art, c.x, c.z, c.w, ri, 0, BARRIERE_ABSTAND)) continue;
      const g = eintragen(art, ri, { x: c.x, z: c.z, w: c.w }, art === 'esstisch' ? { u: rnd() < 0.5 ? 1 : -1 } : {});   // umgestürzter Tisch als Deckung
      if (wege.some(([px, pz]) => kreisTrifft(g.stk, px, pz, 0.5)) || fehlende().length) { gestellt.splice(gestellt.indexOf(g), 1); continue; }
      if (art === 'kistenstapel') gestellt.push({ art: 'kiste_oben', x: g.x, z: g.z, w: g.w + 0.3, y: MOEBEL.kistenstapel.h, stk: null, raum: ri, deko: true });
      da = true; zahl++;
    }
  }
}

export function raeumeAusstatten(k) {
  const { plan, gestellt, kandidaten, gueltig, eintragen, fehlende, raeume, maskeW, wandNah } = k;
  const salz = plan.id + (plan.istOg ? '#o' : '');
  const rnd = mulberry32(hashText(salz + '#mehr')), wahl = l => l[Math.floor(rnd() * l.length)];
  const echt = !plan.halle;
  // 1. Zusatzmöbel
  if (echt) plan.raeume.forEach((r, ri) => {
    for (const [art, p] of ZUSATZ[r.typ] ?? []) {
      if (rnd() >= p) continue;
      const l = kandidaten(art, ri); if (!l.length) continue;
      const g = eintragen(art, ri, wahl(l));
      if (fehlende().length) { gestellt.pop(); continue; }
      if (art === 'schreibtisch') {   // Stuhl davor
        const c = { x: g.x + Math.sin(g.w) * 0.65, z: g.z + Math.cos(g.w) * 0.65, w: g.w + Math.PI };
        if (gueltig('buerostuhl', c.x, c.z, c.w, ri)) eintragen('buerostuhl', ri, c);
      }
    }
  });
  // Kinderzimmer: Einzelbett statt Doppelbett (schmaler, an derselben Stelle)
  for (const g of gestellt) if (g.art === 'bett' && plan.raeume[g.raum]?.typ === 'kinderzimmer') { g.art = 'einzelbett'; g.stk = stueckAus(g.x, g.z, g.w, MOEBEL.einzelbett.b, MOEBEL.einzelbett.t); }

  // 2. Zustand des Hauses: umkippen, kaputt
  zustandAnwenden(gestellt, plan.zustand, mulberry32(hashText(salz + '#extra')), art => MOEBEL[art].behaelter);

  // 3. Engstellen: Barrieren neben den Türen (geplündert, ausgebrannt, verbarrikadiert) – nur wenn danach alles erreichbar bleibt
  if (echt) engstellen({ plan, rnd, gestellt, gueltig, eintragen, fehlende, kandidaten, wandNah });
  // 4. Kleinkram auf Möbeln, die noch stehen
  const brand = plan.zustand === 'ausgebrannt', los = plan.zustand === 'gepluendert' ? 0.45 : brand ? 0.3 : 1;
  for (const g of [...gestellt]) {
    const a = AUF[g.art]; if (!a || g.u || rnd() >= a[0] * los) continue;
    const art = wahl(a[1]), m = MOEBEL[art], h = MOEBEL[g.art], spiel = Math.max(0, (h.b - m.b) / 2 - 0.04), q = (rnd() * 2 - 1) * spiel, c = Math.cos(g.w), s = Math.sin(g.w);
    gestellt.push({ art, x: g.x + c * q, z: g.z - s * q, w: g.w + (rnd() - 0.5) * 0.6, y: h.h, stk: null, raum: g.raum, deko: true, k: brand ? 1 : undefined });
  }
  // 5. Boden: Spielzeug im Kinderzimmer, Fußmatte hinter der Haustür, Trümmer
  const boden = (art, ri) => {   // freie Stelle im Raum (ohne Kollision, darf nicht in anderen Möbeln liegen)
    const r = raeume[ri], pts = plan.raeume[ri].polys.flat(); if (!pts.length || !r) return;
    const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), z0 = Math.min(...pts.map(p => p[1])), z1 = Math.max(...pts.map(p => p[1]));
    for (let v = 0; v < 14; v++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), w = rnd() * Math.PI * 2;
      if (!maskeW(x, z) || !gueltig(art, x, z, w, ri, 0.15)) continue;
      gestellt.push({ art, x: r3(x), z: r3(z), w: r3(w), stk: null, raum: ri, deko: true }); return;
    }
  };
  plan.raeume.forEach((r, ri) => {
    if (r.typ === 'kinderzimmer' && rnd() < 0.7) boden('teddy', ri);
    const t = TRUEMMER[plan.zustand]; if (t) for (let n = Math.floor(t[0]) + (rnd() < t[0] % 1 ? 1 : 0); n > 0; n--) boden(wahl(t[1]), ri);
  });
  const ht = plan.tueren.find(t => t.haus);
  if (ht && echt && rnd() < 0.6) { const x = ht.x - ht.nx * 0.6, z = ht.z - ht.nz * 0.6; if (maskeW(x, z)) gestellt.push({ art: 'fussmatte', x: r3(x), z: r3(z), w: r3(Math.atan2(ht.nx, ht.nz)), stk: null, raum: 0 }); }

  // 6. Variante je Haus und Möbelart (ein Haus hat einen Stil)
  for (const g of gestellt) {
    const v = MOEBEL[g.art].varianten; if (!v) continue;
    const m = v[hashText(plan.id + '#' + g.art) % v.length]; if (m !== MOEBEL[g.art].modell) g.v = m;
  }
}
