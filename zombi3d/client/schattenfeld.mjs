// 26.12. Schattenkarten zeichnen nur die Stücke einer Instanzgruppe, die in ihrem Feld stehen (gleiches Bild). Ein InstancedMesh zeichnet sonst immer alles: In Geretsried warfen 93 Büsche
// (377.000 Dreiecke) ihren Schatten in jede der drei Karten, auch in die feine mit 52 m Kante, in der nur ein paar davon stehen.
// Dafür liegen die Stücke einer Gruppe nach ihrem Abstand im Feld der Sonne sortiert vorn (feldAbstand); je Karte merkt sich die Gruppe, wie viele hineinreichen (feldMerken). Vor dem Zeichnen einer
// Karte fragt client/fernweg.mjs schattenWeg nach (feldZahl). Ist der Spieler seit dem Sortieren zu weit gelaufen oder die Sonne gewandert, zählen wieder alle – lieber zu viel als ein fehlender Schatten.
const F = { x: 0, y: 0, z: 0, r: [1, 0, 0], h: [0, 1, 0], s: [0, 0, 1], an: false, stufen: [], nr: 0, alt: [0, 0, 0] };   // Mitte der Karten; r, h: Achsen der Karte; s: Richtung zur Sonne; stufen: halbe Kante je Karte (m)
const cosWeg = (a, b) => 1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]), NEU = 0.00015, UNGUELTIG = 0.0004;   // Sonnenlauf: ab 1° neu ordnen (feldNr), ab 1,6° gelten die Zahlen nicht mehr

export function feldSetzen(x, y, z, s, stufen) {
  F.x = x; F.y = y; F.z = z; F.stufen = stufen; F.an = true;
  if (F.s[0] === s.x && F.s[1] === s.y && F.s[2] === s.z) return;
  const l = Math.hypot(s.x, s.z); F.s = [s.x, s.y, s.z]; F.r = l > 1e-6 ? [s.z / l, 0, -s.x / l] : [1, 0, 0];   // wie Camera.lookAt mit „oben“ = y
  const [a, , c] = F.r; F.h = [s.y * c, s.z * a - s.x * c, -s.y * a]; if (cosWeg(F.s, F.alt) > NEU) { F.alt = F.s; F.nr++; }
}
// Abstand einer Kugel (Mitte, Halbmesser) vom Mittelpunkt der Karten, gemessen in der Karte (Quadrat); kleiner als die halbe Kante = sie reicht hinein
export function feldAbstand(x, y, z, r = 0) {
  const dx = x - F.x, dy = y - F.y, dz = z - F.z;
  return Math.max(Math.abs(dx * F.r[0] + dz * F.r[2]), Math.abs(dx * F.h[0] + dy * F.h[1] + dz * F.h[2])) - r;
}
export const feldAn = () => F.an, feldNr = () => F.nr;   // feldNr: ändert sich, wenn die Gruppen neu geordnet werden sollten
// in welche Karte das Stück als Erstes gehört (0 = feinste); luft: so weit darf der Spieler bis zum nächsten Sortieren laufen
export const feldStufe = (abstand, luft) => { let k = 0; while (k < F.stufen.length && abstand > F.stufen[k] + luft) k++; return k; };
// zahlen[k] = so viele Stücke (von vorn) reichen in Karte k
export function feldMerken(netz, zahlen, luft) { netz.userData.feld = F.an ? { zahlen, luft, x: F.x, y: F.y, z: F.z, s: F.s, stufen: F.stufen } : null; if (!netz.userData.feldHaken) { netz.userData.feldHaken = true; netz.onBeforeShadow = vorher; netz.onAfterShadow = nachher; } }
// Stücke für diese Karte (halb: ihre halbe Kante)
export function feldZahl(netz, halb) {
  const f = netz.userData.feld; if (!f) return netz.count; const k = f.stufen.findIndex(h => Math.abs(h - halb) < 0.5);
  if (k < 0 || feldAbstand(f.x, f.y, f.z) > f.luft || cosWeg(F.s, f.s) > UNGUELTIG) return netz.count;
  return Math.min(netz.count, f.zahlen[k]);
}
function vorher() { const n = this.userData.feldN; if (n !== undefined && n < this.count) { this.userData.feldAlle = this.count; this.count = n; } }
function nachher() { const a = this.userData.feldAlle; if (a !== undefined) { this.count = a; this.userData.feldAlle = undefined; } }
// 26.12. Was ganz in einer feineren Karte liegt, braucht die gröberen nicht: Der Schatten bleibt in der Karte an derselben Stelle wie das Ding selbst (Licht fällt senkrecht auf die Karte), und die
// nächste Karte fragt der Shader erst jenseits von 85 % der feineren ab (client/ultra.mjs ultraSchatten). Betrifft Soldaten und Fahrzeuge in der Nähe: bisher bis zu dreimal gezeichnet.
// luft: so weit kommen Spieler und Ding, bis die Karte wieder neu gezeichnet wird (2. Karte jedes zweite, 3. jedes sechste Bild).
const NUTZT_AB = 0.85, INNEN_LUFT = [3, 12];
export function feldInnen(x, y, z, r, halb) {
  if (!F.an) return false; const k = F.stufen.findIndex(h => Math.abs(h - halb) < 0.5); if (k < 1) return false;
  return feldAbstand(x, y, z, -r) < F.stufen[k - 1] * NUTZT_AB - (INNEN_LUFT[k - 1] ?? INNEN_LUFT[1]);
}
