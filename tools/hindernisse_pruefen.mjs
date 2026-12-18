// Bäume und große Büsche gegen die echten Kartendaten prüfen (0.33.0): niemand darf irgendwo eingesperrt werden oder an Startplätzen, Eingängen, Behältern,
// Fahrzeugen oder auf der Fahrbahn festsitzen.
//   Büsche, die stören, fallen aus client/welt/pflanzen.json (Kollision und Anzeige).
//   Bäume bleiben; stört ihr Stamm, bekommt der Baum in client/welt/baeume.json einen vierten Wert = größter Kollisionsradius.
// Aufruf: node tools/hindernisse_pruefen.mjs           prüft und schreibt die Änderungen
//         node tools/hindernisse_pruefen.mjs --nur     prüft nur (Rückgabewert 1, wenn etwas zu ändern wäre)
// Nach tools/pflanzen_platzieren.mjs oder neuen Weltdaten einmal laufen lassen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { fahrNetz } from '../zombi3d/server/strassennetz.mjs';
import { evakOrte } from '../zombi3d/server/evakweg.mjs';
import { mitStamm, haselMarkieren } from '../zombi3d/gemeinsam/baeume.mjs';
import { buschKreis, istBusch } from '../zombi3d/gemeinsam/buesche.mjs';
import { wegeKarte, aufWeg } from '../zombi3d/gemeinsam/bodenkarte.mjs';
import { mitMassen } from '../zombi3d/gemeinsam/fahrzeuge.mjs';
import { fahrzeugFrei } from '../zombi3d/gemeinsam/fahren.mjs';
import { BAUM_RADIUS, KOERPER_RADIUS, ZOMBIE_RADIUS, KARTEN_RAND } from '../zombi3d/gemeinsam/regeln.mjs';
import { Raster } from '../zombi3d/gemeinsam/raster.mjs';
import { nahMaske } from '../zombi3d/server/wegfeld.mjs';

export const WELT = process.env.ZOMBI3D_WELT || path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d/client/welt');
// m: so weit bleibt die Kante eines Hindernisses mindestens weg von …
export const ABSTAND = { start: 1.5, kiste: 1.5, eingang: 0.9, behaelter: 0.9, fahrzeug: 0.9 };
const EINGANG_WEG = 2.2;   // m vor jeder Tür und jedem Fenster (außen), die frei bleiben
export const RASTER = 0.25;   // m: Raster der Erreichbarkeitsprüfung

const abstandStrecke = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const abstandFahrzeug = (x, z, a) => { const ux = Math.sin(a.w), uz = Math.cos(a.w), dx = x - a.x - ux * a.kv, dz = z - a.z - uz * a.kv; return Math.hypot(Math.max(Math.abs(dx * ux + dz * uz) - a.kl / 2, 0), Math.max(Math.abs(dx * uz - dz * ux) - a.b / 2, 0)); };

// Alles, was frei bleiben muss: [{ art, abstand(x, z) → m, soll }]; `nahe(x, z)` liefert nur die Einträge in der Nähe (0.37.0: Ortsraster, sonst wächst die Prüfung mit dem
// Quadrat der Kartenfläche)
const NAEHE = 6;   // m: so weit reicht ein Eintrag im Raster über sich hinaus (größter Baum-/Buschradius + Abstand)
export function freiraeume(welt) {
  const aus = [], raster = new Raster(16), dazu = (f, x0, z0, x1, z1) => { aus.push(f); raster.setze(x0 - NAEHE, z0 - NAEHE, x1 + NAEHE, z1 + NAEHE, f); };
  const punkt = (art, px, pz, soll) => dazu({ art, soll, abstand: (x, z) => Math.hypot(x - px, z - pz) }, px, pz, px, pz);
  for (const s of welt.start) punkt('start', s.x, s.z, ABSTAND.start);
  if (welt.kiste) punkt('kiste', welt.kiste[0], welt.kiste[1], ABSTAND.kiste);
  for (const h of welt.innen?.haeuser ?? []) for (const d of [h.haustuer, ...(h.zugaenge ?? [])]) if (d) dazu({ art: 'eingang', soll: ABSTAND.eingang, abstand: (x, z) => abstandStrecke(x, z, d.x, d.z, d.x + d.nx * EINGANG_WEG, d.z + d.nz * EINGANG_WEG) }, Math.min(d.x, d.x + d.nx * EINGANG_WEG), Math.min(d.z, d.z + d.nz * EINGANG_WEG), Math.max(d.x, d.x + d.nx * EINGANG_WEG), Math.max(d.z, d.z + d.nz * EINGANG_WEG));
  for (const b of welt.behaelter) if (!b.innen && b.art !== 'auto') punkt('behaelter', b.x, b.z, ABSTAND.behaelter);
  for (const a of mitMassen(welt.autos)) { const l = a.kl / 2 + Math.abs(a.kv ?? 0) + 1; dazu({ art: 'fahrzeug', soll: ABSTAND.fahrzeug, abstand: (x, z) => abstandFahrzeug(x, z, a) }, a.x - l, a.z - l, a.x + l, a.z + l); }
  aus.nahe = (x, z) => raster.bei(x, z);
  return aus;
}

// Erreichbarkeit auf einem feinen Raster: Zellen, die ein Körper (Radius r) ohne Bäume/Büsche vom Start aus erreicht, die mit ihnen frei, aber abgeschnitten sind.
// 0.37.0: Die Zellen ohne Bäume/Büsche (grund) werden je Welt nur einmal bestimmt und nur dort geprüft, wo ein Hindernis in der Nähe ist (nahMaske des Wegfelds);
// Bäume und Büsche werden als Kreise eingestanzt (gleiches Ergebnis wie baumTrifft/buschTrifft je Zelle, aber viel schneller).
const GRUND = new WeakMap();
export function abgeschnitten(welt, r = KOERPER_RADIUS, schritt = RASTER) {
  const k = welt.kollision, R = k.r, n = Math.floor((R.g - 2 * KARTEN_RAND) / schritt), ox = R.xw + KARTEN_RAND, oz = R.zn + KARTEN_RAND, ortX = i => ox + (i + 0.5) * schritt, ortZ = j => oz + (j + 0.5) * schritt;
  const ignorieren = welt.innen.tuerenIgnorieren; welt.innen.tuerenIgnorieren = true;
  try {
    const OHNE = { baeumeFrei: true, buescheFrei: true };
    let grund = GRUND.get(k);
    if (!grund || grund.n !== n || grund.r !== r) {
      const g = new Uint8Array(n * n), N = Math.round(R.g), nah = nahMaske(k, R, N);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = ortX(i), z = ortZ(j), cx = Math.floor(x + R.ox), cz = Math.floor(z + R.oz), c = j * n + i;
        if (nah[cz * N + cx] && k.blockiert(x, z, r, 0, OHNE)) continue;
        g[c] = 1;
      }
      grund = { n, r, daten: g }; GRUND.set(k, grund);
    }
    const stanzen = (m, kreise) => {   // Kreise (x, z, Radius) aus der Maske löschen
      for (const [bx, bz, rad] of kreise) {
        const j0 = Math.max(0, Math.floor((bz - rad - oz) / schritt - 0.5)), j1 = Math.min(n - 1, Math.ceil((bz + rad - oz) / schritt - 0.5)), i0 = Math.max(0, Math.floor((bx - rad - ox) / schritt - 0.5)), i1 = Math.min(n - 1, Math.ceil((bx + rad - ox) / schritt - 0.5));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = ortX(i) - bx, dz = ortZ(j) - bz; if (dx * dx + dz * dz < rad * rad) m[j * n + i] = 0; }
      }
    };
    // Vergleich: die Bäume wie bis 0.32.0 (Radius BAUM_RADIUS) gehörten schon vorher dazu
    const alt = Uint8Array.from(grund.daten), mit = Uint8Array.from(grund.daten);
    stanzen(alt, k.baeume.map(([bx, bz]) => [bx, bz, BAUM_RADIUS + r]));
    stanzen(mit, [...k.baeume.map(([bx, bz], i) => [bx, bz, k.baumR[i] + r]), ...k.buesche.map(b => [b.x, b.z, b.r + r])]);
    const fluten = frei => {
      const da = new Uint8Array(n * n), q = new Int32Array(n * n); let kopf = 0, ende = 0;
      for (const s of welt.start) { const c = Math.round((s.z - oz) / schritt - 0.5) * n + Math.round((s.x - ox) / schritt - 0.5); if (frei[c] && !da[c]) { da[c] = 1; q[ende++] = c; } }
      // auch die Straße vor der Haustür der Kirche (die Starts liegen drinnen)
      while (kopf < ende) {
        const c = q[kopf++], i = c % n;
        for (const m of [i > 0 ? c - 1 : -1, i < n - 1 ? c + 1 : -1, c - n, c + n]) if (m >= 0 && m < n * n && frei[m] && !da[m]) { da[m] = 1; q[ende++] = m; }
      }
      return da;
    };
    const vorher = fluten(alt), nachher = fluten(mit), zellen = [];
    for (let c = 0; c < n * n; c++) if (vorher[c] && mit[c] && !nachher[c]) zellen.push([ortX(c % n), ortZ(Math.floor(c / n))]);
    return { zellen, erreicht: nachher.reduce((a, b) => a + b, 0), vorher: vorher.reduce((a, b) => a + b, 0) };
  } finally { welt.innen.tuerenIgnorieren = ignorieren; }
}

// Dasselbe im Wegfeld der Zombies (1-m-Raster mit Übergängen): Zellen, von denen aus ohne Büsche und mit dünnen Stämmen ein Weg zum Start führte, jetzt keiner mehr
export function wegfeldAbgeschnitten(welt) {
  const k = welt.kollision, wf = welt.wegfeld, n = wf.n;
  const fluten = () => {
    const da = new Uint8Array(n * n), q = [];
    // Quelle: eine freie Zelle vor der Haustür des Safehouse
    for (const h of welt.innen.haeuser.filter(h => h.plan.lager)) for (const d of [h.haustuer, ...(h.zugaenge ?? [])]) for (let m = 1.2; m < 4; m += 0.4) { const c = wf.zelle(d.x + d.nx * m, d.z + d.nz * m); if (c >= 0 && !wf.zu(c) && !da[c]) { da[c] = 1; q.push(c); } }
    for (let kopf = 0; kopf < q.length; kopf++) { const c = q[kopf]; for (let r = 0, bits = wf.nach[c]; bits; r++, bits >>= 1) { if (!(bits & 1)) continue; const m = c + wf.dc[r]; if (!da[m]) { da[m] = 1; q.push(m); } } }
    return da;
  };
  const rechnen = () => wf.neuBerechnen(0, 0, n, true);   // ganze Fläche, aber nur dort, wo ein Hindernis nah ist (nahMaske)
  const radien = k.baumR, groesst = k.baumMax, buesche = k.buesche;
  rechnen(); const nachher = fluten(), frei = Uint8Array.from({ length: n * n }, (_, c) => (wf.zu(c) ? 0 : 1));
  k.baumR = k.baeume.map(() => BAUM_RADIUS); k.baumMax = BAUM_RADIUS; k.setzeBuesche([]);
  rechnen(); const vorher = fluten();
  k.baumR = radien; k.baumMax = groesst; k.setzeBuesche(buesche); rechnen();
  const zellen = [];
  for (let c = 0; c < n * n; c++) if (vorher[c] && frei[c] && !nachher[c]) zellen.push([c % n - wf.ox + 0.5, Math.floor(c / n) - wf.oz + 0.5]);
  return { zellen };
}

// Ein Durchlauf der Prüfung auf den Dateien im Ordner. Rückgabe: { baeume, pflanzen (neu), entfernt: { grund: Zahl }, gedeckelt: [Index …], offen: [Zellen] }
export function pruefen(ordner = WELT, { melden = () => {} } = {}) {
  const lies = n => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8'));
  const roh = lies('baeume.json').map(b => b.slice(0, 3)), stand = lies('pflanzen.json'), strassen = lies('strassen.json'), alt = lies('baeume.json');
  const welt = ladeWelt(ordner), k = welt.kollision; k.setzeGrenze(null); const halb = k.r, wege = wegeKarte(strassen, halb);
  const aufStrasse = (x, z) => aufWeg(wege, halb, x, z);
  const baumRaster = Raster.vonPunkten(roh.map((b, i) => [b[0], b[1], i]), b => [b[0], b[1]], 8);   // Bäume nach Ort (0.37.0)
  // 18.12. Deckel aus baeume.json bleiben Ausgangswert (es wird nur weiter gedeckelt): ob neben einem Baum eine Tasche entsteht, hing vom Ladezustand ab –
  // ohne das pendelte das Ergebnis von Lauf zu Lauf (61/62 gedeckelte Bäume) und runde5_baeume blieb rot
  // 18.12. Radien wie im Server (server/welt.mjs): Stadtbäume als Hasel (andere Höhe → anderer Stamm); dahinter die Bäume der Baumscheiben (buchtBaeume)
  // mit ihren eigenen Radien – sie stehen nicht in baeume.json und werden nicht gedeckelt
  const rohH = roh.map(b => b.slice()); haselMarkieren(rohH, lies('haeuser_grund.json'));
  const radien = [...mitStamm(rohH).map(b => b[3]), ...k.baumR.slice(roh.length)], deckel = radien.map((_, i) => alt[i]?.[3] ?? Infinity), gruende = {};
  const setzeRadien = () => { k.baumR = radien.map((r, i) => Math.min(r, deckel[i])); k.baumMax = Math.max(...k.baumR); };
  const kappen = (i, auf) => { const neu = Math.max(BAUM_RADIUS, Math.floor(auf * 100) / 100); if (neu < Math.min(radien[i], deckel[i])) { deckel[i] = neu; return true; } return false; };
  const entfernt = {}, weg = new Set(), raus = (i, grund) => { if (!weg.has(i)) { weg.add(i); entfernt[grund] = (entfernt[grund] ?? 0) + 1; } };
  const imSpiel = new Set(k.buesche.map(q => Math.round(q.x * 100) + ',' + Math.round(q.z * 100)));
  const buesche = stand.p.map((e, i) => ({ i, e })).filter(({ e }) => istBusch(stand, e)).map(({ i, e }) => ({ i, ...buschKreis(e) }))
    .filter(b => imSpiel.has(Math.round(b.x * 100) + ',' + Math.round(b.z * 100)));   // 18.12. nur Büsche, die der Server lädt (ohne Kaufmarkt-, Sportplatz- und Torstreifen; server/welt.mjs)
  const setzeBuesche = () => k.setzeBuesche(buesche.filter(b => !weg.has(b.i)));
  const raeume = freiraeume(welt);

  // 1. Abstände und Fahrbahn
  for (const b of buesche) {
    const eng = raeume.nahe(b.x, b.z).find(f => f.abstand(b.x, b.z) - b.r < f.soll);
    if (eng) raus(b.i, eng.art);
    else if (aufStrasse(b.x, b.z) || Array.from({ length: 8 }, (_, a) => a * Math.PI / 4).some(a => aufStrasse(b.x + Math.sin(a) * b.r * 0.6, b.z + Math.cos(a) * b.r * 0.6))) raus(b.i, 'weg');
  }
  roh.forEach(([x, z], i) => {
    for (const f of raeume.nahe(x, z)) { const d = f.abstand(x, z); if (d - Math.min(radien[i], deckel[i]) < f.soll && kappen(i, d - f.soll)) gruende[i] = f.art; }
  });
  setzeRadien(); setzeBuesche();

  // 2. Fahrnetz des Zivilverkehrs und Treffpunkte des Evakuierungsbusses wie mit den alten, dünnen Stämmen
  const duenn = () => { k.baumR = radien.map(() => BAUM_RADIUS); k.baumMax = BAUM_RADIUS; };
  const kanten = () => new Set(fahrNetz({ meta: welt.meta, strassen: welt.strassen, kollision: k }).knoten.flatMap(a => [...a.nach.keys()].filter(j => j > a.i).map(j => a.i + ':' + j)));
  for (let runde = 0; runde < 8; runde++) {
    duenn(); const soll = kanten(); setzeRadien(); const ist = kanten(), fehlt = [...soll].filter(e => !ist.has(e));
    if (!fehlt.length) break;
    const knoten = fahrNetz({ meta: welt.meta, strassen: welt.strassen, kollision: null }).knoten; let n = 0;
    for (const e of fehlt) { const [a, b] = e.split(':').map(j => knoten[+j]); for (const [x, z, i] of baumRaster.bereich(Math.min(a.x, b.x) - 5, Math.min(a.z, b.z) - 5, Math.max(a.x, b.x) + 5, Math.max(a.z, b.z) + 5)) { const d = abstandStrecke(x, z, a.x, a.z, b.x, b.z); if (d < 4.5 && Math.min(radien[i], deckel[i]) > BAUM_RADIUS && kappen(i, Math.min(radien[i], deckel[i]) - 0.15)) n++; }; }
    melden(`Fahrnetz: ${fehlt.length} Verbindungen fehlten, ${n} Bäume gedeckelt`); setzeRadien(); if (!n) break;
  }
  // Fahrzeuge, die vorher frei standen, stehen weiter frei
  mitMassen(welt.autos).forEach((a, n) => {
    for (let runde = 0; runde < 20 && !fahrzeugFrei(k, a.art, n, a.x, a.z, a.w); runde++) { let g = 0; for (const [x, z, i] of baumRaster.bereich(a.x - 8, a.z - 8, a.x + 8, a.z + 8)) { if (abstandFahrzeug(x, z, a) < Math.min(radien[i], deckel[i]) + 0.3 && kappen(i, Math.min(radien[i], deckel[i]) - 0.1)) g++; } setzeRadien(); if (!g) break; }
  });

  // 3. Taschen: niemand wird eingesperrt (feines Raster für Spieler, Wegfeld für Zombies)
  let offen = [];
  for (let runde = 0; runde < 12; runde++) {
    const a = abgeschnitten(welt, KOERPER_RADIUS), b = wegfeldAbgeschnitten(welt);
    offen = [...a.zellen.map(c => [...c, 0.5]), ...b.zellen.map(c => [...c, 1.2])];
    melden(`Runde ${runde + 1}: abgeschnitten ${a.zellen.length} Rasterzellen, ${b.zellen.length} Wegfeldzellen`);
    if (!offen.length) break;
    let geaendert = 0;
    const reich = KOERPER_RADIUS + (runde > 5 ? 0.8 : 0);
    const offenR = Raster.vonPunkten(offen, c => [c[0], c[1]], 4), naheOffen = (x, z, rad) => offenR.bereich(x - rad - 2.5, z - rad - 2.5, x + rad + 2.5, z + rad + 2.5);   // 2,5 m: größter Zuschlag `nah` + Rastermaß
    for (const b2 of buesche) if (!weg.has(b2.i) && naheOffen(b2.x, b2.z, b2.r + reich).some(([x, z, nah]) => Math.hypot(b2.x - x, b2.z - z) < b2.r + reich + nah)) { raus(b2.i, 'tasche'); geaendert++; }
    if (!geaendert) roh.forEach(([x, z], i) => { const r = Math.min(radien[i], deckel[i]); if (r > BAUM_RADIUS && naheOffen(x, z, r + ZOMBIE_RADIUS).some(([px, pz, nah]) => Math.hypot(x - px, z - pz) < r + ZOMBIE_RADIUS + nah) && kappen(i, r - 0.15)) geaendert++; });
    setzeRadien(); setzeBuesche();
    if (!geaendert) break;
  }

  // Ergebnis in Dateiform: gedeckelt = Bäume, deren Radius kleiner bleibt als gemessen (frühere Deckel gelten weiter, wenn sie noch nötig sind)
  const baeume = roh.map((b, i) => (deckel[i] < radien[i] ? [...b, deckel[i]] : b));
  const pflanzen = { ...stand, p: stand.p.filter((_, i) => !weg.has(i)) };
  const vorherDeckel = alt.filter(b => b.length > 3).length;
  setzeRadien(); setzeBuesche();
  return { baeume, pflanzen, entfernt, gedeckelt: baeume.flatMap((b, i) => (b.length > 3 ? [i] : [])), vorherDeckel, offen, evak: evakOrte(welt, welt.start[0]).length, gruende, radien };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const nur = process.argv.includes('--nur'), e = pruefen(WELT, { melden: console.log });
  const alt = ['baeume.json', 'pflanzen.json'].map(n => fs.readFileSync(path.join(WELT, n), 'utf8').trim()), neu = [JSON.stringify(e.baeume), JSON.stringify(e.pflanzen)];
  console.log('Büsche entfernt:', JSON.stringify(e.entfernt), '· Bäume gedeckelt:', e.gedeckelt.length, '· noch abgeschnitten:', e.offen.length, '· Evakuierungsorte:', e.evak);
  const anders = alt.some((a, i) => JSON.stringify(JSON.parse(a)) !== neu[i]);
  if (!nur && anders) { ['baeume.json', 'pflanzen.json'].forEach((n, i) => fs.writeFileSync(path.join(WELT, n), neu[i])); console.log('geschrieben'); }
  else console.log(anders ? 'Es wäre etwas zu ändern' : 'alles in Ordnung');
  process.exit(e.offen.length || (nur && anders) ? 1 : 0);
}
