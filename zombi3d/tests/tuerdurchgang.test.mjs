// Haustüren und Innentüren: Der Held (Körperradius KOERPER_RADIUS) läuft mit der echten Server-Bewegung (bewegeSpieler) flüssig hindurch, auch leicht schräg.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { KOERPER_RADIUS } from '../gemeinsam/regeln.mjs';
import { welt } from './hilfe.mjs';

const inn = welt.innen, k = welt.kollision;

// Läuft von (sx, sz) mit festem Kurs auf (zx, zz); true, wenn die Strecke ohne Hängenbleiben bis zum Ziel (±0,5 m) geschafft wird
function laufe(sx, sz, zx, zz, eb = 0) {
  const z = { x: sx, z: sz, ebene: eb, blick: 0, anim: '' };
  for (let i = 0; i < 400; i++) {
    const dx = zx - z.x, dz = zz - z.z, d = Math.hypot(dx, dz); if (d < 0.5) return true;
    const vor = [z.x, z.z]; bewegeSpieler(z, { dx, dz, s: 0, b: 0, d: 0.05 }, k);
    if (Math.hypot(z.x - vor[0], z.z - vor[1]) < 0.002) return false;   // steckt fest
  }
  return false;
}

test('Haustür: von außen hinein, gerade und schräg (alle Häuser)', () => {
  let n = 0; const fehl = [];
  for (const h of inn.haeuser) {
    const d = h.haustuer; if (!d) continue;
    const ox = d.x + d.nx * 2.5, oz = d.z + d.nz * 2.5; if (k.blockiert(ox, oz, KOERPER_RADIUS)) continue;   // Vorplatz zugestellt (Baum, Auto)
    inn.setzeTuer(d.id, 1);
    for (const w of [0, 0.3, -0.3]) {   // Anlaufwinkel (rad) gegen die Türachse; die Gerade führt durch die Türmitte, Ziel 1,5 m dahinter
      const ex = d.nx * Math.cos(w) - d.nz * Math.sin(w), ez = d.nz * Math.cos(w) + d.nx * Math.sin(w), sx = d.x + ex * 2.5, sz = d.z + ez * 2.5;
      if (k.blockiert(sx, sz, KOERPER_RADIUS) || k.blockiert(d.x - ex * 1.5, d.z - ez * 1.5, KOERPER_RADIUS)) continue;
      n++; if (!laufe(sx, sz, d.x - ex * 1.5, d.z - ez * 1.5)) fehl.push(`${h.plan.id} w=${w}`);
      n++; if (!laufe(d.x - ex * 1.5, d.z - ez * 1.5, sx, sz)) fehl.push(`${h.plan.id} raus w=${w}`);
    }
  }
  assert.ok(n > 100, 'Stichprobe zu klein: ' + n);
  assert.ok(fehl.length === 0, `${fehl.length}/${n} Durchgänge scheitern: ${fehl.slice(0, 8).join(', ')}`);
});

test('Innentüren: von Mitte zu Mitte in gerader Linie auf die Tür zu', () => {
  let n = 0; const fehl = [];
  for (const h of inn.haeuser) for (const t of h.plan.tueren) {
    if (t.haus) continue;
    const a = [t.x + t.nx * 0.9, t.z + t.nz * 0.9], b = [t.x - t.nx * 0.9, t.z - t.nz * 0.9];
    if (k.blockiert(a[0], a[1], KOERPER_RADIUS) || k.blockiert(b[0], b[1], KOERPER_RADIUS)) continue;   // Möbel direkt vor der Tür
    n++; if (!laufe(a[0], a[1], b[0], b[1])) fehl.push(t.id);
  }
  assert.ok(n > 100, 'Stichprobe zu klein: ' + n);
  assert.ok(fehl.length === 0, `${fehl.length}/${n} Innentüren scheitern: ${fehl.slice(0, 8).join(', ')}`);
});
