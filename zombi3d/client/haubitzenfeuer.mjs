// 22.12. Gregor: „Das Mündungsfeuer der PZH2000 muss viel größer werden, mehr Flammen und seitlich weiter austretender Rauch und Flammen, mindestens doppelt so weit. Die
// Druckwelle wirbelt im Umkreis Staub auf und Blätter. Die PzH wird merklich zurückgedrückt, bevor sie zurück in die Ausgangsposition schwingt.“
// EIN Abschuss für alle Stellen, an denen eine Haubitze (PzH 2000, 2S19) feuert: 'kn' (client/fahrklient.mjs: Artillerie, Aufklärung, Spieler) und die Kulissen-
// Haubitzen des Stützpunkts 'stzs' (client/stuetzpunktklient.mjs). Alles nur Bild: Serverlage, Töne und Wirkung bleiben.
import * as THREE from 'three';
import { ART } from './rauchpool.mjs';
import { DRECK_FARBEN } from './effekte.mjs';
import { HF, rueckZustand, rueckStoss, rueckSchritt, seitenNeigung } from './haubitzenrueckstoss.mjs';
export { HF, rueckZustand, rueckStoss, rueckSchritt, istHaubitze, seitenNeigung } from './haubitzenrueckstoss.mjs';

// ---------- Rückstoß am Modell (nur Darstellung) ----------
const LAUFWERK = /^(laufwerk|kette_|rollen?_|rad_)/, _e = new THREE.Euler(), _p = new THREE.Vector3();
// Alles außer dem Laufwerk kommt (einmalig) in eine eigene Gruppe, die auf den Ketten wippt – so bleiben die Ketten am Boden
export function wippe(wurzel) {
  let w = wurzel.userData.wippeKnoten;
  if (!w) { w = new THREE.Group(); w.name = 'wippe'; for (const c of [...wurzel.children]) if (!LAUFWERK.test(c.name)) w.add(c); wurzel.add(w); Object.defineProperty(wurzel.userData, 'wippeKnoten', { value: w, configurable: true }); }
  return w;
}
// 25.12. Wanne aller Panzer schwingt auf dem Laufwerk (client/panzerwanken.mjs): s = { nick, roll, heben } oder null = alles wieder wie im Modell (Wracks rechnen mit den Kindern der Wurzel)
export function wippeSetzen(o, s, dreh = 1.2) {
  const m = o.innen.scale.x || 1, drehY = dreh / m;
  for (const wurzel of [o.klon, o.fern]) {
    if (!wurzel) continue;
    if (!s) { const w = wurzel.userData.wippeKnoten; if (w) { for (const c of [...w.children]) wurzel.add(c); wurzel.remove(w); delete wurzel.userData.wippeKnoten; } continue; }
    const w = wippe(wurzel); w.rotation.set(-s.nick, 0, s.roll); _p.set(0, drehY, 0).applyEuler(_e.copy(w.rotation)); w.position.set(-_p.x, drehY - _p.y + s.heben / m, -_p.z);
  }
}
// o: Objekt aus client/fahrzeugdarstellung.mjs (Lage in o.g schon gesetzt), f: Netzzustand
export function haubitzenWanken(o, f, dt, gelaende, heil = true) {
  const s = o.hf; if (!s) return;
  rueckSchritt(s, dt);
  if (!heil) { s.x = s.v = s.rohr = 0; s.an = false; }
  const x = s.x, rel = f.turm - f.w, m = o.innen.scale.x || 1;
  if (x) {   // das ganze Fahrzeug rutscht gegen die Schussrichtung (auf dem Gelände)
    const px = o.g.position.x, pz = o.g.position.z, nx = px - Math.sin(f.turm) * HF.weg * x, nz = pz - Math.cos(f.turm) * HF.weg * x;
    o.g.position.set(nx, o.g.position.y + gelaende.hoeheAn(nx, nz, 0) - gelaende.hoeheAn(px, pz, 0), nz);
  }
  for (const wurzel of [o.klon, o.fern]) {
    if (!wurzel) continue;
    const w = wippe(wurzel), drehY = 1.2 / m;
    w.rotation.set(-HF.nick * x * Math.cos(rel), 0, HF.roll * x * Math.sin(rel));
    _p.set(0, drehY, 0).applyEuler(_e.copy(w.rotation));
    w.position.set(-_p.x - Math.sin(rel) * HF.wanne * x / m, drehY - _p.y - HF.senk * Math.max(0, x) * Math.max(0, Math.sin(f.rohr ?? 0)) / m, -_p.z - Math.cos(rel) * HF.wanne * x / m);
  }
  for (const rohr of [o.rohr, o.fernRohr]) if (rohr) for (const c of rohr.children) { const z0 = (c.userData.hfZ ??= c.position.z); c.position.z = z0 - HF.rohr * s.rohr / m; }
  if (!s.an) o.hf = null;
}

// ---------- Mündung aus dem Modell ----------
// 12.12. Mitte der Mündungsbremse = 25 cm hinter dem vordersten Punkt des Rohrs (Achse +z im Rohrknoten), gemerkt je Knoten
export function rohrSpitze(rohr) {
  if (rohr.userData.spitze !== undefined) return rohr.userData.spitze;
  rohr.updateMatrixWorld(true); const inv = rohr.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), pkte = [];
  rohr.traverse(m => { if (!m.isMesh || !m.geometry?.attributes.position) return; M.multiplyMatrices(inv, m.matrixWorld); const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) pkte.push(v.fromBufferAttribute(P, i).applyMatrix4(M).clone()); });
  if (!pkte.length) return (rohr.userData.spitze = null);
  const zmax = Math.max(...pkte.map(q => q.z)), vorn = pkte.filter(q => q.z > zmax - 0.5), mx = vorn.reduce((a, q) => a + q.x, 0) / vorn.length, my = vorn.reduce((a, q) => a + q.y, 0) / vorn.length;
  return (rohr.userData.spitze = new THREE.Vector3(mx, my, zmax - 0.25));
}

// ---------- Abschuss ----------
const zf = Math.random, jj = () => zf() - 0.5;
// ein Ballen Pulverrauch ab der Mündung: läuft in Richtung (x, y, z) weit m hinaus und bremst, gezogen in diese Richtung (client/rauch.mjs aStreck)
function schwade(pool, art, m, x, y, z, weit, r1, a0, T, s, auf = 0.05 + zf() * zf() * 0.35 * s) {
  const b = 4.4 + zf() * 1.2, v = weit * b, l = HF.streck / (Math.hypot(x, y, z) || 1);
  const q = pool.neu(art, m.x + jj() * 0.3, m.y + jj() * 0.3, m.z + jj() * 0.3, x * v, y * v, z * v, r1 * 0.42, r1, a0, T, b, auf);
  q.sx = x * l; q.sy = y * l; q.sz = z * l;
}
// F: FahrKlient, k: Fahrzeug, m: Mündung, d: Schussrichtung (Vector3, normiert). Ist das Modell da, gilt seine Mündung (die Meldung 'kn' kennt nur eine grobe).
export function haubitzenAbschuss(F, k, m, d) {
  const o = F.dar.objekte.get(k), l = F.fahr.lage(k);
  if (o?.rohr && o.g.visible) {
    o.g.updateMatrixWorld(true); const sp = rohrSpitze(o.rohr);
    if (sp) { const spitze = o.rohr.localToWorld(sp.clone()), richtung = o.rohr.getWorldDirection(new THREE.Vector3()); if (spitze.distanceTo(m) < 9 && richtung.dot(d) > 0.5) { m = spitze; d = richtung; } }
  }
  if (o) rueckStoss(o.hf ??= rueckZustand());
  muendungsFeuer(F, m, d, o?.rohr && o.g.visible ? o.rohr : null);
  druckwelle(F, m, d, l ?? { x: m.x - d.x * 6, z: m.z - d.z * 6, w: Math.atan2(d.x, d.z) });
}

function muendungsFeuer(F, m, d, halter) {
  const sfx = F.sfx, pool = F.rauch.gross, lohe = F.rauch.lohe, V = THREE.Vector3, y0 = F.gelaende.hoeheAn(m.x, m.z, 0);
  const quer = new V(d.z, 0, -d.x).normalize(), vorH = new V(d.x, 0, d.z).normalize(), hoch = new V().crossVectors(d, quer).normalize();
  if (hoch.y < 0) hoch.negate();
  pool.boden = y0; sfx.halter = halter;   // Blitze und Zungen gehen mit Rücklauf und Wanken des Rohrs mit
  const ballM = m.clone().addScaledVector(d, HF.ballVor), glut = F.hfGlut ??= [], hell = HF.tagLicht + (1 - HF.tagLicht) * sfx.nacht();   // am Tag nur ein schwacher Schein, nachts voll
  const lokal = p => halter ? halter.worldToLocal(p.clone()) : p.clone(), spaeter = (t, p, o) => glut.push({ t, halter, p: lokal(p), ...o });
  const G = HF.feuer;
  // greller Kern und Feuerball nach vorn (etwa 5 m), ohne Lücke an die Bremse angesetzt
  sfx.muendungsblitz(m.clone().addScaledVector(d, 0.8 * G), HF.kern, 120 * hell);
  sfx.muendungsblitz(ballM, HF.ball, 90 * hell);
  sfx.feuerzunge(m, d, HF.vorn, 5 * G, { dauer: 0.22 });
  for (let i = 0; i < 7; i++) {
    const c = ballM.clone().addScaledVector(d, jj() * 3 * G).addScaledVector(quer, jj() * 3 * G).addScaledVector(hoch, jj() * 2.6 * G), v = (2 + zf() * 2.5) * G;
    lohe.neu(c.x, c.y, c.z, d.x * v + jj() * 1.8, d.y * v + jj() * 1.8, d.z * v + jj() * 1.8, 1.5 * G, (2.6 + zf()) * G, 0.4 + zf() * 0.15, 3, y0);
  }
  // zwei seitliche Feuerwalzen aus der Mündungsbremse, schräg nach hinten: außen zuerst gesetzt, so liegt der helle Ansatz obenauf
  for (const sgn of [-1, 1]) {
    const q = quer.clone().multiplyScalar(sgn).addScaledVector(vorH, -HF.zurueck).normalize(), N = 11;
    const grund = Math.max(y0, F.gelaende.hoeheAn(m.x + q.x * HF.neigWeit, m.z + q.z * HF.neigWeit, 0));
    const qr = q.clone(); q.y = -Math.tan(seitenNeigung(m.y - grund)); q.normalize();
    qr.y = -Math.tan(seitenNeigung(m.y - grund, HF.rauchQuer, HF.rauchFrei)); qr.normalize();   // der Rauch läuft weiter hinaus, darum etwas flacher
    sfx.feuerzunge(m, q, HF.quer * 0.5, 2 * G, { dauer: 0.2 });
    // ein Ballen am Weg a (m) von der Bremse, um dy angehoben, Halbmesser r; läuft schnell hinaus, bremst und wallt auf
    const ballen = (a, dy, r, T) => {
      const b = 12, v = a * 0.6 * b, x = m.x + q.x * a * 0.4 + jj() * 0.8, z = m.z + q.z * a * 0.4 + jj() * 0.8;
      lohe.neu(x, Math.max(m.y + q.y * a * 0.4 + dy, grund + r * 0.7), z, q.x * v, q.y * v + dy, q.z * v, r * 0.55, r, T, b, y0);
    };
    for (let i = N - 1; i >= 0; i--) {
      const s = i / (N - 1), a = s * (HF.quer - HF.dick), r = 0.7 * G + s ** 0.7 * (HF.dick - 0.7 * G), T = 0.53 - s * 0.08 + zf() * 0.04;
      ballen(a, jj() * 0.3, r * (0.9 + zf() * 0.2), T);
      if (s < 0.35) continue;
      ballen(a + jj(), r * (0.55 + zf() * 0.4), r * (0.6 + zf() * 0.25), T - 0.02);   // oben aufquellende Ballen: hoher, unregelmäßiger Umriss
      if (i % 2) ballen(a + jj(), -r * 0.35, r * (0.55 + zf() * 0.2), T - 0.04);
    }
    // die großen Schwaden: ab der Bremse schmal, nach außen dick und aufquellend (etwa 15 m weit, 6–8 m hoch); bremsen früh, bleiben stehen und steigen langsam
    for (let i = 0; i < HF.nQuer + HF.nFetzen; i++) {
      const fetzen = i >= HF.nQuer, s = fetzen ? zf() : i / (HF.nQuer - 1), streu = fetzen ? 0.35 : 0.12;
      const hub = i % 3 ? 0 : 0.2 * s;   // jeder dritte läuft höher hinaus
      const ex = qr.x + hoch.x * jj() * streu + vorH.x * jj() * streu, ey = qr.y + jj() * streu * 0.8 + hub, ez = qr.z + hoch.z * jj() * streu + vorH.z * jj() * streu;
      schwade(pool, ART.PULVER, m, ex, ey, ez, 0.2 + s * HF.rauchQuer * (fetzen ? 0.85 + zf() * 0.3 : 1), fetzen ? 1 + zf() * 1.4 : 1.2 + Math.sqrt(s) * 3 + zf() * 0.7, (fetzen ? 0.8 : 0.99 - s * 0.1) * HF.rauchDeck, 7.2 + zf() * 2 - s, s, 0.3 + s * 0.45 + zf() * 0.2);
    }
  }
  spaeter(0.09, ballM, { g: 4.1 * G, st: 70 * hell }); spaeter(0.2, ballM.clone().addScaledVector(d, 0.5), { g: 3 * G, st: 45 * hell }); spaeter(0.32, ballM.clone().addScaledVector(d, 0.7), { g: 2.1 * G, st: 25 * hell });
  for (const [a, r] of [[3, 1.8], [1.5, 1.7], [0.4, 1.2]]) lohe.neu(m.x + d.x * a * G, m.y + d.y * a * G, m.z + d.z * a * G, d.x * 2, d.y * 2, d.z * 2, r * 0.7 * G, r * G, 0.45, 3, y0);   // Ansatz an der Bremse
  // die lange, breite Wolke nach vorn entlang des Rohrs
  for (let i = 0; i < HF.nVorn; i++) {
    const s = i / (HF.nVorn - 1), streu = i % 3 ? 0.12 : 0.26;
    schwade(pool, ART.PULVER, m, d.x + jj() * streu, d.y + jj() * streu * 0.8, d.z + jj() * streu, 0.3 + s * HF.rauchVorn, 1.2 + s * 2.6 + zf() * 0.7, (0.95 - s * 0.2) * HF.rauchDeck, 6.8 + zf() * 2.2, s);
  }
  F.blitzen([m.x, m.y - 1.5, m.z], 2.9, 1100 * hell);   // Lichtschein (nachts hell auf Boden und Fahrzeug); r < 3: nur das Licht
  sfx.nvGrell?.(ballM, 1.6);
  sfx.halter = null;
}

// liegt der Punkt unter der Wanne? Dann nichts aufwirbeln
const aufWanne = (l, x, z) => { const dx = x - l.x, dz = z - l.z, s = Math.sin(l.w), c = Math.cos(l.w); return Math.abs(dx * s + dz * c) < HF.wanneHalb[1] && Math.abs(dx * c - dz * s) < HF.wanneHalb[0]; };
function druckwelle(F, m, d, l) {
  const pool = F.rauch.gross, g = F.gelaende;
  for (let i = 0; i < HF.nRing; i++) {   // hoher, dichter Staubring bis etwa 20 m
    const w = (i + zf() * 0.7) / HF.nRing * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), x = l.x + c * HF.ringAb, z = l.z + s * HF.ringAb;
    if (aufWanne(l, x, z)) continue;
    const weg = (HF.ringBis - HF.ringAb) * (i % 2 ? 0.75 + zf() * 0.3 : 0.35 + zf() * 0.35), b = 2.8, v = weg * b, y = g.hoeheAn(x, z, 0), steig = g.hoeheAn(x + c * weg, z + s * weg, 0) - y;
    pool.boden = y - 0.1;
    pool.neu(ART.STAUB, x, y + 0.7, z, c * v, steig * b + 0.2, s * v, 0.9, 2 + zf() * 1.2, 0.84, 2.8 + zf() * 1.5, b, 0.05);
  }
  const plan = F.hfPlan ??= [];   // Dreck, Gras, Laub: wenn die Welle den Ring erreicht
  for (const r of HF.ringe) plan.push({ t: (r - HF.ringAb) / HF.welle, r, x: l.x, z: l.z, w: l.w });
}
// ein Stück Ring: je Untergrund Staub, Gras, Laub, Steinchen oder Matsch hochreißen (Stücke fallen zurück und bleiben liegen)
function aufwirbeln(F, p) {
  const E = F.effekte, D = E.dreck, g = F.gelaende, C = DRECK_FARBEN, n = Math.round(p.r * 1.3), staerke = 1;
  if (!D?.wurf) return;
  for (let i = 0; i < n; i++) {
    const w = (i + zf()) / n * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), r = p.r + jj() * 1.6, x = p.x + c * r, z = p.z + s * r;
    if (aufWanne(p, x, z)) continue;
    const hoehe = E.hoehe ?? ((a, b) => g.hoeheAn(a, b, 0)), y = hoehe(x, z), boden = Math.min(y, hoehe(x + c * 1.2, z + s * 1.2)), u = E.untergrund?.(x, z) ?? 'gras', q = [x, y + 0.05, z];
    const wurf = (k, typ, o) => D.wurf(q, k * staerke, typ, { dir: [c * 0.7, 1.1, s * 0.7], streu: 0.7, boden, ...o });
    if (u === 'wasser') wurf(8, 'tropfen', { v0: 4, gr: 0.03, farben: C.wasser, leben: 1.1, deck: 0.8 });
    else if (u === 'schlamm') { wurf(6, 'tropfen', { v0: 4, gr: 0.035, farben: C.matsch, leben: 1.3 }); wurf(2, 'klumpen', { v0: 3.5, gr: 0.08, farben: C.matsch, leben: 1.6 }); wurf(1, 'schleier', { v0: 3, gr: 0.6, farben: C.matschDunst, leben: 1.6, deck: 0.4 }); }
    else if (u === 'schotter' || u === 'asphalt' || u === 'beton') { wurf(u === 'schotter' ? 5 : 2, 'stein', { v0: 3.5, gr: 0.04, farben: C.schotter, leben: 1.3 }); wurf(2, 'schleier', { v0: 3.5, gr: 0.75, farben: C.steinstaub, leben: 2.4, deck: 0.45 }); wurf(2, 'blatt', { v0: 4, gr: 0.1, farben: C.laub, leben: 2.6 }); }
    else if (u === 'acker') { wurf(7, 'klumpen', { v0: 4, gr: 0.07, farben: C.acker, leben: 1.6 }); wurf(5, 'klumpen', { v0: 4.5, gr: 0.03, farben: C.acker, leben: 1.3 }); wurf(2, 'schleier', { v0: 3.5, gr: 0.8, farben: C.ackerstaub, leben: 2.4, deck: 0.55 }); }
    else {
      const wald = u === 'wald';
      wurf(wald ? 5 : 3, 'blatt', { v0: 6.5, gr: 0.19, farben: C.laub, leben: 2.4 });
      const G = wald ? C.nadeln : E.halmFarben?.(x, z) ?? C.gras; wurf(wald ? 2 : 6, 'halm', { v0: 11, gr: wald ? 0.1 : 0.16, farben: G, leben: 2.8 });   // 23.12. echte Halmlängen (vorher 76 cm)
      if (!wald && i % 3 === 0) wurf(1, 'bueschel', { v0: 5, gr: 0.16, farben: G, leben: 2.4 });
      wurf(1, 'klumpen', { v0: 5, gr: 0.11, farben: wald ? C.walderde : C.erde, leben: 1.6 });
      wurf(1, 'schleier', { v0: 4, gr: 1.3, farben: C.erdstaub, leben: 2.8, deck: 0.6 });
    }
  }
}
// je Bild (client/fahrklient.mjs): Nachglühen und Welle
export function haubitzenSchritt(F, dt) {
  const glut = F.hfGlut, plan = F.hfPlan;
  if (glut) for (let i = glut.length - 1; i >= 0; i--) {
    const e = glut[i]; if ((e.t -= dt) > 0) continue; glut.splice(i, 1);
    if (e.halter) { e.halter.updateWorldMatrix(true, false); e.halter.localToWorld(e.p); }
    F.sfx.halter = e.halter; if (e.q) F.sfx.feuerzunge(e.p, e.q, e.l, e.b, { dauer: 0.16 }); else F.sfx.muendungsblitz(e.p, e.g, e.st); F.sfx.halter = null;
  }
  if (plan) for (let i = plan.length - 1; i >= 0; i--) { const e = plan[i]; if ((e.t -= dt) > 0) continue; aufwirbeln(F, e); plan.splice(i, 1); }
}
