// 0.99.47 Paket D (Gregor 8.12.): begehbare große Industriehallen, zunächst je Seite eine zum Testen (tools/innen_vorbereiten.mjs GROSSHALLEN).
// Aus dem flachen Hallenplan (gemeinsam/innenplan.mjs, halle 'gewerbe') wird: Raumhöhe plan.raumH (8 bis 12 m, nach der Gebäudehöhe), umlaufende Galerie als
// Ebene 1 auf plan.ebH = 4,5 m (plan.og: Außenwände oben, Geländer an der Innenkante, Boden = Umriss ohne Lichthof plan.galerie.hof), lange Treppe im Lichthof
// (unten auf drei Seiten eingefasst, oben Geländer zum Lichthof), Bürotrakt unter der Galerie (Wände 3,2 m mit Durchgang, eigene Decke plan.buero),
// Brückenkran (plan.kran, nur Bild) und Art plan.gross ('lager' | 'waffen' | 'maschinen' | 'montage' | 'werkstatt').
// 0.99.48 (Gregor 8.12.: „Hallen viel größer und höher, die größten haben keine Fenster … von außen wie in echt, innen anders“): mit raumH über der echten
// Gebäudehöhe wird die Halle innen höher als außen (plan.huelleH = Höhe der Außenhaut; client/innenhaus.mjs blendet von draußen alles darüber aus), ebH hebt die Galerie
// (Treppe länger), ohneFenster schließt die Fensteröffnungen, dazu Stützen an den Lichthofkanten (tragen Dach und Kranbahn), Lichtbänder im Dach (plan.oberlicht), zwei Kranbrücken.
// Alles in Weltkoordinaten; die Achsen folgen plan.theta (längste Kante). Ohne passenden Lichthof (sehr verwinkelter Umriss) bleibt es eine hohe Halle ohne Galerie.
import { imPolygon, randAbstand } from './kollision.mjs';
import { hashText } from './zufall.mjs';
import { MOEBEL } from './moebelkatalog.mjs';
const MOEBEL_MASS = new Proxy({}, { get: (_, k) => [MOEBEL[k].b, MOEBEL[k].t] });

export const TOR = { b: 4.0, h: 4.2 };   // 0.99.49 Rolltor statt Haustür (Gregor/code-c7 8.12.: „Hallentüren nicht als öffenbar erkennbar, beim Öffnen geht nichts auf“)
export const GROSS = { ebH: 4.5, galerie: 3, treppeL: 7.5, treppeB: 1.4, gelaender: 1.05, buero: { tief: 6, breit: 9, h: 3.2 }, raum: [6.5, 12], ARTEN: ['lager', 'waffen', 'maschinen', 'montage', 'werkstatt'] };
const r3 = v => Math.round(v * 1000) / 1000;

export function halleAusbauen(plan, { hoehe = 10, art = null, raumH = null, ebH = null, ohneFenster = false, werkstatt = null } = {}) {
  const G = GROSS, C0 = Math.cos(plan.theta ?? 0), S0 = Math.sin(plan.theta ?? 0);
  let C = C0, S = S0;
  const lokV = (x, z) => [x * C + z * S, -x * S + z * C], weltV = (u, v) => [r3(u * C - v * S), r3(u * S + v * C)];
  let lr = plan.ring.map(p => lokV(p[0], p[1])), us = lr.map(p => p[0]), vs = lr.map(p => p[1]);
  if (Math.max(...vs) - Math.min(...vs) > Math.max(...us) - Math.min(...us)) { C = -S0; S = C0; lr = plan.ring.map(p => lokV(p[0], p[1])); us = lr.map(p => p[0]); vs = lr.map(p => p[1]); }   // u = lange Achse
  const U0 = Math.min(...us), U1 = Math.max(...us), V0 = Math.min(...vs), V1 = Math.max(...vs);
  plan.gross = art ?? G.ARTEN[hashText(plan.id) % G.ARTEN.length];
  plan.huelleH = r3(Math.max(3, hoehe - 1.2));
  plan.raumH = r3(raumH ?? Math.min(G.raum[1], Math.max(G.raum[0], hoehe - 1.2)));
  for (const w of plan.waende) if (w.aus) { w.h = plan.raumH; if (ohneFenster) w.oe = w.oe.filter(o => o[4] !== 'fenster'); }
  if (ohneFenster) plan.fenster = [];
  torBauen(plan);
  const drin = (u, v, rand) => { const [x, z] = weltV(u, v); return imPolygon(plan.ring, x, z) && randAbstand(plan.ring, x, z) >= rand; };
  // Lichthof: größtes Rechteck (1-m-Raster), dessen Punkte alle mindestens die Galeriebreite vom Umriss entfernt im Haus liegen (auch L-förmige Hallen)
  const ok = new Map(), gut = (u, v) => { const k = u + ',' + v; if (!ok.has(k)) ok.set(k, drin(u, v, G.galerie - 0.2)); return ok.get(k); };
  let hof = null, best = 0;
  const nu = Math.floor(U1 - U0), nv = Math.floor(V1 - V0);
  for (let i = 0; i <= nv; i++) for (let j = i + 6; j <= nv; j++) {
    let lauf = 0;
    for (let k = 0; k <= nu + 1; k++) {
      let spalte = k <= nu; for (let q = i; q <= j && spalte; q++) spalte = gut(U0 + k, V0 + q);
      if (spalte) { lauf++; continue; }
      const L = lauf - 1, A = L * (j - i); lauf = 0;
      if (L >= Math.max(G.treppeL, (ebH ?? G.ebH) / 0.6) + 6 && A > best) { best = A; hof = { a: U0 + k - 1 - L, b: U0 + k - 1, c: V0 + i, d: V0 + j }; }
    }
  }
  if (!hof) return plan;
  const { a, b, c, d } = hof, eb = ebH ?? G.ebH, T = Math.max(G.treppeL, r3(eb / 0.6)), B = G.treppeB;
  plan.kran = { a: weltV(a - 1, c - 0.5), b: weltV(b + 1, c - 0.5), c: weltV(a - 1, d + 0.5), d: weltV(b + 1, d + 0.5), y: r3(plan.raumH - 0.9), t: 0.3 + (hashText(plan.id + 'k') % 40) / 100, seil: r3(Math.min(8, plan.raumH * 0.4)), ...(b - a > 60 ? { t2: 0.75 + (hashText(plan.id + 'k2') % 15) / 100 } : {}) };   // Kranbahn über den Galeriekanten
  plan.ebH = eb;
  plan.galerie = { hof: [weltV(a, c), weltV(b, c), weltV(b, d), weltV(a, d)] };
  // Treppe im Lichthof an der langen Kante c, oben an der kurzen Kante b
  const tm = b - T / 2, tv = c + B / 2 + 0.05, [tx, tz] = weltV(tm, tv), ux = r3(C), uz = r3(S);
  plan.treppe = { x: tx, z: tz, w: r3(((Math.atan2(ux, uz) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)), ux, uz, L: T, B, h: eb, raum: 0, unten: weltV(b - T, tv), oben: weltV(b, tv), einstieg: weltV(b - T + 0.75, tv) };
  const wand = (u0, v0, u1, v1, h, dd = 0.12, oe = []) => ({ a: weltV(u0, v0), b: weltV(u1, v1), d: dd, aus: false, oe, h });
  // unten: Treppe auf drei Seiten eingefasst (nur von unten zu betreten)
  plan.waende.push(wand(b - T + 1.6, c + B + 0.12, b, c + B + 0.12, eb), wand(b - T + 1.6, c - 0.06, b, c - 0.06, eb), wand(b + 0.06, c - 0.06, b + 0.06, c + B + 0.12, eb));
  // Bürotrakt unter der Galerie am anderen Ende (Ecke a/d), an die Außenwände geschoben, wenn er in den Umriss passt
  const o = G.buero, bis = (u, v, du, dv) => { let t = 0; while (t < 12 && drin(u + du * (t + 0.5), v + dv * (t + 0.5), 0.05)) t += 0.5; return t; };
  const wu = bis(a, d - 2, -1, 0), wv = bis(a + 2, d, 0, 1), bu0 = a - wu, bu1 = bu0 + o.tief, bv1 = d + wv, bv0 = bv1 - o.breit;
  if (wu >= 1 && wv >= 1 && drin(bu1, bv0, 0.3) && drin(bu0 + 0.5, bv0, 0) && drin(bu1, bv1 - 0.5, 0) && bu1 < b - T - 2) {
    const tuerU = Math.min(2.6, o.tief - 1.6);
    plan.waende.push(wand(bu0 - 0.2, bv0, bu1, bv0, o.h, 0.15, [[tuerU, tuerU + 1.1, 0, 2.1, 'tuer']]), wand(bu1, bv0, bu1, bv1 + 0.2, o.h, 0.15, [[1.2, 2.4, 0.9, 2.0, 'fenster']]));
    plan.buero = { ring: [weltV(bu0, bv0), weltV(bu1, bv0), weltV(bu1, bv1), weltV(bu0, bv1)], h: o.h };
  }
  // Was unter der Treppe, im Büro oder im Weg steht, kommt weg (Möbel mit ihren Behältern, Zombieplätze)
  const lokP = (x, z) => lokV(x, z), frei = (x, z, rand = 1.2) => {
    const [u, v] = lokP(x, z);
    if (u > b - T - rand && u < b + 0.3 + rand && v > c - 0.3 - rand && v < c + B + 0.3 + rand) return false;
    if (plan.buero && u > bu0 - rand && u < bu1 + rand && v > bv0 - rand && v < bv1 + rand) return false;
    return true;
  };
  const weg = new Set(plan.moebel.filter(m => !frei(m.x, m.z)).map(m => m.x + ',' + m.z));
  plan.moebel = plan.moebel.filter(m => !weg.has(m.x + ',' + m.z));
  plan.behaelter = plan.behaelter.filter(q => !weg.has(q.x + ',' + q.z) && frei(q.x, q.z));
  plan.zombiePlaetze = plan.zombiePlaetze.filter(p => frei(p[0], p[1], 0.5));
  // 0.99.48 Stützen (0,45 m) an den Lichthofkanten alle ~12 m, durchgehend bis unters Dach (auf der Galerie als eigene Wandstücke); nicht an Treppe und Büro
  const stuetzen = [];
  if (raumH) {
    const S2 = 0.225, sto = (u, v) => { if (u > b - T - 1 && v < c + B + 1.5) return; if (plan.buero && u < bu1 + 1 && v > bv0 - 1) return; stuetzen.push([u, v]); };
    const reihe = (l0, l1, f) => { const n = Math.max(1, Math.round((l1 - l0) / 12)); for (let i = 0; i <= n; i++) f(l0 + (l1 - l0) * i / n); };
    reihe(a, b, u => { sto(u, c - S2 - 0.05); sto(u, d + S2 + 0.05); }); reihe(c, d, v => { sto(a - S2 - 0.05, v); sto(b + S2 + 0.05, v); });
    for (const [u, v] of stuetzen) plan.waende.push({ ...wand(u - S2, v, u + S2, v, plan.raumH, 0.45), st: true });   // st: Stütze (eigene Farbe, client/innenhaus.mjs)
    plan.stuetzen = stuetzen.map(([u, v]) => weltV(u, v));
    // Lichtbänder quer zur Halle alle 10 m (nur Bild)
    plan.oberlicht = [];
    for (let u = U0 + 5; u < U1 - 3; u += 10) {
      let v0 = V0 + 0.5, v1 = V1 - 0.5; while (v0 < v1 && !drin(u, v0, 1)) v0 += 0.5; while (v1 > v0 && !drin(u, v1, 1)) v1 -= 0.5;
      if (v1 - v0 > 4) plan.oberlicht.push([weltV(u, v0), weltV(u, v1)]);
    }
  }
  const nahStuetze = (x, z, r = 1.0) => (plan.stuetzen ?? []).some(p => Math.hypot(p[0] - x, p[1] - z) < r);
  if (plan.stuetzen) {
    const weg2 = new Set(plan.moebel.filter(m => nahStuetze(m.x, m.z, 1.4)).map(m => m.x + ',' + m.z));
    plan.moebel = plan.moebel.filter(m => !weg2.has(m.x + ',' + m.z)); plan.behaelter = plan.behaelter.filter(q => !weg2.has(q.x + ',' + q.z));
    plan.zombiePlaetze = plan.zombiePlaetze.filter(p => !nahStuetze(p[0], p[1], 0.8));
  }
  const ausst = ausstatten({ plan, weltV, lokV, drin, a, b, c, d, T, B, U0, U1, V0, V1, C, S, buero: plan.buero ? [bu0, bu1, bv0, bv1] : null, stuetzen, werkstatt });
  if (plan.buero) { const [x, z] = weltV((bu0 + bu1) / 2, (bv0 + bv1) / 2); plan.moebel.push({ art: 'schreibtisch', x, z, w: r3(Math.atan2(C, S)) }); }
  // oben: Galerie
  const aussenOben = plan.waende.filter(w => w.aus).map(w => ({ a: w.a, b: w.b, d: w.d, aus: true, oe: [], h: r3(plan.raumH - eb) }));
  for (const [u, v] of stuetzen) aussenOben.push({ ...wand(u - 0.225, v, u + 0.225, v, r3(plan.raumH - eb), 0.45), st: true });
  const GL = G.gelaender, lueckeV = c + B + 0.15;
  const gel = [wand(a, c, b, c, GL, 0.08), wand(a, d, b, d, GL, 0.08), wand(a, c, a, d, GL, 0.08), wand(b, lueckeV, b, d, GL, 0.08), wand(b - T * 0.75, c + B + 0.12, b, c + B + 0.12, GL, 0.08)].map(w => ({ ...w, gel: true }));   // 0.99.49 Rohrgeländer (durchsichtig, client/innenhaus.mjs)
  const [mx, mz] = weltV((U0 + U1) / 2, (V0 + V1) / 2);
  plan.og = { yf: r3(plan.yf + eb), waende: [...aussenOben, ...gel], tueren: [], raeume: [{ typ: 'galerie', flaeche: 0, x: mx, z: mz, polys: [plan.ring] }], moebel: [], behaelter: [], fenster: [], eingang: weltV(b + 1, c + B / 2), zombiePlaetze: [], verstecke: [], geheim: [], warnungen: [] };
  plan.og.moebel = ausst.oben;
  return plan;
}

// Liegt (x, z) im Lichthof (dort ist auf Ebene 1 kein Boden)?
export function imHof(plan, x, z) { return !!plan.galerie && imPolygon(plan.galerie.hof, x, z); }

// 0.99.49 (Gregor 8.12.: „Keine Holzkisten oder Regale, alles Kunststoff oder Metall … im Feindgebiet sollen N-Panzer repariert, im BW-Gebiet deutsche Fahrzeuge gewartet werden“,
// Waffendepot modern). Aufbau nach dem Materialfluss (Fabrikplanung): am Tor Wareneingang (Gitterboxen, Kunststoffkisten, Stapler), an den Längswänden unter der Galerie
// Palettenregale aus Stahl, Werkbänke, Reifen- und Kettenlager; im Lichthof Werkstattboxen beiderseits einer gelb markierten Mittelgasse: Fahrzeug (plan.fahrzeuge, Bild im
// Client; Kollision 'fz_platz'), Arbeitsbühne, Werkzeugwagen, bei manchen der Turm auf einem Turmbock, das Triebwerk (Powerpack) davor oder der Turm am Kranhaken. Depot:
// Waffenschränke, Waffengestelle, Munitionskisten. Galerie: Spinde und Schaltschränke. Bodenmarkierung plan.markierung [[ax, az, bx, bz, farbe]].
export const WERKSTATT = { bw: ['puma', 'boxer', 'leopard', 'marder', 'unimog', 'puma'], n: ['t80', 'btr82', 't80', 'kamaz', 't80', 'btr82'], turm: new Set(['puma', 'leopard', 'marder', 't80']), rad: new Set(['boxer', 'unimog', 'btr82', 'kamaz']) };
function ausstatten(K) {
  const { plan, weltV, lokV, drin, a, b, c, d, T, B, C, S, buero, stuetzen } = K, art = plan.gross, seite = K.werkstatt;
  const belegt = [], moebel = [], oben = [], markierung = [], fahrzeuge = [];
  const [eu, ev] = plan.eingang ? lokV(plan.eingang[0], plan.eingang[1]) : [a, c];
  const W = { pv: Math.atan2(-S, C), mv: Math.atan2(S, -C), pu: Math.atan2(C, S), mu: Math.atan2(-C, -S) };   // Blickrichtung +v, −v, +u, −u als Weltwinkel
  const masse = (m, blick) => { const k = MOEBEL_MASS[m]; return blick === 'pv' || blick === 'mv' ? [k[0] / 2, k[1] / 2] : [k[1] / 2, k[0] / 2]; };
  const frei = (u0, u1, v0, v1, abstand) => {
    for (const [p, q] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1], [(u0 + u1) / 2, (v0 + v1) / 2]]) if (!drin(p, q, 0.25)) return false;
    if (u1 > b - T - 3 && u0 < b + 0.6 && v0 < c + B + 1.6 && v1 > c - 0.6) return false;   // Treppe und ihr Fuß
    if (buero && u0 < buero[1] + 1.5 && u1 > buero[0] - 0.5 && v1 > buero[2] - 1.5 && v0 < buero[3] + 0.5) return false;
    if (Math.max(u0 - eu, eu - u1, 0) ** 2 + Math.max(v0 - ev, ev - v1, 0) ** 2 < 7.5 ** 2) return false;   // vor dem Tor frei
    for (const [su, sv] of stuetzen) if (su > u0 - 0.5 && su < u1 + 0.5 && sv > v0 - 0.5 && sv < v1 + 0.5) return false;
    for (const r of belegt) if (u0 < r[1] + abstand && u1 > r[0] - abstand && v0 < r[3] + abstand && v1 > r[2] - abstand) return false;
    return true;
  };
  const setze = (m, u, v, blick, { abstand = 0.5, v: vari, liste = moebel, pruefen = true } = {}) => {
    const [hu, hv] = masse(m, blick);
    if (pruefen && !frei(u - hu, u + hu, v - hv, v + hv, abstand)) return false;
    belegt.push([u - hu, u + hu, v - hv, v + hv]);
    const [x, z] = weltV(u, v); liste.push({ art: m, x, z, w: r3(W[blick]), ...(vari ? { v: vari } : {}) }); return true;
  };
  const strich = (u0, v0, u1, v1, farbe) => { const p = weltV(u0, v0), q = weltV(u1, v1); markierung.push([p[0], p[1], q[0], q[1], farbe]); };
  const rahmen = (u0, u1, v0, v1, farbe) => { strich(u0, v0, u1, v0, farbe); strich(u1, v0, u1, v1, farbe); strich(u1, v1, u0, v1, farbe); strich(u0, v1, u0, v0, farbe); };
  const n = (i, mod) => (hashText(plan.id + ':' + i) % mod);
  // Außenwand unterhalb (r = -1, von c aus) bzw. oberhalb (r = 1, von d aus) an der Stelle u: v der Wandinnenseite
  const wandV = (u, r) => { let v = r < 0 ? c : d; for (let i = 0; i < 60 && drin(u, v + r * 0.1, 0.12); i++) v += r * 0.1; return v; };
  // 1) Längswände unter der Galerie: Regale (Lager/Depot dicht, Werkstatt im Torbereich), dazwischen Werkbänke, Reifen-, Kettenlager, Spinde
  const reihe = (r, blick, nr) => {
    for (let u = a - 2, i = 0; u < b + 2; i++) {
      const vv = t => wandV(u + 1.35, r) - r * (t / 2 + 0.08);
      const nahTor = Math.abs(u - eu) < 30, lager = art === 'lager' || art === 'waffen' || nahTor;
      const wahl = lager ? (i % 4 === 3 ? null : 'stahlregal') : ['werkbank_stahl', 'reifenregal', 'spind_stahl', 'kettenstapel', 'werkbank_stahl', 'ibc', 'schaltschrank', 'stahlfass'][(i + nr) % 8];
      if (art === 'waffen' && i % 3 === 1) { if (setze('waffenschrank', u, vv(MOEBEL_MASS.waffenschrank[1]), blick)) setze('waffenschrank', u + 1.1, vv(MOEBEL_MASS.waffenschrank[1]), blick, { abstand: 0.05 }); u += 2.6; continue; }
      if (!wahl) { u += 2.4; continue; }
      const k = MOEBEL_MASS[wahl], vari = wahl === 'stahlregal' ? ['stahlregal', 'stahlregal_b', 'stahlregal_c'][n(nr * 100 + i, 3)] : null;
      if (setze(wahl, u + k[0] / 2, vv(k[1]), blick, { abstand: 0.1, v: vari })) u += k[0] + (lager ? 0.05 : 0.9); else u += 1;
    }
  };
  reihe(-1, 'pv', 0); reihe(1, 'mv', 3);
  // 2) Lichthof: Mittelgasse (6 m) mit Werkstattboxen zu beiden Seiten (Lager/Depot: Regalreihen und Munition statt Fahrzeugen)
  const mv = (c + d) / 2, breit = d - c, fzListe = WERKSTATT[seite] ?? null;
  if (fzListe && breit < 16 && breit >= 6.5) {
    // schmaler Lichthof (N-Halle): Fahrzeuge längs in der Mitte, Turm am Kranhaken
    let i = 0;
    for (let u = a + 5; u < b && fahrzeuge.length < 2; u += 1) {
      if (!frei(u - 4.2, u + 4.2, mv - 2.3, mv + 2.3, 0.3)) continue;
      const fz = fzListe[i % fzListe.length], uc = u, turmArt = WERKSTATT.turm.has(fz) && plan.kran && !i ? 'haken' : 'drauf', [x, z] = weltV(uc, mv);
      fahrzeuge.push({ art: fz, x, z, w: r3(W.pu), turm: turmArt }); moebel.push({ art: 'fz_platz', x, z, w: r3(W.pu) }); belegt.push([uc - 4.2, uc + 4.2, mv - 2.3, mv + 2.3]);
      rahmen(uc - 4.8, uc + 4.8, mv - 2.9, mv + 2.9, 'gelb');
      if (turmArt === 'haken') { plan.kran.t = r3((uc - (a - 1)) / (b - a + 2)); plan.kran.q = r3((mv - (c - 0.5)) / (d - c + 1)); plan.kran.haken = true; }
      setze('werkzeugwagen', uc, mv + 3.4, 'mv', { abstand: 0.2 }); setze('kettenstapel', uc + 2, mv - 3.4, 'pv', { abstand: 0.2 });
      i++; u += 10;
    }
  }
  if (fzListe && breit >= 16) {
    strich(a + 1, mv - 3, b - T - 4, mv - 3, 'gelb'); strich(a + 1, mv + 3, b - T - 4, mv + 3, 'gelb');
    const torEnde = Math.abs(eu - a) < Math.abs(eu - b) ? 'a' : 'b';
    const start = torEnde === 'a' ? a + 16 : a + 6, ende = torEnde === 'b' ? b - Math.max(16, T + 6) : b - T - 6;
    let i = 0, kranGesetzt = false;
    for (let u = start; u + 5 < ende && fahrzeuge.length < (art === 'waffen' ? 4 : 8); u += 13) for (const seiteV of [-1, 1]) {
      const vc = mv + seiteV * (3 + 5.2), blick = seiteV < 0 ? 'pv' : 'mv', fz = fzListe[i % fzListe.length];
      if (!frei(u - 2.2, u + 2.2, vc - 4, vc + 4, 0.3)) continue;
      const turmArt = WERKSTATT.turm.has(fz) ? (!kranGesetzt && plan.kran ? 'haken' : n(i, 3) === 0 ? 'bock' : 'drauf') : 'drauf';
      const [x, z] = weltV(u, vc); fahrzeuge.push({ art: fz, x, z, w: r3(W[blick]), turm: turmArt });
      belegt.push([u - 2.2, u + 2.2, vc - 4, vc + 4]); moebel.push({ art: 'fz_platz', x, z, w: r3(W[blick]) });
      rahmen(u - 3.4, u + 3.4, vc - 4.6, vc + 4.6, 'gelb');
      if (turmArt === 'haken') { kranGesetzt = true; plan.kran.t = r3((u - (a - 1)) / (b - a + 2)); plan.kran.q = r3((vc - (c - 0.5)) / (d - c + 1)); plan.kran.haken = true; }
      if (turmArt === 'bock') { if (setze('turmbock', u + 4.6, vc, blick, { abstand: 0.2 })) { const [bx, bz] = weltV(u + 4.6, vc); fahrzeuge.at(-1).bock = [bx, bz]; } else fahrzeuge.at(-1).turm = 'drauf'; }
      setze('arbeitsbuehne', u - 4.3, vc, seiteV < 0 ? 'pu' : 'mu', { abstand: 0.2 });
      setze('werkzeugwagen', u + 2.9, vc + seiteV * 2.5, blick, { abstand: 0.2 });
      if (n(i, 2) === 0) setze('powerpack', u, vc - seiteV * 5.6, blick, { abstand: 0.2 });   // ausgebautes Triebwerk zur Gasse hin
      if (WERKSTATT.rad.has(fz)) setze('reifenregal', u + 3.2, vc + seiteV * 4.3, blick, { abstand: 0.1 });
      i++;
    }
    // Wareneingang am Torende: Gitterboxen, Kunststoffkisten, Stapler, Fässer
    const u0 = torEnde === 'a' ? a + 2 : b - T - 14;
    for (let j = 0; j < 14; j++) { const uu = u0 + (j % 7) * 1.6, vv = mv + (j < 7 ? -6 : 6) + (j % 2) * 0.2; setze(j % 3 === 2 ? 'klt_stapel' : 'gitterbox', uu, vv, 'pv', { abstand: 0.15 }); }
    setze('stapler', u0 + 6, mv, torEnde === 'a' ? 'pu' : 'mu', { abstand: 0.5 });
  } else {
    // Lager / Depot ohne Werkstatt: Regalreihen quer im Lichthof, Gänge 3 m
    for (let u = a + 1.5, j = 0; u < b - 1; u += 4.2, j++) for (let v = c + 1.5; v < d - 1; v += 2.8) {
      if (art === 'waffen' && j % 3 === 2) { setze(n(j * 50 + v | 0, 2) ? 'munkisten' : 'waffengestell', u, v + 0.6, 'pu', { abstand: 0.3 }); continue; }
      setze('stahlregal', u, v + 1.35, 'pu', { abstand: 0.05, v: ['stahlregal', 'stahlregal_b', 'stahlregal_c'][n(j * 31 + Math.round(v), 3)] });
    }
  }
  // Depot: Munitionskisten und Waffengestelle im Torbereich, rote Brandschutzzone
  if (art === 'waffen') {
    let m = 0; for (let j = 0; j < 30 && m < 10; j++) { const uu = (Math.abs(eu - a) < Math.abs(eu - b) ? a + 2 : b - T - 12) + (j % 6) * 1.6, vv = (c + d) / 2 + (Math.floor(j / 6) - 2) * 1.4; if (setze(j % 4 === 3 ? 'waffengestell' : 'munkisten', uu, vv, 'pv', { abstand: 0.2 })) m++; }
  }
  // Feuerlöscher an den Stützen (Deko, ohne Platzprüfung)
  stuetzen.forEach(([su, sv], j) => { if (j % 2 === 0) { const [x, z] = weltV(su, sv + (sv < (c + d) / 2 ? 0.35 : -0.35)); moebel.push({ art: 'feuerloescher', x, z, w: r3(sv < (c + d) / 2 ? W.pv : W.mv) }); } });
  // 3) Galerie: Spinde und Schaltschränke an der Außenwand (Ebene 1)
  if (plan.galerie) for (let u = a + 2, j = 0; u < b - 2; u += 7, j++) {
    const wahl = j % 3 === 2 ? 'schaltschrank' : 'spind_stahl', t = MOEBEL_MASS[wahl][1];
    for (const [vv, blick] of [[wandV(u, -1) + t / 2 + 0.08, 'pv'], [wandV(u, 1) - t / 2 - 0.08, 'mv']]) if (drin(u, vv, 0.05) && Math.abs(vv - (vv < c ? c : d)) > 1.2 && !(u > b - T - 1 && vv < c)) { const [x, z] = weltV(u, vv); oben.push({ art: wahl, x, z, w: r3(W[blick]) }); }
  }
  plan.fahrzeuge = fahrzeuge; plan.markierung = markierung;
  // die Holzausstattung des flachen Hallenplans (Kisten, Holzregale, Paletten) weicht; nur das Büro behält seinen Schreibtisch (kommt danach)
  plan.moebel = moebel; plan.behaelter = []; plan.zombiePlaetze = plan.zombiePlaetze.filter(p => { const [u, v] = lokV(p[0], p[1]); return !belegt.some(r => u > r[0] - 0.5 && u < r[1] + 0.5 && v > r[2] - 0.5 && v < r[3] + 0.5); });
  return { oben };
}

// 0.99.49 Rolltor: die Haustür der Halle wird 4 m breit und 4,2 m hoch (Öffnung in der Außenwand, Türstück so breit); plan.tor für das Bild (client/innenhaus.mjs:
// Lamellenpanzer mit gelb-schwarzem Rahmen, fährt beim Öffnen hoch; die Außenhaut ist dort ausgespart). Zu kurze Wand: bleibt eine Tür.
function torBauen(plan) {
  const ht = plan.tueren.find(t => t.haus); if (!ht) return;
  let best = null, bd = 1.5;
  for (const w of plan.waende) {
    if (!w.aus) continue;
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, s = (ht.x - w.a[0]) * ux + (ht.z - w.a[1]) * uz, q = Math.abs(-(ht.x - w.a[0]) * uz + (ht.z - w.a[1]) * ux);
    const i = w.oe.findIndex(o => o[4] === 'tuer' && s > o[0] - 0.3 && s < o[1] + 0.3);
    if (i >= 0 && q < bd) { bd = q; best = { w, i, L, s }; }
  }
  if (!best || best.L < TOR.b + 1) return;
  const { w, i, L } = best, s = Math.min(L - TOR.b / 2 - 0.4, Math.max(TOR.b / 2 + 0.4, best.s)), u0 = s - TOR.b / 2, u1 = s + TOR.b / 2;
  if (w.oe.some((o, j) => j !== i && o[0] < u1 + 0.3 && o[1] > u0 - 0.3)) return;   // andere Öffnung im Weg
  w.oe[i] = [r3(u0), r3(u1), 0, TOR.h, 'tuer'];
  const ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L, verschub = s - best.s;
  ht.x = r3(ht.x + ux * verschub); ht.z = r3(ht.z + uz * verschub); ht.b = TOR.b;
  plan.tor = { id: ht.id, x: ht.x, z: ht.z, nx: ht.nx, nz: ht.nz, b: TOR.b, h: TOR.h };
}
