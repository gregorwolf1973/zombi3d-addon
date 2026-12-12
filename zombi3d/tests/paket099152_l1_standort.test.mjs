// 0.99.152 Paket L1 (Gregor 11.12.): Kotbeutelspender nie auf der Fahrbahn, Parkscheinautomaten nur am Fahrbahnrand
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { moebelRechnen } from '../gemeinsam/strassenmoebel.mjs';
import { istFahrbahn } from '../gemeinsam/bodenkarte.mjs';

test('Kotbeutelspender neben, Parkscheinautomaten am Fahrbahnrand', () => {
  const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt/'), lies = n => JSON.parse(fs.readFileSync(W + n, 'utf8'));
  const sj = lies('strassen.json'), m = moebelRechnen({ strassen: sj, ausstattung: lies('ausstattung.json'), halb: lies('meta.json'), ringe: lies('haeuser_grund.json') });
  const fahr = sj.strassen.filter(s => s.p?.length >= 4 && istFahrbahn(s));
  const rand = (x, z) => { let b = 1e9; for (const s of fahr) for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], dx = s.p[i + 2] - ax, dz = s.p[i + 3] - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); b = Math.min(b, Math.hypot(x - ax - dx * u, z - az - dz * u) - s.b / 2); } return b; };
  const k = m.filter(o => o.art === 'kotbeutel'), p = m.filter(o => o.art === 'parkautomat');
  assert.ok(k.length >= 6 && p.length >= 3, `${k.length} / ${p.length}`);
  for (const o of k) assert.ok(rand(o.x, o.z) >= 0.3, `Kotbeutel auf Fahrbahn ${o.x},${o.z}`);
  for (const o of p) { const d = rand(o.x, o.z); assert.ok(d >= 0.3 && d <= 3.5, `Parkautomat ${o.x},${o.z} Rand ${d}`); }
  assert.equal(JSON.stringify(m), JSON.stringify(moebelRechnen({ strassen: sj, ausstattung: lies('ausstattung.json'), halb: lies('meta.json'), ringe: lies('haeuser_grund.json') })), 'deterministisch (Server = Client)');
});
