// 13.12.2026 Tiefgarage „Neue Mitte“ unter Karl-Lederer-Platz und Egerlandstraße (Geretsried), nach Plan 3 (zombi3d-quellen/tiefgarage: Luftbild, OSM,
// Parkgrafik der Stadt, Fotos). Ein T aus zwei Armen, drei Rampen (E1 Rathaus, E2 Nord, E3 Süd, je mit Glasdach) und zwei Treppen (F1 mit Aufzug auf dem
// Platz, F2 unter dem Glasdach vor dem BGZ 2). Ohne three.js: Server und Client nutzen dieselbe Rechnung.
//
// Geschoss: Die Garage ist das Geschoss UG (eigene Nummer, uint8 im Netz; Häuser nutzen 0/1). Rampen und Treppen sind Übergangszonen: Höhe stetig von der
// Straße (oben) bis zum Garagenboden (unten); im unteren Teil wechselt das Geschoss auf UG, im oberen zurück auf 0 – in beiden ist die Höhe dort gleich.
// gelaende.hoeheAn, gelaende.verdeckt und kollision.blockiert/strahl/ebeneNach werden um die Garage erweitert (tgEinbauen, wie der Übungsgraben).
// Koordinaten: Spielwelt (x Ost, z Süd), nur für die Welt „Geretsried“ (meta.mitteE/mitteN, tgFuer).
import { GARAGEN_AUTOS } from './garagen.mjs';
export const UG = 9;
const SAN_NIED = Object.freeze({ nied: true });
export const TG = Object.freeze({
  boden: -4.4,          // Garagenboden (Weltmaß y); die Platzoberfläche liegt bei −1,0 … +0,3
  hoehe: 3.0,           // lichte Höhe bis zur Deckenunterseite (Durchfahrt 2,8 m an den Rampen: Höhenbalken)
  decke: 0.4,           // Deckenstärke
  durchfahrt: 2.8,
  wand: 0.3,            // Wandstärke (Rampen, Treppen)
  arme: [
    { name: 'platz', a: [-349.4, 532.3], b: [-242.2, 394.8], w: 33 },     // unter dem Karl-Lederer-Platz, vom Tor der Rathaus-Rampe bis über die Egerlandstraße
    { name: 'eger', a: [-323.6, 350.6], b: [-210.0, 441.7], w: 33 },      // unter der Egerlandstraße, vom Tor der Nord- bis zum Tor der Südrampe
  ],
  // Rampen: oben (Straße) → unten (Tor); Breite innen; glas: Länge des Glasdachs vom Tor aus
  rampen: [
    { name: 'E1', oben: [-364.75, 556.82], unten: [-349.95, 531.92], w: 7.5, glas: 12 },   // 13.12. Gregor: 2,5 m nach links (in Einfahrtsrichtung) auf den Einschnitt im DGM, 0,5 m breiter
    { name: 'E2', oben: [-339.6, 338.6], unten: [-323.6, 350.6], w: 7, glas: 10 },
    { name: 'E3', oben: [-195.0, 455.0], unten: [-210.0, 441.7], w: 7, glas: 10 },
  ],
  // Treppen: oben → unten (Fuß der Treppe in der Garage); F1 ein Lauf neben dem Aufzug auf dem Platz (OSM), F2 ein Lauf unter dem Glasdach vor dem BGZ 2
  treppen: [
    { name: 'F1', oben: [-318.8, 479.7], unten: [-325.9, 488.5], w: 2.2 },
    { name: 'F2', oben: [-230.7, 412.3], unten: [-221.3, 419.7], w: 2.4 },
  ],
  aufzug: { x: -330.0, z: 488.7, b: 2.2 },   // Aufzugschacht unten; oben steht das echte Aufzughaus (LoD2-Gebäude, bleibt)
  oberlicht: { x: -251, z: 406, b: 6, l: 9 },   // Fünfeck mit Lichtkuppeln am T-Knoten (Bild, Hindernis oben)
  saeulen: { abstand: 7.5, q: [-10.2, -3.9, 3.9, 10.2], r: 0.25 },   // runde Stützen je Arm (q quer zur Achse), nicht in der Fahrgasse des anderen Arms
  // Aufteilung je Armhälfte (q von der Achse): Mittelgasse (zwei Spuren, Rinne), Querparker, gelber Gehweg, Einbahnspur, Längsparker an der Wand.
  // Stellplätze beginnen am Stützenraster (erste Reihe ab l0), an den Armenden bleibt Wendefläche
  parken: { gasse: 3.5, tief: 5, breit: 2.5, weg: [8.5, 10.0], spur: [10.4, 14.1], laengs: [14.1, 16.4], laenge: 6, l0: 11.25, ende: 9, belegt: 0.55 },
  wechselAb: 0.75, zurueckBis: 0.6,   // Anteil der Zonenlänge: ab hier unten = UG, bis hier oben = Geschoss 0
  ueber: 1.0,   // Zonen reichen so weit in die Garage hinein (Tor)
});

// ---- Rechtecke entlang einer Achse
const achse = (a, b, w, verl = 0) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  return { ax: a[0], az: a[1], ux, uz, L, L2: L + verl, hw: w / 2 };
};
const lokal = (A, x, z) => { const dx = x - A.ax, dz = z - A.az; return [dx * A.ux + dz * A.uz, -dx * A.uz + dz * A.ux]; };   // [längs, quer (links +)]
const welt = (A, l, q) => [A.ax + A.ux * l - A.uz * q, A.az + A.uz * l + A.ux * q];

// 24.12. Gregor: „Geretsried Süd, B11, es fehlt die Radweg-Unterführung, die Wege sind da, aber der Tunnel fehlt“ (OSM-Weg 40642073, Geh- und Radweg, layer −1, beleuchtet).
// Dieselbe Rechnung wie die Garage: ein Arm unter der B11, an beiden Enden ein offener Einschnitt zwischen Flügelwänden (im Geländemodell schon da). Boden 3,5 m unter
// der Welt-Null, die Straße liegt bei −0,3 … −0,6. l läuft von Norden (Karl-Lederer-Platz) nach Süden, l = 0 am Wegende in OSM. Gezeichnet in client/unterfuehrung.mjs.
const UF_L = l => [-366.0 - 0.50580 * l, 591.6 + 0.86265 * l];
export const UF = Object.freeze({
  boden: -3.5, hoehe: 2.5, decke: 0.4, durchfahrt: 2.5, wand: 0.3, ueber: 0.4, wechselAb: 0.75, zurueckBis: 0.6,
  arme: [{ name: 'b11', a: UF_L(5.2), b: UF_L(22.3), w: 3.6 }],
  rampen: [{ name: 'N', oben: UF_L(0.2), unten: UF_L(5.2), w: 3.6 }, { name: 'S', oben: UF_L(28.6), unten: UF_L(22.3), w: 3.6 }],
  treppen: [], aufzug: null, oberlicht: null, saeulen: { abstand: 7.5, q: [], r: 0.25 }, parken: null,
  kappe: [-0.36, -0.62],   // Oberkante der Platte über dem Nord- und dem Südtor: dort liegt der Einschnitt im Gelände schon tiefer, oben geht man auf der Platte
});
export const tgFuer = meta => !!meta && Math.abs((meta.mitteE ?? 0) - 684710) < 1 && Math.abs((meta.mitteN ?? 0) - 5305810) < 1;

// Aufbau: terrainAn(x, z) = Gelände ohne Garage (für die Höhe der Rampen oben)
const FREI_HAEUSER = [[-307.1, 434.0]];   // Mitten kleiner LoD2-Bauten, die einen Fußweg versperren (13.12. BGZ-Hof)
export function tgBauen(terrainAn, T = TG) {
  const boden = T.boden, decke = boden + T.hoehe;
  const arme = T.arme.map(a => ({ ...a, A: achse(a.a, a.b, a.w) }));
  const zonen = [...T.rampen.map(r => ({ ...r, art: 'rampe' })), ...T.treppen.map(r => ({ ...r, art: 'treppe' }))].map(r => {
    const A = achse(r.oben, r.unten, r.w, T.ueber);
    const [px, pz] = welt(A, A.L, 0);
    return { ...r, A, top: terrainAn(r.oben[0], r.oben[1]), dachY: r.glas ? terrainAn(px, pz) + 2.5 : null };   // dachY: Glasdach über dem unteren Teil der Rampe
  });
  // Stützen: je Arm im Raster, nicht im Bereich der Zonen und nicht in der Fahrgasse des anderen Arms (|q| < 7)
  const saeulen = [];
  for (const a of arme) {
    for (let l = T.saeulen.abstand / 2; l < a.A.L; l += T.saeulen.abstand) for (const q of T.saeulen.q) {
      if (Math.abs(q) > a.A.hw - 1) continue;
      const [x, z] = welt(a.A, l, q);
      const o = arme.find(o2 => o2 !== a && (([ll, qq]) => ll > -1 && ll < o2.A.L + 1 && Math.abs(qq) < o2.A.hw + 1)(lokal(o2.A, x, z)));
      if (o && Math.abs(lokal(o.A, x, z)[1]) < 7) continue;   // Fahrgasse des anderen Arms frei
      if (zonen.some(zn => { const [ll, qq] = lokal(zn.A, x, z); return ll > -1 && ll < zn.A.L2 + 3 && Math.abs(qq) < zn.A.hw + 1.2; })) continue;
      saeulen.push({ x, z });
    }
  }
  // ---- Stellplätze und geparkte Autos (fest gewürfelt, Server und Client gleich)
  const P = T.parken, buchten = [], autos = [];
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const imAnderen = (a, x, z, rand) => arme.some(o => o !== a && (([ll, qq]) => ll > -rand && ll < o.A.L + rand && Math.abs(qq) < o.A.hw + rand)(lokal(o.A, x, z)));
  const anZone = (x, z, rand) => zonen.some(zn => { const [ll, qq] = lokal(zn.A, x, z); return ll > -rand && ll < zn.A.L2 + rand && Math.abs(qq) < zn.A.hw + rand; });
  const amAufzug = (x, z, rand) => Math.abs(x - T.aufzug.x) < T.aufzug.b / 2 + rand && Math.abs(z - T.aufzug.z) < T.aufzug.b / 2 + rand;
  const arten = Object.keys(GARAGEN_AUTOS);
  if (P) arme.forEach((a, ai) => {
    for (const s of [-1, 1]) for (const [quer, q0, q1, bl] of [[true, P.gasse, P.gasse + P.tief, P.breit], [false, P.laengs[0], P.laengs[1], P.laenge]]) {
      for (let l = P.l0; l + bl <= a.A.L - P.ende; l += bl) {
        const ecken = [[l, s * q0], [l + bl, s * q0], [l + bl, s * q1], [l, s * q1], [l + bl / 2, s * (q0 + q1) / 2]].map(([ll, qq]) => welt(a.A, ll, qq));
        if (ecken.some(([x, z]) => imAnderen(a, x, z, 1) || anZone(x, z, 1.5) || amAufzug(x, z, 1.5))) continue;
        const [x, z] = ecken[4], b = { arm: ai, l0: l, l1: l + bl, q0: s * q0, q1: s * q1, quer, x, z };
        buchten.push(b);
        const h1 = hash(x, z), h2 = hash(z, x);
        if (h1 < P.belegt) {
          const art = arten[Math.floor(h2 * arten.length)], lang = GARAGEN_AUTOS[art], wA = Math.atan2(a.A.ux, a.A.uz);   // Gierwinkel der Armachse (three: Blick +z)
          const yaw = quer ? wA + (h2 * 7 % 1 < 0.7 ? -s : s) * Math.PI / 2 : wA + (h2 * 13 % 1 < 0.5 ? 0 : Math.PI);   // quer: meist vorwärts eingeparkt
          const vorn = quer ? 0.25 : 0;   // quer: etwas zur Gasse hin
          const [ax, az] = quer ? welt(a.A, l + bl / 2, s * ((q0 + q1) / 2 - vorn)) : [x, z];
          autos.push({ x: ax, z: az, yaw, art, lang, breit: 1.85, farbe: Math.floor(hash(x + 1, z) * 8) });
        }
      }
    }
  });
  // Autos als gedrehte Rechtecke im Gitter
  const AZ = 8, aGitter = new Map();
  for (const c of autos) { const R = c.lang / 2 + 0.5; for (let i = Math.floor((c.x - R) / AZ); i <= Math.floor((c.x + R) / AZ); i++) for (let j = Math.floor((c.z - R) / AZ); j <= Math.floor((c.z + R) / AZ); j++) { const k = i + ',' + j; if (!aGitter.has(k)) aGitter.set(k, []); aGitter.get(k).push(c); } }
  const autoNah = (x, z, r) => {
    for (const c of aGitter.get(Math.floor(x / AZ) + ',' + Math.floor(z / AZ)) ?? []) {
      const dx = x - c.x, dz = z - c.z, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lv = dx * fx + dz * fz, lq = -dx * fz + dz * fx;
      if (Math.abs(lv) < c.lang / 2 + r && Math.abs(lq) < c.breit / 2 + r) return c;
    }
    return null;
  };
  const SZ = 8, sGitter = new Map();
  for (const s of saeulen) { const k = Math.floor(s.x / SZ) + ',' + Math.floor(s.z / SZ); if (!sGitter.has(k)) sGitter.set(k, []); sGitter.get(k).push(s); }
  const saeuleNah = (x, z, r) => {
    const R = T.saeulen.r + r, i0 = Math.floor((x - R) / SZ), i1 = Math.floor((x + R) / SZ), j0 = Math.floor((z - R) / SZ), j1 = Math.floor((z + R) / SZ);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of sGitter.get(i + ',' + j) ?? []) if ((s.x - x) ** 2 + (s.z - z) ** 2 < R * R) return true;
    return false;
  };
  // Hüllrechteck (schnelle Absage)
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const R of [...arme.map(a => a.A), ...zonen.map(zn => zn.A)]) for (const [l, q] of [[0, -R.hw - 1], [0, R.hw + 1], [R.L2, -R.hw - 1], [R.L2, R.hw + 1]]) { const [x, z] = welt(R, l, q); bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
  const nah = (x, z, r = 0) => x > bx0 - r && x < bx1 + r && z > bz0 - r && z < bz1 + r;

  const imArm = (x, z) => arme.some(a => { const [l, q] = lokal(a.A, x, z); return l >= 0 && l <= a.A.L && Math.abs(q) <= a.A.hw; });
  // Zone an (x, z): { zn, l, q, p } (p = 0 oben … 1 Tor; im Überstand > 1) oder null; rand: zusätzliche Breite (Wände)
  const zoneAn = (x, z, rand = 0) => {
    for (const zn of zonen) { const [l, q] = lokal(zn.A, x, z); if (l >= 0 && l <= zn.A.L2 && Math.abs(q) <= zn.A.hw + rand) return { zn, l, q, p: l / zn.A.L }; }
    return null;
  };
  const zoneH = (zn, p) => zn.top + (boden - zn.top) * Math.max(0, Math.min(1, p));
  const imRaum = (x, z) => imArm(x, z) || !!zoneAn(x, z);   // Grundfläche von Garage, Rampen und Treppen
  // 24.12. Unterführung: Oberkante über dem Hohlraum. Am Tor liegt das Gelände schon im Einschnitt, dort zählt die Platte (T.kappe), sonst die Straße
  const kappeAn = (x, z) => { const A = arme[0].A, f = Math.max(0, Math.min(1, lokal(A, x, z)[0] / A.L)); return T.kappe[0] + (T.kappe[1] - T.kappe[0]) * f; };
  const aufKappe = (x, z) => { const [l, q] = lokal(arme[0].A, x, z); return l >= 0 && l <= arme[0].A.L && Math.abs(q) <= arme[0].A.hw + 0.5; };
  const obenAn = (x, z, terrain) => (T.kappe && imRaum(x, z) ? Math.max(terrain(x, z), kappeAn(x, z)) : terrain(x, z));
  const RING = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);

  // ---- Höhe: null = nicht Sache der Garage
  const hoehe = (x, z, eb) => {
    if (!nah(x, z)) return null;
    if (eb === UG) { const Z = zoneAn(x, z); if (Z && (Z.p <= 1 || !imArm(x, z))) return zoneH(Z.zn, Z.p); return imArm(x, z) ? boden : null; }
    if (eb === 0) { const Z = zoneAn(x, z); if (Z && Z.p <= 1) return zoneH(Z.zn, Z.p); if (T.kappe && aufKappe(x, z)) return Math.max(terrainAn(x, z), kappeAn(x, z)); }
    return null;
  };
  // ---- Geschoss nach einem Schritt: null = nicht Sache der Garage
  const ebeneNach = (x, z, eb) => {
    if (!nah(x, z)) return eb === UG ? 0 : null;
    const Z = zoneAn(x, z);
    if (Z) { if (Z.p >= T.wechselAb) return UG; if (Z.p <= T.zurueckBis) return eb === UG ? 0 : null; return eb === UG ? UG : null; }
    if (eb === UG) return imArm(x, z) ? UG : 0;
    return null;
  };
  // Wandband einer Zone (Seitenwände ganz, Stirnwand oben bei Geschoss 0 nur bei Treppen; die Rampe ist oben offen): liegt (x, z) in einer Wand?
  const inWand = (x, z, eb) => {
    for (const zn of zonen) {
      const [l, q] = lokal(zn.A, x, z), aq = Math.abs(q), w = T.wand;
      if (l < -w || l > zn.A.L2 + w || aq > zn.A.hw + w) continue;
      if (aq > zn.A.hw && l <= (eb === UG ? zn.A.L : zn.A.L2)) return true;          // Seitenwand (unten in der Garage endet sie am Tor)
      if (eb === 0 && l > zn.A.L && l <= zn.A.L + w && aq <= zn.A.hw + w) return true;   // oben: Stirnwand über dem Tor (dahinter liegt Decke)
      if (eb === UG && zn.art === 'treppe' && l >= -w && l < 0.55 * zn.A.L && aq <= zn.A.hw + w) return true;   // unten: der obere Teil des Treppenhauses ist massiv (Stufen darüber)
    }
    return false;
  };
  const aufzugTrifft = (x, z, r) => { const a = T.aufzug; if (!a) return false; const h = a.b / 2 + r; return Math.abs(x - a.x) < h && Math.abs(z - a.z) < h; };
  const oberlichtTrifft = (x, z, r) => !!T.oberlicht && Math.hypot(x - T.oberlicht.x, z - T.oberlicht.z) < T.oberlicht.b / 2 + r;
  // ---- Kollision: null = nicht Sache der Garage (dann gilt die alte Kollision), sonst true/false
  // Höhenbalken: Panzer und Fahrzeuge über 2,8 m (hopt.hoehe, gemeinsam/fahren.mjs) kommen nur bis kurz vor das Tor
  const zuHoch = (hopt, Z) => !!Z && Z.zn.art === 'rampe' && Z.p > 0.78 && !!(hopt?.fahrzeug && (hopt.panzer || (hopt.hoehe ?? 0) > T.durchfahrt));
  const blockiert = (x, z, r, eb, hopt) => {
    if (!nah(x, z, r + 1)) return eb === UG ? true : null;
    if (hopt?.fahrzeug && zuHoch(hopt, zoneAn(x, z, r))) return true;
    if (eb === UG) {
      if (!imRaum(x, z) || inWand(x, z, UG)) return true;
      for (const [cx, cz] of RING) { const px = x + cx * r, pz = z + cz * r; if (!imRaum(px, pz) || inWand(px, pz, UG)) return true; }
      if (saeuleNah(x, z, r)) return true;
      if (aufzugTrifft(x, z, r)) return true;
      if (autoNah(x, z, r)) return true;   // geparkte Autos (Schüsse und Blicke gehen darüber, Kugeln treffen sie nicht)
      if ((hopt?.fahrzeug || hopt?.panzer) && zoneAn(x, z, r)?.zn.art === 'treppe') return true;
      return false;
    }
    if (eb === 0) {
      if (inWand(x, z, 0)) return true;
      for (const [cx, cz] of RING) if (inWand(x + cx * r, z + cz * r, 0)) return true;
      if (oberlichtTrifft(x, z, r)) return true;   // das Aufzughaus oben ist ein Gebäude der Welt
      const Z = zoneAn(x, z); if (Z && Z.p <= 1) { if ((hopt?.fahrzeug || hopt?.panzer) && Z.zn.art === 'treppe') return true; return false; }   // in der Grube: keine Häuser, Autos … der Oberfläche
    }
    return null;
  };
  // Strahl in der Garage (Wände, Stützen): Anteil bis zum ersten Treffer, 1 = frei
  const strahl = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.25));
    for (let i = 1; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (!imRaum(x, z) || inWand(x, z, UG) || saeuleNah(x, z, -0.05) || aufzugTrifft(x, z, -0.1)) return Math.max(0, (i - 1) / n); }
    return 1;
  };
  // Liegt der Punkt (x, y, z) im Hohlraum (Garage unter der Decke oder Grube über Rampe/Treppe)?
  const unterirdisch = (p, terrain) => nah(p.x, p.z) && p.y < obenAn(p.x, p.z, terrain) - 0.3 && imRaum(p.x, p.z);
  // 13.12. Drohne im Hohlraum: null = nicht unter der Erde (sonst gelten die normalen Regeln); { frei, lo, hi, eb } mit Flughöhen lo..hi (je 0,3 m Abstand zu Boden/Decke)
  const drohneHier = (x, y, z, terrain) => {
    if (!nah(x, z, 1) || y >= obenAn(x, z, terrain) - 0.3) return null;
    const Z = zoneAn(x, z), inZ = !!Z && Z.p <= 1, arm = imArm(x, z);
    if (!inZ && !arm && !Z) return { frei: false, lo: -Infinity, hi: Infinity, eb: 0 };   // Erdreich
    const lo = inZ ? zoneH(Z.zn, Z.p) : boden, hi = deckeAn(x, z), eb = inZ && Z.p < T.wechselAb ? 0 : UG;
    const frei = y > lo + 0.15 && y < hi - 0.15 && !inWand(x, z, eb) && !saeuleNah(x, z, 0.2) && !aufzugTrifft(x, z, 0.2) && !(y < lo + 1.6 && autoNah(x, z, 0.2));
    return { frei, lo: lo + 0.3, hi: hi - 0.3, eb };
  };
  // erster Aufprall auf a → b im Hohlraum (Punkt), null = frei, undefined = der Weg berührt den Hohlraum nicht
  const drohneBahn = (a, b, terrain) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.3)); let dabei = false;
    for (let i = 0; i <= n; i++) { const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t, h = drohneHier(x, y, z, terrain); if (!h) continue; dabei = true; if (!h.frei) return { x, y, z }; }
    return dabei ? null : undefined;
  };
  // Sichtlinie a → b ({ x, y, z }), wenn ein Ende unter der Erde liegt: Erde und Decke verdecken, der Hohlraum nicht
  const verdeckt = (a, b, terrain) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(2, Math.ceil(L / 0.5));
    for (let i = 1; i < n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      if (!nah(x, z)) { if (y < terrain(x, z) + 0.05) return true; continue; }
      const Z = zoneAn(x, z);
      if (Z && Z.p <= 1) { if (y < zoneH(Z.zn, Z.p) - 0.05) return true; continue; }   // Grube über Rampe/Treppe: offen (Glas zählt nicht)
      if (imArm(x, z)) { if (y >= boden - 0.05 && y <= decke) continue; if (y < obenAn(x, z, terrain) + 0.05) return true; continue; }   // Garage; darüber Decke und Erde
      if (y < terrain(x, z) + 0.05) return true;   // Erdreich
    }
    return false;
  };
  // LoD2-Nebengebäude über den Rampen (die echten Rampenhäuschen mit Glasdach): fallen weg, die Garage baut eigene. ringe: Grundrisse der Welt.
  // 13.12. Gregor: „BGZ-Zentrum: Der Weg in die Hofmitte ist versperrt, die Treppe muss offen bleiben“ – ein 9-m²-Nebengebäude (LoD2 DEBY_LOD2_105019409, 7,6 m hoch) stand
  // genau am oberen Ende der Treppe aus OSM (Weg 254653932) zwischen Gang und Hof; es fällt weg (Mitte des Grundrisses, nur Kleinbauten < 20 m²)
  const wegHaeuser = ringe => ringe.flatMap((r, k) => {
    let a = 0, cx = 0, cz = 0; for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; cx += x1; cz += z1; }
    cx /= r.length; cz /= r.length;
    if (Math.abs(a / 2) < 20 && FREI_HAEUSER.some(([x, z]) => Math.hypot(cx - x, cz - z) < 1.5)) return [k];   // 13.12. versperrte Fußwege (FREI_HAEUSER)
    if (Math.abs(a / 2) > 300 || !nah(cx, cz, 3)) return [];
    return zonen.some(zn => { if (zn.art !== 'rampe') return false; const [l, q] = lokal(zn.A, cx, cz); return l > -3 && l < zn.A.L + 1 && Math.abs(q) < zn.A.hw + 3; }) ? [k] : [];
  });
  // Decke über (x, z) für die Kamera: Garage = Deckenunterseite, Glasdach der Rampe, sonst (offene Rampe/Treppe, außerhalb) Infinity
  // ---- Wege für Zombies und Bots (server/zombie_ki.mjs richtungZu, server/botweg.mjs wegpunkt): zwischen Straße (0) und Garage (UG) über Rampen und Treppen
  const armIdx = (x, z) => arme.findIndex(a => { const [l, q] = lokal(a.A, x, z); return l >= 0 && l <= a.A.L && Math.abs(q) <= a.A.hw; });
  const knoten = arme.length < 2 ? null : (() => { const [A, B] = arme.map(a => a.A), d = A.ux * B.uz - A.uz * B.ux, t = ((B.ax - A.ax) * B.uz - (B.az - A.az) * B.ux) / d; return { x: A.ax + A.ux * t, z: A.az + A.uz * t }; })();   // Schnitt der Armachsen (T-Knoten)
  const pkt = (zn, l) => { const [x, z] = welt(zn.A, l, 0); return { x, z }; };
  const vor = zn => pkt(zn, -3), oben = zn => pkt(zn, 1.5), unten = zn => pkt(zn, zn.A.L + 2);
  const d2 = (a, x, z) => Math.hypot(a.x - x, a.z - z);
  // gleicher Ort trotz verschiedener Geschosse: beide in derselben Rampe/Treppe (Übergang 0 ↔ UG) – dann sehen und erreichen sie sich
  const gleichOrt = (x0, z0, e0, x1, z1, e1) => {
    if (e0 === e1) return true; if (!((e0 === 0 && e1 === UG) || (e0 === UG && e1 === 0))) return false;
    const a = zoneAn(x0, z0, 0.5), b = zoneAn(x1, z1, 0.5); return !!a && !!b && a.zn === b.zn && a.p > 0.35 && b.p > 0.35;
  };
  // Wegpunkt { x, z, fern } von (x, z, eb) zum Ziel (px, pz, pe) oder null (dann gilt der übliche Weg); fern: Ziel für die Wegsuche an der Oberfläche
  // Gang frei für einen Läufer (Radius r): Wände, Stützen, geparkte Autos
  const gangFrei = (x0, z0, x1, z1, r = 0.35) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.3));
    for (let i = 1; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (!imRaum(x, z) || inWand(x, z, UG) || saeuleNah(x, z, r) || autoNah(x, z, r)) return false; }
    return true;
  };
  // unten: ist der Gang zum Wegpunkt verstellt (Auto, Stütze), ein Umweg 3 m schräg daneben (der zum Ziel nächste freie)
  const umweg = (x, z, w) => {
    if (gangFrei(x, z, w.x, w.z)) return w;
    const a0 = Math.atan2(w.x - x, w.z - z); let best = null;
    for (const da of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) {
      const a = a0 + da, q = { x: x + Math.sin(a) * 3, z: z + Math.cos(a) * 3 };
      if (!gangFrei(x, z, q.x, q.z)) continue; const k = d2(w, q.x, q.z); if (!best || k < best.k) best = { ...q, k };
    }
    return best ? { x: best.x, z: best.z, fern: false } : w;
  };
  // Wegenetz unten (einmal gebaut): Knoten auf den Mittelgassen alle 5 m, T-Knoten, Fuß jeder Rampe/Treppe; kürzeste Wege (Floyd–Warshall, ~70 Knoten)
  let netz = null;
  const netzBauen = () => {
    const kn = [];
    for (const a of arme) for (let l = 2; l <= a.A.L - 2; l += 5) { const [x, z] = welt(a.A, l, 0); kn.push({ x, z }); }
    if (knoten) kn.push({ ...knoten }); for (const zn of zonen) kn.push(unten(zn));
    const K = kn.filter(p => imRaum(p.x, p.z) && !inWand(p.x, p.z, UG) && !saeuleNah(p.x, p.z, 0.5) && !autoNah(p.x, p.z, 0.5)), n = K.length;
    const D = new Float64Array(n * n).fill(Infinity), N = new Int16Array(n * n).fill(-1);
    for (let i = 0; i < n; i++) { D[i * n + i] = 0; N[i * n + i] = i; for (let j = 0; j < n; j++) if (i !== j) { const d = d2(K[i], K[j].x, K[j].z); if (d <= 9 && gangFrei(K[i].x, K[i].z, K[j].x, K[j].z)) { D[i * n + j] = d; N[i * n + j] = j; } } }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const dik = D[i * n + k]; if (dik === Infinity) continue; for (let j = 0; j < n; j++) { const v = dik + D[k * n + j]; if (v < D[i * n + j]) { D[i * n + j] = v; N[i * n + j] = N[i * n + k]; } } }
    return { K, n, D, N };
  };
  const sichtbarerKnoten = (x, z) => { const { K } = netz; return K.map((p, i) => ({ i, d: d2(p, x, z) })).filter(o => o.d < 20).sort((a, b) => a.d - b.d).find(o => gangFrei(x, z, K[o.i].x, K[o.i].z)) ?? null; };
  // nächster Wegpunkt unten von (x, z) nach (tx, tz) über das Netz: der weiteste Knoten des Weges, der frei zu sehen ist
  const route = (x, z, tx, tz) => {
    netz ??= netzBauen(); const s = sichtbarerKnoten(x, z), t = sichtbarerKnoten(tx, tz); if (!s || !t) return null;
    const { K, n, N } = netz; if (N[s.i * n + t.i] < 0) return null;
    const weg = [s.i]; for (let i = s.i, k = 0; i !== t.i && k < 80; k++) weg.push(i = N[i * n + t.i]);
    let best = K[s.i]; for (let k = 1; k < Math.min(weg.length, 6); k++) { const p = K[weg[k]]; if (gangFrei(x, z, p.x, p.z)) best = p; else break; }
    if (gangFrei(x, z, tx, tz) || (best === K[t.i] && gangFrei(best.x, best.z, tx, tz) && d2(best, x, z) < 0.8)) return { x: tx, z: tz };
    return d2(best, x, z) < 0.8 && weg.length > 1 ? K[weg[1]] : best;
  };
  const lenken = (x, z, eb, px, pz, pe) => {
    const w = lenken0(x, z, eb, px, pz, pe);
    if (eb !== UG || !nah(x, z)) return w;
    if (w && w.fern) return w;
    const v = umweg(x, z, w ?? { x: px, z: pz, fern: false });
    return v === w || (!w && v.x === px && v.z === pz) ? w : v;
  };
  const lenken0 = (x, z, eb, px, pz, pe) => {
    if (!nah(x, z, 80) && !nah(px, pz, 80)) return null;
    const Z = zoneAn(x, z, 0.3);
    if (eb === pe || gleichOrt(x, z, eb, px, pz, pe)) {
      if (eb !== UG || gangFrei(x, z, px, pz)) return null;
      const r = route(x, z, px, pz); return r ? { x: r.x, z: r.z, fern: false } : null;
    }
    if (!((eb === 0 && pe === UG) || (eb === UG && pe === 0))) return null;
    if (Z && Z.p <= 1.05) return { ...(pe === UG ? unten(Z.zn) : pkt(Z.zn, -2)), fern: false };   // in der Rampe/Treppe: hindurch
    const wahl = zonen.reduce((best, zn) => { const k = eb === 0 ? d2(vor(zn), x, z) + d2(unten(zn), px, pz) : d2(unten(zn), x, z) + d2(vor(zn), px, pz); return !best || k < best.k ? { zn, k } : best; }, null).zn;
    if (eb === UG) { const u = unten(wahl); if (d2(u, x, z) < 1.2) return { ...pkt(wahl, wahl.A.L - 1), fern: false }; const r = gangFrei(x, z, u.x, u.z) ? u : route(x, z, u.x, u.z) ?? u; return { x: r.x, z: r.z, fern: false }; }
    const v = vor(wahl), [l, q] = lokal(wahl.A, x, z); return l > -3.5 && l < 1 && Math.abs(q) < wahl.A.hw ? { ...oben(wahl), fern: false } : { ...v, fern: d2(v, x, z) > 25 };   // vor dem Anfang: hinein
  };
  // Ziele für das Wegfeld der Zombies (server/zombies.mjs), wenn ein Spieler unten ist: vor den beiden nächsten Rampen/Treppen
  const feldZiele = p => zonen.map(zn => ({ zn, k: d2(unten(zn), p.x, p.z) })).sort((a, b) => a.k - b.k).slice(0, 2).map(({ zn }) => vor(zn));
  const deckeAn = (x, z) => { const Z = zoneAn(x, z); if (Z && Z.p <= 1) return Z.zn.dachY != null && Z.l >= Z.zn.A.L - Z.zn.glas ? Z.zn.dachY - 0.1 : Infinity; return imArm(x, z) || Z ? decke : Infinity; };
  // ---- 24.12. Schüsse (Gregor: „wenn ich in der Tiefgarage schieße, treffe ich die Decke“ – gemeinsam/schuss.mjs prüfte unten gegen das Gelände darüber)
  // Punkt im Hohlraum? In Rampe/Treppe ab 0,3 m unter dem Gelände, sonst unter der Decke
  const untenAn = (x, y, z, terrain) => {
    if (!nah(x, z)) return false; const Z = zoneAn(x, z);
    return Z && Z.p <= 1 ? y < obenAn(x, z, terrain) - 0.3 : (!!Z || imArm(x, z)) && y <= decke + 0.02;
  };
  // fester Stoff am Punkt: Boden, Decke, Erde, Wände, Torbalken, Stützen, Aufzugschacht (geparkte Autos nicht, wie strahl)
  const fest = (x, y, z, terrain) => {
    const Z = zoneAn(x, z);
    if (Z && Z.p <= 1) return y < zoneH(Z.zn, Z.p);
    if (!Z && !imArm(x, z)) return y < terrain(x, z);
    if (y < boden || y > decke) return y < obenAn(x, z, terrain);
    if (Z && Z.zn.art === 'rampe' && Z.l <= Z.zn.A.L + T.wand && y > boden + T.durchfahrt) return true;
    return inWand(x, z, UG) || saeuleNah(x, z, 0) || aufzugTrifft(x, z, 0);
  };
  // Strahl o + t·d von a bis b in Stücke teilen: [{ von, bis, unten, fest: null | 'boden' | 'wand' }] oder null, wenn er den Hohlraum nicht berührt.
  // Hinein und hinaus geht es nur durch Rampen und Treppen. Ein Stück mit fest endet am Einschlag.
  const schussWeg = (o, d, a, b, terrain) => {
    const X = t => o[0] + d[0] * t, Y = t => o[1] + d[1] * t, Zz = t => o[2] + d[2] * t, in3 = t => untenAn(X(t), Y(t), Zz(t), terrain), voll = t => fest(X(t), Y(t), Zz(t), terrain);
    const halb = (frei, zu, ist) => { for (let i = 0; i < 8; i++) { const m = (frei + zu) / 2; if (ist(m)) zu = m; else frei = m; } return zu; };
    // Eintritt ab t0: je Zone der Abschnitt über ihrem Grundriss, darin der erste Punkt unter der Kante
    const eintritt = t0 => {
      let best = Infinity;
      for (const { A, top } of zonen) {
        const [l0, q0] = lokal(A, X(0), Zz(0)), dl = d[0] * A.ux + d[2] * A.uz, dq = -d[0] * A.uz + d[2] * A.ux; let ta = t0, tb = Math.min(b, best);
        for (const [p, v, lo, hi] of [[l0, dl, 0, A.L], [q0, dq, -A.hw, A.hw]]) {
          if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) tb = -1; continue; }
          const u = (lo - p) / v, w = (hi - p) / v; ta = Math.max(ta, Math.min(u, w)); tb = Math.min(tb, Math.max(u, w));
        }
        if (ta >= tb || Math.min(Y(ta), Y(tb)) > (T.kappe ? Math.max(top, ...T.kappe) : top) + 1.5) continue;
        for (let t = ta, vor = ta; t <= tb; vor = t, t += 0.2) { if (voll(t)) break; if (in3(t)) { best = Math.min(best, t > ta ? halb(vor, t, in3) : t); break; } }
      }
      return best;
    };
    const aus = []; let t = a, unten = in3(a);
    for (let runde = 0; runde < 6 && t < b - 1e-6; runde++) {
      if (!unten) { const e = eintritt(t); if (e >= b) { if (!aus.length) return null; aus.push({ von: t, bis: b, unten: false, fest: null }); return aus; } if (e > t) aus.push({ von: t, bis: e, unten: false, fest: null }); t = e; unten = true; continue; }
      let vor = t, art = null, ende = b, raus = false;
      for (let u = t; ; u = Math.min(b, u + 0.2)) {
        if (voll(u)) { ende = u > vor ? halb(vor, u, voll) : u; const f = Math.max(vor, ende - 0.02), zn = zoneAn(X(f), Zz(f)); art = Y(ende) <= (zn && zn.p <= 1 ? zoneH(zn.zn, zn.p) : boden) + 0.06 ? 'boden' : 'wand'; break; }
        if (u > vor && !in3(u)) { ende = u; raus = true; break; }
        if (u >= b) break; vor = u;
      }
      aus.push({ von: t, bis: ende, unten: true, fest: art }); if (!raus) return aus;
      t = ende; unten = false;
    }
    return aus;
  };
  // Richtung der getroffenen Fläche (zum Hohlraum hin) am Einschlag p: Boden, Decke, sonst die Seite, auf der es ringsum frei ist
  const normaleAn = (p, terrain) => {
    const Z = zoneAn(p[0], p[2]), by = Z && Z.p <= 1 ? zoneH(Z.zn, Z.p) : boden, frei = (x, y, z) => imRaum(x, z) && !fest(x, y, z, terrain);
    if (Math.abs(p[1] - by) < 0.08) return [0, 1, 0]; if (!(Z && Z.p <= 1) && Math.abs(p[1] - decke) < 0.08) return [0, -1, 0];
    let nx = 0, nz = 0; for (let i = 0; i < 16; i++) { const w = i * Math.PI / 8, x = Math.cos(w), z = Math.sin(w); if (frei(p[0] + x * 0.12, p[1], p[2] + z * 0.12)) { nx += x; nz += z; } }
    const l = Math.hypot(nx, nz); return l > 0.5 ? [nx / l, 0, nz / l] : null;
  };
  // 24.12. Blick aus der Unterführung ins Freie: von u (unten) nach o (außen); Punkt, an dem der Weg durch ein offenes Ende hinausgeht, oder null (Wand dazwischen)
  const austritt = (ux, uz, ox, oz) => {
    if (!T.kappe || !imRaum(ux, uz)) return null; const L = Math.hypot(ox - ux, oz - uz), n = Math.max(1, Math.ceil(L / 0.25)); let vor = zoneAn(ux, uz);
    for (let i = 1; i <= n; i++) {
      const x = ux + (ox - ux) * i / n, z = uz + (oz - uz) * i / n; if (inWand(x, z, UG)) return null;
      const Z = zoneAn(x, z); if (!Z && !imArm(x, z)) return vor && vor.l < 0.5 ? { x, z } : null; vor = Z;
    }
    return { x: ox, z: oz };
  };
  return { austritt, kappeAn, untenAn, fest, schussWeg, normaleAn, kasten: [bx0, bz0, bx1, bz1], T, UG, boden, decke, arme, zonen, saeulen, buchten, autos, autoNah, imArm, imRaum, zoneAn, zoneH, hoehe, ebeneNach, blockiert, strahl, verdeckt, unterirdisch, drohneHier, drohneBahn, deckeAn, wegHaeuser, nah, welt, lokal, knoten, gleichOrt, lenken, feldZiele };
}

// 24.12. Garage und Unterführung als ein Bauwerk: Jede Frage geht an den Hohlraum, in dessen Nähe der Punkt liegt (sie sind 35 m auseinander). Die Felder der Garage
// (arme, zonen, saeulen, buchten …) bleiben, wie sie waren; die Unterführung steht unter uf, die Garage allein unter garage.
function tgVerbund(garage, uf, terrain) {
  const alle = [garage, uf], bei = (x, z, r = 0) => (uf.nah(x, z, r) ? uf : garage), T = terrain;
  const beide = p => (uf.nah(p.x, p.z) && uf.unterirdisch(p, T) ? uf : garage.unterirdisch(p, T) ? garage : null);
  return {
    ...garage, garage, uf, kaesten: alle.map(g => g.kasten),
    nah: (x, z, r = 0) => garage.nah(x, z, r) || uf.nah(x, z, r),
    imArm: (x, z) => bei(x, z).imArm(x, z), imRaum: (x, z) => bei(x, z).imRaum(x, z), autoNah: (x, z, r) => garage.autoNah(x, z, r),
    zoneAn: (x, z, rand = 0) => bei(x, z, rand).zoneAn(x, z, rand), hoehe: (x, z, eb) => bei(x, z).hoehe(x, z, eb), ebeneNach: (x, z, eb) => bei(x, z).ebeneNach(x, z, eb),
    blockiert: (x, z, r, eb, hopt) => bei(x, z, r + 1).blockiert(x, z, r, eb, hopt), strahl: (x0, z0, x1, z1) => bei(x0, z0).strahl(x0, z0, x1, z1),
    deckeAn: (x, z) => bei(x, z).deckeAn(x, z), austritt: (ux, uz, ox, oz) => uf.austritt(ux, uz, ox, oz),
    unterirdisch: p => !!beide(p), verdeckt: (a, b) => (beide(a) ?? beide(b) ?? garage).verdeckt(a, b, T),
    drohneHier: (x, y, z) => bei(x, z, 1).drohneHier(x, y, z, T), drohneBahn: (a, b) => { const v = garage.drohneBahn(a, b, T); return v !== undefined ? v : uf.drohneBahn(a, b, T); },
    untenAn: (x, y, z) => bei(x, z).untenAn(x, y, z, T), normaleAn: p => bei(p[0], p[2]).normaleAn(p, T),
    schussWeg: (o, d, a, b) => garage.schussWeg(o, d, a, b, T) ?? uf.schussWeg(o, d, a, b, T),
    gleichOrt: (x0, z0, e0, x1, z1, e1) => bei(x0, z0).gleichOrt(x0, z0, e0, x1, z1, e1),
    // Wegpunkt: Wer unten ist, muss erst aus seinem Hohlraum hinaus; ein Ziel im anderen Hohlraum zählt dabei als Ziel an der Oberfläche
    lenken: (x, z, eb, px, pz, pe) => {
      if (eb !== UG && pe !== UG) return null; const hier = eb === UG ? bei(x, z) : bei(px, pz);
      return hier.lenken(x, z, eb, px, pz, pe === UG && bei(px, pz) !== hier ? 0 : pe);
    },
    feldZiele: p => bei(p.x, p.z).feldZiele(p),
  };
}

// gelaende und kollision um die Garage erweitern (Server: server/welt.mjs, Client: client/welt.mjs); vor Wegfeld und Spielaufbau
export function tgEinbauen(gelaende, kollision, meta) {
  if (gelaende.tg || !tgFuer(meta)) return null;
  const terrain = (x, z) => gelaende.terrainAn(x, z), g = tgVerbund(tgBauen(terrain), tgBauen(terrain, UF), terrain);
  const hAlt = gelaende.hoeheAn.bind(gelaende), vAlt = gelaende.verdeckt.bind(gelaende);
  gelaende.hoeheAn = (x, z, eb = 0) => { const h = g.hoehe(x, z, eb); return h ?? hAlt(x, z, eb === UG ? 0 : eb); };
  gelaende.verdeckt = (a, b) => (g.unterirdisch(a) || g.unterirdisch(b) ? g.verdeckt(a, b) : vAlt(a, b));
  gelaende.tg = g;
  if (kollision) {
    const bAlt = kollision.blockiert.bind(kollision), sAlt = kollision.strahl.bind(kollision), eAlt = kollision.ebeneNach.bind(kollision);
    const UGOPT = { eb: UG, ohne: -1, panzer: false, liegt: false, nied: false };   // Fahrzeuge im UG (kollision.hind, Einträge mit eb)
    kollision.blockiert = (x, z, r = 0.3, eb = 0, hopt = null) => {
      const v = g.blockiert(x, z, r, eb, hopt);
      if (v === false && eb === UG && kollision.hind) { UGOPT.ohne = hopt?.ohne ?? -1; UGOPT.panzer = !!hopt?.panzer; UGOPT.liegt = !!hopt?.liegt; if (kollision.hind.treffer(x, z, r, UGOPT)) return true; }
      if (v === false && eb === UG && kollision.san && kollision.sanEb === UG && kollision.san.trifft(x, z, r, hopt?.nied || hopt?.fahrzeug ? SAN_NIED : null)) return true;   // 13.12. Verbandsplatz in der Garage: Unimog sperrt, durch die Betten fährt man, darüber steigt man
      return v ?? bAlt(x, z, r, eb, hopt);
    };
    // unten in der Garage und tief in Rampe/Treppe (ab 70 %: Kopf unter der Straße) zählen nur die Wände der Garage
    const tief = (x, z, eb) => eb === 0 && g.nah(x, z) && (g.zoneAn(x, z)?.p ?? 0) > 0.7;
    kollision.strahl = (x0, z0, x1, z1, eb = 0, zaehlt = null, hoch = null) => (eb === UG || tief(x0, z0, eb) ? g.strahl(x0, z0, x1, z1) : sAlt(x0, z0, x1, z1, eb, zaehlt, hoch));
    kollision.strahlOben = (...a) => sAlt(...a);   // 24.12. Schuss über der Straße: nur die Wände der Oberfläche, auch über einer Rampe (gemeinsam/schuss.mjs)
    kollision.ebeneNach = (x, z, eb) => { const v = g.ebeneNach(x, z, eb); return v ?? eAlt(x, z, eb === UG ? 0 : eb); };
    kollision.tg = g;
    const sfAlt = kollision.sichtfrei.bind(kollision);   // Blick zwischen 0 und UG in derselben Rampe/Treppe
    kollision.sichtfrei = (x0, z0, x1, z1, e0 = 0, e1 = e0) => {
      if (e0 === e1) return sfAlt(x0, z0, x1, z1, e0, e1);
      if (g.gleichOrt(x0, z0, e0, x1, z1, e1)) return g.strahl(x0, z0, x1, z1) >= 1;
      if ((e0 === UG && !e1) || (e1 === UG && !e0)) { const [ux, uz, ox, oz] = e0 === UG ? [x0, z0, x1, z1] : [x1, z1, x0, z0], a = g.austritt(ux, uz, ox, oz); return !!a && sfAlt(a.x, a.z, ox, oz, 0, 0); }   // 24.12. durch das offene Ende der Unterführung
      return sfAlt(x0, z0, x1, z1, e0, e1);
    };
    g.weg = g.wegHaeuser(kollision.polys.map(p => p.ring)); for (const k of g.weg) kollision.polys[k].tot = true;
  }
  return g;
}
