// 0.66.0 Gartenzäune, Hecken, Mauern (gemeinsam/zaeune.mjs): Klettern, Sperren, Umfahren, Blick und Weltdaten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Zaeune, KLETTER_TEMPO, KLETTER_TEMPO_ZOMBIE } from '../gemeinsam/zaeune.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { fahrSchritt } from '../gemeinsam/fahren.mjs';
import { zombieGehen } from '../server/zombie_ki.mjs';

// je ein Stück quer bei z = 0: Zaun (x 0), niedrige Hecke (x 20), hohe Hecke (x 40)
const welt = () => {
  const k = new Kollision([], 200), l = [[0, 1.1, -6, 0, 6, 0], [1, 0.8, 14, 0, 26, 0], [1, 2.0, 34, 0, 46, 0]];
  k.setzeZaeune(new Zaeune({ l })); return k;
};
const laufen = (k, x, s = 40) => { const f = { x, z: -3, blick: 0, ebene: 0 }; for (let i = 0; i < s; i++) bewegeSpieler(f, { dx: 0, dz: 1, s: 1, b: 0, d: 0.05 }, k); return f; };

test('Zaun und niedrige Hecke: langsam darüber; hohe Hecke sperrt Körper und Blick', () => {
  const k = welt(), frei = laufen(k, 60), zaun = laufen(k, 0), niedrig = laufen(k, 20), hoch = laufen(k, 40);
  assert.ok(zaun.z > 0.5 && zaun.z < frei.z - 0.1, 'über den Zaun, aber langsamer: ' + zaun.z + ' / ' + frei.z);
  assert.ok(niedrig.z > 0.5, 'über die niedrige Hecke'); assert.ok(hoch.z < 0, 'hohe Hecke sperrt: ' + hoch.z);
  assert.ok(k.zaunKlettern(0, 0.1) && k.stammHub(0, 0) > 0.4 && !k.zaunKlettern(0, 2) && KLETTER_TEMPO < 1 && KLETTER_TEMPO_ZOMBIE < 0.5);
  assert.ok(k.sichtfrei(0, -3, 0, 3) && k.sichtfrei(20, -3, 20, 3) && !k.sichtfrei(40, -3, 40, 3));
});

test('Kriecher kommen über keinen Zaun, andere Zombies schon', () => {
  for (const kriecht of [false, true]) {
    const k = welt(), z = { x: 0, z: -2, ebene: 0, kriecht, umgehT: 0, umgehW: 0 };
    for (let i = 0; i < 120; i++) zombieGehen(z, 0, 0.08, { kollision: k });
    if (kriecht) assert.ok(z.z < 0 || Math.abs(z.x) > 6, `Kriecher bleibt davor oder geht außen herum: ${z.x} ${z.z}`);
    else assert.ok(z.z > 1 && Math.abs(z.x) < 0.5, 'steigt hinüber: ' + z.z);
  }
});

test('Fahrzeuge: schnell fällt der Zaun, langsam hält er; die Hecke hält immer', () => {
  const fahren = (x, v, s = 25) => {
    const k = welt(), f = { art: 'golf', k: 0, x, z: -7, w: 0, v, lenk: 0 };
    for (let i = 0; i < s; i++) fahrSchritt(f, { g: 1, l: 0, b: 0, d: 0.05 }, k, null);
    return { f, k };
  };
  const schnell = fahren(0, 12); assert.ok(schnell.f.z > 1 && schnell.k.zaeune.weg[0] === 1 && schnell.k.zaeune.neu.includes(0), 'durch: ' + schnell.f.z);
  const k = welt(), f = { art: 'golf', k: 0, x: 0, z: -2.6, w: 0, v: 0, lenk: 0 }; for (let i = 0; i < 6; i++) fahrSchritt(f, { g: 1, l: 0, b: 0, d: 0.05 }, k, null);
  assert.ok(f.z < -1.5 && !k.zaeune.weg[0], 'langsam: der Zaun hält ' + f.z);
  const hecke = fahren(40, 12); assert.ok(hecke.f.z < 0 && !hecke.k.zaeune.weg.some(v => v), 'Hecke hält');
  schnell.k.zaeune.stellen(); assert.equal(schnell.k.zaeune.weg[0], 0);
});

test('Weltdaten: Zäune und Hecken liegen vor, Straßen und Haustüren bleiben frei', () => {
  const json = n => JSON.parse(fs.readFileSync(new URL('../client/welt/' + n, import.meta.url), 'utf8'));
  const zn = new Zaeune(json('zaeune.json')); assert.ok(zn.seg.length > 5000);
  assert.ok(zn.seg.every(s => Math.hypot(s.dx, s.dz) < 3.2 && s.h >= 0.8 && s.h <= 2.4));
  let aufStrasse = 0, n = 0;
  for (const s of json('strassen.json').strassen.filter(s => s.t === 'residential')) for (let i = 0; i + 3 < s.p.length; i += 2) { n++; if (zn.blockiert((s.p[i] + s.p[i + 2]) / 2, (s.p[i + 1] + s.p[i + 3]) / 2, 0.4) || zn.kletternAn((s.p[i] + s.p[i + 2]) / 2, (s.p[i + 1] + s.p[i + 3]) / 2)) aufStrasse++; }
  assert.equal(aufStrasse, 0, `Zäune auf der Fahrbahn: ${aufStrasse} von ${n}`);
});
