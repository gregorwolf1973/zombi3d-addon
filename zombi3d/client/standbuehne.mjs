// 11.12. Podeste 1, 2, 3 m im Schießstand (gemeinsam/standbuehne.mjs): Holzdeck auf Pfosten, Rampe mit Querleisten, Geländer seitlich und hinten,
// vorn eine niedrige Brüstung (Auflage fürs Gewehr, verdeckt den Blick nicht). Ein Netz je Material, alles als Kästen.
import * as THREE from 'three';
import { PODEST, HUEGEL, huegelAnteil } from '../gemeinsam/standbuehne.mjs';
import { sandNetz } from './raender.mjs';
import { grabenZeichnen } from './graben.mjs';

export function buehneZeichnen(scene, b) {
  const holz = [], dunkel = [], P = PODEST, e1 = b.e1, e0 = b.e0, hb = P.breit / 2, rb = P.rampeB / 2;
  const kasten = (liste, e, q, y, le, br, ho, nick = 0) => liste.push({ e, q, y, le, br, ho, nick });
  for (const p of b.podeste) {
    const o = p.oben;
    kasten(holz, (e0 + e1) / 2, p.q, o - 0.08, P.tief, P.breit, 0.16);                                   // Deck
    for (const [e, q] of [[e0 + 0.1, p.q - hb + 0.1], [e0 + 0.1, p.q + hb - 0.1], [e1 - 0.1, p.q - hb + 0.1], [e1 - 0.1, p.q + hb - 0.1], [(e0 + e1) / 2, p.q]])
      kasten(dunkel, e, q, o - 0.08 - (p.h + 1) / 2, 0.16, 0.16, p.h + 1);                               // Pfosten bis unter den Boden
    const lang = p.lang, nick = Math.atan2(p.oben - p.unten, lang), mitte = (p.oben + p.unten) / 2 - 0.06;
    kasten(holz, e0 - lang / 2, p.q, mitte, Math.hypot(lang, p.oben - p.unten), P.rampeB, 0.12, nick);   // Rampe
    for (let s = 0.4; s < lang; s += 0.45) kasten(dunkel, e0 - lang + s, p.q, p.unten + (p.oben - p.unten) * s / lang + 0.02, 0.05, P.rampeB, 0.05);   // Trittleisten
    const gh = P.gelH;
    for (const s of [-1, 1]) {
      kasten(dunkel, (e0 + e1) / 2, p.q + s * (hb + 0.05), o + gh, P.tief, 0.07, 0.07);                  // Handlauf seitlich
      for (const e of [e0, (e0 + e1) / 2, e1]) kasten(dunkel, e, p.q + s * (hb + 0.05), o + gh / 2, 0.07, 0.07, gh);
      const seg = hb - rb, qm = p.q + s * (rb + seg / 2);
      kasten(dunkel, e0 - 0.05, qm, o + gh, 0.07, seg, 0.07);                                            // hinten neben der Rampe
      kasten(dunkel, e0 - lang / 2, p.q + s * (rb + 0.05), mitte + gh * 0.8, Math.hypot(lang, p.oben - p.unten), 0.06, 0.06, nick);   // Rampengeländer
    }
    kasten(holz, e1 + 0.05, p.q, o + 0.45, 0.1, P.breit + 0.1, 0.9);                                     // Brüstung vorn (0,9 m)
  }
  const netz = (liste, farbe) => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.9, metalness: 0 }), liste.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
    liste.forEach((k, i) => {
      const [x, z] = b.welt(k.e, k.q);
      E.set(0, b.w, 0, 'YXZ'); Q.setFromEuler(E).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -k.nick));   // Länge entlang +z (Bahnrichtung), Rampe steigt nach vorn
      m.setMatrixAt(i, M.compose(V.set(x, k.y, z), Q, S.set(k.br, k.ho, k.le)));
    });
    m.castShadow = m.receiveShadow = true; m.name = 'standbuehne'; scene.add(m); return m;
  };
  return [netz(holz, 0x9a7146), netz(dunkel, 0x5b4129), huegelZeichnen(scene, b), ...(b.graben?.gelaende ? [grabenZeichnen(scene, b.graben, b.graben.gelaende)] : [])];   // 12.12. Übungsgraben (client/graben.mjs)
}

// 12.12. Schützenhügel (gemeinsam/standbuehne.mjs HUEGEL): Gitter in Bahnkoordinaten, Höhe aus b.y, Wiese oben, Erde an den steilen Hängen; vorn eine Sandsackreihe
function huegelZeichnen(scene, b) {
  const H = HUEGEL, e0 = H.e - H.obenHinten - H.hang.hinten, e1 = H.e + H.oben[0] + H.hang.vorn, q0 = H.q - H.oben[1] - H.hang.seite, q1 = H.q + H.oben[1] + H.hang.seite;
  const NE = 36, NQ = 28, pos = [], farbe = [], idx = [], gras = new THREE.Color(0x5f7434), erde = new THREE.Color(0x6e5a3c), c = new THREE.Color();
  for (let i = 0; i <= NE; i++) for (let j = 0; j <= NQ; j++) {
    const e = e0 + (e1 - e0) * i / NE, q = q0 + (q1 - q0) * j / NQ, [x, z] = b.welt(e, q), f = huegelAnteil(e, q);
    const y = (f > 0 ? b.y(x, z) : b.boden(x, z)) + (f > 0.02 ? 0.03 : -0.08);   // Rand knapp unter dem Gelände: kein Spalt, kein Flimmern
    const steil = Math.min(1, Math.abs(huegelAnteil(e + 0.5, q) - huegelAnteil(e - 0.5, q)) * H.h * 1.2 + Math.abs(huegelAnteil(e, q + 0.5) - huegelAnteil(e, q - 0.5)) * H.h * 1.2);
    c.copy(gras).lerp(erde, steil * 0.6).offsetHSL(0, 0, (Math.sin(e * 3.1 + q * 1.7) + Math.sin(e * 0.9 - q * 2.3)) * 0.015);
    pos.push(x, y, z); farbe.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < NE; i++) for (let j = 0; j < NQ; j++) { const a = i * (NQ + 1) + j, d = a + NQ + 1; idx.push(a, a + 1, d, a + 1, d + 1, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) { idx.reverse(); geo.setIndex(idx); geo.computeVertexNormals(); }   // Dreiecke nach oben gewendet (Drehsinn hängt an der Bahnrichtung)
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })); m.receiveShadow = m.castShadow = true; m.name = 'schuetzenhuegel';
  const g = new THREE.Group(); g.add(m);
  const [sx, sz] = b.welt(H.e + H.oben[0] - 0.15, H.q), wall = sandNetz([[sx, sz, b.w + Math.PI / 2, H.oben[1] * 0.9, 0.3]], (x, z) => b.y(x, z) - 0.4, 0.45);   // eine flache Reihe Sandsäcke vorn: niedriger Wall halb im Hügel, oben ≈ 0,26 m über dem Deck (Auge liegend 0,35 m)
  if (wall) g.add(wall);
  scene.add(g); return g;
}
