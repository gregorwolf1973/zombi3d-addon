// 11.12. Gregor: „Bäume sollten entweder auf der Garage liegen oder sie durchbrechen“ – ein fallender Baum kippt nur so weit, bis er an einem Gebäude anliegt:
// über die Dachkante (Garage, niedriges Haus) oder mit der Spitze an der Wand (hohes Haus). Server (Hindernis des liegenden Stamms) und Client (Darstellung)
// rechnen gleich: Grundrisse und Oberkanten aus der Kollision (setzeHoehen), Gelände am Fuß des Baums aus kollision.boden.
const KIPP_FLACH = Math.PI / 2;
// Baum k fällt in Richtung w (rad: x = sin w, z = cos w) → { kipp: Winkel aus der Senkrechten (π/2 = flach), d: m bis zur Wand (Infinity: nichts im Weg) }
export function baumAnlehnen(kol, k, w) {
  const b = kol.baeume[k], H = b[2] ?? 6, x0 = b[0], z0 = b[1], sx = Math.sin(w), sz = Math.cos(w), x1 = x0 + sx * H, z1 = z0 + sz * H;
  const fuss = kol.boden ? kol.boden(x0, z0) : null;
  let best = 1, top = null;
  for (const p of kol.polys ?? []) {
    if (p.tot || Math.max(x0, x1) < p.x0 || Math.min(x0, x1) > p.x1 || Math.max(z0, z1) < p.z0 || Math.min(z0, z1) > p.z1) continue;
    for (let a = 0, c = p.ring.length - 1; a < p.ring.length; c = a++) {
      const t = schnitt(x0, z0, x1, z1, p.ring[c][0], p.ring[c][1], p.ring[a][0], p.ring[a][1]);
      if (t !== null && t > 1e-3 && t < best) { best = t; top = p.top; }
    }
  }
  if (best >= 1) return { kipp: KIPP_FLACH, d: Infinity };
  const d = Math.max(0.3, best * H), hr = Math.max(1.5, Number.isFinite(top) && fuss !== null ? top - fuss : 3);
  const kipp = Math.hypot(d, hr) <= H ? Math.atan2(d, hr) : Math.asin(Math.min(1, d / H));   // Dachkante erreicht: liegt auf ihr; sonst lehnt die Spitze an der Wand
  return { kipp: Math.min(KIPP_FLACH, kipp), d };
}
function schnitt(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, qx = dx - cx, qz = dz - cz, n = rx * qz - rz * qx; if (Math.abs(n) < 1e-9) return null;
  const t = ((cx - ax) * qz - (cz - az) * qx) / n, u = ((cx - ax) * rz - (cz - az) * rx) / n;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
