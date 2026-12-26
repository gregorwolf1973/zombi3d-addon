// 19.12. Paket A+B nach Vorlagen: Beschuss-Druck, Kamera-Ruck, Rückstoßmuster, Dauerfeuer-Streuung, Farbstimmung und Schlussshader.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Beschuss, DRUCK } from '../client/beschuss.mjs';
import { rueckstossMuster, MUSTER } from '../client/rueckstoss.mjs';
import { streuungSpieler, serieFaktor, serieLuecke, SERIE, WAFFEN } from '../gemeinsam/waffen.mjs';
import { Schwanken } from '../client/schwanken.mjs';

test('Druck: Vorbeiflug, Einschlag, Detonation; hält und klingt in 2–4 s ab', () => {
  const b = new Beschuss();
  b.zack(20); assert.equal(b.wert, 0, 'zu weit seitlich');
  b.zack(1); assert.ok(b.wert > 0.4, 'knapp vorbei: deutlich');
  const w = b.wert; b.schritt(0.05); assert.equal(b.wert, w, 'hält erst');
  for (let i = 0; i < 100; i++) b.schritt(0.05);
  assert.equal(b.wert, 0, 'nach 5 s weg');
  b.einschlag(10); assert.equal(b.wert, 0); b.einschlag(1); assert.ok(b.wert > 0.1);
  const c = new Beschuss(); c.detonation(DRUCK.detonationR + 1); assert.equal(c.wert, 0); c.detonation(5); assert.ok(c.wert > 0.5);
  const v = c.wert; c.detonation(5); assert.equal(c.wert, v, 'zweiter Ton desselben Einschlags zählt nicht');
  for (let i = 0; i < 60; i++) { b.zack(0.5); b.schritt(0.05); } assert.ok(b.wert <= 1);
  assert.ok(b.gefecht > 0.5, 'Dauerbeschuss hebt die Gefechtslage');
});

test('Kamera-Ruck: Treffer von rechts dreht nach links, klingt ab; Druckwelle nur in der Nähe', () => {
  const b = new Beschuss(); b.treffer(30, 90);
  for (let i = 0; i < 2; i++) b.schritt(0.025);
  const r = b.ruck(); assert.ok(r.gier < 0, 'weg von der Trefferseite'); assert.ok(Math.abs(r.gier) < 0.06, 'dezent');
  for (let i = 0; i < 40; i++) b.schritt(0.05);
  const s = b.ruck(); assert.equal(s.gier + s.nick + s.roll, 0, 'nach 2 s ruhig');
  const c = new Beschuss(); c.detonation(31); c.schritt(0.02); assert.deepEqual(c.ruck(), { nick: 0, gier: 0, roll: 0 });
  c.detonation(3); c.schritt(0.02); const q = c.ruck(); assert.ok(Math.abs(q.nick) + Math.abs(q.gier) + Math.abs(q.roll) > 0);
});

test('Rückstoß: festes Muster je Waffe, erste Schüsse gerade, dann Welle in Waffenrichtung', () => {
  const ohne = () => 0.5;   // ohne Zufall
  for (const art of Object.keys(MUSTER)) {
    const a = rueckstossMuster(art, 0, ohne), b = rueckstossMuster(art, 0, ohne); assert.deepEqual(a, b, art + ' wiederholbar');
    assert.ok(Math.abs(a.seit) < 0.2, art + ' erster Schuss fast gerade');
    assert.ok(rueckstossMuster(art, 15, ohne).hoch < a.hoch, art + ' Anstieg flacht ab');
  }
  assert.ok(rueckstossMuster('ak', 4, ohne).seit > 0, 'AK zieht nach rechts'); assert.ok(rueckstossMuster('mg3', 4, ohne).seit < 0, 'MG3 nach links');
  const r = rueckstossMuster('ak', 5, () => 0), s = rueckstossMuster('ak', 5, () => 1); assert.ok(Math.abs(r.seit - s.seit) <= 0.41, 'Zufall nur klein');
});

test('Dauerfeuer streut mehr, Einzelschuss wie bisher, Zweibein kaum', () => {
  assert.equal(streuungSpieler('ak', 'stehen', true, 0), streuungSpieler('ak', 'stehen', true));
  assert.ok(streuungSpieler('ak', 'stehen', false, 8) > 1.9 * streuungSpieler('ak', 'stehen', false, 0));
  assert.equal(serieFaktor('ak', 'stehen', 100), 1 + SERIE.max, 'gedeckelt');
  assert.ok(serieFaktor('mg3', 'liegen', 20) < 1.8, 'MG auf dem Zweibein liegt fest');
  assert.ok(serieLuecke('ak') >= SERIE.luecke); assert.ok(serieLuecke('scharf') >= WAFFEN.scharf.pause * SERIE.pauseMal - 1e-9);
});

test('Schwanken: unter Druck zittert das Zielen stärker', () => {
  const lauf = druck => { const s = new Schwanken(); let m = 0; for (let i = 0; i < 200; i++) { const r = s.schritt(0.02, { zielt: true, anim: 'stehen', art: 'ak', druck }); m += Math.abs(r.dy) + Math.abs(r.dp); } return m; };
  assert.ok(lauf(1) > 1.5 * lauf(0));
});

test('Farbstimmung und Schlussshader', async () => {
  globalThis.location ??= { search: '' };
  const { stimmungFuer, kornFuer, schlussShader, SCHLUSS } = await import('../client/nachbild.mjs');
  const tag = stimmungFuer(1, 0, 0), nacht = stimmungFuer(0, 0, 0), regen = stimmungFuer(1, 1, 0), gefecht = stimmungFuer(1, 0, 1);
  assert.ok(tag[0] > 0 && nacht[0] < 0, 'Tag warm, Nacht kühl'); assert.ok(regen[1] < 0, 'Regen entsättigt'); assert.ok(gefecht[2] > tag[2], 'Gefecht mehr Kontrast');
  for (const w of [...tag, ...nacht, ...regen, ...gefecht]) assert.ok(Math.abs(w) <= 0.9);
  assert.ok(kornFuer(1) > 0 && kornFuer(1) < 0.05);
  const { OutputShader } = await import('../client/lib/jsm/shaders/OutputShader.js');
  const fs = schlussShader(OutputShader.fragmentShader);
  assert.ok(fs.includes(SCHLUSS.kopf) && fs.includes('aoStaerke > 0.0') && fs.includes('kornZeit'));
  assert.ok(fs.includes('uniform vec4 aoNebel') && fs.includes('smoothstep( aoNebel.x, aoNebel.y, tiefe )') && SCHLUSS.uniforms.aoNebel, 'Eckenschatten enden im Nebel');
  assert.ok(fs.indexOf('sRGBTransferOETF') < fs.indexOf('sonne.z > 0.0'), 'Reflex, Stimmung und Korn nach sRGB');
  assert.equal(fs.trim().slice(-1), '}');
  assert.throws(() => schlussShader('void main() {}'));
});
