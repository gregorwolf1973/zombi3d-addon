// Kein Schaden durch Wände (0.26.0): ein begonnener Schlag, Gedränge, Sprunglandung, Wurfgeschoss und die Suche in Verstecken wirken nicht durch Zimmerwände,
// Decken, Bretter oder Fenster. Durch offene Türen trifft der Zombie wie bisher.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZOMBIE_RADIUS, KOERPER_RADIUS, ZA } from '../gemeinsam/regeln.mjs';
import { barrikadeTueren } from '../gemeinsam/barrikade.mjs';
import { welt, sys, spieler, jaeger } from './ki_hilfe.mjs';

const inn = welt.innen, k = welt.kollision, ALLE = barrikadeTueren(inn);

// eine Zimmerwand (12 cm) im Erdgeschoss, vor der auf beiden Seiten Platz ist: Mitte c, Normale n
function zimmerwand() {
  for (const h of inn.haeuser) {
    if (h.zugaenge) continue;
    for (const s of h.wand) {
      if (Math.abs(s.ht - 0.06) > 1e-6 || s.hl < 0.7) continue;
      const n = { x: -s.uz, z: s.ux };
      for (const t of [0, -0.3, 0.3, -0.5, 0.5]) {
        const c = { x: s.cx + s.ux * t, z: s.cz + s.uz * t }, an = m => ({ x: c.x + n.x * m, z: c.z + n.z * m });
        const frei = [-1.6, -1.2, -0.8, -0.45, 0.45, 0.8].every(m => { const p = an(m); return inn.hausAn(p.x, p.z) === h.k && !k.blockiert(p.x, p.z, ZOMBIE_RADIUS); });
        if (frei && !k.sichtfrei(an(-0.5).x, an(-0.5).z, an(0.5).x, an(0.5).z)) return { h, c, n, an };
      }
    }
  }
  throw new Error('keine passende Zimmerwand');
}
const W = zimmerwand();
const ruhig = (gegner = {}) => sys(gegner);
// Zombie mit begonnenem Schlag: in 0,1 s wirkt er
function schlagend(s, p) { const z = jaeger(s, p.x, p.z); z.angriffT = 0.6; z.wirkT = 0.1; return z; }
function laufen(s, sp, sek) { const aus = []; for (let t = 0; t < Math.round(sek / 0.05); t++) s.schritt(0.05, sp, (id, m) => aus.push(m)); return aus; }

test('Begonnener Schlag: wer inzwischen hinter der Zimmerwand steht, wird nicht getroffen', () => {
  const s = ruhig(), sp = spieler(W.an(0.45)); schlagend(s, W.an(-0.5));
  assert.ok(!k.sichtfrei(W.an(-0.5).x, W.an(-0.5).z, W.an(0.45).x, W.an(0.45).z));
  assert.deepEqual(laufen(s, sp, 0.4), []);
});

test('Ein liegen gebliebener Schlag (Ziel verloren) trifft später niemanden ohne neues Ausholen', () => {
  const s = ruhig(), sp = spieler(W.an(-1.4)), z = schlagend(s, W.an(-0.5)); z.wirkT = 0.4; z.ziel = null; z.taumelT = 1.5;   // aus dem Takt gebracht
  laufen(s, sp, 1.2); assert.ok(!(z.wirkT > 0), 'mit dem Ende des Schlags ist auch seine Wirkung verfallen');
});

test('Gedränge: ein Zombie an der Zimmerwand wird nicht hindurchgeschoben', () => {
  const s = ruhig(), z = s.spawn(W.an(-0.43).x, W.an(-0.43).z), p = { ...W.an(-1.6) }, sp = spieler(p), q = sp.get('s0');
  for (let i = 0; i < 60; i++) {   // der Spieler läuft in den Zombie hinein, bis an die Wand
    [q.x, q.z] = k.bewege(q.x, q.z, q.x + W.n.x * 0.05, q.z + W.n.z * 0.05, KOERPER_RADIUS);
    s.trennen([z], sp);
    assert.ok((z.x - W.c.x) * W.n.x + (z.z - W.c.z) * W.n.z < 0, `Schritt ${i}: der Zombie ist auf der anderen Seite der Wand`);
  }
  for (const d of [0.02, 0.05, 0.1, 0.15]) {   // der Spieler steht fast im Zombie (durchgerannt): der große Stoß bleibt vor der Wand
    Object.assign(z, W.an(-0.43)); Object.assign(q, W.an(-0.43 - d)); s.trennen([z], sp);
    assert.ok((z.x - W.c.x) * W.n.x + (z.z - W.c.z) * W.n.z < 0, `Abstand ${d}: durch die Wand gestoßen`);
  }
});

test('Decke: kein Schlag in das andere Geschoss', () => {
  const s = ruhig(), sp = spieler({ ...W.an(-0.5), ebene: 1 }); schlagend(s, W.an(-1.2));
  assert.deepEqual(laufen(s, sp, 0.4), []);
});

for (const art of ['Bretter vor der Tür', 'offenes Fenster']) test(`Sprunglandung: ${art} halten den Treffer ab`, () => {
  const t = art === 'offenes Fenster' ? ALLE.find(q => q.fenster) : ALLE.find(q => q.zugang && !q.fenster);
  try {
    inn.setzeTuer(t.id, 1); if (art !== 'offenes Fenster') inn.setzeBarrikade(t.id, 60);
    const a = { x: t.x + t.nx * 0.6, z: t.z + t.nz * 0.6 }, b = { x: t.x - t.nx * 0.55, z: t.z - t.nz * 0.55 };
    assert.ok(k.sichtfrei(a.x, a.z, b.x, b.z) && k.barrikadeZwischen(a.x, a.z, b.x, b.z));
    const s = ruhig({ sprung: true }), sp = spieler(b), z = jaeger(s, a.x, a.z); z.sprung = { t: 0.01, flug: true, ziel: 's0', px: b.x, pz: b.z, vx: 0, vz: 0 };
    const treffer = []; s.schritt(0.05, sp, (id, m) => treffer.push(m));
    assert.equal(z.sprung, null); assert.deepEqual(treffer, []);
  } finally { inn.setzeBarrikade(t.id, 0); inn.tuerenZurueck(); }
});

test('Wurfgeschoss an der Wand trifft nicht den Spieler dahinter', () => {
  const s = ruhig(), sp = spieler(W.an(0.355)), o = W.an(-0.062), boden = welt.gelaende.hoeheAn(o.x, o.z, 0);
  s.wuerfe.liste.push({ x: o.x, y: boden + 1.2, z: o.z, vx: 0, vy: 0, vz: 0, ebene: 0, art: 0, schaden: 20, t: 0, von: '1' });
  const treffer = []; for (let i = 0; i < 40; i++) s.wuerfe.schritt(0.05, sp, (id, m) => treffer.push(m));
  assert.deepEqual(treffer, []); assert.equal(s.wuerfe.liste.length, 0, 'es fällt zu Boden');
});

test('Suche: durch die Wand holt kein Zombie jemanden aus dem Versteck', () => {
  const s = ruhig({ suchen: true }), v = W.an(0.45), a = W.an(-0.45), sp = spieler({ ...v, versteckt: 'v1' });
  s.verstecke.melden({ id: 'v1', x: v.x, z: v.z }); s.verstecke.belegen('v1', 's0');
  const z = s.spawn(a.x, a.z); z.suche = { orte: [{ x: v.x, z: v.z, ebene: 0, art: 'versteck', id: 'v1' }], i: 0, t: 5, schau: 0, klemm: 0, best: Infinity, gesehen: 'v1' };
  const gefunden = []; s.gefunden = id => gefunden.push(id);
  s.schritt(0.05, sp, () => {});
  assert.deepEqual(gefunden, []); assert.equal(s.verstecke.von('s0')?.id, 'v1');
});

test('Horden erscheinen nie in Häusern', () => {
  const s = ruhig(), h = W.h, mitte = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 };
  s.spawnPunkt = () => mitte; s.horde(spieler({ x: mitte.x + 80, z: mitte.z }), 30, true);
  assert.deepEqual([...s.liste.values()].filter(z => inn.hausAn(z.x, z.z) >= 0).map(z => z.id), []);
});

test('Durch die offene Zimmertür und die offene Haustür trifft der Zombie wie bisher', () => {
  const tueren = [[...inn.tueren.values()].find(t => !t.haus && t.hk === W.h.k && !t.ebene), ALLE[0]];
  try {
    for (const t of tueren) {
      if (t.haus) inn.setzeTuer(t.id, 1);
      const a = { x: t.x - t.nx * 0.6, z: t.z - t.nz * 0.6 }, b = { x: t.x + t.nx * 0.5, z: t.z + t.nz * 0.5 };
      const s = ruhig(), sp = spieler(b), z = jaeger(s, a.x, a.z); z.blick = Math.atan2(t.nx, t.nz);
      const treffer = laufen(s, sp, 1.0);
      assert.ok(treffer.length >= 1, `${t.id}: kein Treffer`); assert.equal(z.anim, ZA.angreifen);
    }
  } finally { inn.tuerenZurueck(); }
});
