// 14.12. Parade auf der B11 (gemeinsam/parade.mjs): Testmenü „Parade“ am Schießstand startet bzw. beendet sie. Der Server sucht die Mittellinie der B11
// neben dem Stand und schickt Weg und Startzeit an alle im Raum ('parade'; null = beendet); später Hinzukommende bekommen sie beim Beitritt.
import { PARADE, zeitplan } from '../gemeinsam/parade.mjs';

// Mittellinie der B11 (breiteste Hauptstraße nahe dem Stand), Richtung die Bahn hinauf (Norden), ab Bahnkoordinate P.start, so lang wie nötig. → [x, z, …] oder null
export function paradeWeg(welt, P = PARADE) {
  const M = welt.standMitte, B = welt.standBahn; if (!M || !B) return null;
  const e = (x, z) => (x - M.x) * B.ux + (z - M.z) * B.uz;
  let best = null, bd = 150;
  for (const s of welt.strassen ?? []) {
    if (s.t !== 'primary' && s.t !== 'trunk') continue;
    for (let i = 0; i < s.p.length; i += 2) { const d = Math.hypot(s.p[i] - M.x, s.p[i + 1] - M.z); if (d < bd) { bd = d; best = s; } }
  }
  if (!best) return null;
  let p = []; for (let i = 0; i < best.p.length; i += 2) p.push([best.p[i], best.p[i + 1]]);
  if (e(...p.at(-1)) < e(...p[0])) p.reverse();   // die Bahn hinauf
  const lang = P.strecke + P.chefVor + 12, aus = [];
  for (let i = 1; i < p.length && aus.length / 2 < 400; i++) {
    const a = p[i - 1], b = p[i], ea = e(...a), eb = e(...b); if (eb <= P.start) continue;
    const f0 = ea < P.start ? (P.start - ea) / (eb - ea) : 0, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l * (1 - f0) / 4));
    for (let k = aus.length ? 1 : 0; k <= n; k++) { const f = f0 + (1 - f0) * k / n; aus.push(Math.round((a[0] + (b[0] - a[0]) * f) * 10) / 10, Math.round((a[1] + (b[1] - a[1]) * f) * 10) / 10); }
    let L = 0; for (let j = 2; j < aus.length; j += 2) L += Math.hypot(aus[j] - aus[j - 2], aus[j + 1] - aus[j - 1]);
    if (L >= lang) break;
  }
  return aus.length >= 4 ? aus : null;
}

const nachricht = raum => raum.parade ? { weg: raum.parade.weg, seit: Date.now() - raum.parade.t0 } : null;
export function paradeUmschalten(raum) {
  if (raum.parade) { raum.parade = null; raum.broadcast('parade', null); return 'Parade beendet'; }
  const weg = paradeWeg(raum.welt); if (!weg) return 'Keine Straße für die Parade gefunden';
  raum.parade = { weg, t0: Date.now() }; raum.broadcast('parade', nachricht(raum));
  return `Parade: Hauptmann und ${PARADE.glieder * PARADE.breite} Mann marschieren auf der B11 ${PARADE.strecke} m nach Norden und zurück`;
}
export function paradeBeitritt(raum, client) { if (raum.parade) client.send('parade', nachricht(raum)); }
export function paradeSchritt(raum) { if (raum.parade && (Date.now() - raum.parade.t0) / 1000 > zeitplan().ende + 2) raum.parade = null; }
