// 0.99.0 Gefangenenwache (Gregor): „Gefangene Soldaten sollen bewacht werden, von 2 Gegnern mit Waffe im Anschlag.“ (Auftrag „Gefangene retten“, server/auftraege.mjs)
// Zwei Soldaten der Seite N stehen 2–4 m von den Gefangenen entfernt, das Gewehr im Anschlag (Zielhaltung wie beim Feuern, ohne zu schießen) und schwenken langsam zwischen den
// Gefangenen hin und her. Bei Feindkontakt oder Beschuss lösen sie sich und kämpfen normal (aus der Stellung); der Hinterhalt-Trupp daneben wird dann ebenfalls scharf.
// Auf Gefangene (z.gefangen) schießt keiner: sie sind keine Ziele (server/gegner.mjs). Technik: z.sturm-Rückruf wie bei server/fahrzeugwache.mjs.
import { ZOMBIE_RADIUS, ZA } from '../gemeinsam/regeln.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { STEHEN } from './gegner_ki.mjs';

export const GW = { anzahl: 2, nah: [2, 4], schwenk: 4, dreh: 0.7 };   // Mann, m, s je Gefangenem, rad/s
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));
const lebend = d => d.gef.filter(q => q.gefangen && !q.tot && q.lp > 0);

// Wachen aufstellen: d = { ort, gef, wachen (Hinterhalt-Trupp) }; Rückgabe der Wachen (Soldaten)
export function gefangenWachen(r, d, rnd = Math.random) {
  const G = r.gegner, k = r.welt.kollision, p = d.ort, vorher = G.trupps.length;
  const n = G.trupp(G.spieler(SEITE.N), GW.anzahl, 0, false, false, SEITE.N, { x: p.x - 4, z: p.z - 4, pflicht: true }); if (!n || G.trupps.length <= vorher) return [];
  const t = G.trupps.at(-1), aus = [...r.zombies.liste.values()].filter(z => z.trupp === t && !z.tot);
  const a0 = rnd() * Math.PI * 2;
  aus.forEach((z, i) => {
    for (let v = 0; v < 80; v++) {
      const w = a0 + i * Math.PI + (rnd() - 0.5) * 1.4 + (v > 30 ? v * 0.5 : 0), e = 3 + rnd() * 4, x = p.x + Math.sin(w) * e, zz = p.z + Math.cos(w) * e;
      const m = Math.min(...d.gef.map(q => Math.hypot(q.x - x, q.z - zz)));
      if (m < GW.nah[0] || m > GW.nah[1] || k.blockiert(x, zz, ZOMBIE_RADIUS + 0.2) || (r.welt.innen?.hausAn(x, zz) ?? -1) >= 0) continue;
      z.x = x; z.z = zz; break;
    }
    z.s.gwache = { t: rnd() * GW.schwenk };
    z.sturm = (q, ziel, ctx, dt) => halten(d, t, q, ziel, ctx, dt);
  });
  t.art = 'angriff'; t.reihe = false; t.gwache = d; d.waechter = aus;
  return aus;
}

function halten(d, t, z, ziel, ctx, dt) {
  const S = z.s, P = S.gwache, g = lebend(d);
  if (!P || (ziel && S.sieht) || S.druck > 0 || z.punkt || z.taumelT > 0 || !g.length) {   // Feindkontakt oder Beschuss: kämpfen
    z.sturm = null; S.gwache = null; if (d.wachen && d.wachen.art === 'hinterhalt') { d.wachen.art = 'angriff'; d.wachen.feuert = ctx.zeit; }
    return false;
  }
  P.t += dt;
  const i = Math.floor(P.t / GW.schwenk) % g.length, u = (P.t % GW.schwenk) / GW.schwenk, a = g[i], b = g[(i + 1) % g.length];
  const soll = Math.atan2(a.x - z.x, a.z - z.z), naechst = Math.atan2(b.x - z.x, b.z - z.z), ziel2 = soll + norm(naechst - soll) * Math.max(0, (u - 0.6) / 0.4);   // dreht erst im letzten Drittel zum nächsten
  const diff = norm(ziel2 - z.blick); z.blick = norm(z.blick + Math.max(-GW.dreh * dt, Math.min(GW.dreh * dt, diff)));
  z.anim = ZA.angreifen; z.geduckt = false; z.hingelegt = false; S.lageBei = null; S.lage = STEHEN;
  return true;
}

// Wachen entlassen (Auftrag beendet)
export function gefangenWachenEnde(d) { for (const z of d.waechter ?? []) { z.sturm = null; if (z.s) z.s.gwache = null; } }
