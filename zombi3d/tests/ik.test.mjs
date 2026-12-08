// Zwei-Knochen-IK: Hand erreicht erreichbare Ziele, Armlängen bleiben erhalten, zu weite Ziele → gestreckter Arm, Ellbogen folgt dem Pol.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zweiKnochenIK, vektor as V } from '../client/ik.mjs';

const nah = (x, y, eps = 1e-6) => assert.ok(Math.abs(x - y) < eps, `${x} ≈ ${y}`);

test('IK: erreichbares Ziel – Hand genau am Ziel, Knochenlängen stimmen', () => {
  const a = [0, 1.4, 0], l1 = 0.25, l2 = 0.25;
  for (const t of [[0.3, 1.3, 0.3], [0.1, 1.2, 0.35], [-0.2, 1.1, 0.2], [0, 1.4, 0.4]]) {
    const r = zweiKnochenIK(a, l1, l2, t, [0, -1, 0]);
    assert.equal(r.erreicht, true);
    for (let i = 0; i < 3; i++) nah(r.hand[i], t[i]);
    nah(V.len(V.sub(r.ellbogen, a)), l1); nah(V.len(V.sub(r.hand, r.ellbogen)), l2);
  }
});

test('IK: zu weites Ziel – Arm gestreckt, Hand auf dem Strahl zum Ziel', () => {
  const a = [0, 1.4, 0], t = [0, 1.4, 3];
  const r = zweiKnochenIK(a, 0.25, 0.25, t, [0, -1, 0]);
  assert.equal(r.erreicht, false);
  nah(V.len(V.sub(r.hand, a)), 0.5, 1e-3);   // voll gestreckt (minus Sicherheitsabstand)
  nah(r.hand[2], 0.5, 1e-3); nah(r.hand[1], 1.4, 1e-6);
  nah(V.len(V.sub(r.ellbogen, a)), 0.25); nah(V.len(V.sub(r.hand, r.ellbogen)), 0.25, 1e-6);
});

test('IK: Ellbogen weist zum Pol (unten-außen) und liegt auf der Polseite', () => {
  const a = [0, 1.4, 0], t = [0.1, 1.3, 0.35];
  const r = zweiKnochenIK(a, 0.25, 0.25, t, [-1, -1, 0]);   // links-unten
  const m = V.mul(V.add(a, r.hand), 0.5);   // Mitte Schulter–Hand
  const ab = V.sub(r.ellbogen, m);
  assert.ok(V.dot(ab, V.norm([-1, -1, 0])) > 0.01, 'Ellbogen liegt zum Pol hin');
  // Ellbogen steht senkrecht zur Achse Schulter→Hand relativ zur Mitte
  assert.ok(Math.abs(V.dot(ab, V.norm(V.sub(r.hand, a)))) < 1e-9);
});

test('IK: Pol parallel zur Achse – kein NaN', () => {
  const r = zweiKnochenIK([0, 0, 0], 0.3, 0.3, [0, -0.4, 0], [0, -1, 0]);
  for (const v of [...r.ellbogen, ...r.hand]) assert.ok(Number.isFinite(v));
  nah(V.len(V.sub(r.hand, r.ellbogen)), 0.3, 1e-6);
});

test('IK: Ziel auf der Schulter – stabil', () => {
  const r = zweiKnochenIK([0, 1, 0], 0.25, 0.25, [0, 1, 0], [0, -1, 0]);
  for (const v of [...r.ellbogen, ...r.hand]) assert.ok(Number.isFinite(v));
});
