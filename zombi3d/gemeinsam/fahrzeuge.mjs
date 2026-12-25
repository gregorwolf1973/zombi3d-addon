// Fahrzeuge der Welt (0.11.0): Art → Modell und echte Maße (Länge l, Breite b, Höhe h in m). Server UND Client: Kollision (Hindernisse), Deckung bei Schüssen (bis h),
// Darstellung (client/weltobjekte.mjs, Modell client/modelle/fahrzeuge/<art>.glb, gebaut von tools/fahrzeuge_bauen.mjs). Die Autoliste steht in client/welt/behaelter.json
// (`autos`: x, z, w, typ, art); fehlt `art`, wählt `fahrzeugArt` ein ziviles Auto (fest je Index). Sonderfahrzeuge setzt tools/fahrzeuge_platzieren.mjs.
export const FAHRZEUGE = {
  opel: { l: 4.4, b: 1.8, h: 1.45, zivil: true },
  limousine: { l: 4.47, b: 1.85, h: 1.4, zivil: true },   // 0.62.0 BMW E46
  passat: { l: 4.77, b: 1.9, h: 1.47, zivil: true },
  octavia: { l: 4.69, b: 1.9, h: 1.46, zivil: true },
  golf: { l: 4.15, b: 1.85, h: 1.36, zivil: true },   // 0.64.0 Golf R32 (vorher Golf 7)
  sprinter: { l: 5.93, b: 2.0, h: 2.55, zivil: true },
  stufenheck: { l: 4.85, b: 1.88, h: 1.46, zivil: true },   // 16.12. Auto mit Türen und Kofferraum zum Öffnen (tools/tuerautos_bauen.mjs, client/autotueren.mjs)
  rostlaube: { l: 4.4, b: 1.85, h: 1.4, zivil: true },   // 16.12. altes Wrack mit offener Haube, nicht fahrbar
  // Russische Wagen, nur Kertsch (gemeinsam/krimautos.mjs, Modelle tools/krimautos_bauen.mjs); Breite ohne Spiegel
  lada: { l: 4.15, b: 1.8, h: 1.54, zivil: true },   // Lada 2107
  buchanka: { l: 4.36, b: 2.0, h: 2.06, zivil: true },   // UAZ-452
  wolga: { l: 4.74, b: 1.82, h: 1.52, zivil: true },   // GAZ-24
  wolgabock: { l: 4.74, b: 1.82, h: 1.52, zivil: true },   // ausgeschlachtete Wolga ohne Hinterräder auf Böcken, nicht fahrbar
  bwpkw: { l: 4.77, b: 1.9, h: 1.47, seite: 'bw' },   // 0.99.1 Bundeswehr-Geländewagen: getarnter Passat (tools/bwpkw_bauen.mjs); NICHT zivil (kein Zivilverkehr), steht im Hinterland und braucht keinen Schlüssel (Klasse lkw)
  iveco: { l: 5.7, b: 2.0, h: 2.45 },
  polizei: { l: 4.77, b: 1.9, h: 1.57 },
  rtw: { l: 6.0, b: 2.2, h: 2.7 },
  feuerwehr: { l: 7.5, b: 2.7, h: 3.1 },
  bus: { l: 12.0, b: 2.55, h: 3.25 },
  anh_grau: { l: 3.5, b: 1.75, h: 1.95, anhaenger: true }, anh_blau: { l: 3.5, b: 1.75, h: 1.95, anhaenger: true }, anh_gruen: { l: 3.5, b: 1.75, h: 1.95, anhaenger: true }, anh_rot: { l: 3.5, b: 1.75, h: 1.95, anhaenger: true },   // 13.12. Planenanhänger (gemeinsam/anhaenger.mjs), nicht fahrbar
  leopard: { l: 9.7, b: 3.7, h: 2.6, kl: 7.7, kv: -1.0 },   // l mit Rohr nach vorn (Modellmaß); Kollision nur die Wanne: kl lang, Mitte kv m hinter der Modellmitte
  marder: { l: 6.8, b: 3.2, h: 3.0 },
  unimog: { l: 5.5, b: 2.3, h: 2.8 },
  // 0.72.0 feindliche Fahrzeuge (nur Krieg): Ziele, nicht fahrbar (Modelle CC BY, Credits)
  t80: { l: 9.5, b: 3.55, h: 2.15, kl: 7.3, kv: -1.1, ziel: true },   // Modell: T-90 (seit 0.92.2; Kennung t80 bleibt), Wanne 7,3 m, Rohr ragt 2,2 m vor
  btr82: { l: 7.9, b: 3.1, h: 2.9, ziel: true },
  buk: { l: 9.5, b: 3.4, h: 5.0, ziel: true },
  // 0.78.0 weitere Ziele der Seite N (jenseits der Linie) und der Bundeswehr (diesseits, für Spieler der Seite N); stehen still, lassen sich zerstören
  grad: { l: 7.4, b: 2.5, h: 3.0, ziel: true }, smerch: { l: 12.1, b: 3.1, h: 3.1, ziel: true }, iskander: { l: 13.1, b: 3.1, h: 3.3, ziel: true },
  panzir: { l: 10.6, b: 2.6, h: 4.6, ziel: true }, kamaz: { l: 7.9, b: 2.5, h: 3.2, ziel: true }, p15: { l: 6.9, b: 2.3, h: 2.9, ziel: true },
  haubitze: { l: 12.6, b: 3.4, h: 3.0, kl: 7.1, kv: -2.7, ziel: true },   // 2S19 auf T-72-Wanne
  lynx: { l: 9.3, b: 3.6, h: 3.3, kl: 7.7, kv: -0.8, ziel: true, seite: 'bw' }, pzh: { l: 11.35, b: 3.6, h: 3.7, kl: 7.7, kv: -1.36, ziel: true, seite: 'bw' },
  boxer: { l: 7.9, b: 3.0, h: 2.9, ziel: true, seite: 'bw' },
  // 0.89.0 Bundeswehr: Schützenpanzer Puma und Flugabwehr Skyranger 30 (Boxer mit Puma-Turm) – Ziele für die Seite N, für die Bundeswehr fahrbar (Posten, Testmenü)
  puma: { l: 6.99, b: 3.74, h: 3.0, ziel: true, seite: 'bw' }, skyranger: { l: 7.9, b: 2.94, h: 4.0, ziel: true, seite: 'bw' },
  bueffel: { l: 8.62, b: 3.54, h: 2.7, kl: 8.5, kv: 0.05, seite: 'bw' },   // 22.12. Bergepanzer 3 (tools/bueffel_bauen.mjs): Kollision Wanne + Schild
};
export const ZIELARTEN = ['t80', 'btr82', 'buk', 'grad', 'smerch', 'iskander', 'panzir', 'kamaz', 'p15', 'haubitze', 'lynx', 'pzh', 'boxer', 'puma', 'skyranger', 'leopard', 'marder'];   // nur hinten anhängen: Netzkennung (0.90.0 Leopard/Marder: Pool für den Gegenstoß, keine Ziele)
// 0.85.1 Gregor: Lynx und 2S19 entfallen (Netzkennung bleibt, es wird nur keiner mehr aufgestellt, Modelle nicht mehr geladen)
// 0.99.1 Gregor: Lagebeurteilung der Bots (server/botlage.mjs) – Kampfpanzer (kpz) und Schützenpanzer (spz); so viele Mann wiegt eines im Kräftevergleich
export const PANZERKLASSE = { t80: 'kpz', leopard: 'kpz', btr82: 'spz', marder: 'spz', puma: 'spz', lynx: 'spz', boxer: 'spz', bueffel: 'kpz' };
export const KLASSE_MANN = { kpz: 8, spz: 4 };
export const ZIEL_AUS = { haubitze: 1, lynx: 1 };
export const zielAktiv = art => !ZIEL_AUS[art];
export const NUR_POOL = { leopard: 1, marder: 1 };   // 0.89.0 im Pool geparkt, aber nie als Ziel aufgestellt
export const zielSeite = art => FAHRZEUGE[art]?.seite ?? (art === 'leopard' || art === 'marder' ? 'bw' : 'n');   // 0.90.0 Leopard/Marder im Pool gehören der Bundeswehr
const ZIVIL = ['opel', 'limousine', 'passat', 'opel', 'octavia', 'golf', 'limousine', 'opel', 'sprinter'];   // Länge 9: teilerfremd zu 5 (Index × 5)
export const fahrzeugArt = (a, i) => (a.art && FAHRZEUGE[a.art]) ? a.art : ZIVIL[(i * 5 + (a.typ ?? 0)) % ZIVIL.length];
// Liste mit Art und Maßen (für Hindernisse und Darstellung)
// 0.96.0 Gregor: Bodenfreiheit (m) der Radfahrzeuge: wer liegt (0,35 m), kriecht darunter durch (Hindernisse.treffer opt.liegt). Kettenfahrzeuge (Ketten an den Seiten) und Pkw: nein
export const BODENFREI = { buchanka: 0.35, btr82: 0.5, boxer: 0.5, skyranger: 0.5, kamaz: 0.55, unimog: 0.5, iveco: 0.45, bus: 0.45, feuerwehr: 0.45, rtw: 0.4, sprinter: 0.4, buk: 0.45, grad: 0.55, smerch: 0.55, iskander: 0.55, panzir: 0.5, p15: 0.5 };
export const mitMassen = (autos = []) => autos.map((a, i) => { const art = fahrzeugArt(a, i), f = FAHRZEUGE[art]; return { ...a, art, l: f.l, b: f.b, h: f.h, kl: f.kl ?? f.l, kv: f.kv ?? 0, weich: !!WALZBAR[art], frei: BODENFREI[art] ?? 0 }; });

// ---- Fahren (0.16.0, gemeinsam/fahren.mjs, server/fahren.mjs) ----
// Klasse je Art: panzer (Kette, dreht auf der Stelle, walzt), lkw (Unimog), polizei, pkw; seit E7 auch laster, bus, feuerwehr, rtw. Arten ohne Klasse wären nicht fahrbar.
// Die Klasse bestimmt Fahrwerk und Höchsttempo (gemeinsam/fahren.mjs), Plätze, Schlüssel-Regel und den Schalter je Level (server/einstellungen.mjs fz…).
export const FAHRKLASSE = { leopard: 'panzer', marder: 'panzer', unimog: 'lkw', polizei: 'polizei', opel: 'pkw', limousine: 'pkw', passat: 'pkw', octavia: 'pkw', golf: 'pkw', stufenheck: 'pkw', sprinter: 'pkw', bwpkw: 'lkw', lada: 'pkw', buchanka: 'pkw', wolga: 'pkw',
  iveco: 'laster', bus: 'bus', feuerwehr: 'feuerwehr', rtw: 'rtw', puma: 'panzer', skyranger: 'lkw', bueffel: 'panzer' };   // 0.86.0 Traktor entfernt (Gregor)
export const KLASSEN = ['panzer', 'lkw', 'pkw', 'polizei', 'laster', 'bus', 'feuerwehr', 'rtw'];
export const FAHRNAME = { leopard: 'Leopard', marder: 'Marder', unimog: 'Unimog', polizei: 'Polizeiwagen', opel: 'Opel', limousine: 'Limousine', passat: 'Kombi', octavia: 'Kompaktwagen', golf: 'Kleinwagen', stufenheck: 'Stufenheck', rostlaube: 'Autowrack', sprinter: 'Kleinbus', lada: 'Lada', buchanka: 'Buchanka', wolga: 'Wolga', wolgabock: 'Autowrack', bwpkw: 'Bundeswehr-Geländewagen',
  iveco: 'Lieferwagen', bus: 'Bus', anh_grau: 'Anhänger', anh_blau: 'Anhänger', anh_gruen: 'Anhänger', anh_rot: 'Anhänger', feuerwehr: 'Feuerwehr', rtw: 'Rettungswagen',
  t80: 'T-90', btr82: 'BTR-82', buk: 'Buk', grad: 'Grad-Raketenwerfer', smerch: 'Smerch-Raketenwerfer', iskander: 'Iskander-Startfahrzeug', panzir: 'Panzir-Flugabwehr',
  kamaz: 'Militär-Lkw', p15: 'Radarwagen P-15', haubitze: 'Panzerhaubitze 2S19', lynx: 'Lynx', pzh: 'Panzerhaubitze 2000', boxer: 'Boxer', puma: 'Puma', skyranger: 'Skyranger 30', bueffel: 'Bergepanzer Büffel' };
// der erste fährt, im Panzer bedient der zweite Turm und Waffe (allein: der Fahrer); Bus: viele Mitfahrer
export const PLAETZE = { panzer: 4, lkw: 3, polizei: 4, pkw: 4, laster: 3, bus: 20, feuerwehr: 6, rtw: 4 };
// Autoschlüssel nötig (Einstellung fahrzeuge.schluessel): zivile Straßenfahrzeuge. Einsatzfahrzeuge der Feuerwehr und des Rettungsdienstes, Unimog und Panzer: Schlüssel steckt.
export const SCHLUESSEL_KLASSE = { pkw: 1, polizei: 1, laster: 1, bus: 1 };
// Blaulicht + Martinshorn (Taste H): Balken auf dem Dach – vor = m vor der Fahrzeugmitte, hoch = m über dem Boden, breit = m
export const BLAULICHT = { polizei: { vor: -0.18, hoch: 1.62, breit: 0.85 }, feuerwehr: { vor: 2.9, hoch: 3.05, breit: 1.6 }, rtw: { vor: 1.7, hoch: 2.75, breit: 1.5 } };
// Panzer walzen diese Arten platt (Wrack), alle anderen Fahrzeuge sind auch für sie ein Hindernis
// 20.12. Kettenfahrzeuge: walzen Pkw und Pkw-Wracks platt (server/kolonne.mjs); Radfahrzeuge fahren um sie herum
export const KETTE = { leopard: 1, marder: 1, puma: 1, t80: 1, buk: 1, haubitze: 1, lynx: 1, pzh: 1, bueffel: 1 };
export const WEICH = { lada: 1, buchanka: 1, wolga: 1, wolgabock: 1, opel: 1, limousine: 1, passat: 1, octavia: 1, golf: 1, stufenheck: 1, rostlaube: 1, sprinter: 1, bwpkw: 1, polizei: 1, rtw: 1 };
// 24.12. Gregor: „der Marder fährt nicht über die Anhänger“ – auch die Planenanhänger walzt ein Panzer platt. WEICH bleibt die Liste der Autos (ausgebrannt = Pkw-Wrack);
// ein ausgebrannter Anhänger behält seine eigene Form
export const WALZBAR = { ...WEICH, anh_grau: 1, anh_blau: 1, anh_gruen: 1, anh_rot: 1 };
export const WRACK_HOEHE = 0.55;   // m: plattgewalztes Auto (Deckung nur noch so hoch)
// E11: ausgebrannte Wracks (Kanonentreffer): zwei Modelle (client/modelle/fahrzeuge/, tools/wracks_bauen.mjs), je Fahrzeugindex fest eines; h = Höhe je Meter Länge.
// Das Modell wird auf die Länge des getroffenen Autos skaliert; Deckung bis knapp unter das Dach.
export const WRACKS = [{ datei: 'wrack_1', h: 0.29, verkehrt: true }, { datei: 'wrack_2', h: 0.28 }];
// verkehrt: Das Modell schaut nach hinten (16.12. Gregor: „explodierte Autos stehen plötzlich verkehrt herum“), client/fahrzeugdarstellung.mjs dreht es um
export const wrackNr = k => k % WRACKS.length;
// 0.85.0 Panzerwracks: Bei diesen Arten fliegt beim Abschuss der Turm weg (client/turmwurf.mjs); die ausgebrannte Wanne ist nur WANNE × Höhe hoch,
// Kettenfahrzeuge fahren über sie hinweg (Hindernis „weich“, wird aber nie plattgewalzt). Sie brennen länger, die Rauchsäule steht PANZER_RAUCH s.
export const TURMWURF = { t80: 1, btr82: 1, lynx: 1, pzh: 1, haubitze: 1, leopard: 1, marder: 1, puma: 1, skyranger: 1, bueffel: 1 };
// 0.90.1 (Gregor): nur bei russischen Fahrzeugen fliegt der Turm weg (Munitionslagerung im Kampfraum); deutsche brennen mit Turm aus
export const turmFliegt = art => !!TURMWURF[art] && zielSeite(art) === 'n';
export const WANNE = 0.5;
export const wrackHoehe = (art, k, brand = false) => (brand ? +(turmFliegt(art) ? FAHRZEUGE[art].h * WANNE : TURMWURF[art] ? FAHRZEUGE[art].h * 0.95 : FAHRZEUGE[art].l * WRACKS[wrackNr(k)].h * 0.9).toFixed(2) : WRACK_HOEHE);
// Hindernis-Eintrag „weich“ (gemeinsam/hindernisse.mjs): ein Panzer walzt es platt (Autos) oder fährt darüber (Wanne ohne Turm)
export const wrackWeich = (art, platt = false, brand = false) => !!WALZBAR[art] || (platt && brand && turmFliegt(art));
export const BRAND_FEUER = 30, BRAND_RAUCH = 90;   // s: so lange brennt bzw. raucht ein getroffenes Auto
export const PANZER_FEUER = 150, PANZER_RAUCH = 600;   // s: ein Panzerwrack brennt lange, die Säule steht zehn Minuten
export const rauchDauer = art => (TURMWURF[art] ? PANZER_RAUCH : BRAND_RAUCH);
// Turm: Drehachse im Fahrzeugrahmen (vor = längs nach vorn, seit = quer nach rechts im Modell (+x), hoch über dem Boden), Schildzapfen des Rohrs (vor der Achse, Höhe),
// Mündung (m vor dem Zapfen), Rohrneigung in rad (auf = positiv). Zahlen aus den Modellen (tools/fahrzeuge_bauen.mjs TURM) × Maßstab des Clients.
export const TURM = {
  leopard: { vor: -0.44, seit: 0, hoch: 1.51, zapfenVor: 1.04, zapfenHoch: 2.03, muendung: 4.25, waffe: 'kanone', rohrMin: -0.14, rohrMax: 0.35 },
  marder: { vor: -0.06, seit: -0.1, hoch: 1.92, zapfenVor: 0.05, zapfenHoch: 2.6, muendung: 1.63, waffe: 'mk', rohrMin: -0.17, rohrMax: 0.6 },
  // 0.89.0 aus tools/flak_bauen.mjs (Knoten turm/rohr); der Skyranger richtet sein Rohr steil nach oben (Flugabwehr, server/flak.mjs)
  puma: { vor: -0.83, seit: 0, hoch: 1.96, zapfenVor: 1.49, zapfenHoch: 2.3, muendung: 1.57, waffe: 'mk', rohrMin: -0.17, rohrMax: 0.6 },
  skyranger: { vor: -1.25, seit: 0, hoch: 2.37, zapfenVor: 0.55, zapfenHoch: 2.99, muendung: 2.83, waffe: 'mk', rohrMin: -0.1, rohrMax: 1.48 },   // 0.96.0 Rohr bis ca. 85° (1,48 rad); 9.12. eigener Turm (tools/flak_bauen.mjs)
};
// Punkt im Fahrzeugrahmen (längs nach vorn, quer) → Welt; f = { x, z, w }
export const lokalZuWelt = (f, lang, quer = 0) => { const ux = Math.sin(f.w), uz = Math.cos(f.w); return [f.x + lang * ux + quer * uz, f.z + lang * uz - quer * ux]; };
// Lage eines Punkts im Fahrzeugrahmen: [längs, quer]
export const weltZuLokal = (f, x, z) => { const ux = Math.sin(f.w), uz = Math.cos(f.w), dx = x - f.x, dz = z - f.z; return [dx * ux + dz * uz, dx * uz - dz * ux]; };
