// 0.98.8 Gregor: „Gefangene Soldaten sollen keine Waffen haben, sollen sich aber gleich welche nehmen, wenn sie befreit sind.“
// Gefangene (server/auftraege.mjs gefangene) tragen z.unbewaffnet: im Netz MERKMAL_UNBEWAFFNET (gemeinsam/regeln.mjs), der Client zeichnet sie ohne Gewehr mit freien
// Händen (client/gegnerklient.mjs); als Gefangene (puppe) schießen sie ohnehin nicht. Nach der Befreiung (waffeHolen) übernimmt dieses Modul den Mann, bis er bewaffnet ist
// (z.waffeHolen: server/zombies.mjs lässt dann die Soldaten-KI aus – er läuft nicht weg und schießt nicht):
//  - Waffe in Reichweite (WH.r): eine am Boden liegende Waffe (server/boden.mjs) oder die eines Gefallenen (Soldat, tot, Waffe noch da) – die nächste zählt;
//    er läuft hin (gerade Linie, nur wenn frei), bückt sich WH.buecken s (geduckt im Stand = Hocke im Client) und nimmt sie (die Bodenwaffe verschwindet, der Gefallene ist leer);
//  - sonst (oder der Weg ist versperrt, die Waffe weg, WH.hin s vergangen): nach WH.kamerad s die Standardwaffe seiner Seite „vom Kameraden“.
// Danach normale KI (Trupp mit begleit: folgt dem Befreier). Die Waffe bleibt die seiner Art (b_s1 … Gewehr) – das Modell wechselt nicht.
import { ZA } from '../gemeinsam/regeln.mjs';
import { istWaffe } from '../gemeinsam/gegenstaende.mjs';

export const WH = { r: 25, buecken: 1.2, kamerad: 4, hin: 12, tempo: 3.6, greif: 0.9 };   // m Suchweite, s Bücken, s bis zur Waffe vom Kameraden, s höchstens Weg, m/s, m Griffweite

// freie gerade Linie (Kollision alle 0,5 m)
function frei(k, ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
  for (let i = 1; i < n; i++) { const t = i / n; if (k?.blockiert(ax + (bx - ax) * t, az + (bz - az) * t, 0.3)) return false; }
  return true;
}
// nächste erreichbare Waffe: { art: 'boden', b } oder { art: 'leiche', l } mit x, z
export function waffeSuchen(r, z) {
  const k = r.welt?.kollision, kand = [];
  for (const b of r.boden?.liste?.values() ?? []) if (istWaffe(b.item.id) && !(b.e > 0) && !b.reserviert) kand.push({ art: 'boden', b, x: b.x, z: b.z });
  for (const l of r.zombies.liste.values()) if (l.tot && l.soldat && !l.waffeWeg && !l.reserviert && !(l.ebene > 0)) kand.push({ art: 'leiche', l, x: l.x, z: l.z });
  let best = null, bd = WH.r;
  for (const c of kand) { const d = Math.hypot(c.x - z.x, c.z - z.z); if (d <= bd && frei(k, z.x, z.z, c.x, c.z)) { bd = d; best = c; } }
  return best;
}
const quelle = c => c.art === 'boden' ? c.b : c.l;
const nochDa = (r, c) => c.art === 'boden' ? r.boden?.liste?.get(c.b.id) === c.b : r.zombies.liste.get(c.l.id) === c.l && !c.l.waffeWeg;

// Aufruf bei der Befreiung: Waffe suchen oder auf den Kameraden warten
export function waffeHolen(r, z) {
  const c = waffeSuchen(r, z), h = { ziel: c, phase: c ? 'hin' : 'warten', t: 0 };
  if (c) quelle(c).reserviert = z.id;
  z.waffeHolen = h; z.unbewaffnet = true; z.anim = ZA.stehen; z.geduckt = false;
  (r.waffenHoler ??= new Set()).add(z);
  return h;
}
function bewaffnet(r, z) {
  const h = z.waffeHolen; if (h?.ziel) quelle(h.ziel).reserviert = undefined;
  z.unbewaffnet = false; z.geduckt = false; z.anim = ZA.stehen; delete z.waffeHolen; r.waffenHoler?.delete(z);
}
function aufgeben(h) { if (h.ziel) quelle(h.ziel).reserviert = undefined; h.ziel = null; h.phase = 'warten'; h.t = 0; }

// je Takt (server/gegner.mjs schritt)
export function waffenHolenSchritt(r, dt) {
  const S = r.waffenHoler; if (!S?.size) return;
  const k = r.welt?.kollision;
  for (const z of [...S]) {
    const h = z.waffeHolen;
    if (!h || z.tot || r.zombies.liste.get(z.id) !== z) { if (h?.ziel) quelle(h.ziel).reserviert = undefined; delete z.waffeHolen; S.delete(z); continue; }
    h.t += dt;
    if (h.phase === 'warten') { z.anim = ZA.stehen; if (h.t >= WH.kamerad) bewaffnet(r, z); continue; }   // „vom Kameraden bekommen“
    const c = h.ziel;
    if (!nochDa(r, c)) { aufgeben(h); continue; }   // jemand war schneller: Waffe vom Kameraden
    if (h.phase === 'hin') {
      const dx = c.x - z.x, dz = c.z - z.z, d = Math.hypot(dx, dz);
      if (d <= WH.greif) { h.phase = 'buecken'; h.t = 0; z.anim = ZA.stehen; z.geduckt = true; continue; }
      if (h.t > WH.hin) { aufgeben(h); continue; }
      const s = Math.min(d - WH.greif * 0.8, WH.tempo * dt), nx = z.x + dx / d * s, nz = z.z + dz / d * s;
      if (k?.blockiert(nx, nz, 0.3)) { aufgeben(h); continue; }
      z.x = nx; z.z = nz; z.blick = Math.atan2(dx, dz); z.anim = ZA.rennen; z.geduckt = false;
    } else if (h.phase === 'buecken') {
      z.anim = ZA.stehen; z.geduckt = true;
      if (h.t >= WH.buecken) { if (c.art === 'boden') r.boden.entferne(c.b.id); else c.l.waffeWeg = true; bewaffnet(r, z); }
    }
  }
}
