// 19.12. Gregor: „A400M … landen und entladen“ – ein Airbus A400M der Luftwaffe landet einmal pro Runde auf einer Wiese hinter der eigenen Linie,
// öffnet Heckklappe und Rampe, lädt Verstärkung (Soldaten laufen heraus) und Nachschub (Paletten) aus, wendet und startet wieder.
// Der Feind schießt Fliegerfäuste; der A400M wirft Täuschkörper, Treffer zeigen Rauch, er stürzt nicht ab (Gregor 19.12.).
// Der ganze Ablauf hängt nur von der Zeit seit dem Anflugbeginn ab (flugLage): Server (server/transportflug.mjs) und Bildschirm
// (client/a400mklient.mjs) rechnen dieselbe Lage, der Server schickt nur die Uhr.
// Modell: client/modelle/fahrzeuge/a400m.glb aus „Airbus A400M Atlas – ZM403“ von mgg8 (CC0), umgebaut mit tools/a400m_bauen.mjs
// (Kennzeichen Luftwaffe, Knoten rampe/heckklappe mit Gelenk, propeller_0..3 drehbar um z, Bug +z, Räder bei y 0).

// Landebahn je Level: Mitte (x, z), Richtung (rad, mathematisch von +x nach +z), Länge und Breite in m.
// Königsdorf: 800 m Wiese, frei von Häusern, Bäumen, Straßen und allem aus verteidigung.json (gesucht am 19.12., höchstens 0,23 m uneben).
// Wird die Verteidigung neu erzeugt (tools/lvl2_verteidigung.py), muss dieses Rechteck frei bleiben (tests/transportflug.test.mjs prüft es).
export const LANDEBAHN = {
  koenigsdorf: { x: -225, z: 500, winkel: 35 * Math.PI / 180, lang: 800, breit: 45, seite: -1 },   // seite: zu welcher Seite der A400M im Bogen wendet (±1)
  // 24.12. Kertsch (Gregor: „einfliegen mit A400M und Panzer etc. kommen auch mit A400M“): unbefestigter Streifen neben der Basis (tools/lvl3_quelle.py BAHN, frei von Bäumen).
  // Anflug von Westen, kurze Landung (mass: eigene Werte statt A400), damit er auf Höhe des Safehouse steht und nicht an der Front; Heck nach Westen, vom Feind weg.
  // 24.12. Gregor: „Je 2 Puma und 16 Soldaten, die ihren eigenen Auftrag haben … 2 A400M hintereinander, dann nochmal 2“: wellen [[s ab Rundenbeginn, Maschinen], …], die nächste
  // kommt `zwischen` s nach dem Abflug der vorigen; vorposten: jeder Trupp (mass.soldaten Mann) bekommt einen Auftrag (server/vorposten.mjs)
  // ankunft s bis zum ersten Flug je Runde; ohne wellen: fluege je Runde, wieder s dazwischen; fracht: je Flug ein Fahrzeug (im Wechsel; der Leopard ist für den A400M zu schwer);
  // einflug: beim Beginn des Gebiets (Runde 1) sitzen die Spieler selbst in der ersten Maschine; ort: Wort im Funk
  kertsch: { x: -528.66, z: 235, winkel: 210 * Math.PI / 180, lang: 480, breit: 36, seite: -1, ort: 'den Landestreifen', ankunft: 25, wellen: [[25, 2], [1225, 2]], zwischen: 15, vorposten: true, fracht: ['puma'], einflug: true,
    mass: { soldaten: 16, anflugWeg: 1700, anflugV: 54, aufsetzen: 20, bremsen: 6.5, startBeschl: 5.2, abhebenV: 50, bogenR: 9, entladenS: 52, soldatenS: 14, palettenS: 22, palettenQuer: 12 } },
};

// Takte und Maße:
//  anflugWeg m vor dem Aufsetzen, gleit rad Gleitwinkel, anflugV m/s, aufsetzen m hinter dem Bahnanfang, bremsen m/s² beim Ausrollen
//  klappeS/rampeS s Öffnen (Klappe zuerst, dann Rampe), entladenS s mit offener Rampe, wendenS s für 180° auf der Stelle
//  startBeschl m/s², abhebenV m/s, steigen rad, abflugWeg m bis zum Verschwinden, nickAnflug/nickStart rad Nase hoch
//  rampeWinkel/klappeWinkel rad: offen (Drehung um x am Knoten; Rampe nach unten bis auf den Boden, Klappe nach oben in den Rumpf)
//  ankunft s nach Rundenbeginn (einmal pro Runde), soldaten Zahl der Verstärkung, paletten Zahl der Nachschubpaletten
export const A400 = {
  anflugWeg: 2600, gleit: 3 * Math.PI / 180, anflugV: 62, aufsetzen: 80, bremsen: 5,
  klappeS: 3, rampeS: 6, entladenS: 70, wendenS: 26,
  startBeschl: 3.6, abhebenV: 52, steigen: 7 * Math.PI / 180, abflugV: 70, abflugWeg: 3200,
  nickAnflug: 0.05, nickStart: 0.12,
  rampeWinkel: -0.575, klappeWinkel: 0.45,   // 20.12. Gregor: Rampe bis auf den Boden (Kante bei y ≈ 0, Gelenk am Laderaumboden seit dem Gelenkknoten im Modell)
  ankunft: 240, soldaten: 8, paletten: 3,
  bogenR: 16, spannweite: 42.4, kistenAbstand: 3,   // 20.12. Gregor: Wendebogen am Boden (Radius m der Mittellinie des Bogens), Flügelspannweite, Mindestabstand zu den Kisten
  soldatenS: 2, palettenS: 8, palettenQuer: 0,   // s nach dem Öffnen: erste Soldaten, Paletten; Paletten so viel m zur Seite, die dem Wendebogen gegenüberliegt
  heck: -16, rampeEnde: -8.3,   // m hinter der Modellmitte: Heckspitze, Ende der offenen Rampe am Boden (Ausstiegspunkt)
};

// Laderaum im Modell (tools/a400m_bauen.mjs LADERAUM/RAMPE): Bodenhöhe, Gelenk der Rampe, vorderes Ende, halbe Breite (m)
export const LADERAUM = { boden: 1.45, kante: -2.5, vorn: 12.5, halb: 2.3 };
const massAlt = new Map();
export function mass(L) { if (!L?.mass) return A400; let m = massAlt.get(L); if (!m) massAlt.set(L, m = { ...A400, ...L.mass }); return m; }   // Takte und Maße dieser Bahn

// 25.12. Gregor: „Wenn Wracks den Weg versperren, könnte der A400M daneben landen?“ – dieselbe Bahn um [quer, weiter in Landerichtung] m versetzt,
// die nächste zuerst; welche frei ist, entscheidet server/landebahn.mjs, übertragen wird die Nummer der Spur. Quer sind es wenige Meter, weil Panzer und Bäume am Rand stehen
export const SPUREN = [0, 45, 90].flatMap(p => [0, 7, -7, 14, -14].map(q => [q, p])).sort((a, b) => Math.abs(a[0]) + a[1] * 0.3 - Math.abs(b[0]) - b[1] * 0.3);
const spurAlt = new Map();
export function versetzt(L, n = 0) {
  if (!L || !SPUREN[n]?.some(v => v)) return L ?? null; let m = spurAlt.get(L); if (!m) spurAlt.set(L, m = new Map());
  let v = m.get(n); if (!v) { const [q, p] = SPUREN[n], ux = Math.cos(L.winkel), uz = Math.sin(L.winkel); m.set(n, v = { ...L, x: L.x - uz * q - ux * p, z: L.z + ux * q - uz * p, spur: n }); } return v;
}
// Durchstarten: s bis zur vollen Steigung, m bis sie verschwunden ist, s vor dem Aufsetzen ist der letzte Augenblick dafür
export const DURCH = { hoch: 4, weg: 2600, spaetestens: 9 };

const glatt = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

// Zeitplan in s ab Anflugbeginn (alle Abschnitte hintereinander)
export function zeitplan(b = A400) {
  const ausrollWeg = b.anflugV * b.anflugV / (2 * b.bremsen), ausrollS = b.anflugV / b.bremsen;
  const anflugS = b.anflugWeg / b.anflugV, oeffnenS = b.klappeS + b.rampeS;
  const startS = b.abhebenV / b.startBeschl, startWeg = b.abhebenV * b.abhebenV / (2 * b.startBeschl);
  const t = { anflug: 0 }; let s = anflugS;
  t.ausrollen = s; s += ausrollS; t.oeffnen = s; s += oeffnenS; t.entladen = s; s += b.entladenS; t.schliessen = s; s += oeffnenS;
  t.wenden = s; s += b.wendenS; t.startlauf = s; s += startS; t.abflug = s; s += b.abflugWeg / b.abflugV; t.ende = s;
  return { ...t, ausrollWeg, startWeg, anflugS, ausrollS, startS };
}

// Lage zur Zeit t (s ab Anflugbeginn) auf der Bahn L (LANDEBAHN[...]); boden(x, z) = Geländehöhe.
// → { phase, x, y, z, w (Gierwinkel wie im Spiel: atan2(dx, dz) der Nase), nick (Nase hoch +), roll, v (m/s), rampe/klappe (0–1 offen), prop (0–1 Drehzahl) }
// null vor dem Anflug und nach dem Ende
// durch: s ab Anflugbeginn, zu denen sie durchgestartet ist (Bahn nicht frei), sonst null
export function flugLage(t, L, boden, b = mass(L), durch = null) {
  const Z = zeitplan(b); if (!L || t < 0 || t >= Z.ende) return null;
  if (durch != null && t >= durch) {   // Sinken weich in Steigen überführen, geradeaus weiter
    const u = t - durch, weg = b.anflugV * u; if (weg > DURCH.weg) return null;
    const a = flugLage(durch - 0.1, L, boden, b), e = flugLage(durch - 1e-4, L, boden, b), v0 = (e.y - a.y) / 0.1, v1 = b.anflugV * Math.tan(b.steigen), x = u / DURCH.hoch, F = x < 1 ? x ** 3 - x ** 4 / 2 : x - 0.5, k = glatt(u / 3);
    return { ...e, phase: 'durchstarten', x: e.x + Math.sin(e.w) * weg, z: e.z + Math.cos(e.w) * weg, y: e.y + v0 * u + (v1 - v0) * DURCH.hoch * F, nick: e.nick + (b.nickStart - e.nick) * k };
  }
  const ux = Math.cos(L.winkel), uz = Math.sin(L.winkel);   // Landerichtung: vom Ende e1 zum Anfang e0, also -u
  const e1 = { x: L.x + ux * L.lang / 2, z: L.z + uz * L.lang / 2 };
  const nx = -uz * (L.seite ?? 1), nz = ux * (L.seite ?? 1);   // Seitenrichtung des Wendebogens (quer zur Bahn)
  const an = (s, q = -b.bogenR) => ({ x: e1.x - ux * s + nx * q, z: e1.z - uz * s + nz * q });   // s m hinter dem Bahnanfang (e1) in Landerichtung, q m seitlich: Landebahn liegt bogenR vor der Mitte, der Startlauf bogenR dahinter (20.12.)
  const wLand = Math.atan2(-ux, -uz), wStart = Math.atan2(ux, uz);
  const tp = an(b.aufsetzen), y0 = boden(tp.x, tp.z), halt = b.aufsetzen + Z.ausrollWeg;
  const lage = (phase, p, y, w, nick, v, extra = {}) => ({ phase, x: p.x, y, z: p.z, w, nick, roll: 0, v, rampe: 0, klappe: 0, prop: 1, ...extra });
  if (t < Z.ausrollen) {   // Anflug: gerade Gleitbahn, die letzten 6 s abgefangen
    const rest = (Z.ausrollen - t) * b.anflugV, p = an(b.aufsetzen - rest), fang = glatt(1 - (Z.ausrollen - t) / 6);
    const y = y0 + Math.tan(b.gleit) * rest * (1 - 0.6 * fang);
    return lage('anflug', p, y, wLand, b.nickAnflug + 0.04 * fang, b.anflugV);
  }
  if (t < Z.oeffnen) {   // Ausrollen mit Umkehrschub
    const u = t - Z.ausrollen, s = b.aufsetzen + b.anflugV * u - b.bremsen * u * u / 2, p = an(s);
    return lage('ausrollen', p, boden(p.x, p.z), wLand, b.nickAnflug * glatt(1 - u / 1.5), Math.max(0, b.anflugV - b.bremsen * u), { prop: 1 });
  }
  const ph = an(halt), yh = boden(ph.x, ph.z);
  if (t < Z.wenden) {   // Klappe auf, Rampe ab, entladen, schließen
    const u = t - Z.oeffnen, zu = t - Z.schliessen, oS = b.klappeS + b.rampeS;
    let klappe = glatt(u / b.klappeS), rampe = glatt((u - b.klappeS) / b.rampeS);
    if (zu > 0) { rampe = 1 - glatt(zu / b.rampeS); klappe = 1 - glatt((zu - b.rampeS) / b.klappeS); }
    const phase = t < Z.entladen ? 'oeffnen' : t < Z.schliessen ? 'entladen' : 'schliessen';
    return lage(phase, ph, yh, wLand, 0, 0, { rampe, klappe, prop: 0.45 + 0.1 * (zu > oS - 2 ? 1 : 0) });
  }
  if (t < Z.startlauf) {   // 20.12. Gregor: in einem weiten Bogen wenden (Halbkreis, Radius bogenR), damit er nicht durch die Kisten fährt
    const u = glatt((t - Z.wenden) / b.wendenS), th = Math.PI * u, R = b.bogenR, fx = -ux, fz = -uz;
    const p = { x: ph.x + R * (Math.sin(th) * fx + (1 - Math.cos(th)) * nx), z: ph.z + R * (Math.sin(th) * fz + (1 - Math.cos(th)) * nz) };
    const dw = Math.atan2(nx, nz) - wLand, sg = Math.sin(dw) >= 0 ? 1 : -1;   // Drehsinn der Nase zur Bogenseite
    const v = R * Math.PI * 6 * (u * (1 - u)) / b.wendenS;   // Bahngeschwindigkeit (Ableitung von glatt)
    return lage('wenden', p, boden(p.x, p.z), wLand + sg * th, 0, v, { prop: 0.7 });
  }
  if (t < Z.abflug) {   // Startlauf zurück Richtung Bahnanfang (auf der Parallelen, bogenR hinter der Mitte)
    const u = t - Z.startlauf, s = halt - b.startBeschl * u * u / 2, p = an(s, b.bogenR), dreh = glatt((u - (Z.startS - 2.5)) / 2.5);
    return lage('startlauf', p, boden(p.x, p.z), wStart, b.nickStart * dreh, b.startBeschl * u);
  }
  const u = t - Z.abflug, sAb = halt - Z.startWeg, weg = b.abhebenV * u + Math.min(u, 8) * (b.abflugV - b.abhebenV) / 2;
  const p = an(sAb - weg, b.bogenR), y = boden(an(sAb, b.bogenR).x, an(sAb, b.bogenR).z) + Math.tan(b.steigen) * (weg < 60 ? weg * weg / 120 : weg - 30);   // die ersten 60 m sanft ins Steigen
  return lage('abflug', p, y, wStart, b.nickStart, b.abflugV, { roll: 0 });
}

// Ausstiegspunkt hinter der offenen Rampe in Weltkoordinaten (für Soldaten und Paletten), aus einer Lage am Boden
export function rampenFuss(lage, b = A400, weiter = 0) {
  const s = b.rampeEnde - weiter, sx = Math.sin(lage.w), sz = Math.cos(lage.w);
  return { x: lage.x + sx * s, z: lage.z + sz * s, w: lage.w + Math.PI };
}

// Paletten nebeneinander 14 m hinter der Rampe (20.12.: weiter weg, der Wendebogen soll Abstand halten; vorher 8 m) (gleich auf Server und Bildschirm)
export function palettenOrte(l, n = A400.paletten, L = null) {
  const p = rampenFuss(l, A400, 14), qx = Math.cos(l.w), qz = -Math.sin(l.w), o = [], ab = mass(L).palettenQuer * freieSeite(l, L);
  for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 2.6 + ab; o.push({ x: p.x + qx * q, z: p.z + qz * q, w: l.w }); }
  return o;
}

// Seite des Stands, die dem Wendebogen gegenüberliegt: ±1 längs der Querrichtung (cos w, −sin w) der Maschine
export function freieSeite(l, L) { if (!L) return 1; const s = L.seite ?? 1, nx = -Math.sin(L.winkel) * s, nz = Math.cos(L.winkel) * s; return nx * Math.cos(l.w) - nz * Math.sin(l.w) > 0 ? -1 : 1; }
// Punkt an der Maschine: vor m nach vorn (Nase), quer m längs (cos w, −sin w)
export const anMaschine = (l, vor, quer = 0) => ({ x: l.x + Math.sin(l.w) * vor + Math.cos(l.w) * quer, z: l.z + Math.cos(l.w) * vor - Math.sin(l.w) * quer });
// 24.12. Höhe (m über dem Gelände), auf der ein Fahrzeug im Laderaum bzw. auf der offenen Rampe steht; außerhalb 0
export function laderaumHoehe(l, x, z) {
  const dx = x - l.x, dz = z - l.z, a = dx * Math.sin(l.w) + dz * Math.cos(l.w), q = dx * Math.cos(l.w) - dz * Math.sin(l.w), R = LADERAUM;
  if (Math.abs(q) > R.halb || a > R.vorn + 1 || a <= A400.rampeEnde) return 0;
  return a >= R.kante ? R.boden : R.boden * (a - A400.rampeEnde) / (R.kante - A400.rampeEnde);
}

// 20.12. Gregor: „Auf dem Flugfeld sollen keine Büsche sein, nur am Rand ein paar.“ Flugfeld = Landebahn samt Rollbreite des Wendebogens (Mittellinie ± bogenR
// + halbe Spannweite + 3 m) und 20 m Auslauf an den Enden. Innen fliegen alle Büsche/Blumen/Farne/Steine aus der Pflanzenliste (Gras bleibt), im äußeren Rand
// (12 m) bleibt jeder fünfte. Server (server/welt.mjs) und Bildschirm (client/welt.mjs) rufen dasselbe auf, damit beide dieselben Pflanzen haben.
export function flugfeldRechteck(L, b = A400) { return { halbLang: L.lang / 2 + 20, halbBreit: b.bogenR + b.spannweite / 2 + 3, rand: 12 }; }
// liegt der Punkt auf dem Flugfeld (Landebahn, Startlauf und Spannweite)? rand: zusätzliche Meter
export function aufFlugfeld(L, x, z, rand = 0) {
  if (!L) return false; const R = flugfeldRechteck(L, mass(L)), dx = x - L.x, dz = z - L.z, u = Math.cos(L.winkel), v = Math.sin(L.winkel); return Math.abs(dx * u + dz * v) < R.halbLang + rand && Math.abs(-dx * v + dz * u) < R.halbBreit + rand;
}
export function flugfeldPflanzenWeg(pflanzen, welt, b = null) {
  const liste = pflanzen?.p; if (!liste?.length || !welt) return 0;
  const key = Object.keys(LANDEBAHN).find(k => String(welt).includes(k)); if (!key) return 0;
  const L = LANDEBAHN[key], R = flugfeldRechteck(L, b ?? mass(L)), ux = Math.cos(L.winkel), uz = Math.sin(L.winkel), gras = new Set([7, 8]);
  const vorher = liste.length;
  for (let i = liste.length - 1; i >= 0; i--) {
    const p = liste[i], dx = p[0] - L.x, dz = p[1] - L.z, a = Math.abs(dx * ux + dz * uz), q = Math.abs(-dx * uz + dz * ux);
    if (a > R.halbLang || q > R.halbBreit || gras.has(p[2])) continue;
    const innen = a < R.halbLang - R.rand && q < R.halbBreit - R.rand;
    if (innen || ((Math.abs(Math.round(p[0] * 7.3 + p[1] * 3.1)) % 5) !== 0)) liste.splice(i, 1);
  }
  return vorher - liste.length;
}
