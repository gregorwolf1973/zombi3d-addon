// Ansichten für tools/pruefen_optik.mjs (je Modus eine Funktion)
import path from 'node:path';

const imPoly = (pg, x, z) => { let d = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) d = !d; return d; };

// feste Räume: je Zustand ein Haus nahe am Start, darin Küche, Wohnzimmer, Schlafzimmer, Bad (was da ist)
export function raumAnsichten({ r, inn, kol }, nur = null) {
  const start = r.welt.start[0], aus = [], zustaende = ['bewohnt', 'gepluendert', 'ausgebrannt', 'verbarrikadiert', 'lager'];
  for (const z of zustaende) {
    if (nur && !nur.includes(z)) continue;
    const kand = inn.haeuser.map((h, k) => ({ h, k, d: Math.hypot(h.plan.eingang[0] - start.x, h.plan.eingang[1] - start.z) })).filter(({ h }) => h.plan.zustand === z)
      .map(e => ({ ...e, arten: new Set(e.h.plan.raeume.map(q => q.typ)).size })).sort((a, b) => b.arten - a.arten || a.d - b.d);
    const e = kand[0]; if (!e) continue;
    const typen = z === 'bewohnt' ? ['kueche', 'wohnzimmer', 'schlafzimmer', 'bad'] : z === 'lager' ? ['halle', 'halle'] : ['kueche', 'wohnzimmer'];
    const benutzt = new Set(); let halle = 0;
    for (const typ of typen) {
      let ri = e.h.plan.raeume.findIndex((q, i) => !benutzt.has(i) && (q.typ === typ || (typ === 'kueche' && q.typ === 'wohnkueche')));
      if (typ === 'halle') ri = 0;
      if (ri < 0) ri = e.h.plan.raeume.findIndex((q, i) => !benutzt.has(i) && q.typ !== 'flur');
      if (ri < 0) continue; benutzt.add(ri);
      const raum = e.h.plan.raeume[ri], drin = (x, zz) => raum.polys.some(pg => imPoly(pg, x, zz));
      const moebel = e.h.plan.moebel.filter(m => drin(m.x, m.z) && !['teppich', 'fussmatte'].includes(m.art));
      if (!moebel.length) continue;
      const frei = [];
      const xs = raum.polys.flat().map(p => p[0]), zs = raum.polys.flat().map(p => p[1]);
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.2) for (let zz = Math.min(...zs); zz <= Math.max(...zs); zz += 0.2) if (drin(x, zz) && inn.hausAn(x, zz) === e.k && !kol.blockiert(x, zz, 0.35, 0)) frei.push([x, zz]);
      if (!frei.length) continue;
      // Standpunkt mit dem besten Überblick: viele Möbel in 1,6–5 m
      let best = null;
      const mx = moebel.reduce((s, m) => s + m.x, 0) / moebel.length, mz = moebel.reduce((s, m) => s + m.z, 0) / moebel.length;
      for (const [x, zz] of frei) {
        const yaw = Math.atan2(x - mx, zz - mz), v = [-Math.sin(yaw), -Math.cos(yaw)];
        let w = 0; for (const m of moebel) { const dx = m.x - x, dz = m.z - zz, d = Math.hypot(dx, dz); if (d > 1.3 && d < 6 && (dx * v[0] + dz * v[1]) / d > 0.75 && kol.sichtfrei(x, zz, x + dx * 0.7, zz + dz * 0.7, 0, 0)) w += 1 - Math.abs(d - 2.6) * 0.12; }
        w += Math.min(Math.hypot(x - mx, zz - mz), 3) * 0.2;
        if (!best || w > best.w) best = { x, z: zz, w, yaw };
      }
      aus.push({ name: `${z}_${typ === 'halle' ? 'halle' + (++halle) : typ}`, haus: e.h.nr, k: e.k, x: best.x, z: best.z, yaw: typ === 'halle' && halle === 2 ? best.yaw + 1.7 : best.yaw });
    }
  }
  return aus;
}

async function stellen({ A, la, sleep, frames }, a, pitch = 0.42, warten = 1300) {
  la.x = a.x; la.z = a.z; la.ebene = 0; la.queue.length = 0;
  await A.ev(`(() => { const s = __z3d.steuerung; s.egoModus = true; s.yaw = ${a.yaw}; s.pitch = ${pitch}; })()`);
  await sleep(warten); await frames(3);
}

export async function moebel(t) {
  const { A, la, shot, sleep, frames, NUR } = t, liste = raumAnsichten(t, NUR);
  for (const a of liste) {
    await A.ev('__z3d.tagNacht.festsetzen(13)'); la.lampe = false; await stellen(t, a); await sleep(500); await shot(`moebel_${a.name}_tag`);
    if (!la.inv.zaehle('taschenlampe')) la.inv.hinzu('taschenlampe', 1);
    await A.ev('__z3d.tagNacht.festsetzen(23.5)'); await sleep(2200); await frames(3); await shot(`moebel_${a.name}_nacht`);
    la.lampe = true; await sleep(1500); await frames(3); await shot(`moebel_${a.name}_nacht_lampe`); la.lampe = false;
  }
  console.log('ANSICHTEN', JSON.stringify(liste.map(a => [a.name, a.haus])));
}

export async function messen(t) {
  const { A, NUR, messen: m } = t, werte = [], liste = raumAnsichten(t, NUR);
  for (const stufe of ['mittel', 'hoch']) {
    await A.ev(`__z3d.szene.qualitaetSetzen('${stufe}')`);
    for (const a of liste.filter((_, i) => i % 2 === 0)) { await stellen(t, a); werte.push({ stufe, ansicht: a.name, ...(await m(4)) }); }
  }
  console.log('WERTE', JSON.stringify(werte));
}

// alle Möbelmodelle nebeneinander im Freien (Tageslicht), je Zustand ein Bild je Reihe
export async function katalog({ A, shot, sleep, frames, bild, NUR }) {
  await bild(1600, 1000);
  await A.ev('__z3d.tagNacht.festsetzen(12)');
  const info = await A.ev(`(async () => {
    const M = await import('./innenmodelle.mjs'), K = await import('../gemeinsam/moebelkatalog.mjs'), THREE = await import('three');
    const modelle = await M.moebelLaden(), T = __z3d, liste = [], gesehen = new Set();
    for (const [art, k] of Object.entries(K.MOEBEL)) for (const v of k.varianten ?? [k.modell]) { if (gesehen.has(v) || !modelle.has(v)) continue; gesehen.add(v); liste.push({ art, v }); }
    T.kat = { M, modelle, liste, THREE, z: null }; return liste.map(e => e.v);
  })()`);
  const SPALTEN = 6, REIHEN = 4, je = SPALTEN * REIHEN;
  for (const zustand of NUR ?? ['bewohnt', 'gepluendert', 'ausgebrannt']) for (let s = 0; s * je < info.length; s++) {
    if (zustand !== 'bewohnt' && s > 1) break;
    await A.ev(`(async () => {
      const T = __z3d, K = T.kat, y = 120;
      if (K.z) for (const t of K.z.teile.values()) for (const q of t.teile) { T.szene.scene.remove(q.mesh); }
      const l = K.liste.slice(${s * je}, ${(s + 1) * je}).map((e, i) => ({ ...e, haus: 0, x: (i % ${SPALTEN}) * 2.5 - 6.25, z: Math.floor(i / ${SPALTEN}) * 2.7 - 4, w: 0.6 }));
      K.z = new K.M.MoebelZeichner(T.szene.scene, K.modelle, l, [y], [${JSON.stringify(zustand)}], 8); K.z.setzen(new Set([0]));
      if (!K.boden) { K.boden = new K.THREE.Mesh(new K.THREE.PlaneGeometry(30, 24).rotateX(-Math.PI / 2), new K.THREE.MeshStandardMaterial({ color: 0x77726a })); K.boden.position.y = y - 0.01; K.boden.receiveShadow = true; T.szene.scene.add(K.boden); }
      T.kameraFrei = true; const c = T.szene.kamera; c.position.set(0, y + 6.4, 8.6); c.lookAt(0, y + 0.1, 0); c.fov = 52; c.updateProjectionMatrix(); T.szene.sonneFolgt(0, y, 0);
      document.querySelectorAll('body > *:not(#cv)').forEach(e => e.style.visibility = 'hidden');
    })()`);
    await sleep(900); await frames(4); await shot(`katalog_${zustand}_${s + 1}`);
  }
}

// Eckkarte in allen Zoomstufen: Rechner, Handy quer und hochkant, klein und groß
export async function karte({ A, la, shot, sleep, bild }) {
  await A.ev('__z3d.tagNacht.festsetzen(13)');
  for (const [name, b, h, touch] of [['pc', 1280, 720, false], ['quer', 844, 390, true], ['hoch', 390, 844, true]]) {
    await bild(b, h, touch ? { mobile: true } : {});
    await A.ev(`(() => { __z3d.touch.setzen(${touch}); dispatchEvent(new Event('resize')); })()`); await sleep(900);
    const zoom = await A.ev('!!__z3d.minikarte.zoomen');   // alter Stand (Vergleich): nur eine Stufe
    for (const gross of [false, true]) for (let s = 0; s < (zoom ? 5 : 1); s++) {
      await A.ev(`(() => { const k = __z3d.minikarte; k.umschalten(${gross}); clearTimeout(k.grossT); k.zoomen?.(${s} - k.stufe); })()`); await sleep(700);
      await shot(`karte_${name}_${gross ? 'gross' : 'klein'}_stufe${zoom ? s + 1 : 3}`);
    }
    await A.ev('(() => { const k = __z3d.minikarte; k.umschalten(false); k.zoomen?.(2 - k.stufe); })()');
  }
}

// plattgewalzte Fahrzeuge: Reihe verschiedener Arten auf der Straße, aus mehreren Winkeln; dazu ein Walzvorgang in Zwischenschritten und die Sicht eines Nachzüglers
export async function autos({ A, r, la, shot, sleep, frames, NUR, DIR, tab }) {
  await A.ev('__z3d.tagNacht.festsetzen(13)');
  const o = r.welt.start[0], arten = NUR ?? ['opel', 'limousine', 'passat', 'octavia', 'golf', 'polizei', 'rtw'];
  const autos = arten.map(a => r.fahr.liste.find(f => f.art === a)).filter(Boolean);
  // freier Platz in der Nähe des Starts: 24 × 22 m ohne Häuser, Bäume und andere Fahrzeuge
  const frei = (x, z) => { for (let dx = -11; dx <= 13; dx += 1.2) for (let dz = -6; dz <= 17; dz += 1.2) if (r.welt.kollision.blockiert(x + dx, z + dz, 0.7, 0)) return false; return true; };
  let platz = null; for (let d = 10; d < 160 && !platz; d += 4) for (let w = 0; w < 40 && !platz; w++) { const x = o.x + Math.sin(w * 0.157) * d, z = o.z + Math.cos(w * 0.157) * d; if (Math.abs(x) < 220 && Math.abs(z) < 220 && frei(x, z)) platz = [x, z]; }
  const [cx, cz] = platz ?? [o.x, o.z + 14]; console.log('PLATZ', cx.toFixed(1), cz.toFixed(1));
  la.x = cx; la.z = cz + 16; la.queue.length = 0;
  const kamera = async (von, nach, fov = 50) => { await A.ev(`(() => { const T = __z3d; T.kameraFrei = true; const c = T.szene.kamera, g = (x, z) => T.gelaende.terrainAn(x, z); c.position.set(${von[0]}, g(${von[0]}, ${von[2]}) + ${von[1]}, ${von[2]}); c.lookAt(${nach[0]}, g(${nach[0]}, ${nach[2]}) + ${nach[1]}, ${nach[2]}); c.fov = ${fov}; c.updateProjectionMatrix(); document.querySelectorAll('body > *:not(#cv)').forEach(e => e.style.visibility = 'hidden'); })()`); await sleep(900); await frames(4); };
  autos.forEach((f, i) => { f.x = cx + (i % 3 - 1) * 6.5; f.z = cz + Math.floor(i / 3) * 8; f.w = 0.35 + (i % 2) * 0.2; r.fahr.aktivieren(f); });
  await sleep(1200); await kamera([cx + 9, 5.5, cz + 17], [cx, 0.5, cz + 3]); await shot('autos_heil_reihe');
  const einzeln = async (nr, name) => { const f = autos[nr]; for (const [w, wn] of [[0.75, 'schraeg'], [Math.PI / 2, 'seite'], [3.9, 'hinten']]) { const a = f.w + w, d = f.l * 0.95 + 1.6; await kamera([f.x + Math.sin(a) * d, 2.5, f.z + Math.cos(a) * d], [f.x, 0.35, f.z]); await shot(`autos_${f.art}_${name}_${wn}`); } await kamera([f.x + 0.1, 7.5, f.z + 1.2], [f.x, 0, f.z], 48); await shot(`autos_${f.art}_${name}_oben`); };
  for (let i = 0; i < autos.length; i++) await einzeln(i, 'heil');
  if (!(await A.ev('!!__z3d.fahrK.dar.walzen'))) {   // alter Stand (Vergleich): nur das Ergebnis
    for (const f of autos) r.fahr.plattmachen(f, 0);
    await sleep(2500); await kamera([cx + 9, 5.5, cz + 17], [cx, 0.3, cz + 3]); await shot('autos_platt_reihe');
    for (let i = 0; i < autos.length; i++) await einzeln(i, 'platt');
    return;
  }
  // Übergang: erstes Fahrzeug walzen und in Zwischenschritten aufnehmen (Zeit der Darstellung angehalten)
  const f0 = autos[0], a0 = f0.w + 0.75, d0 = f0.l * 0.95 + 1.6; await kamera([f0.x + Math.sin(a0) * d0, 2.5, f0.z + Math.cos(a0) * d0], [f0.x, 0.35, f0.z]);
  await A.ev('(() => { const D = __z3d.fahrK.dar; D.__schritt = D.walzSchritt; D.walzSchritt = function (o, f, dt) { return D.__schritt.call(D, o, f, 0); }; })()');
  r.fahr.plattmachen(f0, 0); await sleep(700);
  for (const t of [0.25, 0.5, 0.75]) { await A.ev(`(() => { const D = __z3d.fahrK.dar, o = D.objekt(${f0.k}); o.walze.t = ${t}; })()`); await sleep(400); await shot(`autos_walzen_${Math.round(t * 100)}`); }
  await A.ev('(() => { const D = __z3d.fahrK.dar; D.walzSchritt = D.__schritt; delete D.__schritt; })()'); await sleep(1500);
  for (const f of autos.slice(1)) r.fahr.plattmachen(f, 0);
  await sleep(2500);
  await kamera([cx + 9, 5.5, cz + 17], [cx, 0.3, cz + 3]); await shot('autos_platt_reihe');
  for (let i = 0; i < autos.length; i++) await einzeln(i, 'platt');
  const info = await A.ev(`(() => { const D = __z3d.fahrK.dar, i = __z3d.szene.renderer.info; return { truemmer: D.truemmer.alle.map(t => t.m.count), programme: i.programs.length, wracks: [...D.objekte.values()].filter(o => o.walze).map(o => ({ art: o.art, fertig: o.walze.fertig, netze: o.walze.netze.length, dreiecke: o.walze.netze.reduce((s, n) => s + n.geo.attributes.position.count / 3, 0) })) }; })()`);
  // Rechenzeit: Netz anlegen (einmal je Wrack) und ein Bild des Übergangs
  console.log('ZEIT', JSON.stringify(await A.ev(`(() => { const D = __z3d.fahrK.dar, aus = []; for (const [k, o] of D.objekte) { if (!o.walze) continue; const f = __z3d.fahrNetz.alle().find(q => q.k === k); let t = performance.now(); D.zustandZeigen(o, f, true, false); const neu = performance.now() - t; t = performance.now(); for (let i = 0; i < 20; i++) D.walzSchritt(o, f, 0); aus.push({ art: o.art, anlegenMs: +neu.toFixed(1), bildMs: +((performance.now() - t) / 20).toFixed(2) }); } return aus; })()`)));
  console.log('AUTOS', JSON.stringify(info), JSON.stringify(autos.map(f => ({ art: f.art, x: f.x.toFixed(1), z: f.z.toFixed(1) }))));
  // Nachzügler: zweiter Spieler tritt später bei und sieht dieselben Wracks sofort fertig
  const B = await tab('Bert');
  await B.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000); await B.ev("__z3d.szene.qualitaetSetzen('mittel')"); await B.ev('__z3d.tagNacht.festsetzen(13)'); await sleep(2500);
  const lb = r.lauf.get(await B.ev('__z3d.netz.id')); lb.x = cx; lb.z = cz + 16; lb.queue.length = 0; lb.schutzT = 1e9;
  await B.ev(`(() => { const T = __z3d; T.kameraFrei = true; const c = T.szene.kamera, g = (x, z) => T.gelaende.terrainAn(x, z); c.position.set(${cx + 9}, g(${cx + 9}, ${cz + 17}) + 5.5, ${cz + 17}); c.lookAt(${cx}, g(${cx}, ${cz + 3}) + 0.3, ${cz + 3}); c.fov = 50; c.updateProjectionMatrix(); document.querySelectorAll('body > *:not(#cv)').forEach(e => e.style.visibility = 'hidden'); })()`); await sleep(2000);
  await B.shot(path.join(DIR, 'autos_platt_reihe_nachzuegler.png'));
  console.log('NACHZUEGLER', JSON.stringify(await B.ev(`[...__z3d.fahrK.dar.objekte.values()].filter(o => o.walze).map(o => [o.art, o.walze.fertig, o.walze.sofort])`)), JSON.stringify(B.fehler.slice(0, 4)));
}
