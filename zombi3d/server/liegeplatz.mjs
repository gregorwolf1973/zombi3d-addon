// 0.99.57 Liegende brauchen Platz (Gregor 8.12.: „liegende Bots stapeln sich“ – Wastl, Vroni, Sepp, Hias, Resi lagen ineinander).
// Ein Liegender ist rund 1,8 m lang, die Hüfte liegt am Spielerort (client/figur.mjs LIEGT_RUECK). Gerechnet wird mit einer Kapsel längs der
// Blickrichtung: seitlich LIEGE.quer, längs LIEGE.quer + 2 × LIEGE.halb Abstand von Mitte zu Mitte.
//  - Bots prüfen vor dem Hinlegen, ob der Fleck frei ist; sonst gehen sie zum nächsten freien Fleck und legen sich dort hin.
//  - Liegen zwei trotzdem ineinander (Ausweichen gescheitert, gleichzeitig hingelegt), kriecht der mit der höheren Nummer weg.
//  - Feindliche und eigene Soldaten (server/gegner_ki.mjs haltung) knien, wo schon einer liegt.
export const LIEGE = { halb: 0.6, quer: 1.0, ringe: [1.3, 2.3, 3.3, 4.3], zeit: 4, da: 0.3, radius: 0.35 };

// Liegen a und b (je { x, z, blick }) ineinander? Je drei Punkte auf der Körperachse, kleinster Abstand unter LIEGE.quer
export function liegenZuNah(a, b, quer = LIEGE.quer) {
  const sa = Math.sin(a.blick ?? 0), ca = Math.cos(a.blick ?? 0), sb = Math.sin(b.blick ?? 0), cb = Math.cos(b.blick ?? 0), q2 = quer * quer;
  if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 >= (quer + 2 * LIEGE.halb) ** 2) return false;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const dx = a.x + sa * i * LIEGE.halb - b.x - sb * j * LIEGE.halb, dz = a.z + ca * i * LIEGE.halb - b.z - cb * j * LIEGE.halb;
    if (dx * dx + dz * dz < q2) return true;
  }
  return false;
}

// Wer liegt in der Nähe von l (oder legt sich gleich dorthin)? Spieler und Bots; mit `soldaten` auch liegende Soldaten.
// vorrang = true: nur die, denen dieser Bot weichen muss (Menschen und Bots mit kleinerer Nummer)
function liegende(raum, sid, l, b, { soldaten = false, vorrang = false } = {}) {
  const aus = [], eb = l.ebene ?? 0, R2 = 8 * 8;
  for (const [s, q] of raum.lauf) {
    if (s === sid || q.unten || (q.ebene ?? 0) !== eb || (q.x - l.x) ** 2 + (q.z - l.z) ** 2 > R2) continue;
    const c = q.bot;
    if (c) {
      if (vorrang && c.nr > b.nr) continue;
      if (c.liegeAus?.p && c.nr < b.nr) aus.push({ x: c.liegeAus.p.x, z: c.liegeAus.p.z, blick: q.blick });   // er ist auf dem Weg zu seinem Fleck
      else if (c.lageWar || q.hingelegt || (c.nr < b.nr && c.willLiegen)) aus.push(q);
    } else if (q.hingelegt) aus.push(q);
  }
  if (soldaten && raum.zombies?.liste) for (const z of raum.zombies.liste.values()) if (z.soldat && z.hingelegt && !z.tot && (z.ebene ?? 0) === eb && (z.x - l.x) ** 2 + (z.z - l.z) ** 2 <= R2) aus.push(z);
  return aus;
}

// Nächster freier Fleck um l: Ringe von innen nach außen, zuerst quer zur Blickrichtung (so entsteht eine Schützenreihe)
function freierFleck(raum, l, blick, andere) {
  const k = raum.welt.kollision, eb = l.ebene ?? 0;
  for (const r of LIEGE.ringe) for (const w of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75, Math.PI / 4, -Math.PI / 4, Math.PI, 0]) {
    const p = { x: l.x + Math.sin(blick + w) * r, z: l.z + Math.cos(blick + w) * r, blick };
    if (k.blockiert(p.x, p.z, LIEGE.radius, eb) || !k.sichtfrei(l.x, l.z, p.x, p.z, eb)) continue;
    if (!andere.some(o => liegenZuNah(p, o))) return p;
  }
  return null;
}

// Je Tick in handeln() (server/bots.mjs), nachdem die Eingabe b.ein feststeht und bevor der Lagewechsel läuft
export function liegeplatzSchritt(raum, sid, l, b) {
  const will = b.willLiegen = b.ein.s === 2, jetzt = raum.bots.zeit;
  if (!will) { b.liegeAus = null; return; }
  if (b.lageT > 0) return;   // mitten im Hinlegen/Aufstehen
  const ich = { x: l.x, z: l.z, blick: b.ein.b ?? l.blick ?? 0 };
  if (b.lageWar) {   // liegt schon: nur das Sicherheitsnetz
    b.liegeAus = null;
    if (b.ein.dx || b.ein.dz) return;
    const o = liegende(raum, sid, l, b, { vorrang: true }).find(q => liegenZuNah(ich, q));
    if (!o) return;
    let dx = l.x - o.x, dz = l.z - o.z, n = Math.hypot(dx, dz);
    if (n < 0.05) { const w = b.nr * 2.4; dx = Math.sin(w); dz = Math.cos(w); n = 1; }   // genau aufeinander: feste Richtung je Bot
    b.ein.dx = dx / n; b.ein.dz = dz / n;   // kriecht weg (s bleibt 2)
    return;
  }
  const A = b.liegeAus;
  if (A?.aufgegeben > jetzt) return;   // kein freier Fleck gefunden oder nicht hingekommen: hier hinlegen
  const andere = liegende(raum, sid, l, b, { soldaten: true });
  if (A?.p) {
    const d = Math.hypot(A.p.x - l.x, A.p.z - l.z);
    if (d < LIEGE.da || !andere.some(o => liegenZuNah(ich, o))) { b.liegeAus = null; return; }   // angekommen bzw. schon frei: hinlegen
    if (jetzt > A.bis) { b.liegeAus = { aufgegeben: jetzt + 6 }; return; }
    b.ein.dx = (A.p.x - l.x) / d; b.ein.dz = (A.p.z - l.z) / d; b.ein.s = 0;   // gehen, Blick bleibt beim Feind
    return;
  }
  if (!andere.some(o => liegenZuNah(ich, o))) return;
  const p = freierFleck(raum, l, ich.blick, andere);
  if (!p) { b.liegeAus = { aufgegeben: jetzt + 6 }; return; }
  b.liegeAus = { p, bis: jetzt + LIEGE.zeit };
  b.ein.dx = (p.x - l.x) / Math.hypot(p.x - l.x, p.z - l.z); b.ein.dz = (p.z - l.z) / Math.hypot(p.x - l.x, p.z - l.z); b.ein.s = 0;
}

// Soldaten (Zombieliste): liegt an z' Platz schon einer? Dann kniet er (server/gegner_ki.mjs haltung)
export function soldatPlatzBelegt(z, alle) {
  for (const q of alle) if (q !== z && q.soldat && q.hingelegt && !q.tot && (q.ebene ?? 0) === (z.ebene ?? 0) && liegenZuNah(z, q)) return true;
  return false;
}
