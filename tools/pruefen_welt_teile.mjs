// Ansichten für tools/pruefen_welt.mjs (je Modus eine Funktion)
export async function boden({ A, r, la, orte, stellen, oben, boden: wahl, zeit, shot, sleep, frames }) {
  if (!la.inv.zaehle('taschenlampe')) la.inv.hinzu('taschenlampe', 1);
  const ohneHud = an => A.ev(`document.querySelectorAll('body > *:not(#cv)').forEach(e => { e.style.visibility = ${an} ? 'hidden' : ''; })`);
  for (const [name, o] of orte) {
    await zeit(13); la.lampe = false; await stellen(o);
    for (const art of ['luft', 'gezeichnet']) { await wahl(art); await sleep(400); await shot(`${name}_spiel_tag_${art}`); }
    await ohneHud(true); await oben(o);
    for (const art of ['luft', 'gezeichnet']) { await wahl(art); await sleep(300); await shot(`${name}_oben_tag_${art}`); }
    // Nahansicht an der Fahrbahnkante (nächste Straße mit Gehweg, sonst nächste Fahrbahn)
    const { naechsterAufLinie } = await import('../zombi3d/gemeinsam/orte.mjs');
    const kand = r.welt.strassen.filter(s => !['footway', 'path', 'pedestrian', 'track'].includes(s.t)).map(s => ({ s, q: naechsterAufLinie(s.p, o.x, o.z) })).sort((a, b) => a.q.d - (a.s.gl || a.s.gr ? 15 : 0) - (b.q.d - (b.s.gl || b.s.gr ? 15 : 0)));
    const { s: str, q } = kand[0], seite = str.gr ? 1 : -1, kx = q.x - q.uz * seite * str.b / 2, kz = q.z + q.ux * seite * str.b / 2;
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera, g = T.gelaende; T.kameraFrei = true; c.position.set(${kx - q.ux * 4.5 + q.uz * seite * 0.8}, g.terrainAn(${kx}, ${kz}) + 2.6, ${kz - q.uz * 4.5 - q.ux * seite * 0.8}); c.lookAt(${kx + q.ux * 1.5}, g.terrainAn(${kx}, ${kz}), ${kz + q.uz * 1.5}); })()`);
    await sleep(500);
    for (const art of ['luft', 'gezeichnet']) { await wahl(art); await sleep(300); await frames(3); await shot(`${name}_nah_tag_${art}`); }
    await ohneHud(false); await stellen(o); await zeit(23.5); await sleep(1500);
    for (const art of ['luft', 'gezeichnet']) { await wahl(art); await sleep(300); await shot(`${name}_spiel_nacht_${art}`); }
    la.lampe = true; await sleep(1600);
    for (const art of ['luft', 'gezeichnet']) { await wahl(art); await sleep(300); await shot(`${name}_spiel_lampe_${art}`); }
    la.lampe = false;
  }
  console.log('BODEN', JSON.stringify(await A.ev('({ bauMs: __z3d.bodenWahl.bauMs, pflanzen: __z3d.pflanzen.anzahl() })')));
}

// Straßenschilder und markante Gebäude: vorher (ausgeblendet) und nachher, aus der Nähe und in der Spielsicht, Tag und Nacht mit Lampe
export async function schilder({ A, la, zeit, shot, sleep, frames, boden: wahl, r }) {
  if (!la.inv.zaehle('taschenlampe')) la.inv.hinzu('taschenlampe', 1);
  const info = await A.ev('({ pfosten: __z3d.schilder.pfosten, fassaden: __z3d.schilder.fassaden, kreuz: __z3d.schilder.kreuz, dreiecke: __z3d.schilder.dreiecke, zellen: __z3d.schilder.zellen })');
  console.log('SCHILDER', JSON.stringify(info), 'Aufbau ms', await A.ev('__z3d.schilder.bauMs'));
  const kol = r.welt.kollision;
  const ansehen = async (name, ziel, nx, nz, d, hoehe = 1.5) => {
    // Kamera nicht in ein Haus stellen: näher heran, bis der Weg zum Ziel frei ist
    const frei = e => { for (let t = 2.2; t <= e; t += 0.5) if ((r.welt.innen.hausAn(ziel.x + nx * t, ziel.z + nz * t) >= 0) || kol.blockiert(ziel.x + nx * t, ziel.z + nz * t, 0.05)) return false; return true; };
    for (let k = 0; k < 20 && d > 2.5 && !frei(d); k++) d *= 0.92;
    let x = ziel.x + nx * d, z = ziel.z + nz * d;
    la.x = x; la.z = z; la.queue.length = 0; await sleep(900);
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.kameraFrei = true; c.position.set(${ziel.x + nx * d}, T.gelaende.terrainAn(${ziel.x + nx * d}, ${ziel.z + nz * d}) + ${hoehe}, ${ziel.z + nz * d}); c.lookAt(${ziel.x}, ${ziel.y ?? `T.gelaende.terrainAn(${ziel.x}, ${ziel.z}) + 2.5`}, ${ziel.z}); })()`);
    await sleep(900); await frames(3); await shot(name);
  };
  await wahl('gezeichnet'); await zeit(13);
  const waehle = [...info.pfosten].sort((a, b) => b.namen.length - a.namen.length).slice(0, 3);
  for (const [i, p] of waehle.entries()) {
    // beide Seiten derselben Tafel: schräg von vorn und von hinten
    const u = await A.ev(`(() => { const s = __z3d.daten.strassen.strassen.filter(s => s.n === ${JSON.stringify(p.namen[0])}); let best = null; for (const q of s) for (let i = 0; i + 3 < q.p.length; i += 2) { const d = Math.hypot((q.p[i] + q.p[i+2]) / 2 - ${p.x}, (q.p[i+1] + q.p[i+3]) / 2 - ${p.z}); if (!best || d < best.d) { const l = Math.hypot(q.p[i+2] - q.p[i], q.p[i+3] - q.p[i+1]); best = { d, ux: (q.p[i+2] - q.p[i]) / l, uz: (q.p[i+3] - q.p[i+1]) / l }; } } return best; })()`);
    const vorn = (s) => { const nx = -u.uz * s + u.ux * 0.35, nz = u.ux * s + u.uz * 0.35, l = Math.hypot(nx, nz); return [nx / l, nz / l]; };
    await ansehen(`schild_${i + 1}_nah`, p, ...vorn(1), 5, 2); await ansehen(`schild_${i + 1}_rueck`, p, ...vorn(-1), 5, 2);
    if (i === 0) { await A.ev('__z3d.szene.scene.traverse(o => { if (o.name === 'schilder') o.visible = false; })'); await ansehen('schild_1_vorher', p, ...vorn(1), 5, 2); await A.ev('__z3d.szene.scene.traverse(o => { if (o.name === 'schilder') o.visible = true; })'); }
  }
  const gesehen = new Set(), NUR_ORT = process.env.NUR_ORT?.split(',');
  for (const f of info.fassaden) {
    if (NUR_ORT && !NUR_ORT.includes(f.art)) continue;
    if (gesehen.has(f.art)) continue; gesehen.add(f.art);
    await ansehen(`ort_${f.art}_tag`, f, f.nx, f.nz, 11, 2.2);
    if (f.art === 'kirche' || f.art === 'markt') {
      await A.ev('__z3d.szene.scene.traverse(o => { if (o.name === 'schilder') o.visible = false; })'); await sleep(200); await frames(2); await shot(`ort_${f.art}_vorher`); await A.ev('__z3d.szene.scene.traverse(o => { if (o.name === 'schilder') o.visible = true; })');
      await zeit(23.5); await sleep(1200); await shot(`ort_${f.art}_nacht`); la.lampe = true; await sleep(1500); await shot(`ort_${f.art}_lampe`); la.lampe = false; await zeit(13);
    }
  }
  if (info.kreuz) {   // die Kirche von weitem und von oben (Dachkreuz)
    const k = info.kreuz;
    for (const [n, x, y, z] of [['ort_kirche_fern', k.x + k.nx * 75 + k.nz * 25, k.y + 6, k.z + k.nz * 75 - k.nx * 25], ['ort_kirche_nah_oben', k.x + k.nx * 26 + k.nz * 12, k.y + 6, k.z + k.nz * 26 - k.nx * 12]]) {
      la.x = k.x + k.nx * 25; la.z = k.z + k.nz * 25; la.queue.length = 0; await sleep(600);
      await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.kameraFrei = true; c.position.set(${x}, ${y}, ${z}); c.lookAt(${k.x}, ${k.y} - 3, ${k.z}); })()`); await sleep(900); await frames(3); await shot(n);
    }
  }
  // Spielsicht am ersten Pfosten (mit Straßenname oben), Tag und Nacht mit Lampe
  const p = waehle[0]; let x = p.x, z = p.z;
  suche: for (let d = 4; d < 12; d += 0.5) for (let w = 0; w < 6.28; w += 0.3) if (!kol.blockiert(p.x + Math.sin(w) * d, p.z + Math.cos(w) * d, 0.6)) { x = p.x + Math.sin(w) * d; z = p.z + Math.cos(w) * d; break suche; }
  la.x = x; la.z = z; la.queue.length = 0;
  await A.ev(`(() => { __z3d.kameraFrei = false; const s = __z3d.steuerung; s.egoModus = false; s.abstand = 7; s.yaw = ${Math.atan2(x - p.x, z - p.z) + 0.25}; s.pitch = 0.12; })()`);
  await sleep(2000); await shot('schild_spiel_tag'); await zeit(23.5); la.lampe = true; await sleep(1800); await shot('schild_spiel_nacht_lampe'); la.lampe = false;
}

// Karte: vorher (ohne Namen und Gebäude) und nachher, klein und groß; auch mit Touch-Layout (Handy quer und hoch): Straßenname oben auf der Eckkarte
export async function karte({ A, la, r, zeit, shot, sleep, frames, chrome, PORT, DIR }) {
  await zeit(13);
  for (const [n, x, z] of [['maerkte', -35, -105], ['mitte', -22, 40]]) {
    la.x = x; la.z = z; la.queue.length = 0; await A.ev('__z3d.steuerung.yaw = 0.5'); await sleep(1500);
    await A.ev('__z3d.minikarte.umschalten(true)'); await sleep(700);
    await A.ev('(() => { const k = __z3d.minikarte; k.alt = [k.orte, k.namen]; k.orte = []; k.namen = new Map(); k.stand = ""; k.t = 1; })()'); await sleep(900); await shot(`karte_${n}_gross_vorher`);
    await A.ev('(() => { const k = __z3d.minikarte; [k.orte, k.namen] = k.alt; k.stand = ""; k.t = 1; })()'); await sleep(900); await shot(`karte_${n}_gross`);
    console.log('KARTE', n, JSON.stringify(await A.ev('__z3d.minikarte.zuletzt')));
    await A.ev('__z3d.minikarte.zoomen(1)'); await sleep(900); await shot(`karte_${n}_gross_weit`); await A.ev('__z3d.minikarte.zoomen(-1)');
    await A.ev('__z3d.minikarte.umschalten(false)'); await sleep(700); await shot(`karte_${n}_klein`);
  }
  const { tabOeffnen } = await import('./cdp.mjs');
  for (const [B, H] of [[844, 390], [740, 360], [390, 844]]) {
    const T = await tabOeffnen(chrome.port, 'about:blank', { breite: B, hoehe: H });
    await T.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 2, mobile: true }); await T.touchAn();
    await T.rufe('Page.navigate', { url: `http://127.0.0.1:${PORT}/?auto&name=Tom&sprache=aus&touch=1&boden=gezeichnet` });
    await T.warteBis('window.__z3d?.minikarte?.gezeichnet > 0 && !!__z3d.netz.id', 120000);
    const wer = r.lauf.get(await T.ev('__z3d.netz.id')); wer.x = -181; wer.z = -190; wer.queue.length = 0; wer.schutzT = 1e9; await sleep(4000);   // an die Böhmerwaldstraße
    await T.shot(`${DIR}/handy_${B}x${H}.png`);
    console.log('HANDY', B, H, JSON.stringify(await T.ev(`(() => { const r = q => { const e = document.querySelector(q); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; return { uhr: r('#uhr'), ort: __z3d.ortAnzeige.name, leiste: [...document.querySelectorAll('#leiste button')].map(e => e.getBoundingClientRect()).filter(b => b.width).map(b => Math.round(b.left)).sort((a, b) => a - b)[0], karte: r('#minikarte'), punkte: r('#geheimstand'), hud: r('#hud') }; })()`)));
    await T.schliessen();
  }
}

// Zeichenaufrufe, Dreiecke und Bildzeit: Luftbild/gezeichnet, Schilder aus/an (ohne vsync). Dazu Rechenzeit beim Aufbau, auch mit 4-fach gebremstem Prozessor
export async function messen({ A, r, la, orte, stellen, boden: wahl, zeit, sleep, frames, B, H }) {
  const messen = sek => A.ev(`(async () => { const d = [], i = __z3d.szene.renderer.info; i.autoReset = false; let t = performance.now(), calls = 0, tris = 0, n = 0; const ende = t + ${sek} * 1000;
    await new Promise(ok => { const h = () => { __z3d.szene.renderer.getContext().finish(); const j = performance.now(); d.push(j - t); t = j; calls += i.render.calls; tris += i.render.triangles; i.reset(); n++; if (j > ende) ok(); else requestAnimationFrame(h); }; i.reset(); requestAnimationFrame(h); });
    i.autoReset = true; d.shift(); d.sort((a, b) => a - b); const q = p => +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(2);
    return { median: q(0.5), p95: q(0.95), aufrufe: Math.round(calls / n), dreiecke: Math.round(tris / n) }; })()`);
  console.log('GPU', await A.ev(`(() => { const g = __z3d.szene.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); })()`), B + 'x' + H);
  const werte = [];
  for (const [stufe, h] of (process.env.STUFEN ?? 'hoch:13,niedrig:13,hoch:23.5').split(',').map(t => t.split(':'))) {
    await A.ev(`__z3d.szene.qualitaetSetzen('${stufe}')`); await zeit(h);
    for (const [name, o] of orte.slice(0, 4)) {
      await stellen(o, { pitch: 0.55, abstand: 9 });   // viel Boden im Bild
      const w = { stufe, h, name };
      for (let runde = 0; runde < 2; runde++) for (const art of ['luft', 'gezeichnet']) { await wahl(art); await sleep(300); const m = await messen(2); w[art] = w[art] && w[art].median < m.median ? w[art] : m; }
      await A.ev('__z3d.szene.scene.traverse(o => { if (o.name === 'schilder') o.visible = false; })'); await sleep(300); w.ohneSchilder = await messen(1.5); await A.ev('__z3d.szene.scene.traverse(o => { if (o.name === 'schilder') o.visible = true; })');
      werte.push(w); console.log('WERT', JSON.stringify(w));
    }
  }
  console.log('AUFBAU', JSON.stringify(await A.ev('({ bodenMs: __z3d.bodenWahl.bauMs, schilderMs: __z3d.schilder.bauMs, programme: __z3d.szene.renderer.info.programs.length, texturen: __z3d.szene.renderer.info.memory.textures })')));
  await A.rufe('Emulation.setCPUThrottlingRate', { rate: 4 });
  console.log('AUFBAU 4x gebremst', JSON.stringify(await A.ev(`(async () => { const T = __z3d, { BodenWahl } = await import('./gezeichnetboden.mjs'), { Schilder } = await import('./schilder.mjs'), THREE = await import('three');
    const w = T.bodenWahl, neu = new BodenWahl({ scene: new THREE.Scene(), renderer: w.renderer, kacheln: [], maske: w.maske, daten: w.daten, basis: w.basis });
    const t0 = performance.now(); await neu.setzen('gezeichnet'); const ges = performance.now() - t0;
    return { bodenRechnenMs: neu.bauMs, bodenGesamtMs: Math.round(ges) }; })()`)));
  await A.rufe('Emulation.setCPUThrottlingRate', { rate: 1 });
}

// Nur der Boden (alles andere ausgeblendet), Draufsicht bildfüllend: GPU-Zeit je Bild Luftbild gegen gezeichnet
export async function grund({ A, boden: wahl, sleep, B, H }) {
  console.log('GPU', await A.ev(`(() => { const g = __z3d.szene.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); })()`), B + 'x' + H);
  for (const hoehe of [4, 40]) for (let runde = 0; runde < 2; runde++) for (const art of ['luft', 'gezeichnet']) {
    await wahl(art); await sleep(300);
    const ms = await A.ev(`(() => { const T = __z3d, r = T.szene.renderer, sc = T.szene.scene, c = T.szene.kamera.clone(); c.position.set(-20, ${hoehe}, 40); c.lookAt(-20, 0, 40 - ${hoehe} * 0.9); c.updateMatrixWorld();
      const weg = sc.children.filter(o => o.visible && !o.isLight && !T.bodenWahl.kacheln.includes(o) && o.name !== 'fahrbahnmarkierung'); weg.forEach(o => { o.visible = false; });
      r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false); const g = r.getContext(), p = new Uint8Array(4), n = 120;
      for (let i = 0; i < 20; i++) r.render(sc, c); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p);
      const t = performance.now(); for (let i = 0; i < n; i++) r.render(sc, c); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p); const ms = (performance.now() - t) / n;
      weg.forEach(o => { o.visible = true; }); return +ms.toFixed(3); })()`);
    console.log('GRUND', JSON.stringify({ hoehe, runde, art, ms }));
  }
}
