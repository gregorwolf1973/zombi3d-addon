// 23.12. Nachtsicht: Die Shader für das Zwischenbild werden im Hintergrund übersetzt (vorher stand das Bild beim ersten Druck auf N rund 2 s still).
// Bis sie fertig sind, bleibt das normale Bild; wer vorher wieder ausschaltet, bekommt die Röhre nicht nachträglich.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

const THREE_URL = new URL('../client/lib/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(THREE_URL)}, shortCircuit: true } : n(s, c); }`));
const { Nachtsicht } = await import('../client/nachtsicht.mjs');

const element = () => ({ id: '', hidden: false, textContent: '', classList: { toggle() {} } });
globalThis.document ??= { createElement: element, getElementById: () => null };
const neu = () => { const tagNacht = {}, n = new Nachtsicht({ after() {} }, tagNacht); let fertig; n.waermen = () => (n.versprechen ??= new Promise(r => { fertig = r; })); return { n, tagNacht, fertig: async () => { fertig(); await new Promise(r => setTimeout(r, 0)); } }; };

test('Röhre erst, wenn die Shader da sind; Hinweis solange', async () => {
  const { n, tagNacht, fertig } = neu(); n.schalten(true);
  assert.equal(n.aktiv, false); assert.ok(!tagNacht.nachtsicht); assert.match(n.rand.textContent, /fährt hoch/); assert.equal(n.rand.hidden, false);
  n.aktualisieren(1, 0.1); assert.match(n.rand.textContent, /fährt hoch/, 'der Hinweis bleibt stehen');
  await fertig(); assert.equal(n.aktiv, true); assert.equal(tagNacht.nachtsicht, true); assert.equal(n.rand.textContent, '');
});
test('Vorher wieder aus: bleibt aus; danach sofort an', async () => {
  const { n, tagNacht, fertig } = neu(); n.schalten(true); n.schalten(false); assert.equal(n.aktiv, false); assert.equal(n.rand.hidden, true);
  await fertig(); assert.equal(n.aktiv, false); assert.ok(!tagNacht.nachtsicht);
  n.schalten(true); assert.equal(n.aktiv, true); assert.equal(tagNacht.nachtsicht, true);
});
test('Leiser Vorlauf bei Dämmerung: N wirkt danach sofort', async () => {
  const { n, tagNacht, fertig } = neu(); n.vorbereiten(false); assert.equal(n.an, false); await fertig(); assert.ok(!tagNacht.nachtsicht);
  n.schalten(true); assert.equal(n.aktiv, true); assert.equal(n.rand.textContent, '');
});
