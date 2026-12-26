import { feldZahl, feldInnen } from './schattenfeld.mjs';
// 16.12. Was im Bild nicht zu sehen ist, wird nicht gezeichnet (alle Stufen, gleiches Bild): Teile, die kleiner als WINZIG Bildpunkte sind (Ketten, Türgriffe, abgelegte Gewehre auf 500 m),
// und kleine Dinge, die ganz hinter dem Dunst liegen. Am Johannisplatz waren das rund 300 von 1.100 Zeichenaufträgen je Bild, jeder kostet den Hauptfaden fast so viel wie ein ganzes Haus.
// Die Frage stellt der Renderer selbst (lib/three.module.js projectObject, Zeile „Zombi3D 16.12.“), nachdem das Objekt die Sichtprüfung bestanden hat. ?fern=alt schaltet es ab (Vergleich).
export const WINZIG = 1.5;        // Bildpunkte (Durchmesser): darunter bleibt das Teil weg
export const WINZIG_TEIL = 1 / 360;   // 26.12. oder kleiner als dieser Teil der Bildhöhe (3 Punkte bei 1080): Reifen und Felgen auf 400 m, je ein eigener Zeichenaufruf. Im Zielfernrohr sind sie wieder groß genug
export const IM_DUNST = 40;       // Bildpunkte: ganz im Dunst und kleiner als das → weg. Großes (Häuser, Wald) bleibt, sein Umriss hebt sich gegen den Himmel ab
const OFT = 12;                   // so oft darf sich eine Instanzgruppe ändern, danach gilt sie als beweglich und wird nie geprüft

// größter Maßstab der Stücke einer Instanzgruppe; nur bei Änderungen neu gerechnet. Infinity = nicht prüfen
export function stueckMass(o) {
  if (o.userData.skala !== undefined) return o.userData.skala;   // Auswahl der sichtbaren Stücke (instanzsicht.mjs): ändert sich ständig, der größte Maßstab nie
  const z = o.z3dMass ??= { v: -1, n: -1, oft: 0, wert: Infinity }, v = o.instanceMatrix.version; if (z.oft > OFT) return Infinity;
  if (z.v !== v || z.n !== o.count) {
    z.v = v; z.n = o.count; z.oft++; const a = o.instanceMatrix.array; let m = 0;
    for (let i = 0, e = o.count * 16; i < e; i += 16) m = Math.max(m, a[i] * a[i] + a[i + 1] * a[i + 1] + a[i + 2] * a[i + 2], a[i + 4] * a[i + 4] + a[i + 5] * a[i + 5] + a[i + 6] * a[i + 6], a[i + 8] * a[i + 8] + a[i + 9] * a[i + 9] + a[i + 10] * a[i + 10]);
    z.wert = z.oft > OFT ? Infinity : Math.sqrt(m);
  }
  return z.wert;
}
const mass = e => Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
export const leuchtet = m => m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial || (m.emissiveIntensity > 0 && !!m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.05);   // Feuer, Lampen, Leuchtspur: auch winzig zu sehen

// 26.12. Netze aus verstreuten Kleinteilen (vier Reifen, zwei Kennzeichen, Splitter um ein Wrack): Die Hüllkugel ist so groß wie das Auto, zu sehen ist nur das einzelne Stück. Hier dessen Halbmesser in m
const FEIN_STOFF = { reifen: 0.5, felge: 0.35, wrackteile: 0.25, kennzeichen: 0.12 };
export function stueckRadius(o) {   // Infinity: zusammenhängendes Netz, die Hüllkugel gilt
  if (o.z3dFeinM !== o.material) { o.z3dFeinM = o.material; o.z3dFein = o.name === 'kennzeichen' ? FEIN_STOFF.kennzeichen : (!Array.isArray(o.material) && FEIN_STOFF[o.material.name]) || Infinity; } return o.z3dFein;
}

// hoehe = Bildhöhe in Bildpunkten, fern = ab hier (Tiefe in m) deckt der Dunst ganz
// 26.12. gar nichts zu zeichnen: leere Instanzgruppe (Pflanzen, Pools) oder leere Geometrie. three.js stellte dafür trotzdem Stoff, Licht und Puffer ein (am Johannisplatz und in Kertsch rund 100 Aufrufe je Bild)
export const leer = o => (o.isInstancedMesh === true && o.count === 0) || o.geometry.drawRange.count === 0;
export function unsichtbarFern(o, kamera, hoehe, fern) {
  if (leer(o)) return true;
  if (o.isMesh && kamera.isPerspectiveCamera && (o.isSkinnedMesh || o.userData.z3dWaffe)) return figurWeg(o, kamera, hoehe);
  if (!o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.frustumCulled || !kamera.isPerspectiveCamera) return false;
  const inst = o.isInstancedMesh, g = o.geometry.boundingSphere, k = inst ? o.boundingSphere : g; if (!g || !k || !(g.radius > 0) || o.geometry.morphAttributes.position) return false;
  const e = o.matrixWorld.elements, c = k.center, x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
  const v = kamera.matrixWorldInverse.elements, vx = v[0] * x + v[4] * y + v[8] * z + v[12], vy = v[1] * x + v[5] * y + v[9] * z + v[13], vz = -(v[2] * x + v[6] * y + v[10] * z + v[14]);
  const s = mass(e), weit = Math.sqrt(vx * vx + vy * vy + vz * vz) - k.radius * s; if (weit < 20) return false;   // der nächste mögliche Punkt ist nah
  const px = Math.min(stueckRadius(o), g.radius * s * (inst ? stueckMass(o) : 1)) / weit * kamera.projectionMatrix.elements[5] * hoehe;   // Durchmesser im Bild
  if (px >= IM_DUNST || (px >= Math.max(WINZIG, hoehe * WINZIG_TEIL) && vz - k.radius * s < fern)) return false;
  return !(Array.isArray(o.material) ? o.material.some(leuchtet) : leuchtet(o.material));
}

// 23.12. Figuren, ihre Waffen und Aufnäher prüft three.js nicht selbst (frustumCulled = false, die Haltung verschiebt sie): Wer nur wegen seines Schattens da ist, wurde auch im Bild gezeichnet,
// und in jeder Schattenkarte jeder. Hier zählt der Standort mit FIGUR_R Spielraum; Kleinteile (userData.z3dKlein = Größe in m, Teile der Waffen) bleiben unter KLEIN_PX Bildpunkten weg.
const FIGUR_R = 3, KLEIN_PX = 2.2;
function figurWeg(o, kamera, hoehe) {
  const e = o.matrixWorld.elements, v = kamera.matrixWorldInverse.elements, p = kamera.projectionMatrix.elements, x = e[12], y = e[13], z = e[14];
  const vx = v[0] * x + v[4] * y + v[8] * z + v[12], vy = v[1] * x + v[5] * y + v[9] * z + v[13], vz = -(v[2] * x + v[6] * y + v[10] * z + v[14]);
  if (vz < -FIGUR_R || (Math.abs(vx) * p[0] - vz) > FIGUR_R * Math.hypot(p[0], 1) || (Math.abs(vy) * p[5] - vz) > FIGUR_R * Math.hypot(p[5], 1)) return true;
  const m = o.userData.z3dKlein ?? (o.isSkinnedMesh || !o.geometry.boundingSphere ? 0 : 2 * o.geometry.boundingSphere.radius * mass(e)); if (!m) return false;
  return m / 2 / Math.max(0.1, Math.hypot(vx, vy, vz) - 1) * p[5] * hoehe < KLEIN_PX;
}
const ANLIEGEND = /^koppel|eye|teeth|tongue/i, anliegend = o => (o.userData.z3dAnliegend ??= ANLIEGEND.test(o.name) || ANLIEGEND.test((Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? ''));   // Koppel, Taschen, Augen: ihr Schatten geht in dem des Körpers auf

const GESICHT = /eyeiris|eyehighlight|eyewhite|facebrow|faceeyeline|facemouth|teeth|tongue/i, imGesicht = o => (o.userData.z3dGesicht ??= GESICHT.test((Array.isArray(o.material) ? o.material[0] : o.material)?.name ?? ''));   // 26.12. Augen, Brauen, Mund liegen im Umriss des Kopfes: kein eigener Schatten, auch nicht in der feinen Karte
// 23.12. Schatten: In die groben Karten (Ultra: 2. und 3. Staffel, 8 und 24 cm je Kartenpunkt) kommt nichts, was dünner als ein Kartenpunkt ist (Türgriffe, Ketten, Schuttbrocken, Bretter, Gewehre).
// Einen Schatten sähe man davon nicht, gezeichnet wurde es trotzdem. Die feine Karte um den Spieler bleibt, wie sie ist. Maß: zweitgrößte Kante (ein Brett zählt mit seiner Breite).
const FEIN = 0.06;   // m je Kartenpunkt: feinere Karten nie ausdünnen
function breite(g) {
  if (g.userData.z3dBreite === undefined) { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; g.userData.z3dBreite = b ? [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((p, q) => q - p)[1] : Infinity; }
  return g.userData.z3dBreite;
}
export function schattenWeg(o, k, karte) {
  if (leer(o)) return true;
  if (!o.isMesh || o.isBatchedMesh || !k.isOrthographicCamera) return false;
  const punkt = (k.right - k.left) / karte;
  if (o.userData.feld && (o.userData.feldN = feldZahl(o, k.right)) === 0) return true;   // 26.12. nur die Stücke im Feld dieser Karte (client/schattenfeld.mjs)
  if (o.isSkinnedMesh || o.userData.z3dWaffe) {   // Figur: nur in die Karten, in deren Feld sie steht
    const e = o.matrixWorld.elements, v = k.matrixWorldInverse.elements, x = v[0] * e[12] + v[4] * e[13] + v[8] * e[14] + v[12], y = v[1] * e[12] + v[5] * e[13] + v[9] * e[14] + v[13];
    if (x < k.left - FIGUR_R || x > k.right + FIGUR_R || y < k.bottom - FIGUR_R || y > k.top + FIGUR_R) return true;
    if (feldInnen(e[12], e[13], e[14], FIGUR_R, k.right)) return true;   // 26.12. steht ganz in der feineren Karte
    if (o.isSkinnedMesh) return (punkt >= FEIN && anliegend(o)) || imGesicht(o);
  } else if (o.frustumCulled && o.userData.feld === undefined && !o.geometry.morphAttributes.position) {
    const b = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere; if (b) { const e = o.matrixWorld.elements, c = b.center; if (feldInnen(e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14], b.radius * mass(e), k.right)) return true; }
  }
  if (punkt < FEIN || o.geometry.morphAttributes.position) return false;
  return breite(o.geometry) * mass(o.matrixWorld.elements) * (o.isInstancedMesh ? stueckMass(o) : 1) < punkt;
}
