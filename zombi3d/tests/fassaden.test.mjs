import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { imRing } from '../gemeinsam/orte.mjs';
import { fassadenZiele, waendeLesen, oeffnungenZuordnen, blockPlan, hallenPlan, hausPlan, laedenAnsetzen, BALKON, SOCKEL, HALLENART } from '../gemeinsam/fassaden.mjs';

const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const W = new URL('../client/welt/', import.meta.url), bin = n => binLesen(new Uint8Array(readFileSync(new URL(n, W))).buffer), json = n => JSON.parse(readFileSync(new URL(n, W)));
const info = json('haeuser_info.json').haeuser, grund = json('haeuser_grund.json'), inst = bin('haeuser_inst.bin');
const liste = k => { const l = instanzenVon(inst, k), aus = []; for (let i = 0; i < l.n; i++) { const o = i * l.st, a = l.a; aus.push({ x: a[o], y: a[o + 1], z: a[o + 2], yaw: a[o + 3], b: a[o + 4], h: a[o + 5], klein: k === 'fenster' && !!a[o + 9] }); } return aus; };
const vorher = Float32Array.from(instanzenVon(inst, 'laden').a), angesetzt = laedenAnsetzen(instanzenVon(inst, 'laden'), instanzenVon(inst, 'fenster'));
const F = liste('fenster'), L = liste('laden'), T = liste('tor'), H = liste('tuer'), ziele = fassadenZiele(grund, info), plaene = new Map(), fa = new Map();
const imHaus = (z, o) => { const x = o.x - Math.sin(o.yaw) * 0.4, q = o.z - Math.cos(o.yaw) * 0.4; return x > z.box[0] && x < z.box[1] && q > z.box[2] && q < z.box[3] && imRing(z.ring, x, q); };
const bebaut = nr => (x, y) => grund.some((r, i) => i !== nr && r?.length && imRing(r, x, y));
for (const d of readdirSync(new URL('kacheln/', W)).filter(f => /^h_\d+_\d+\.bin$/.test(f))) {
  const b = bin('kacheln/' + d); if (!b.kopf.wand_pos?.[2]) continue; const idx = b.feld('wand_idx'), r = waendeLesen(ziele, b.feld('wand_pos'), b.feld('wand_nrm'), b.feld('wand_ex'), idx);
  for (let t = 0; t < idx.length; t += 3) assert.ok(r.fa[idx[t]] === r.fa[idx[t + 1]] && r.fa[idx[t]] === r.fa[idx[t + 2]], 'Wandart springt im Dreieck');
  for (const [nr, w] of r.waende) { const z = ziele.find(z => z.nr === nr); oeffnungenZuordnen(w, F.filter(o => imHaus(z, o)), T.filter(o => imHaus(z, o)), z.art === 'block' ? z.h.tuer : H.filter(o => imHaus(z, o))); fa.set(nr, z.wert); plaene.set(nr, { z, w, p: z.art === 'block' ? blockPlan(z, w, { bebaut: bebaut(nr) }) : z.art === 'halle' ? hallenPlan(z, w) : hausPlan(z, w, { klappen: L.some(o => imHaus(z, o)), bebaut: bebaut(nr) }) }); }
}
const alle = [...plaene.values()].flatMap(e => e.p.map(t => ({ ...t, e }))), art = a => alle.filter(t => t.art === a);

test('16.12. Fassaden: Wohnblocks und Hallen werden gefunden, jede Halle hat eine Wandart', () => {
  assert.ok(ziele.filter(z => z.art === 'block').length > 150 && ziele.filter(z => z.art === 'halle').length > 40); assert.ok(plaene.size > ziele.length * 0.95, `${plaene.size} von ${ziele.length}`);
  for (const { z } of plaene.values()) if (z.art === 'halle') assert.ok(Object.values(HALLENART).includes(z.wert % 10));
  if (process.env.ZAHL) { const n = {}; for (const t of alle) n[t.art] = (n[t.art] ?? 0) + 1; console.log(n, 'Blocks mit Balkon', new Set(art('balkon').map(t => t.e.z.nr)).size, 'Hallen mit Schild', art('schild').length); }
});
test('16.12. Fassaden: Teile bleiben auf ihrer Wand, Balkone hängen hoch genug und nicht in Nachbarhäusern', () => {
  for (const t of alle) { assert.ok(t.u1 > t.u0 && t.y1 > t.y0 && [t.u0, t.u1, t.y0, t.y1].every(Number.isFinite), t.art); assert.ok(t.u0 > t.w.u0 - 0.6 && t.u1 < t.w.u1 + 0.6, `${t.art} ragt über die Wand (Haus ${t.e.z.nr})`); }
  for (const b of art('balkon')) { assert.ok(b.y0 - b.w.y0 > 2, `Balkon zu tief (Haus ${b.e.z.nr})`); assert.ok(b.u1 - b.u0 <= BALKON.breitMax + 0.01); const u = (b.u0 + b.u1) / 2, d = b.w.d + BALKON.tief; assert.ok(!bebaut(b.e.z.nr)(b.w.tx * u + b.w.nx * d, b.w.tz * u + b.w.nz * d)); }
});
test('16.12. Fassaden: Rollläden höchstens knapp halb zu, Schilder und Gitter nicht über Öffnungen', () => {
  for (const r of art('rollladen')) { const f = r.w.f.find(f => Math.abs(f.u - f.b / 2 - r.u0) < 1e-6 && Math.abs(f.y + f.h - r.y1) < 1e-6); assert.ok(f && r.y0 > f.y + f.h * 0.5); }
  for (const s of [...art('schild'), ...art('gitter'), ...art('kasten')]) for (const o of [...s.w.f, ...s.w.t]) assert.ok(o.u + o.b / 2 <= s.u0 || o.u - o.b / 2 >= s.u1 || o.y + o.h <= s.y0 || o.y >= s.y1, `${s.art} über Öffnung (Haus ${s.e.z.nr})`);
});
test('16.12. Fassaden: an Hallen steht kein Rammschutz vor der Tür und kein Vordach vor dem Tor', () => {
  for (const t of art('tor')) if (t.w.tuer) for (const u of t.schutz) assert.ok(Math.abs(u - t.w.tuer.u) > 0.9);
  for (const t of art('htuer')) if (t.dach) for (const o of t.w.t) assert.ok(o.u + o.b / 2 < t.u0 || o.u - o.b / 2 > t.u1);
});
test('16.12. Fassaden: an begehbaren Häusern ist im Erdgeschoss und 1. Stock kein Fenster verdeckt, darüber gibt es Balkone', () => {
  let tief = 0;
  for (const { z, w } of plaene.values()) if (z.art === 'block') {
    const g = z.h.tuer[1] + BALKON.betretbar, p = blockPlan(z, w, { begehbar: true, bebaut: bebaut(z.nr) });
    for (const t of p) {
      if (t.art === 'rollladen') assert.ok(t.y1 - 1.35 > g - 0.5, `Rollladen im 1. Stock (Haus ${z.nr})`);
      if (t.art !== 'balkon') continue; if (t.tief > 0.5) { tief++; assert.ok(t.tuer.y1 >= g); } else for (const f of t.w.f) assert.ok(f.u < t.u0 || f.u > t.u1 || f.y > t.y1 - 0.05 || f.y + f.h < t.y0 - BALKON.platte + 0.01, `Geländer vor der Scheibe (Haus ${z.nr})`);
    }
  }
  assert.ok(tief > 100, String(tief));
});
test('16.12. Fassaden: Netze aller Kacheln lassen sich bauen (client/fassaden.mjs), Maße endlich, Umfang vertretbar', async () => {
  const bild = () => new Proxy({}, { get: (_, k) => k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: bild }) };
  const THREE = await import('three'), { baueFassaden } = await import('../client/fassaden.mjs'), f = baueFassaden({ grund, info, weg: [], innenAn: () => true, laeden: [], material: () => new THREE.MeshBasicMaterial() });
  let summe = 0, groesste = 0, netze = 0;
  for (const d of readdirSync(new URL('kacheln/', W)).filter(f => /^h_\d+_\d+\.bin$/.test(f))) {
    const b = bin('kacheln/' + d); if (!b.kopf.wand_pos?.[2]) continue; const r = waendeLesen(f.ziele, b.feld('wand_pos'), b.feld('wand_nrm'), b.feld('wand_ex'), b.feld('wand_idx')); if (!r.waende.size) continue;
    r.rinnen = f.lesen(null, b).rinnen; const g = f.netze(r, F, T, H, L); let s; do s = g.next(); while (!s.done); let n = 0;
    for (const m of [s.value.fern, s.value.nah]) if (m) { netze++; n += m.geometry.index.count / 3; assert.ok(m.geometry.attributes.position.array.every(Number.isFinite) && m.geometry.attributes.uv.array.every(v => v >= 0 && v <= 1)); }
    summe += n; groesste = Math.max(groesste, n);
  }
  if (process.env.ZAHL) console.log('Netze', netze, 'Dreiecke', summe, 'größte Kachel', groesste);
  assert.ok(netze > 20 && groesste < 40000, `${netze} Netze, größte Kachel ${groesste}`);
});

test('17.12. Wohnhäuser: Läden liegen am Fensterrahmen an, so hoch wie das Fenster, keiner vor einem Fenster', () => {
  const l = instanzenVon(inst, 'laden'); assert.ok(angesetzt > l.n * 0.99, `${angesetzt} von ${l.n}`); let weit = 0; const raster = new Map(), k = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4);
  for (const f of F) (raster.get(k(f.x, f.z)) ?? raster.set(k(f.x, f.z), []).get(k(f.x, f.z))).push(f);
  for (let i = 0; i < l.n; i++) {
    const a = l.a.subarray(i * l.st, i * l.st + 6), v = vorher.subarray(i * l.st, i * l.st + 6); if (Math.hypot(a[0] - v[0], a[2] - v[2]) > 0.4) weit++; let rand = 9;
    for (let x = -4; x <= 4; x += 4) for (let z = -4; z <= 4; z += 4) for (const f of raster.get(k(a[0] + x, a[2] + z)) ?? []) { if (Math.cos(f.yaw - a[3]) < 0.99 || Math.abs(f.y - a[1]) > 0.5) continue; const u = Math.abs((a[0] - f.x) * Math.cos(a[3]) - (a[2] - f.z) * Math.sin(a[3])), q = Math.abs((a[0] - f.x) * Math.sin(a[3]) + (a[2] - f.z) * Math.cos(a[3])); if (q > 0.2 || f.klein) continue; rand = Math.min(rand, u - f.b / 2 - a[4] / 2); }
    assert.ok(rand > -0.02 && rand < 0.05 || Math.abs(a[0] - v[0]) < 1e-6, `Laden ${i}: Abstand ${rand}`);
  }
  assert.equal(weit, 0);
});
test('17.12. Wohnhäuser: Sockel lässt Türen frei, Briefkasten und Hausnummer verdecken nichts', () => {
  const haeuser = [...plaene.values()].filter(e => e.z.art === 'haus'); assert.ok(haeuser.length > 1100, String(haeuser.length));
  for (const t of art('sockel')) { assert.ok(t.y1 - t.w.y0 < 4); if (t.w.tuer && t.w.tuer.y < t.y1) assert.ok(t.u1 < t.w.tuer.u - 0.5 || t.u0 > t.w.tuer.u + 0.5, `Sockel vor der Tür (Haus ${t.e.z.nr})`); for (const o of t.w.t) assert.ok(o.u + o.b / 2 <= t.u0 + 0.05 || o.u - o.b / 2 >= t.u1 - 0.05 || o.y >= t.y1); }
  for (const t of [...art('brief'), ...art('nummer')]) for (const o of [...t.w.f, ...t.w.t]) assert.ok(o.u + o.b / 2 <= t.u0 || o.u - o.b / 2 >= t.u1 || o.y + o.h <= t.y0 || o.y >= t.y1, `${t.art} über Öffnung (Haus ${t.e.z.nr})`);
  assert.ok(haeuser.filter(e => e.p.some(t => t.art === 'sockel')).length > haeuser.length * 0.6); assert.ok(art('brief').length > 500 && art('nummer').length > 500, `${art('brief').length} ${art('nummer').length}`);
});
test('17.12. Wohnhäuser: Regenrohre hängen unter einer Rinne und nicht vor Fenstern', async () => {
  const { baueFassaden } = await import('../client/fassaden.mjs'), { rohre } = await rohreZaehlen(baueFassaden); assert.ok(rohre.length > 600, String(rohre.length));
  for (const t of rohre) { assert.ok(t.yr > t.y0 + 2 && t.dr > 0.1 && t.dr < 1.3); for (const f of t.w.f) assert.ok(f.u + f.b / 2 < t.u || f.u - f.b / 2 > t.u); }
});
async function rohreZaehlen(baueFassaden) {
  const { rinneAn } = await import('../client/fassaden.mjs'), f = baueFassaden({ grund, info, weg: [], innenAn: () => true, laeden: [], material: () => null }), rohre = [];
  for (const d of readdirSync(new URL('kacheln/', W)).filter(f => /^h_\d+_\d+\.bin$/.test(f))) { const b = bin('kacheln/' + d); if (!b.kopf.wand_pos?.[2]) continue; const r = f.lesen(null, b); for (const [nr, w] of r.waende) { const e = plaene.get(nr); if (e?.z.art !== 'haus') continue; oeffnungenZuordnen(w, F.filter(o => imHaus(e.z, o)), T.filter(o => imHaus(e.z, o)), H.filter(o => imHaus(e.z, o))); rohre.push(...hausPlan(e.z, w, { bebaut: bebaut(nr), klappen: L.some(o => imHaus(e.z, o)), rinne: (q, u) => rinneAn(r.rinnen, q, u) }).filter(t => t.art === 'fallrohr')); } }
  if (process.env.ZAHL) console.log('Regenrohre', rohre.length); return { rohre };
}
