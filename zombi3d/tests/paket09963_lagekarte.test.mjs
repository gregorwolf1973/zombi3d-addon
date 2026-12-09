// 0.99.63 Gregor: Lagekarte – Feindfahrzeuge und Sichtungen, bis es sie nicht mehr gibt oder die Gegend geräumt ist (nur nach Sichtung)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lagebild, LAGE } from '../server/lagebild.mjs';

const welt = (wand = null) => ({ kollision: { sichtfrei: (x0, z0, x1, z1) => !wand || !((x0 - wand) * (x1 - wand) < 0) }, meta: null });
const raum = (opt = {}) => {
  const gesendet = [], funk = [];
  const r = { gesendet, funk, einst: { spielart: 'gefecht' }, welt: welt(opt.wand), lauf: new Map(), zombies: { liste: new Map() }, kolonnen: { liste: [] }, fahr: { liste: [] },
    clients: [{ sessionId: 'a', send: (n, m) => gesendet.push([n, m]) }], gegner: { funk: (t, s) => funk.push([t, s]) } };
  r.lauf.set('a', { x: 0, z: 0, seite: 'bw' });
  return r;
};
const takt = (L, n = 1) => { for (let i = 0; i < n; i++) L.schritt(LAGE.takt); };

test('Feindfahrzeug: erst nach Sichtung, live, dann letzte Stelle; Funk; zerstört → weg', () => {
  const r = raum({ wand: 50 }), L = new Lagebild(r), g = { x: 100, z: 0, art: 't80', w: 0 }, K = { seite: 'n', glieder: [g] }; g.kolonne = { K }; r.kolonnen.liste.push(K);
  takt(L); assert.equal(L.liste('bw')[0].length, 0, 'hinter der Wand: unbekannt');
  r.welt = welt(null); takt(L); let f = L.liste('bw')[0]; assert.equal(f.length, 1); assert.equal(f[0][2], 't80'); assert.equal(f[0][4], 1, 'live');
  assert.equal(r.funk.length, 1); assert.match(r.funk[0][0], /T-80|t80|Feind gesichtet/); assert.equal(r.funk[0][1], 'n', 'an die BW-Spieler');
  r.welt = welt(50); g.x = 120; takt(L, 3); f = L.liste('bw')[0]; assert.equal(f[0][4], 0, 'nicht mehr gesehen'); assert.equal(f[0][0], 10000, 'letzte bekannte Stelle'); assert.ok(f[0][3] >= 2, 'Alter');
  assert.equal(L.liste('n')[0].length, 0, 'die eigene Seite wird nicht gemeldet');
  g.platt = true; takt(L); assert.equal(L.liste('bw')[0].length, 0, 'zerstört');
  assert.ok(r.gesendet.some(([n]) => n === 'lb'));
});

test('Infanterie: Gruppe mit Anzahl, Tote zählen nicht, geräumt wenn eigene Leute hinkommen und niemanden sehen', () => {
  const r = raum(), L = new Lagebild(r), sold = (x, z) => ({ soldat: 'g_s4', seite: 'n', x, z });
  const a = sold(150, 0), b = sold(160, 5), c = sold(400, 0); [a, b, c].forEach((z, i) => r.zombies.liste.set(i, z));
  takt(L); let gr = L.liste('bw')[1]; assert.equal(gr.length, 1, 'c ist zu weit'); assert.equal(gr[0][2], 2);
  b.tot = true; takt(L); gr = L.liste('bw')[1]; assert.equal(gr[0][2], 1, 'Toter abgezogen');
  r.welt = welt(100); takt(L); gr = L.liste('bw')[1]; assert.equal(gr[0][4], 0, 'außer Sicht, bleibt');
  takt(L, 30); assert.equal(L.liste('bw')[1].length, 1, 'kein Zeitlimit');
  a.x = 600; const l = r.lauf.get('a'); l.x = 140; takt(L); assert.equal(L.liste('bw')[1].length, 0, 'geräumt');
});

test('außerhalb des Gefechts: nichts', () => {
  const r = raum(), L = new Lagebild(r); r.einst.spielart = 'zombies'; r.zombies.liste.set(1, { soldat: 'g_s4', seite: 'n', x: 50, z: 0 });
  takt(L); assert.equal(r.gesendet.length, 0);
});
