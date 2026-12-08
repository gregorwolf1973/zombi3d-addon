// E13: Räder und Laufrollen aus Modellen heraustrennen, die in der Quelle ein einziges Netz sind (Opel, BMW (Art limousine), Polizeiwagen, Leopard).
// Die Räder sind darin eigene zusammenhängende Netzstücke (Dreiecke, die keinen Punkt mit dem Aufbau teilen) – sie werden nach Lage und Größe ausgewählt und bekommen
// eigene Knoten mit extras.teil = 'rad' | 'rolle'; Benennung und Drehpunkt macht fahrwerkTrennen() in tools/fahrzeuge_bauen.mjs.
import { getBounds } from '@gltf-transform/functions';
import sharp from 'sharp';

const g = (c, i) => c.max[i] - c.min[i];
export const TEILE = {
  // Gefecht: T-80U – Laufrollen, Treib- und Leitrad rund unter der Wanne; KamAZ – alle Räder sind ein Netz
  // t80 (seit 4.12. T-72 von MrTheRich): Laufrollen trennt gelenkeTeilen() in tools/fahrzeuge_bauen.mjs über die Knochen
  // Boxer: Reifen (Material.002) und äußere Radkappen (Material.001, außen an der Flanke) je Rad ein Netzstück; RAEDER_NAH fasst sie je Achse und Seite zusammen
  boxer: { wahl: (c, m) => (m === 'Material.002' && c.n >= 90 && c.max[1] < 0.55 && g(c, 1) > 0.45) || (m === 'Material.001' && c.n >= 160 && c.max[1] < 0.5 && Math.min(Math.abs(c.min[0]), Math.abs(c.max[0])) > 0.58) ? 'rad' : null },
  kamaz: { wahl: (c, m) => m === 'Wheels' && c.n >= 20 && c.max[1] < 1.2 && g(c, 1) > 0.35 ? 'rad' : null },
  opel: { wahl: c => c.n > 100 && c.max[1] < 0.66 ? 'rad' : null },
  polizei: { wahl: c => c.n >= 40 && c.max[1] < -0.25 ? 'rad' : null },
  limousine: { wahl: c => c.n > 2000 && c.max[1] < 70 ? 'rad' : null },   // BMW E46: jedes Rad ist ein eigenes Netzstück
  // Neue Fahrzeuge (0.44.0): Reifen und Felgen sind in der Quelle je Werkstoff ein Netz über alle Räder (Netzstücke je Rad); Lage nach dem Ausrichten (Längsachse z, vorn +z).
  iveco: { wahl: (c, m) => /^(Rubber|Metal)$/.test(m) && c.n >= 100 && c.max[1] < 2.4 && g(c, 1) > 0.35 && Math.min(Math.abs(c.min[0]), Math.abs(c.max[0])) > 2.2 ? 'rad' : null },
  feuerwehr: { wahl: (c, m) => { const z = (c.min[2] + c.max[2]) / 2; return /^(DckSedan\.001|Flg2\.001|Flg\.004|Flg\.003)$/.test(m.replace(/[^\x00-\x7f]/g, '')) && c.n >= 30 && c.max[1] < 1 && (Math.abs(z - 0.4) < 0.6 || Math.abs(z + 3.39) < 0.6) ? 'rad' : null; } },
  // Laufrollen, Treib- und Leitrad: rund (Höhe ≈ Länge), innerhalb der Kettenbreite, unter der Wanne
  leopard: { wahl: c => c.n >= 40 && c.max[1] < 0.4 && g(c, 1) > 0.4 && Math.abs(g(c, 1) - g(c, 2)) < 0.12 * g(c, 2) && Math.min(Math.abs(c.min[0]), Math.abs(c.max[0])) > 1.1 && Math.max(Math.abs(c.min[0]), Math.abs(c.max[0])) < 1.96 ? 'rolle' : null, bolzen: { rMin: 0.37, uv: [150 / 1024, 548 / 1024] } },
};
const mal = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

// Zusammenhängende Stücke eines Netzteils (Punkte gleicher Lage gelten als verbunden): [{ ix, n, min, max }] in Weltkoordinaten
export function stuecke(prim, w) {
  const pos = prim.getAttribute('POSITION'), ix = prim.getIndices(), n = ix ? ix.getCount() : pos.getCount(), idx = i => ix ? ix.getScalar(i) : i;
  const punkte = new Map(), nr = [], q = [];
  for (let i = 0; i < pos.getCount(); i++) { const p = mal(w, pos.getElement(i, [])), k = p.map(v => Math.round(v * 200)).join(); let e = punkte.get(k); if (e === undefined) { punkte.set(k, e = punkte.size); q.push(p); } nr.push(e); }
  const eltern = q.map((_, i) => i), wurzel = a => { while (eltern[a] !== a) a = eltern[a] = eltern[eltern[a]]; return a; };
  for (let i = 0; i + 2 < n; i += 3) { const a = wurzel(nr[idx(i)]); for (const j of [1, 2]) eltern[wurzel(nr[idx(i + j)])] = a; }
  const aus = new Map();
  for (let i = 0; i + 2 < n; i += 3) {
    const r = wurzel(nr[idx(i)]); let c = aus.get(r); if (!c) aus.set(r, c = { ix: [], n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }); c.n++;
    for (let j = 0; j < 3; j++) { const v = idx(i + j), p = q[nr[v]]; c.ix.push(v); for (let k = 0; k < 3; k++) { c.min[k] = Math.min(c.min[k], p[k]); c.max[k] = Math.max(c.max[k], p[k]); } }
  }
  return [...aus.values()];
}
// Netzteil aus den Dreiecken `liste` (Indizes in prim), Attribute auf die benutzten Punkte verdichtet; extra = zusätzliche Punkte { attribute: { POSITION: [...] }, ix: [] }
function auszug(doc, prim, liste, extra = null) {
  const buf = doc.getRoot().listBuffers()[0], neuNr = new Map(), alt = [];
  const ix = liste.map(v => { let k = neuNr.get(v); if (k === undefined) { neuNr.set(v, k = alt.length); alt.push(v); } return k; });
  const p = doc.createPrimitive().setMaterial(prim.getMaterial());
  if (extra) for (const v of extra.ix) ix.push(v + alt.length);
  for (const sem of prim.listSemantics()) {
    const a = prim.getAttribute(sem), s = a.getElementSize(), l = [];
    for (const v of alt) l.push(...a.getElement(v, []));
    if (extra) l.push(...extra.attribute[sem]);
    const Typ = extra || !a.getArray() ? Float32Array : a.getArray().constructor, feld = new Typ(l.length);
    const acc = doc.createAccessor().setType(a.getType()).setArray(feld).setNormalized(Typ !== Float32Array && a.getNormalized()).setBuffer(buf);
    for (let i = 0; i < l.length / s; i++) acc.setElement(i, l.slice(i * s, i * s + s));
    p.setAttribute(sem, acc);
  }
  return p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ix)).setBuffer(buf));
}
// Drehkörper um die x-Achse: profil = [[x, r, uv(winkel, r) ], …]; zwischen je zwei Profilpunkten ein Band. Liefert Punkte/Normalen/UV/Indizes (Normalen zeigen nach außen, wenn das Profil von +x nach −x läuft)
function drehkoerper(profil, seg, mitte) {
  const P = [], N = [], T = [], I = [];
  for (let b = 0; b + 1 < profil.length; b++) {
    const [x0, r0, u0] = profil[b], [x1, r1, u1] = profil[b + 1], dx = x1 - x0, dr = r1 - r0, l = Math.hypot(dx, dr) || 1, nx = dr / l, nr = -dx / l, start = P.length / 3;
    for (let s = 0; s <= seg; s++) { const w = s / seg * 2 * Math.PI, c = Math.cos(w), si = Math.sin(w);
      for (const [x, r, u] of [[x0, r0, u0], [x1, r1, u1]]) { P.push(mitte[0] + x, mitte[1] + r * c, mitte[2] + r * si); N.push(nx, nr * c, nr * si); T.push(...u(w, r)); } }
    for (let s = 0; s < seg; s++) { const a = start + 2 * s; if (r0 > 0) I.push(a, a + 2, a + 1); if (r1 > 0) I.push(a + 1, a + 2, a + 3); }
  }
  return { P, N, T, I };
}
// Dreiecke so drehen, dass ihre Fläche zur Normale passt (Spiegeln der rechten Seite dreht den Umlaufsinn)
function umlauf({ P, N, I }) {
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]], v = k => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], A = v(a), u = v(b).map((x, j) => x - A[j]), w = v(c).map((x, j) => x - A[j]);
    const kr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (kr[0] * N[a * 3] + kr[1] * N[a * 3 + 1] + kr[2] * N[a * 3 + 2] < 0) { I[i + 1] = c; I[i + 2] = b; }
  }
}
// Radbolzen und Nabe außen auf eine Laufrolle (die Rolle selbst ist einfarbig rund – ohne sie sähe man die Drehung nicht)
function bolzen(prim, c, w, uv) {
  // nur für Netze, deren Knoten achsenparallel liegen: Zusatzpunkte in Netzkoordinaten über die umgekehrte Weltmatrix
  const m = inverse(w), seite = c.min[0] + c.max[0] > 0 ? 1 : -1, aussen = seite > 0 ? c.max[0] : c.min[0], cy = (c.min[1] + c.max[1]) / 2, cz = (c.min[2] + c.max[2]) / 2, r = g(c, 1) / 2;
  const attribute = { POSITION: [], NORMAL: [], TEXCOORD_0: [] }, ix = [];
  const stift = (y, z, rad, hoch, seg) => {
    const k = drehkoerper([[hoch, 0, () => uv], [hoch, rad * 0.8, () => uv], [-0.01, rad, () => uv]], seg, [0, 0, 0]), P = k.P, N = k.N;
    for (let i = 0; i < P.length / 3; i++) { P[i * 3] = aussen + seite * P[i * 3]; N[i * 3] *= seite; P[i * 3 + 1] += y; P[i * 3 + 2] += z; }
    umlauf(k);
    const start = attribute.POSITION.length / 3;
    for (let i = 0; i < P.length / 3; i++) {
      attribute.POSITION.push(...mal(m, P.slice(i * 3, i * 3 + 3)));
      const n = [0, 1, 2].map(j => w[j * 4] * N[i * 3] + w[j * 4 + 1] * N[i * 3 + 1] + w[j * 4 + 2] * N[i * 3 + 2]), l = Math.hypot(...n) || 1;   // Weltnormale → Netz: transponierte Weltmatrix
      attribute.NORMAL.push(...n.map(v => v / l)); attribute.TEXCOORD_0.push(uv[0], uv[1]);
    }
    for (const v of k.I) ix.push(v + start);
  };
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI; stift(cy + 0.56 * r * Math.cos(a), cz + 0.56 * r * Math.sin(a), 0.11 * r, 0.09 * r, 6); }
  stift(cy, cz, 0.22 * r, 0.14 * r, 8);
  return { attribute, ix };
}
function inverse(m) {   // affine 4×4 (spaltenweise)
  const [a, b, c, , d, e, f, , h, i, j, , x, y, z] = m, A = e * j - f * i, B = f * h - d * j, C = d * i - e * h, det = a * A + b * B + c * C;
  const r = [A / det, (c * i - b * j) / det, (b * f - c * e) / det, 0, B / det, (a * j - c * h) / det, (c * d - a * f) / det, 0, C / det, (b * h - a * i) / det, (a * e - b * d) / det, 0];
  return [...r, -(r[0] * x + r[4] * y + r[8] * z), -(r[1] * x + r[5] * y + r[9] * z), -(r[2] * x + r[6] * y + r[10] * z), 1];
}

export async function teilen(doc, art, quellen, io) {
  const T = TEILE[art]; if (!T) return;
  const szene = doc.getRoot().listScenes()[0];
  // Tangenten weg (three rechnet sie aus den UV): die abgetrennten und zusammengefassten Teile sollen dasselbe Shader-Programm wie der Aufbau nutzen
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TANGENT', null);
  let teile = 0, weg = 0;
  for (const n of doc.getRoot().listNodes()) {
    const mesh = n.getMesh(); if (!mesh || n.getExtras()?.teil) continue;
    const w = n.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const rest = [], neu = [];
      for (const c of stuecke(prim, w)) { const art2 = T.wahl(c, prim.getMaterial()?.getName() ?? ''); if (!art2) rest.push(...c.ix); else if (art2 === 'weg') weg++; else neu.push({ c, teil: art2 }); }
      if (!neu.length && rest.length === prim.getIndices().getCount()) continue;
      for (const { c, teil } of neu) {
        const extra = T.bolzen && g(c, 1) / 2 > T.bolzen.rMin ? bolzen(prim, c, w, T.bolzen.uv) : null;
        const m = doc.createMesh(teil).addPrimitive(auszug(doc, prim, c.ix, extra));
        (n.getParentNode() ?? szene).addChild(doc.createNode('netz_' + teil + teile++).setMesh(m).setMatrix(n.getMatrix()).setExtras({ teil }));
      }
      mesh.addPrimitive(auszug(doc, prim, rest)); mesh.removePrimitive(prim); prim.dispose();
      break;   // diese Modelle haben je Netz ein Teil
    }
  }
  console.log(`  ${art}: ${teile} Stücke abgetrennt, ${weg} entfernt; Grenzen ${JSON.stringify(getBounds(szene))}`);
}
