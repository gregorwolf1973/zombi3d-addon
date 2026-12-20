// 20.12. Gregor: „Die N-Soldaten hinter dem Wall und den Drachenzähnen scheinen da durchzuschießen und nicht getroffen werden zu können.“
// Feind und Spieler müssen denselben Strahl sehen: schießt ein Feind (feuern in server/gegner_ki.mjs) auf den Spieler, muss der Spielerschuss (schiesse) umgekehrt
// den Feind treffen können – hinter Erdwall und Drachenzahn nicht mehr durch die Deckung hindurch.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { feuern } from '../server/gegner_ki.mjs';
import { GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { ZA, zombieMerkmal } from '../gemeinsam/regeln.mjs';
import { mulberry } from './ki_hilfe.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), g = w.gelaende, k = w.kollision, ew = g.erdwerke;
const einst = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 });

// Feind (fx,fz) schießt 30 Salven auf den Spieler (px,pz); Rückgabe: wie oft ein Schuss fiel
function feindSchiesst(fx, fz, px, pz, haltung) {
  const schuesse = [], rnd = mulberry(7);
  const ctx = { einst, kollision: k, gelaende: g, rnd, schuesse, schaden: () => {}, zeit: 100, spieler: new Map(), alle: () => [] };
  const z = { id: '9', x: fx, z: fz, ebene: 0, soldat: 'ak', ziel: 's0', ...haltung.z, s: { reak: 0, pause: 0, rest: 0, schussT: 0, druck: 0 } };
  const ziel = { x: px, z: pz, ebene: 0, anim: 'stehen', soldat: false };
  const W = { ...GEGNER_WAFFEN.ak, takt: 0.01, salve: [200, 200], pause: [0, 0] };
  for (let i = 0; i < 30; i++) feuern(z, ziel, Math.hypot(px - fx, pz - fz), W, ctx, 0.05);
  return schuesse.length;
}
// Spieler (px,pz, Auge 1,55 m) schießt auf Brust und Kopf des Feindes: trifft einer der Strahlen?
function spielerTrifft(px, pz, fx, fz, haltung) {
  const ey = g.hoeheAn(px, pz) + 1.55, o = [px, ey, pz], fy = g.hoeheAn(fx, fz);
  for (const hoch of haltung.treff) {
    const v = [fx - px, fy + hoch - ey, fz - pz], l = Math.hypot(...v), d = v.map(c => c / l);
    const r = schiesse({ o, d, auge: o, reichweite: l + 5, ziele: [{ id: 9, x: fx, z: fz, e: 0, typ: 0, anim: haltung.anim, merkmal: zombieMerkmal(haltung.z), hoch: 0 }], kollision: k, gelaende: g });
    if (r.art === 'zombie') return true;
  }
  return false;
}
// Haltungen: Feind steht, hockt oder liegt; treff = Höhen über dem Boden, auf die der Spieler zielt (Brust, Kopf)
const HALTUNGEN = { stehend: { z: {}, anim: ZA.stehen, treff: [1.2, 1.55] }, geduckt: { z: { geduckt: true }, anim: ZA.stehen, treff: [0.7, 1.0, 1.2] }, liegend: { z: { hingelegt: true }, anim: ZA.stehen, treff: [0.2, 0.35, 0.5] } };
// Fälle: Feind in 0,3–1 m Abstand hinter einer Kante, Spieler 20–60 m davor (Richtung = Wegrichtung vom Hindernis)
function pruefe(name, faelle) {
  const asym = []; let sch = 0, tr = 0;
  for (const [hn, h] of Object.entries(HALTUNGEN)) for (const [fx, fz, px, pz] of faelle) { const s = feindSchiesst(fx, fz, px, pz, h) > 0, t = spielerTrifft(px, pz, fx, fz, h); sch += s; tr += t; if (s && !t) asym.push(`${name} ${hn} Feind ${fx.toFixed(1)}/${fz.toFixed(1)} Spieler ${px.toFixed(1)}/${pz.toFixed(1)}`); }
  if (process.env.STAT) console.log(name, 'Feind schießt', sch, 'Spieler trifft', tr, 'von', faelle.length);
  return asym;
}

test('Feind hinter dem Erdwall: schießt nur, wenn der Spieler ihn auch treffen kann', () => {
  const faelle = [];
  for (const L of ew.T.linien.filter(l => l.art === 'graben').slice(0, 25)) {
    const s = L.abschnitte[Math.floor(L.abschnitte.length / 2)], m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
    for (const sg of [1, -1]) for (const ab of [1.0, 1.5, 2.2, 3, 4]) for (const dist of [25, 45]) {   // Feind ab m neben der Grabenmitte, Spieler dist m dahinter auf derselben Linie
      faelle.push([m[0] + s.n[0] * sg * ab, m[1] + s.n[1] * sg * ab, m[0] - s.n[0] * sg * dist, m[1] - s.n[1] * sg * dist]);
    }
  }
  const asym = pruefe('Wall', faelle);
  assert.ok(faelle.length > 100); assert.equal(asym.length, 0, `${asym.length} von ${faelle.length}: ` + asym.slice(0, 5).join('; '));
});

test('Feind hinter dem Drachenzahn: schießt nur, wenn der Spieler ihn auch treffen kann', () => {
  const zaehne = (k.fest ?? []).filter(h => h.sperre === 'zahn').slice(0, 40), faelle = [];
  assert.ok(zaehne.length >= 10, 'Zähne ' + zaehne.length);
  for (const h of zaehne) for (const w2 of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) for (const ab of [0.7, 1.0, 1.5]) for (const dist of [20, 40]) {
    const ux = Math.sin(w2), uz = Math.cos(w2);
    faelle.push([h.x + ux * ab, h.z + uz * ab, h.x - ux * dist, h.z - uz * dist]);
  }
  const asym = pruefe('Zahn', faelle);
  assert.equal(asym.length, 0, `${asym.length} von ${faelle.length}: ` + asym.slice(0, 5).join('; '));
});
