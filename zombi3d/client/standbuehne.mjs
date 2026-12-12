// 11.12. Podeste 1, 2, 3 m im Schießstand (gemeinsam/standbuehne.mjs): Holzdeck auf Pfosten, Rampe mit Querleisten, Geländer seitlich und hinten,
// vorn eine niedrige Brüstung (Auflage fürs Gewehr, verdeckt den Blick nicht). Ein Netz je Material, alles als Kästen.
import * as THREE from 'three';
import { PODEST } from '../gemeinsam/standbuehne.mjs';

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
  return [netz(holz, 0x9a7146), netz(dunkel, 0x5b4129)];
}
