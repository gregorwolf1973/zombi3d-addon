// 25.12. Startlied: läuft nach dem Spielstart bis zum Ende weiter, wird langsam 30 % leiser, danach beginnt die Hintergrundmusik (client/startmusik.js, client/startlied.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Startlied, LEISER, SENKEN } from '../client/startlied.mjs';

class Ton {   // <audio>
  constructor(src = '') { this.src = src; this.paused = true; this.ended = false; this.volume = 1; this.currentTime = 0; this.duration = 100; this.h = {}; Ton.alle.push(this); }
  getAttribute() { return this.src || null; } removeAttribute() { this.src = ''; } load() {}
  addEventListener(n, f) { (this.h[n] ??= []).push(f); } melde(n) { for (const f of this.h[n] ?? []) f(); }
  play() { this.paused = false; this.ended = false; this.melde('playing'); return Promise.resolve(); } pause() { this.paused = true; }
  zuEnde() { this.paused = true; this.ended = true; this.melde('ended'); }
}
function laden({ anfang = { an: true, adresse: 'toene/lied.mp3', ab: 0, lied: true }, einst = {} } = {}) {
  Ton.alle = []; const window = { __anfangsmusik: anfang }; globalThis.window = window;
  vm.runInNewContext(fs.readFileSync(new URL('../client/startmusik.js', import.meta.url), 'utf8'), { window, location: { search: '' }, URLSearchParams, localStorage: { getItem: k => (k === 'zombi3d.einstellungen' ? JSON.stringify(einst) : null), setItem() {} }, Audio: Ton, document: { hidden: false, addEventListener() {} }, addEventListener() {}, removeEventListener() {}, setInterval, clearInterval, Date, Math, Number, JSON, Promise });
  return { window, dominion: Ton.alle[0], lied: Ton.alle[1] };
}

test('Lied läuft im Spiel weiter, sinkt langsam auf 70 % und stoppt am Ende', () => {
  const { window, lied } = laden(), S = new Startlied({ lautstaerke: 0.8, lautRede: 0.5 }), voll = lied.volume;
  assert.equal(lied.paused, false); assert.equal(S.laeuft, true, 'die Hintergrundmusik wartet schon auf der Startseite');
  lied.zuEnde(); assert.equal(lied.paused, false, 'auf der Startseite beginnt es von vorn');
  window.__startmusik.ausblenden(); S.aktualisieren(0.05); assert.ok(lied.volume > voll * 0.98, 'kein Sprung beim Spielstart');
  for (let t = 0; t < SENKEN / 2; t += 0.05) S.aktualisieren(0.05); assert.ok(lied.volume < voll * 0.9 && lied.volume > voll * 0.8, `halbwegs: ${lied.volume / voll}`);
  for (let t = 0; t < SENKEN; t += 0.05) S.aktualisieren(0.05); assert.ok(Math.abs(lied.volume - voll * LEISER) < 0.01); assert.equal(lied.paused, false); assert.equal(S.laeuft, true);
  lied.zuEnde(); assert.equal(lied.paused, true, 'im Spiel ist am Ende Schluss'); assert.equal(S.laeuft, false); S.aktualisieren(0.05); assert.equal(lied.paused, true);
});

test('Regler auf 0 oder kein Ton: die Hintergrundmusik beginnt gleich; ohne Anfangsmusik läuft Dominion zu Ende', () => {
  const a = laden(), einst = { lautstaerke: 0.8, lautRede: 0.5 }, S = new Startlied(einst); a.window.__startmusik.ausblenden(); einst.lautRede = 0; S.aktualisieren(0.05); assert.equal(S.laeuft, false); assert.equal(a.lied.paused, true);
  const b = laden({ einst: { lautRede: 0, lautMusik: 0 } }), T = new Startlied({}); b.window.__startmusik.ausblenden(); assert.equal(T.laeuft, false, 'stumm');
  const c = laden({ anfang: { an: false } }), D = new Startlied({ lautMusik: 0.2 }); assert.equal(c.dominion.paused, false); c.window.__startmusik.ausblenden(); assert.equal(D.laeuft, true); D.aktualisieren(0.05); c.dominion.zuEnde(); assert.equal(D.laeuft, false);
});
