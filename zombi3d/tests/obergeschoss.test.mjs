// M4b: Obergeschoss und Treppe – Ebenenwechsel der Spieler (Höhe folgt der Treppe), Zombies folgen über die Treppe, Decke stoppt Schüsse,
// Behälter und Türen im OG per Flutfüllung erreichbar, Netz (Schema-Feld ebene).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { suchMoebel } from '../gemeinsam/innenwelt.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { TuerSystem } from '../server/tueren.mjs';
import { laermHoeren } from '../server/zombie_ki.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { welt, freierPort, bis, warte } from './hilfe.mjs';

const inn = welt.innen, k = welt.kollision, g = welt.gelaende, KOERPER = 0.4;
const mitOg = inn.haeuser.filter(h => h.treppe && h.plan.og);
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const imPoly = (pg, x, z) => { let d = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) d = !d; return d; };
// freie Stelle (Körperradius 0,5) nahe der Raummitte auf Geschoss eb
function freierPunkt(r, eb) { for (let d = 0; d < 6; d += 0.25) for (let w = 0; w < 16; w++) { const x = r.x + Math.sin(w * 0.39) * d, z = r.z + Math.cos(w * 0.39) * d; if (!inn.blockiert(x, z, 0.5, eb) && r.polys.some(pg => imPoly(pg, x, z))) return { x, z }; } return { x: r.x, z: r.z }; }
// Flutfüllung (Körperradius 0,4, Raster 0,1) ab (x0, z0) auf Geschoss eb
function flut(h, x0, z0, eb, st = 0.1) {
  const [bx0, bz0, bx1, bz1] = h.bbox, nx = Math.ceil((bx1 - bx0) / st) + 1, nz = Math.ceil((bz1 - bz0) / st) + 1, ges = new Uint8Array(nx * nz);
  const frei = (i, j) => !inn.blockiert(bx0 + i * st, bz0 + j * st, KOERPER, eb), zel = (x, z) => [Math.round((x - bx0) / st), Math.round((z - bz0) / st)];
  let [si, sj] = zel(x0, z0); outer: for (let r = 0; r <= 2; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (frei(si + a, sj + b)) { si += a; sj += b; break outer; }
  const q = [[si, sj]]; if (!frei(si, sj)) return () => false; ges[si * nz + sj] = 1;
  for (let h2 = 0; h2 < q.length; h2++) { const [i, j] = q[h2]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || ges[u * nz + v]) continue; ges[u * nz + v] = 2; if (frei(u, v)) { ges[u * nz + v] = 1; q.push([u, v]); } } }
  return (x, z) => { const [i, j] = zel(x, z); return i >= 0 && j >= 0 && i < nx && j < nz && ges[i * nz + j] === 1; };
}

test('Es gibt Obergeschosse: Treppen und OG-Räume, Möbelbehälter im OG (Schlafzimmer, Kinderzimmer, Bad)', () => {
  assert.ok(mitOg.length >= 100, mitOg.length + ' Häuser mit OG');
  const typen = new Set(); let beh = 0, moebel = 0; const arten = new Set();
  for (const h of mitOg) { for (const r of h.plan.og.raeume) typen.add(r.typ); beh += h.plan.og.behaelter.length; moebel += h.plan.og.moebel.length; for (const b of h.plan.og.behaelter) arten.add(b.art); }
  for (const t of ['schlafzimmer', 'kinderzimmer', 'bad']) assert.ok(typen.has(t), 'OG-Raumtyp ' + t);
  for (const a of ['spind', 'kommode', 'badschrank']) assert.ok(arten.has(a), 'OG-Behälterart ' + a);
  assert.ok(beh > 400 && moebel > 1000, `${beh} OG-Behälter, ${moebel} OG-Möbel`);
  const ids = inn.behaelter(); assert.equal(new Set(ids.map(b => b.id)).size, ids.length, 'Ids eindeutig'); assert.equal(ids.filter(b => b.ebene === 1).length, beh + mitOg.reduce((n, h) => n + suchMoebel(h.plan, 1).length, 0), 'OG-Behälter in der Liste (ebene 1): aus dem Plan und aus den Zusatzmöbeln');
  assert.ok(inn.haeuser.filter(h => !h.plan.halle).every(h => h.plan.behaelter.length + (h.plan.og?.behaelter.length ?? 0) > 0), 'jedes Wohnhaus hat mindestens einen Möbelbehälter (die Kirchenhalle nicht)');
});

test('Ebenenwechsel: Treppe hinauf und hinunter, Höhe folgt der Treppe (gleiche Funktion wie die Vorhersage im Client)', () => {
  let n = 0;
  for (const h of mitOg.slice(0, 30)) {
    const T = h.treppe, p = { x: T.unten[0], z: T.unten[1], blick: 0, anim: 'stehen', ebene: 0 }, yf = h.plan.yf;
    assert.ok(Math.abs(g.hoeheAn(p.x, p.z, 0) - yf) < 0.05 || Math.abs(g.hoeheAn(p.x, p.z, 0) - yf) < 0.3, 'unten auf Hausboden');
    let maxY = -1e9, ebeneOben = false;
    for (let i = 0; i < 90; i++) { bewegeSpieler(p, { dx: T.ux, dz: T.uz, s: 0, b: 0, d: 0.1 }, k); maxY = Math.max(maxY, g.hoeheAn(p.x, p.z, p.ebene)); if (p.ebene === 1) ebeneOben = true; }
    assert.ok(ebeneOben, h.plan.id + ': Ebene wechselt nach oben'); assert.equal(p.ebene, 1);
    assert.ok(Math.abs(g.hoeheAn(p.x, p.z, 1) - (yf + GESCHOSS_H)) < 0.35 || maxY > yf + 2.2, `${h.plan.id}: oben angekommen (y ${maxY - yf})`);
    // nicht durch die Wand/Decke geschummelt: oben ist der Landeplatz im OG frei
    assert.ok(!inn.blockiert(p.x, p.z, 0.3, 1, { steig: 2 }), 'oben frei');   // niedrige Möbel darf man seit 0.41.0 übersteigen (steht evtl. auf einem)
    p.x = T.oben[0]; p.z = T.oben[1]; p.ebene = 1;   // vom Treppenabsatz wieder hinunter
    for (let i = 0; i < 160; i++) bewegeSpieler(p, { dx: -T.ux, dz: -T.uz, s: 0, b: 0, d: 0.1 }, k);
    assert.equal(p.ebene, 0, h.plan.id + ': Ebene wechselt nach unten'); assert.ok(g.hoeheAn(p.x, p.z, 0) - yf < 1.0, 'unten wieder in Bodennähe (y ' + (g.hoeheAn(p.x, p.z, 0) - yf) + ')');
    n++;
  }
  assert.ok(n >= 20);
});

test('Im OG gilt eine eigene Kollision (OG-Wände), im EG die EG-Wände; Treppenöffnung ist durch Geländer gesichert', () => {
  const h = mitOg[0], T = h.treppe, og = h.plan.og;
  const w = h.wand1.find(s => s.hl > 1.5);   // eine OG-Wand: im OG blockiert, im EG nicht (dort steht i. d. R. nichts an derselben Stelle)
  assert.ok(w && inn.blockiert(w.cx, w.cz, 0.1, 1), 'OG-Wand blockiert im OG');
  // Geländer: seitlich aus der Treppe heraus im OG nicht möglich
  const ax = Math.cos(T.w), az = -Math.sin(T.w), mx = T.x + T.ux * (T.L * 0.35), mz = T.z + T.uz * (T.L * 0.35);
  assert.ok(inn.blockiert(mx + ax * (T.B / 2 + 0.05), mz + az * (T.B / 2 + 0.05), 0.1, 1), 'Geländer im OG');
  assert.ok(og.eingang && !inn.blockiert(og.eingang[0], og.eingang[1], 0.4, 1), 'OG-Eingang (Treppenabsatz) frei');
});

test('Zombie folgt dem Spieler über die Treppe nach oben (Treppe als Wegpunkt) und beißt im OG; ohne Weg bleibt er im EG', () => {
  let geschafft = 0, versuche = 0, runter = 0;
  for (const h of mitOg.slice(0, 6)) {
    const og = h.plan.og; if (og.raeume.length < 2) continue; versuche++;
    const T = h.treppe, ziel = freierPunkt(og.raeume[og.raeume.length - 1], 1), s = new ZombieSystem({ welt, einst: ausOptionen({}), rnd: mulberry(5) }); s.nachschubAn = false;
    s.tueren = new TuerSystem({ welt, lauf: new Map(), zombies: s, clients: [], clientSenden() {} });
    const z = s.spawn(T.unten[0], T.unten[1], 0, 0); z.ziel = 's0'; z.reakT = 0;
    const sp = new Map([['s0', { anim: 'stehen', x: ziel.x, z: ziel.z, ebene: 1 }]]); let treffer = 0, oben = false;
    for (let t = 0; t < 60 / 0.05 && !treffer; t++) { s.schritt(0.05, sp, () => { treffer++; }); if (z.ebene === 1) oben = true; assert.ok(!k.blockiert(z.x, z.z, 0.3, z.ebene), 'nie in einer Wand/Möbel'); }
    if (oben && treffer) geschafft++;
    // gegenprobe: Spieler im EG, Zombie im OG kommt hinunter
    const z2 = s.spawn(ziel.x, ziel.z, 0, 1); z2.ziel = 's1'; z2.reakT = 0; const unt = { x: T.unten[0], z: T.unten[1] };
    const sp2 = new Map([['s1', { anim: 'stehen', x: unt.x, z: unt.z, ebene: 0 }]]); let unten = false;
    for (let t = 0; t < 60 / 0.05 && !unten; t++) { s.schritt(0.05, sp2, () => {}); if (z2.ebene === 0) unten = true; }
    if (unten) runter++;   // (1,5-km-Karte: nicht jedes verwinkelte Haus ist für Zombies im OG lösbar)
  }
  assert.ok(runter >= Math.ceil(versuche * 0.6), `Zombie kommt vom OG herunter (${runter} von ${versuche})`);
  assert.ok(geschafft >= Math.ceil(versuche * 0.6), `Zombie erreicht den Spieler im OG (${geschafft} von ${versuche})`);
});

test('Sicht und Lärm enden an der Decke: andere Ebene = keine Sicht, Lärm nur halbe Reichweite', () => {
  const h = mitOg[0], a = freierPunkt(h.plan.raeume[0], 0);
  assert.equal(k.sichtfrei(a.x, a.z, a.x + 0.5, a.z, 0, 1), false, 'verschiedene Ebenen: keine Sicht');
  assert.equal(k.sichtfrei(a.x, a.z, a.x + 0.3, a.z, 0, 0), true, 'gleiche Ebene: Sicht');
  const s = new ZombieSystem({ welt, einst: ausOptionen({}), rnd: mulberry(3) });
  const oben = s.spawn(a.x + 10, a.z, 0, 1), gleich = s.spawn(a.x + 10, a.z + 0.5, 0, 0);
  laermHoeren([...s.liste.values()], a.x, a.z, 14, mulberry(1), null, false, 0);
  assert.ok(gleich.punkt, 'Zombie auf derselben Ebene hört den Lärm (10 m < 14 m)'); assert.ok(!oben.punkt, 'Zombie im OG hört ihn nicht (halbe Reichweite 7 m)');
});

test('Die Decke zwischen EG und OG stoppt Kugeln (von unten und von oben), durch die Treppenöffnung fliegt die Kugel', () => {
  let n = 0; const falsch = [];
  for (const h of mitOg.slice(0, 20)) {
    const p = h.plan, r = p.raeume.find(q => q.flaeche > 8), pt = freierPunkt(r, 0), yf = p.yf;
    if (inn.fortschritt(h.treppe, pt.x, pt.z) !== null) continue;
    // schräg nach oben im EG
    const o = [pt.x, yf + 1.5, pt.z], d = [0, 0.8, 0.6], L = Math.hypot(...d), dn = d.map(v => v / L);
    const hoch = schiesse({ o, d: dn, auge: o, reichweite: 12, kollision: k, gelaende: g, ebene: 0 });
    if (hoch.art !== 'wand' || Math.abs(hoch.punkt[1] - (yf + 2.7)) >= 0.2) { falsch.push(p.id + ' ' + (hoch.punkt?.[1] - yf)); continue; }   // (schräger Schuss trifft zuerst eine Seitenwand: bei engen Räumen)
    // im OG schräg nach unten: der Boden stoppt
    const pt1 = freierPunkt(p.og.raeume.find(q => q.flaeche > 8), 1), o1 = [pt1.x, yf + GESCHOSS_H + 1.5, pt1.z];
    if (inn.fortschritt(h.treppe, pt1.x, pt1.z) !== null) continue;
    const runter = schiesse({ o: o1, d: [0, -0.8 / 1, 0.6].map(v => v / 1), auge: o1, reichweite: 12, kollision: k, gelaende: g, ebene: 1 });
    assert.equal(runter.art, 'wand', p.id + ': Boden stoppt von oben'); n++;
  }
  assert.ok(n >= 5 && falsch.length <= 20 * 0.3, `${n} Häuser geprüft, Deckenhöhe falsch: ${falsch.join('; ')}`);
  // Treppenöffnung: Strahl von unten durch die Treppe nach oben (Treppe unten → hoch) erreicht die Deckenebene innerhalb der Öffnung ohne Stopp
  const h = mitOg[0], T = h.treppe, yf = h.plan.yf, o = [T.x - T.ux * 1.2, yf + 0.5, T.z - T.uz * 1.2], d = [T.ux * 0.7, 0.7, T.uz * 0.7], L = Math.hypot(...d);
  assert.equal(inn.deckeTreffer(o, [o[0] + d[0] / L * 3, o[1] + d[1] / L * 3, o[2] + d[2] / L * 3]), null, 'durch die Öffnung kein Deckentreffer');
});

test('Hohe Schüsse von außen fliegen über das Haus, niedrige stoppt die Wand (Haus-Oberkante statt 12 m)', () => {
  const h = mitOg.find(q => (q.plan.etagen ?? 1) === 2) ?? mitOg[0], p = h.plan, T = h.haustuer, yf = p.yf;
  const w = h.wand.find(s => s.hl > 1.5), nx = w.uz, nz = -w.ux, a = [w.cx + nx * 3, yf + 1.5, w.cz + nz * 3];
  const dir = [-nx, 0, -nz];
  assert.equal(schiesse({ o: a, d: dir, auge: a, reichweite: 20, kollision: k, gelaende: g }).art, 'wand', 'niedrig: Wand');
  const top = inn.haushoehe(w.cx, w.cz); assert.ok(top > yf + 5 && top < yf + 14, 'Oberkante ' + (top - yf));
  const hoch = [a[0], top + 3, a[2]];
  assert.notEqual(schiesse({ o: hoch, d: dir, auge: hoch, reichweite: 20, kollision: k, gelaende: g }).art, 'wand', 'über der Oberkante: frei');
  assert.ok(T);
});

test('Im OG sind alle Türen, Treppenabsatz und Möbelbehälter erreichbar (Flutfüllung vom Treppenabsatz); im EG ist die Treppe erreichbar', () => {
  let tueren = 0, beh = 0;
  for (const h of mitOg) {
    const og = h.plan.og, T = h.treppe, fEg = flut(h, h.plan.eingang[0], h.plan.eingang[1], 0);
    assert.ok(fEg(T.unten[0], T.unten[1]), `${h.plan.id}: Treppe unten im EG erreichbar`);
    const f = flut(h, og.eingang[0], og.eingang[1], 1);
    assert.ok(f(og.eingang[0], og.eingang[1]), `${h.plan.id}: Absatz oben frei`);
    for (const t of og.tueren) { tueren++; assert.ok(!inn.blockiert(t.x, t.z, KOERPER, 1), `${h.plan.id}: OG-Tür ${t.id} zugestellt`); for (const s of [1, -1]) { const x = t.x + s * t.nx * 0.75, z = t.z + s * t.nz * 0.75; if (!inn.blockiert(x, z, KOERPER + 0.03, 1)) assert.ok(f(x, z), `${h.plan.id}: Seite ${s} der OG-Tür ${t.id} nicht erreichbar`); } }
    for (const b of og.behaelter) { beh++; const m = MOEBEL[b.mb], x = b.x + Math.sin(b.b) * (m.t / 2 + 0.55), z = b.z + Math.cos(b.b) * (m.t / 2 + 0.55); assert.ok(f(x, z), `${h.plan.id}: OG-Behälter ${b.id} (${b.mb}) nicht erreichbar`); }
  }
  assert.ok(tueren > 100 && beh > 400, `${tueren} OG-Türen, ${beh} OG-Behälter geprüft`);
});

// ---- Netz: Schema-Feld ebene
let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
test('Netz: Spieler auf der Treppe wechselt serverseitig das Geschoss, das Schema-Feld ebene erreicht den Client; Möbel im OG nur dort durchsuchbar', async () => {
  const c = new Client(url), a = await c.create('zombi3d', { name: 'Treppe' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), h = raum.welt.innen.haeuser.find(q => q.treppe && q.plan.og), T = h.treppe;
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.schutzT = 99;
  l.x = T.unten[0]; l.z = T.unten[1]; l.ebene = 0;
  for (let i = 0; i < 40; i++) l.annehmen([i + 1, T.ux, T.uz, 0, 0.1, 0], performance.now());
  for (let i = 0; i < 40; i++) { l.guthaben = 1; l.abarbeiten(0.1, raum.welt.kollision, performance.now()); }
  assert.equal(l.ebene, 1, 'Server: Ebene 1 nach der Treppe');
  assert.ok(await bis(() => a.state.spieler.get(a.sessionId).ebene === 1), 'Client sieht ebene = 1 im Schema');
  // OG-Behälter: im EG (ebene 0) nicht zu öffnen, im OG schon
  const b = raum.behaelter.liste.get(h.plan.og.behaelter[0].id); assert.equal(b.ebene, 1);
  l.x = b.x + Math.sin(b.b) * 0.5; l.z = b.z + Math.cos(b.b) * 0.5; l.ebene = 0;
  assert.equal(raum.behaelter.oeffnen(a.sessionId, b.id), false, 'anderes Geschoss: geht nicht');
  l.ebene = 1; assert.equal(raum.behaelter.oeffnen(a.sessionId, b.id), true, 'im OG geht es');
  await a.leave();
});
