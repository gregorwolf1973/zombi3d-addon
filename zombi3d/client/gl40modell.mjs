// 25.12. Gregor: „mach das so ähnlich [Granatpistole 40 mm der Bundeswehr], als rein mechanisches Visier, verrunde die Ecken, damit die Grapi besser aussieht“.
// Eigenes Modell (kein fremdes Asset), Maße nach dem Seitenbild der Bundeswehr (AG40-1A1: 683 mm mit ausgezogener Stütze, Rohr 44 mm).
// Waffenrahmen wie alle Modelle (client/waffenmodelle.mjs): +x = Laufrichtung, +y = oben, +z = rechts vom Schützen, Ursprung nahe dem Pistolengriff, Maße in Metern.
// Knoten: `lauf` (kippt zum Laden um das Gelenk vorn, trägt Korn und Visier), `klapp` (Kimmen 50 / 100 m), `leiter` (150–350 m), Marken `muendung`, `vorder`, `griff`.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from './lib/jsm/utils/BufferGeometryUtils.js';
import { VISIER_WEITE, visierWinkel } from '../gemeinsam/waffen.mjs';

const FARBE = { stahl: 0x34352d, dunkel: 0x1d1e1b, griff: 0x23282a, gummi: 0x17191a, messing: 0x9c8448 };
// Bildpunkte des Seitenbilds (2000 px breit) → Meter
const PX = 0.0003817, X = px => (px - 776) * PX, Y = py => (433 - py) * PX + 0.012;
const ACHSE = Y(276), GELENK = [X(1277), Y(382)];
// Visierlinie: Kornspitze und die Kimmen so hoch, dass die Linie um den Wurfwinkel der eingestellten Entfernung über der Rohrachse liegt
const KORN = { x: 0.306, y: 0.1165 }, KLAPP = { x: X(698), y: 0.1015 }, LEITER = { x: 0.016, y: 0.1005 };
const linie = (x, stufe) => KORN.y + (KORN.x - x) * Math.tan(visierWinkel('gl40', stufe));
// hintere Marke je Stufe im Waffenrahmen (client/visierlinie.mjs)
export const GL40_VISIER = { korn: [KORN.x - 0.0025, KORN.y, 0], kimmen: VISIER_WEITE.gl40.map((_, i) => { const x = i === 0 ? KLAPP.x - 0.006 : i === 1 ? KLAPP.x - 0.002 : LEITER.x; return [x - 0.0012, linie(x, i), 0]; }), leiterAb: 2 };

// ---- Formen mit gerundeten Kanten ----
function umriss(p, r) {   // Vieleck mit runden Ecken (r in m)
  const s = new THREE.Shape(), n = p.length, d = (a, b, l) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.min(l / L, 0.45); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  for (let i = 0; i < n; i++) { const v = p[(i + n - 1) % n], c = p[i], w = p[(i + 1) % n], a = d(c, v, r), b = d(c, w, r); if (i) s.lineTo(...a); else s.moveTo(...a); s.quadraticCurveTo(c[0], c[1], ...b); }
  s.closePath(); return s;
}
const fertig = g => { const c = toCreasedNormals(g, 0.75); for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal') c.deleteAttribute(k); return c; };
function platte(form, b, f, stufen) { const g = new THREE.ExtrudeGeometry(form, { depth: b - 2 * f, bevelEnabled: true, bevelThickness: f, bevelSize: f, bevelOffset: -f, bevelSegments: stufen, curveSegments: 5 }); return g.translate(0, 0, -b / 2 + f); }
// Seitenansicht (x, y), Breite b um z
const seite = (p, b, f, { r = 0.0012, z = 0, stufen = 2 } = {}) => fertig(platte(umriss(p, r), b, f, stufen).translate(0, 0, z));
const foto = p => p.map(([a, b]) => [X(a), Y(b)]);
// Ansicht von hinten (z, y), Länge x0…x1; loecher = Vielecke
function quer(p, x0, x1, f, { r = 0.001, stufen = 2, loecher = [] } = {}) {
  const s = umriss(p, r); for (const l of loecher) s.holes.push(new THREE.Path(umriss(l, 0.0006).getPoints(4)));
  return fertig(platte(s, x1 - x0, f, stufen).rotateY(Math.PI / 2).translate((x0 + x1) / 2, 0, 0));
}
// Drehteil um eine Achse längs x: Punkte [x, Halbmesser]
function dreh(p, y, z = 0, n = 36) {
  const g = new THREE.LatheGeometry(p.map(([x, r]) => new THREE.Vector2(r, x)), n).toNonIndexed(), a = g.attributes.position, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  // Flächen nach außen: Umlaufsinn an der längsten Mantelfläche prüfen
  let best = 0, aussen = 1; for (let i = 0; i < a.count; i += 3) { A.fromBufferAttribute(a, i); B.fromBufferAttribute(a, i + 1); C.fromBufferAttribute(a, i + 2); const nn = B.clone().sub(A).cross(C.clone().sub(A)), fl = nn.length(), rad = (A.x + B.x + C.x) * nn.x + (A.z + B.z + C.z) * nn.z; if (fl > best && Math.abs(rad) > 1e-12) { best = fl; aussen = Math.sign(rad); } }
  if (aussen < 0) for (const q of Object.values(g.attributes)) for (let i = 0; i < q.count; i += 3) for (let k = 0; k < q.itemSize; k++) { const t = q.getComponent(i + 1, k); q.setComponent(i + 1, k, q.getComponent(i + 2, k)); q.setComponent(i + 2, k, t); }
  return fertig(g.rotateZ(-Math.PI / 2).translate(0, y, z));
}
const knopf = (px, py, r, z, h = 0.0016) => { const s = Math.sign(z), g = new THREE.CylinderGeometry(r * 0.82, r, h, 16).toNonIndexed().rotateX(s * Math.PI / 2).translate(X(px), Y(py), z + s * h / 2); return fertig(g); };
const ring = (x, y, r, t) => fertig(new THREE.TorusGeometry(r, t, 8, 20).toNonIndexed().rotateY(Math.PI / 2).translate(x, y, 0));

// ---- weiße Zahlen und Punkte ----
const ZEICHEN = ['50', '100', '150', '200', '250', '300', '350', 'S', 'F', '•'];
let _schrift = null;
function schriftStoff() {
  if (_schrift || typeof document === 'undefined') return _schrift;
  const c = document.createElement('canvas'); c.width = 640; c.height = 64; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 32px sans-serif';
  ZEICHEN.forEach((t, i) => { g.fillStyle = t === 'F' ? '#d8402c' : '#ece9dc'; if (t === '•') { g.beginPath(); g.arc(i * 64 + 32, 32, 26, 0, 7); g.fill(); } else { g.save(); g.translate(i * 64 + 32, 34); if (t.length === 1) g.scale(1.7, 1.7); g.fillText(t, 0, 0); g.restore(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (_schrift = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.35, roughness: 0.7, metalness: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }));
}
// Zeichen t, Kantenlänge h; blick: 'auge' = zum Schützen (−x), 'rechts' / 'links' = Seitenfläche
function zeichen(t, h, x, y, z, blick) {
  const g = new THREE.PlaneGeometry(h, h), i = ZEICHEN.indexOf(t), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + 0.02 + uv.getX(k) * 0.96) / ZEICHEN.length);
  if (blick === 'auge') g.rotateY(-Math.PI / 2); else if (blick === 'links') g.rotateY(Math.PI);
  return g.translate(x, y, z);
}

// Kimmenblatt: Kerbe oben in der Mitte, Schultern abgeschrägt (Höhen ab Drehpunkt)
const blatt = (h, x, b = 0.0105) => quer([[-b, -0.003], [b, -0.003], [b, h - 0.007], [b - 0.0045, h], [0.0025, h], [0.0025, h - 0.0045], [-0.0025, h - 0.0045], [-0.0025, h], [-b + 0.0045, h], [-b, h - 0.007]], x - 0.0012, x + 0.0012, 0.0004, { r: 0.0006, stufen: 1 });

export function gl40Bauen() {
  const g = new THREE.Group(); g.name = 'gl40';
  const stoff = (farbe, rau, metall) => new THREE.MeshStandardMaterial({ color: farbe, roughness: rau, metalness: metall });
  const M = { stahl: stoff(FARBE.stahl, 0.5, 0.45), dunkel: stoff(FARBE.dunkel, 0.5, 0.45), griff: stoff(FARBE.griff, 0.72, 0), gummi: stoff(FARBE.gummi, 0.92, 0), messing: stoff(FARBE.messing, 0.4, 0.6) };
  // je Gruppe und Stoff ein Netz
  const netze = (ziel, teile, zahlen = []) => {
    for (const [k, l] of Object.entries(teile)) { const m = new THREE.Mesh(mergeGeometries(l), M[k]); m.name = ziel.name + '_' + k; ziel.add(m); }
    const s = schriftStoff(); if (s && zahlen.length) { const m = new THREE.Mesh(mergeGeometries(zahlen), s); m.name = ziel.name + '_schrift'; m.castShadow = false; ziel.add(m); }
  };

  // Gehäuse, Unterrahmen, Griff, Abzug, Hahn, Schulterstütze
  const beid = f => [f(1), f(-1)];
  netze(g, {
    stahl: [
      quer([[-0.0125, 0.0945], [0.0125, 0.0945], [0.0235, 0.083], [0.026, 0.066], [0.026, 0.024], [0.0205, 0.0125], [-0.0205, 0.0125], [-0.026, 0.024], [-0.026, 0.066], [-0.0235, 0.083]], X(655), X(772), 0.0014, { r: 0.0025 }),
      seite(foto([[772, 336], [1306, 336], [1343, 352], [1330, 402], [1290, 413], [985, 433], [772, 433]]), 0.037, 0.0032, { r: 0.003, stufen: 3 }),
      seite(foto([[612, 296], [655, 286], [655, 430], [622, 430]]), 0.034, 0.002, { r: 0.003 }),
      dreh([[-0.098, 0.0085], [-0.098, 0.011], [-0.097, 0.0117], [-0.045, 0.0117]], Y(375)),
      dreh([[-0.336, 0.0117], [-0.315, 0.0117], [-0.313, 0.011], [-0.313, 0.0085]], Y(375)),
      ...beid(s => knopf(1277, 382, 0.0052, s * 0.0185)), ...beid(s => knopf(672, 380, 0.0036, s * 0.026)), ...beid(s => knopf(712, 380, 0.0036, s * 0.026)),
    ],
    dunkel: [
      dreh([[-0.33, 0.008], [-0.09, 0.008]], Y(375), 0, 24),
      seite(foto([[655, 250], [640, 244], [612, 228], [604, 236], [626, 256], [634, 300], [628, 372], [640, 420], [655, 420]]), 0.009, 0.0014, { r: 0.002 }),   // Schlaghahn
      seite(foto([[655, 318], [620, 280], [553, 250], [544, 262], [604, 296], [628, 330], [655, 350]]), 0.015, 0.0016, { r: 0.002 }),   // Spannhebel
      ...beid(s => seite(foto([[778, 380], [788, 366], [902, 402], [916, 416], [900, 430], [884, 426], [832, 405], [820, 399], [784, 388]]), 0.0026, 0.0007, { r: 0.0016, z: s * 0.0198 })), ...beid(s => knopf(901, 416, 0.0026, s * 0.021)),   // Sicherungshebel
      seite(foto([[822, 425], [880, 425], [876, 462], [885, 488], [870, 499], [824, 497]]), 0.008, 0.0016, { r: 0.002 }),   // Abzug
      seite(foto([[986, 425], [959, 507], [947, 514], [812, 514], [812, 507], [943, 507], [952, 500], [977, 425]]), 0.014, 0.0009, { r: 0.0018 }),   // Abzugbügel
      ring(X(1346), Y(420), 0.0085, 0.0013), ring(X(694), Y(712), 0.0095, 0.0014), seite(foto([[1332, 372], [1352, 378], [1352, 396], [1328, 398]]), 0.01, 0.001), seite(foto([[684, 676], [704, 676], [704, 696], [684, 696]]), 0.008, 0.001),
    ],
    griff: [
      seite(foto([[688, 430], [838, 430], [822, 482], [764, 684], [632, 684], [642, 648], [699, 492]]), 0.031, 0.0065, { r: 0.006, stufen: 4 }),
      seite(foto([[618, 430], [720, 430], [720, 474], [694, 460], [672, 449], [621, 449]]), 0.026, 0.0022, { r: 0.003 }),
    ],
    gummi: [
      seite(foto([[402, 250], [421, 202], [442, 189], [462, 197], [463, 232], [454, 318], [470, 341], [486, 346], [486, 404], [470, 410], [454, 432], [463, 532], [458, 552], [432, 556], [414, 512], [397, 425], [393, 335]]).map(([x, y]) => [x - 0.2203, y]), 0.034, 0.0055, { r: 0.004, stufen: 4 }),
    ],
  }, [zeichen('S', 0.0075, X(757), Y(374), 0.0262, 'rechts'), zeichen('F', 0.0075, X(757), Y(412), 0.0262, 'rechts'), zeichen('S', 0.0075, X(757), Y(374), -0.0262, 'links'), zeichen('F', 0.0075, X(757), Y(412), -0.0262, 'links')]);

  // Rohr mit Korn und Visierträger; kippt um das Gelenk
  const lauf = new THREE.Group(); lauf.name = 'lauf'; lauf.position.set(...GELENK, 0); g.add(lauf);
  const imLauf = t => t.map(q => q.translate(-GELENK[0], -GELENK[1], 0)), hinten = X(774), vorn = X(1606), kx = KORN.x, ky = KORN.y;
  netze(lauf, {
    stahl: imLauf([
      dreh([[hinten, 0.0203], [hinten, 0.0214], [hinten + 0.0008, 0.022], [X(845), 0.022], [X(847), 0.0216], [X(1312), 0.0216], [X(1314), 0.022], [X(1390), 0.022], [X(1392), 0.0216], [X(1548), 0.0216], [X(1552), 0.0229], [vorn - 0.0012, 0.0229], [vorn, 0.0218], [vorn, 0.0203], [vorn - 0.12, 0.02]], ACHSE, 0, 48),
      quer([[-0.0165, ACHSE + 0.012], [0.0165, ACHSE + 0.012], [0.0135, ACHSE + 0.0195], [0.0088, ACHSE + 0.0262], [0.0085, ky - 0.0095], [-0.0085, ky - 0.0095], [-0.0088, ACHSE + 0.0262], [-0.0135, ACHSE + 0.0195]], kx - 0.0105, kx + 0.0095, 0.0009, { r: 0.0025 }),   // Kornfuß, schmiegt sich ums Rohr
      ...beid(s => seite([[kx - 0.0105, ky - 0.0115], [kx - 0.0105, ky - 0.0055], [kx - 0.003, ky + 0.0012], [kx + 0.0035, ky + 0.0012], [kx + 0.0095, ky - 0.006], [kx + 0.0095, ky - 0.0115]], 0.0024, 0.0006, { r: 0.001, z: s * 0.0072 })),   // Schutzbacken
      seite(foto([[1240, 334], [1312, 334], [1306, 344], [1246, 344]]), 0.016, 0.0009),
      quer([[-0.012, 0.091], [0.012, 0.091], [0.012, 0.0965], [-0.012, 0.0965]], X(684), LEITER.x + 0.008, 0.0009),   // Visierträger
      ...beid(s => seite([[KLAPP.x - 0.0075, 0.0945], [KLAPP.x - 0.0075, 0.1025], [KLAPP.x - 0.003, 0.1075], [KLAPP.x + 0.004, 0.1075], [KLAPP.x + 0.009, 0.1015], [KLAPP.x + 0.009, 0.0945]], 0.003, 0.0007, { r: 0.0015, z: s * 0.0124 })),
      ...beid(s => seite([[LEITER.x - 0.007, 0.0945], [LEITER.x - 0.0065, 0.1015], [LEITER.x - 0.003, 0.1055], [LEITER.x + 0.003, 0.1055], [LEITER.x + 0.007, 0.1005], [LEITER.x + 0.0075, 0.0945]], 0.003, 0.0007, { r: 0.0015, z: s * 0.0138 })),
    ]),
    dunkel: imLauf([
      seite([[kx - 0.0025, ky - 0.012], [kx - 0.0025, ky], [kx + 0.002, ky], [kx + 0.003, ky - 0.012]], 0.0042, 0.0003, { r: 0.0003, stufen: 1 }),   // Kornpfosten
      ...beid(s => knopf(698, 0, 0.0028, s * 0.0139).translate(0, KLAPP.y - Y(0), 0)), ...beid(s => knopf(776, 0, 0.0028, s * 0.0153).translate(LEITER.x, LEITER.y - Y(0), 0)),
    ]),
    messing: imLauf([dreh([[hinten - 0.0005, 0.0001], [hinten - 0.0005, 0.005], [hinten + 0.0002, 0.0052], [hinten + 0.0002, 0.0198], [hinten + 0.006, 0.0202]], ACHSE)]),   // Patronenboden, beim Abkippen zu sehen
  }, [zeichen('•', 0.0028, kx - 0.0028 - GELENK[0], ky - 0.0024 - GELENK[1], 0, 'auge')]);

  // Klappkimme: 50-m-Blatt steht, 100-m-Blatt liegt nach vorn; um 90° nach hinten gekippt umgekehrt
  const klapp = new THREE.Group(); klapp.name = 'klapp'; klapp.position.set(KLAPP.x - GELENK[0], KLAPP.y - GELENK[1], 0); lauf.add(klapp);
  const h50 = GL40_VISIER.kimmen[0][1] - KLAPP.y, h100 = GL40_VISIER.kimmen[1][1] - KLAPP.y, um = q => q.rotateZ(-Math.PI / 2);
  netze(klapp, { stahl: [blatt(h50, -0.006), um(blatt(h100, -0.002)), dreh([[-0.0085, 0.003], [0.004, 0.003]], 0, 0, 12), quer([[-0.0105, -0.003], [0.0105, -0.003], [0.0105, 0.003], [-0.0105, 0.003]], -0.0072, 0.003, 0.0008)] },
    [zeichen('50', 0.011, -0.00735, h50 - 0.0125, 0, 'auge'), um(zeichen('100', 0.0125, -0.00335, h100 - 0.0135, 0, 'auge')),
      ...[-1, 1].flatMap(s => [zeichen('•', 0.0024, -0.00735, h50 - 0.0036, s * 0.0052, 'auge'), um(zeichen('•', 0.0024, -0.00335, h100 - 0.0036, s * 0.0052, 'auge'))])]);

  // Leitervisier: Fenster mit Kerbe je Entfernung, steht ab 150 m, sonst flach über dem Rohr
  const leiter = new THREE.Group(); leiter.name = 'leiter'; leiter.position.set(LEITER.x - GELENK[0], LEITER.y - GELENK[1], 0); leiter.rotation.z = -Math.PI / 2; lauf.add(leiter);
  const h = GL40_VISIER.kimmen.slice(GL40_VISIER.leiterAb).map(k => k[1] - LEITER.y), oben = h.at(-1) + 0.02, B = 0.0125, F = 0.0085, K = 0.0024;
  const fenster = h.map((y, i) => { const bis = i + 1 < h.length ? h[i + 1] - 0.0082 : y + 0.0105; return [[-F, y], [-K, y], [-K, y - 0.0042], [K, y - 0.0042], [K, y], [F, y], [F, bis], [-F, bis]]; });
  fenster.push([[-F, 0.007], [F, 0.007], [F, h[0] - 0.0085], [-F, h[0] - 0.0085]]);
  netze(leiter, { stahl: [quer([[-B, -0.003], [B, -0.003], [B - 0.001, oben], [K, oben], [K, oben - 0.004], [-K, oben - 0.004], [-K, oben], [-B + 0.001, oben]], -0.0013, 0.0013, 0.0004, { r: 0.001, stufen: 1, loecher: fenster })] },
    h.map((y, i) => zeichen(String(VISIER_WEITE.gl40[i + GL40_VISIER.leiterAb]), 0.0088, -0.00145, y - 0.0042, 0.0074, 'auge')));

  const marke = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); g.add(o); };
  marke('muendung', vorn + 0.006, ACHSE, 0); marke('vorder', X(1130), Y(424), 0); marke('griff', -0.01, -0.02, 0.02);
  g.userData.zombi3d = { hintenX: -0.366, vorneX: vorn };
  g.traverse(o => { if (o.isMesh) { o.castShadow = !o.name.endsWith('_schrift'); o.frustumCulled = false; } });
  return g;
}

// Kimme je Stufe stellen (weich, Anteil f 0…1) und Rohr zum Laden abkippen (kipp 0…1); obj = Ego-Modell
export function gl40Stellen(obj, stufe, f, kipp = 0) {
  const t = obj.userData.gl40Teile ??= { lauf: obj.getObjectByName('lauf'), klapp: obj.getObjectByName('klapp'), leiter: obj.getObjectByName('leiter') }; if (!t.lauf) return;
  const zu = (o, w) => { o.rotation.z += (w - o.rotation.z) * f; };
  zu(t.klapp, stufe === 1 ? Math.PI / 2 : 0); zu(t.leiter, stufe >= GL40_VISIER.leiterAb ? 0 : -Math.PI / 2); t.lauf.rotation.z = -0.5 * kipp;
}
