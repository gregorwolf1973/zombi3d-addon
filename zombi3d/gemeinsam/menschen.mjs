// Menschen und Zivilverkehr (0.32.0): was Server und Client gemeinsam wissen müssen.
// Figuren: client/modelle/menschen/<name>.glb (Microsoft Rocketbox, MIT; tools/menschen_bauen.mjs); Netz-Feld `typ` = Index.
// hoehe = Höhe des Modells in m (samt Haar, wie in der GLB); farben = weitere Farben des Oberteils (sRGB) für doppelte Gestalten, Netz-Feld `farbe`: 0 = Original, 1… = farben[farbe − 1].
export const MENSCH_ARTEN = [
  { name: 'mann_polo', hoehe: 1.824, farben: [0x4f74a6, 0x5f8a55, 0xa8423c, 0xc2a24a, 0x6a6f78], leicht: true },
  { name: 'mann_sakko', hoehe: 1.807, farben: [0x39507a, 0x6b4a33, 0x55603f, 0x3c3c42, 0x7a3b3b] },
  { name: 'mann_weste', hoehe: 1.812, farben: [0x59683f, 0x34486b, 0x8a3f33, 0x4a4a4e, 0xb08a3e] },
  { name: 'mann_shirt', hoehe: 1.831, farben: [0x2f4f86, 0x3f6b46, 0x45464c, 0xb5902f, 0x5b3f74], leicht: true },
  { name: 'mann_jeansjacke', hoehe: 1.807, farben: [0x2e2f33, 0x5c4a36, 0x4d5a3c, 0x7c3030, 0x8b8f96] },
  { name: 'mann_pullunder', hoehe: 1.806, farben: [0x4a6290, 0x5d7d4d, 0x8d4a45, 0x9b7b4c, 0x6d5688] },
  { name: 'frau_bluse', hoehe: 1.743, farben: [0x5f8fc0, 0x6fa383, 0xd9d2c4, 0x8a5aa0, 0xc7a23f], leicht: true },
  { name: 'frau_pulli', hoehe: 1.735, farben: [0x8c3b4c, 0x3f5c88, 0x4f7a5a, 0xc08b3a, 0x55535a] },
  { name: 'frau_lederjacke', hoehe: 1.766, farben: [0x28282b, 0x6e2a2c, 0x34442f, 0x2c3a55, 0x9a7650] },
  { name: 'frau_strickjacke', hoehe: 1.735, farben: [0x7e2f37, 0x34507a, 0x47664a, 0x56555b, 0xa07c3c] },
  { name: 'frau_kapuze', hoehe: 1.727, farben: [0x7a2633, 0x2b4a7c, 0x3d6140, 0x6b6e76, 0x6a3d7c] },
  { name: 'frau_cardigan', hoehe: 1.744, farben: [0x8f4650, 0x53749c, 0x6a8a5e, 0x77737c, 0xc2953f] },
  // 0.48.0: Bundeswehr in Flecktarn – nur als Zombies (soldat: nie als lebender Mensch der Stadt), ohne Farbvarianten
  { name: 'soldat_m5', hoehe: 1.826, farben: [], soldat: true },
  { name: 'soldat_m6', hoehe: 1.818, farben: [], soldat: true },
  // 25.12. Gregor (Auswahl Nr. 34 und 48): nur in den Gebieten `nur`; ohne eigene Zombie-Art, verwandelt sehen sie aus wie Figur `wie`. Mehr als 16 Arten passen nicht ins Netzfeld `aus` (gestaltCode)
  { name: 'mann_jackett', hoehe: 1.821, farben: [0x34435c, 0x5a4632, 0x4b5340, 0x3a3a3e, 0x6b4a3c], nur: ['kertsch', 'wetrowsk'], wie: 1 },
  { name: 'frau_strickkleid', hoehe: 1.736, farben: [0x5e2c33, 0x35435e, 0x41503c, 0x4c4a50, 0x7a6448], nur: ['kertsch', 'wetrowsk'], wie: 11 },
];
// 26.12. Gregor: „welche passen zu Kertsch?“ – arme, alte Hafenstadt: dort tragen alle gedeckte Farben (Grau, Braun, Oliv, verblichenes Blau, Weinrot) statt der Originale.
// Netzfeld `farbe` = farben.length + 1 + Nummer in dieser Liste (höchstens 9, sonst passt gestaltCode nicht mehr in 8 Bit)
export const GEDECKT = Object.freeze([0x5a5a58, 0x3b3b3e, 0x5b4634, 0x43352a, 0x55563a, 0x6f654b, 0x566778, 0x34404f, 0x5c2b30]);
export const GEDECKT_LEVEL = Object.freeze(['kertsch', 'wetrowsk']), WINTER_LEVEL = Object.freeze(['wetrowsk']);   // WINTER_LEVEL: niemand in kurzen Ärmeln (leicht) im Schnee
export const farbton = (typ, farbe) => (farbe > 0 ? MENSCH_ARTEN[typ].farben[farbe - 1] ?? GEDECKT[farbe - 1 - MENSCH_ARTEN[typ].farben.length] : undefined);
export const ZIVIL_ARTEN = MENSCH_ARTEN.map((a, i) => i).filter(i => !MENSCH_ARTEN[i].soldat && !MENSCH_ARTEN[i].nur);   // Indizes der Menschen, die lebend in der Stadt vorkommen
// … und im Gebiet level (gemeinsam/levelkatalog.mjs id): dazu die Figuren, die es nur dort gibt
export const zivilArten = level => MENSCH_ARTEN.map((a, i) => i).filter(i => !MENSCH_ARTEN[i].soldat && (!MENSCH_ARTEN[i].nur || MENSCH_ARTEN[i].nur.includes(level)) && !(MENSCH_ARTEN[i].leicht && WINTER_LEVEL.includes(level)));
export const MENSCH_ANIM = ['stehen', 'gehen', 'rennen', 'getroffen', 'liegen', 'ducken', 'deckung', 'kauern', 'aufschauen', 'aufschauen_tief',
  'sitzen', 'sitzreden', 'reden', 'zuhoeren', 'kopfschuetteln', 'nicken', 'telefonieren', 'tragen', 'ernten', 'giessen', 'humpeln'];   // Netz: Index (wie die Clip-Namen der Modelle; 'ducken' und 0.86.0 'deckung' (Bauchlage, Hände über dem Kopf), 23.12. 'kauern', 'aufschauen' und 'aufschauen_tief' (Bewohner im Versteck, client/kauern.mjs) entstehen beim Laden aus 'stehen')
export const MA = Object.fromEntries(MENSCH_ANIM.map((n, i) => [n, i]));
// Kennungen von Menschen als Ziel der Zombies ('~m…' zu Fuß, '~f…' am Steuer); Sitzungs-IDs von Spielern beginnen nie mit '~'
export const istMensch = id => typeof id === 'string' && id[0] === '~';
// 0.53.0 Bundeswehr-Wachen als Ziel der Zombies ('~w<Nummer>', server/militaer.mjs): wie Menschen, aber eigene Treffer-Rechnung
export const istWache = id => istMensch(id) && id[1] === 'w';
// 0.81.0 feindliche Soldaten als Ziel der Soldaten der anderen Seite ('~s<Zombie-Id>', server/raum.mjs)
export const istSoldatZiel = id => istMensch(id) && id[1] === 's';

// Gestalt eines neuen Menschen: belegt = alle sichtbaren Menschen und verwandelten Menschen [{ typ, farbe }]. Gewählt wird die bisher seltenste Figur (bei 12 Menschen
// also jede genau einmal) mit ihrer ersten freien Farbe – so sehen nie zwei völlig gleich aus. Erst wenn alle Farben vergeben sind (weit über der Höchstzahl), wiederholt sich eine.
export function gestaltWaehlen(belegt, rnd = Math.random, arten = ZIVIL_ARTEN, level = null) {
  const zahl = MENSCH_ARTEN.map(() => 0), farben = MENSCH_ARTEN.map(() => new Set());
  for (const m of belegt) if (zahl[m.typ] !== undefined) { zahl[m.typ]++; farben[m.typ].add(m.farbe ?? 0); }
  const gedeckt = GEDECKT_LEVEL.includes(level), frei = i => GEDECKT.map((_, n) => MENSCH_ARTEN[i].farben.length + 1 + n).filter(f => !farben[i].has(f));
  let kand = arten.filter(i => (gedeckt ? frei(i).length > 0 : farben[i].size <= MENSCH_ARTEN[i].farben.length));
  if (!kand.length) kand = arten.slice();
  const min = Math.min(...kand.map(i => zahl[i])), l = kand.filter(i => zahl[i] === min), typ = l[Math.floor(rnd() * l.length)];
  if (gedeckt) { const l2 = frei(typ), l3 = l2.length ? l2 : [MENSCH_ARTEN[typ].farben.length + 1]; return { typ, farbe: l3[Math.floor(rnd() * l3.length)] }; }
  let farbe = 0; while (farbe < MENSCH_ARTEN[typ].farben.length && farben[typ].has(farbe)) farbe++;
  return { typ, farbe: farben[typ].has(farbe) ? 0 : farbe };
}
// Gestalt eines verwandelten Menschen als eine Zahl im Zombie-Zustand (Netzfeld `aus`, uint8): 0 = gewöhnlicher Zombie
export const gestaltCode = (typ, farbe = 0) => 1 + typ * 16 + farbe;
export const gestaltAus = code => (code > 0 && MENSCH_ARTEN[(code - 1) >> 4] ? { typ: (code - 1) >> 4, farbe: (code - 1) & 15 } : null);

// Darstellung (client/menschenklient.mjs): Wie oft wird die Bewegung eines Menschen im Abstand d gerechnet? 0 = gar nicht, 1 = jedes Bild, n = jedes n-te
export const MENSCH_WEIT = 130;   // m: weiter weg wird nicht gezeichnet
export const MENSCH_FERN = 16, MENSCH_NAH = 14;   // m: ab FERN das vereinfachte Netz, zurück erst unter NAH (gegen Flackern; mal Detailfaktor der Grafikstufe)
const NAH = 25, MITTEL = 55;
export function menschTakt(d, imBild, faktor = 1) {
  if (d > MENSCH_WEIT || (!imBild && d > 8)) return 0;
  return d < NAH * faktor ? 1 : d < MITTEL * faktor ? 2 : 8;
}
