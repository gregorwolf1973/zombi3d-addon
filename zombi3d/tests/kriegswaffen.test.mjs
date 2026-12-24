// 0.73.0 Gefecht: Panzerabwehr gegen Panzer, feindliche Panzer- und Scharfschützen, Handgranaten, Beutewaffen und Waffenlager.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { seiteGetroffen, LAGER } from '../server/kriegswaffen.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { WAFFEN, SCHUSS_AUGEN } from '../gemeinsam/waffen.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

async function spiel(f) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, superuser_passwort: 'richtig-geheim' } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' }), post = []; a.onMessage('*', (t, m) => post.push([t, m]));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
    const o = offenerPlatz(30); Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0 });
    const lauf = s2 => { for (let t = 0; t < s2; t += 0.05) raum.schritt(0.05); };
    await f({ raum, l, a, o, post, lauf, id: a.sessionId });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}
const panzer = (raum, art, x, z, w) => { const nr = 200 + ['t80', 'btr82', 'buk'].indexOf(art) * 2; assert.ok(raum.fahr.postenFreigeben(nr, x, z, w, w), 'Panzer steht'); return raum.fahr.liste.find(q => q.nr === nr); };

test('Seiten: von vorn, von der Seite, von hinten', () => {
  assert.equal(seiteGetroffen(0, 0, -1), 'vorn'); assert.equal(seiteGetroffen(0, 0, 1), 'hinten'); assert.equal(seiteGetroffen(0, 1, 0), 'seite');
});

test('Panzerfaust und RPG gegen Panzer: von vorn kaum, seitlich schwer', () => spiel(async ({ raum, l, o, lauf, id }) => {
  const g = panzer(raum, 't80', o.x, o.z + 23, Math.PI);   // Bug zum Spieler
  const von = () => raum.kriegswaffen.panzerTreffer({ g, f: g }, WAFFEN.panzerfaust.rakete.panzer, [0, 0, 1], id);
  const r = von(); assert.equal(r.seite, 'vorn'); assert.ok(!r.zerstoert && r.anteil > 0.7);
  // echter Schuss in die Seite
  g.w = Math.PI / 2; raum.kriegswaffen.neuStart(); raum.kriegswaffen.lagerT = 1e9;
  const { waffeGeben } = await import('../server/superuser.mjs'); waffeGeben(l, 'panzerfaust'); l.w.feuerT = 0;
  const y = raum.welt.gelaende.hoeheAn(l.x, l.z) + 1.5, d = [g.x - l.x, raum.welt.gelaende.hoeheAn(g.x, g.z) + 1 - y, g.z - l.z], n = Math.hypot(...d);
  const e = schiessen(raum, id, [l.x, y, l.z, ...d.map(c => c / n), 1], () => 0.5); assert.ok(e.treffer, JSON.stringify(e));
  assert.equal(raum.kriegswaffen.raketen.length, 1); assert.ok(!g.platt, 'noch in der Luft');
  lauf(1); assert.ok(g.platt, 'seitlich getroffen: zerstört');
}));

test('Feindlicher Panzerschütze feuert auf den Panzer, Scharfschütze aus der Ferne', () => spiel(async ({ raum, l, o, post, lauf }) => {
  l.x = o.x + 25; l.z = o.z; l.suUnsterblich = true;
  const ziel = { x: o.x, z: o.z }; raum.gegner.panzer = () => [{ ...ziel }];
  raum.einst.truppen.einschlag = 0; raum.gegner.t = 1e9;
  const art = n => ZOMBIE_TYPEN.indexOf(Object.keys(GEGNER).find(k => GEGNER[k].waffe === n));
  const z = raum.zombies.spawn(o.x, o.z + 14, art('rpg7'), 0, {}, 0); z.trupp = { art: 'angriff', seit: 0, ziel: null };
  z.s.rakete = 0;   // 23.12.: Rohr von Anfang an geladen – sonst läuft er beim Laden vom Panzer weg, je nach Zufall hinter den Damm, und kommt nie zum Schuss
  let n = 0; const alt = raum.kriegswaffen.feuern.bind(raum.kriegswaffen); raum.kriegswaffen.feuern = (...a) => { n++; return alt(...a); };
  lauf(30); assert.ok(n >= 1, 'Panzerschütze hat geschossen: ' + JSON.stringify([z.anim, z.s.phase, z.s.rakete]));
  raum.zombies.liste.clear(); raum.gegner.panzer = () => [];
  raum.kriegswaffen.neuStart(); raum.qualm.neuStart();   // 21.12.: der Staub der Einschläge von eben nimmt sonst die Sicht (server/qualm.mjs)
  l.suUnsterblich = false; l.lp = 100; l.x = o.x; l.z = o.z - 28;
  const s = raum.zombies.spawn(o.x, o.z + 14, art('scharf'), 0, {}, 0);   // 0.99.119 vor dem Damm bei o.z + 24 (dahinter sieht er nichts mehr)
  s.trupp = { art: 'angriff', seit: 0, ziel: null };   // 23.12.: stand im Kommentar, der Schütze hatte keinen Trupp
  let kleinste = 100; for (let t = 0; t < 40 && kleinste > 60; t += 0.5) { lauf(0.5); kleinste = Math.min(kleinste, l.lp); l.x = o.x; l.z = o.z - 28; }
  assert.ok(kleinste <= 60 && kleinste >= 0, 'ein Treffer kostet etwa die Hälfte: ' + kleinste);
}));

test('Handgranate, Beutewaffe, Waffenlager an den Posten', () => spiel(async ({ raum, o, lauf }) => {
  const art = ZOMBIE_TYPEN.indexOf('g_s3'), z = raum.zombies.spawn(o.x, o.z + 25, art, 0, {}, 0);
  assert.ok(raum.granaten.feindWurf(z, { x: o.x, z: o.z + 7 }), 'Wurf möglich'); const g = raum.granaten.liste.at(-1); assert.ok(g.feind);
  raum.boden.liste.clear(); raum.zombies.treffer(z, 999, o.x, o.z, null);
  assert.ok([...raum.boden.liste.values()].some(b => b.item.id === 'pkm'), 'das MG bleibt liegen');
  raum.boden.liste.clear(); raum.kriegswaffen.lagerFuellen();
  const posten = raum.welt.grenze.posten.length; assert.equal(raum.boden.liste.size, posten * LAGER.length);
  raum.kriegswaffen.lagerFuellen(); assert.equal(raum.boden.liste.size, posten * LAGER.length, 'nichts doppelt');
}));

test('Auch die Panzer an den Posten lassen sich ausschalten und stehen im neuen Spiel wieder', () => spiel(async ({ raum }) => {
  const f = raum.militaer.panzer.find(Boolean), p = raum.militaer.panzer.indexOf(f), heck = [Math.sin(f.w), 0, Math.cos(f.w)];
  assert.ok(raum.kriegswaffen.panzerTreffer({ g: null, f }, 55, heck, null).anteil < 0.2); assert.ok(!f.zerstoert);
  assert.ok(raum.kriegswaffen.panzerTreffer({ g: null, f }, 55, heck, null).zerstoert); assert.ok(f.zerstoert);
  const w = raum.fahr.liste.find(q => q.nr === f.nr); assert.ok(w.platt && w.x < 1e5, 'Wrack steht am Posten ' + p);
  raum.militaer.neuStart(); raum.kriegswaffen.neuStart(); assert.ok(!f.zerstoert && w.x > 1e5);
}));

test('0.85.3 Panzerfaust über ein nahes Autodach: trifft das ferne Auto, nicht das nahe', () => spiel(async ({ raum, o, id }) => {
  const g = raum.welt.gelaende, autos = raum.fahr.liste.filter(f => f.art === 'opel' && f.nr === undefined).slice(0, 2); assert.equal(autos.length, 2);
  const y0 = g.terrainAn(o.x, o.z), bei = (a, t) => [o.x + Math.sin(a) * t, o.z + Math.cos(a) * t];
  // ebene Richtung suchen (kein Bordstein, keine Böschung)
  const a = [...Array(16).keys()].map(i => i * Math.PI / 8).find(a => [...Array(31).keys()].every(t => Math.abs(g.terrainAn(...bei(a, t)) - y0) < 0.25)); assert.ok(a !== undefined, 'ebene Richtung');
  const setze = (f, t) => { const [x, z] = bei(a, t); f.x = x; f.z = z; f.w = a + Math.PI / 2; f.v = 0; raum.welt.kollision.hind.versetze(f.k, x, z, f.w); };
  const [nah, fern] = autos; setze(nah, 6); setze(fern, 26);
  const auge = [o.x, y0 + 1.75, o.z], fz = bei(a, 26), ziel = [fz[0], g.terrainAn(...fz) + 1.1, fz[1]], mund = [o.x, y0 + SCHUSS_AUGEN, o.z];   // Kamera höher als der Augenpunkt des Servers
  const v = ziel.map((c, i) => c - auge[i]), L = Math.hypot(...v), d = v.map(c => c / L);
  const hoehe = auge[1] + d[1] * 6.9 - g.terrainAn(...bei(a, 6.9)); assert.ok(hoehe > 1.45 && hoehe < 3, 'Strahl geht knapp über das nahe Dach: ' + hoehe.toFixed(2));
  const s = raum.kriegswaffen.feuern(id, mund, auge, d, WAFFEN.panzerfaust);
  assert.equal(s.b.fz?.f, fern, 'trifft das ferne Auto: ' + (s.b.fz?.f === nah ? 'das nahe' : s.b.art));
  // flacher gezielt (durch das nahe Auto) trifft das nahe
  const d2 = [Math.sin(a), -0.05, Math.cos(a)], n2 = Math.hypot(...d2), s2 = raum.kriegswaffen.feuern(id, mund, auge, d2.map(c => c / n2), WAFFEN.panzerfaust);
  assert.equal(s2.b.fz?.f, nah, 'durch das nahe Auto: trifft es (' + s2.b.art + ')');
}));

test('0.86.1 Durchschuss: Gewehr durch Tür und Scheibe, Pistole nur durch Glas, Motorblock und Räder halten auf', () => spiel(async ({ raum, o }) => {
  const { schiesse } = await import('../gemeinsam/schuss.mjs'), g = raum.welt.gelaende, kol = raum.welt.kollision;
  const y0 = g.terrainAn(o.x, o.z), bei = (a, t) => [o.x + Math.sin(a) * t, o.z + Math.cos(a) * t];
  const a = [...Array(16).keys()].map(i => i * Math.PI / 8).find(a => [...Array(13).keys()].every(t => Math.abs(g.terrainAn(...bei(a, t)) - y0) < 0.1)); assert.ok(a !== undefined, 'ebene Richtung');
  const auto = raum.fahr.liste.find(f => f.art === 'opel' && f.nr === undefined), [ax, az] = bei(a, 6);
  const stellen = (laengs = 0) => { auto.w = a + Math.PI / 2; auto.x = ax + Math.sin(auto.w) * laengs; auto.z = az + Math.cos(auto.w) * laengs; kol.hind.versetze(auto.k, auto.x, auto.z, auto.w); };
  const [zx, zz] = bei(a, 9), ziel = [{ id: 'z1', x: zx, z: zz, e: 0, typ: 0 }], d = [Math.sin(a), 0, Math.cos(a)];
  const schuss = (h, durch) => { const p = [o.x, y0 + h, o.z]; return schiesse({ o: p, d, auge: p, reichweite: 50, ziele: ziel, kollision: kol, gelaende: g, durch }); };
  stellen(0);
  let r = schuss(0.7, 'blech'); assert.equal(r.art, 'zombie', 'Gewehr durch die Tür'); assert.equal(r.durch?.length, 1); assert.equal(r.durch[0].glas, false);
  r = schuss(0.7, 'glas'); assert.equal(r.art, 'auto', 'Pistole nicht durch die Tür');
  r = schuss(1.15, 'glas'); assert.equal(r.art, 'zombie', 'Pistole durch die Seitenscheibe'); assert.equal(r.durch[0].glas, true); assert.ok([1, 3].includes(r.durch[0].seite), 'Seitenscheibe');
  r = schuss(0.2, 'blech'); assert.equal(r.art, 'auto', 'Rad/Schweller hält auf');
  r = schuss(0.7, null); assert.equal(r.art, 'auto', 'ohne Durchschlag (Armbrust)');
  stellen(-1.6); r = schuss(0.7, 'blech'); assert.equal(r.art, 'auto', 'Motorblock hält auf');   // Wagen nach hinten versetzt: der Strahl geht durch den Motorraum
  stellen(1.4); r = schuss(0.7, 'blech'); assert.equal(r.art, 'zombie', 'Heck: dünnes Blech');
  // Panzer: nichts geht durch
  const t = raum.fahr.liste.find(q => q.art === 't80' && q.nr !== undefined && !q.schema); raum.fahr.postenFreigeben(t.nr, ax, az, a + Math.PI / 2, a + Math.PI / 2);
  stellen(40); r = schuss(1.0, 'blech'); assert.equal(r.art, 'auto', 'Panzer hält alles auf');
  // Scheibe zerspringt (Server)
  stellen(0); auto.glas = 0; auto.seiten = 0; raum.fahr.scheibeZerschiessen(auto.k, 1); assert.equal(auto.glas, 1); assert.ok(auto.seiten & 2);
}));

test('13.12. Rakete ins Haus: Soldaten im getroffenen Haus ohne Schutz der Wand (×1,25), die Haustür daneben zerbricht', () => spiel(async ({ raum, id }) => {
  const { HAUS_FAKTOR } = await import('../server/einschlag.mjs');
  const innen = raum.welt.innen, safe = raum.chat?.safeHaus ?? -1, art = ZOMBIE_TYPEN.indexOf('g_s3');
  let h = null, p = null, w = null;
  for (const [k, q] of innen.haeuser.entries()) {
    if (k === safe || q.plan.lager || q.plan.halle || q.plan.rohbau || !q.haustuer) continue;
    const t = q.haustuer, tx = -t.nz, tz = t.nx;   // nx/nz zeigt nach draußen
    for (const s of [2.5, -2.5]) {
      const wx = t.x + tx * s + t.nx * 0.05, wz = t.z + tz * s + t.nz * 0.05, ix = wx - t.nx * 2.2, iz = wz - t.nz * 2.2;
      if (innen.hausAn(ix, iz) === k && innen.hausAn(wx - t.nx * 0.3, wz - t.nz * 0.3) === k && !raum.welt.kollision.blockiert(ix, iz, 0.3)) { h = q; p = [ix, iz]; w = [wx, wz]; break; }
    }
    if (h) break;
  }
  assert.ok(h, 'ein Haus mit Platz hinter der Wand');
  const z = raum.zombies.spawn(p[0], p[1], art, 0, {}, 0); z.lp = z.lpMax = 1e5; z.ebene = 0;
  const g = t => ({ b: { punkt: [t[0], h.plan.yf + 1.2, t[1]], fz: null }, d: [-h.haustuer.nx, 0, -h.haustuer.nz], wd: WAFFEN.panzerfaust, von: id, seite: 'bw' });
  raum.kriegswaffen.einschlag(g(w));
  const W = WAFFEN.panzerfaust.rakete, sx = w[0] + h.haustuer.nx * 0.4, sz = w[1] + h.haustuer.nz * 0.4, d = Math.hypot(p[0] - sx, p[1] - sz);
  assert.ok(Math.abs((1e5 - z.lp) - W.soldat * HAUS_FAKTOR * (1 - 0.6 * d / W.radius)) < 1, 'Schaden ohne Wandschutz: ' + (1e5 - z.lp));
  assert.notEqual(innen.tuerZustand(h.haustuer.id), 2, '2,5 m daneben bleibt die Tür');
  raum.kriegswaffen.einschlag(g([h.haustuer.x + h.haustuer.nx * 0.05, h.haustuer.z + h.haustuer.nz * 0.05]));
  assert.equal(innen.tuerZustand(h.haustuer.id), 2, 'Treffer auf die Tür: zerbrochen');
  // „bei jeder Explosion“: auch Handgranate und Artillerie; eine Drohne hoch in der Luft nicht
  const andere = [...innen.haeuser.entries()].filter(([k, q]) => k !== safe && q !== h && !q.plan.lager && q.haustuer && innen.tuerZustand(q.haustuer.id) !== 2).slice(0, 3).map(([, q]) => q);
  const vor = q => [q.haustuer.x + q.haustuer.nx * 0.6, q.haustuer.z + q.haustuer.nz * 0.6];
  { const [x, zz] = vor(andere[0]); raum.einschlaege.ausloesen(x, andere[0].plan.yf + 12, zz, 1); assert.notEqual(innen.tuerZustand(andere[0].haustuer.id), 2, 'Drohne in 12 m Höhe: Tür bleibt'); }
  { const [x, zz] = vor(andere[1]); raum.granaten.explodieren({ x, y: andere[1].plan.yf + 0.2, z: zz, ebene: 0, von: id, art: 0 }); assert.equal(innen.tuerZustand(andere[1].haustuer.id), 2, 'Handgranate vor der Tür'); }
  { const [x, zz] = vor(andere[2]); raum.einschlaege.ausloesen(x, andere[2].plan.yf, zz, 2); assert.equal(innen.tuerZustand(andere[2].haustuer.id), 2, 'Artillerie vor der Tür'); }
}));

// 20.12. Gregor: im Graben liegend mit der RPG geschossen und selber in die Luft geflogen – Scharfmachweg (RPG-7 5 m, Panzerfaust 3 20 m)
test('Scharfmachweg: Aufschlag vor 5 m/20 m ist Blindgänger, ferner Einschlag explodiert', () => spiel(async ({ raum, l, o, lauf, post, id }) => {
  assert.equal(WAFFEN.rpg7.rakete.scharf, 5); assert.equal(WAFFEN.panzerfaust.rakete.scharf, 20);
  raum.kriegswaffen.lagerT = 1e9; l.lp = 100; l.suUnsterblich = false;
  const y = raum.welt.gelaende.hoeheAn(l.x, l.z) + 0.4, kw = raum.kriegswaffen;
  const schuss = (art, n, az = 0) => {   // flach nach unten auf den Boden in n Metern Entfernung (Richtung az)
    const px = l.x + Math.sin(az) * n, pz = l.z + Math.cos(az) * n, ziel = raum.welt.gelaende.hoeheAn(px, pz), dd = [px - l.x, ziel - y, pz - l.z], L = Math.hypot(...dd);
    post.length = 0; kw.raketen.length = 0; kw.feuern(id, [l.x, y, l.z], [l.x, y, l.z], dd.map(c => c / L), WAFFEN[art]);
    return kw.raketen.at(-1);
  };
  for (const art of ['rpg7', 'panzerfaust']) {
    const nah = schuss(art, 3); assert.ok(nah.blind, art + ' nah: Blindgänger'); lauf(1.5);
    assert.equal(l.lp, 100, art + ': Schütze unverletzt'); await new Promise(r => setTimeout(r, 150)); assert.ok(!post.some(([t]) => t === 'bum'), art + ': keine Explosion');
  }
  const abst = g => Math.hypot(g.b.punkt[0] - l.x, g.b.punkt[2] - l.z);
  let fern = null; for (let az = 0; az < 6.3 && !fern; az += 0.3) { const g = schuss('panzerfaust', 40, az); if (g.b.art === 'boden' && abst(g) > 22) fern = g; }
  assert.ok(fern && !fern.blind, 'Panzerfaust 3 in über 20 m: scharf'); assert.equal(schuss('panzerfaust', 12).blind, true, 'Panzerfaust 3 in 12 m noch nicht scharf');
  assert.ok(!schuss('rpg7', 12).blind, 'RPG-7 in 12 m ist scharf');
  kw.raketen.length = 0; post.length = 0; const az = fern.b.punkt[0] >= l.x ? Math.atan2(fern.b.punkt[0] - l.x, fern.b.punkt[2] - l.z) : Math.atan2(fern.b.punkt[0] - l.x, fern.b.punkt[2] - l.z); schuss('panzerfaust', 40, az);
  lauf(4); await bis(() => post.some(([t]) => t === 'bum')); assert.ok(post.some(([t]) => t === 'bum'), 'ferne Explosion');
}));
