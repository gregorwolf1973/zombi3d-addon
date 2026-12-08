// Headless-Prüfung im echten Browser: Server IM selben Prozess (Port PRUEF_PORT, Standard 2587) + zwei Chrome-Instanzen, zwei Spieler.
// SZENEN (Komma-Liste, Standard „m2“): m1 = a) Zombies nähern sich, b) Nahkampf, c) am Boden + Wiederbeleben, d) Überblick mit vielen Zombies (bilder_m1/);
// m2 = Schusswaffen: a) zielen mit Pistole, b) Gewehr feuern, c) Ego mit Waffe, d) Waffenkiste/HUD, dazu Schuss tötet Zombie, Nachladen, Waffenwechsel (bilder_m2/);
// m3 = Durchsuchen und Inventar: a) Haustür durchsuchen mit Balken, b) Fundfenster, c) Inventar (+ Verband benutzen), d) Straße mit Autos/Mülltonnen, e) Taschenlampe (bilder_m3/), dazu Gegenstand ablegen/vom anderen aufheben;
// m4 = begehbare Häuser (Haustür öffnen, Haus betreten, Kühlschrank durchsuchen, Zombie durch die Tür, Bilder a–f, Leistung; Datei pruefen_m4.mjs, Bilder nach bilder_m4/);
// m4b = Obergeschoss/Treppe (Datei pruefen_m4b.mjs, Bilder nach bilder_m4b/);
// bildzeit = Messung mit 0/10/30/60 gezeichneten Zombies (Zombie-LOD). Screenshots sind gitignored.
// Aufruf:  node tools/pruefen_browser.mjs      (beendet alle selbst gestarteten Prozesse am Ende)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { BEHAELTER_ARTEN } from '../zombi3d/gemeinsam/gegenstaende.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..');
const SZENEN = (process.env.SZENEN || 'm2').split(','), bilder = path.join(wurzel, 'bilder_m1'), bilder2 = path.join(wurzel, 'bilder_m2'), bilder3 = path.join(wurzel, 'bilder_m3'); for (const d of [bilder, bilder2, bilder3]) fs.mkdirSync(d, { recursive: true });
const PORT = Number(process.env.PRUEF_PORT) || 2587, CDP = Number(process.env.PRUEF_CDP) || 9558, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });   // Zombies stellt die Prüfung selbst auf
const chrome = await chromeStarten({ port: CDP }), chrome2 = await chromeStarten({ port: CDP + 10 });   // zweiter Browser: Tabs im Hintergrund werden nicht gezeichnet
const ergebnis = {};
try {
  const raum = () => [...SpielRaum.alle][0];
  const url = n => `http://127.0.0.1:${PORT}/index.html?auto=1&name=${n}`;
  const A = await tabOeffnen(chrome.port, url('Anna')), B = await tabOeffnen(chrome2.port, url('Bernd'));
  for (const t of [A, B]) { await t.rufe('Emulation.setFocusEmulationEnabled', { enabled: true }); await t.rufe('Page.bringToFront'); }
  const bereit = t => t.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  ergebnis.bereit = [await bereit(A), await bereit(B)];
  ergebnis.sehenSich = [await A.warteBis('__z3d.netz.fremde().length === 1', 15000), await B.warteBis('__z3d.netz.fremde().length === 1', 15000)];
  const gr = (t, w, h) => t.rufe('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  for (const t of [A, B]) { await t.ev("__z3d.szene.qualitaetSetzen('niedrig')"); await gr(t, 400, 225); }
  ergebnis.warm = [await A.warteBis('__z3d.fps > 1', 120000), await B.warteBis('__z3d.fps > 1', 120000)];

  const r = raum(), idA = await A.ev('__z3d.netz.id'), idB = await B.ev('__z3d.netz.id'), la = r.lauf.get(idA), lb = r.lauf.get(idB);   // Beitrittsreihenfolge ≠ Tab-Reihenfolge
  const { offenerPlatz } = await import('../zombi3d/tests/hilfe.mjs');
  const o = offenerPlatz(16);
  const setze = (l, x, z) => { l.x = x; l.z = z; };
  const blickZu = (t, vx, vz, zx, zz, pitch = 0.18, abstand = 5) => t.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${-(zx - vx)}, ${-(zz - vz)}); s.pitch = ${pitch}; s.abstand = ${abstand}; })()`);
  r.zombies.nachschubAn = false; r.zombies.liste.clear();
  setze(la, o.x, o.z); setze(lb, o.x + 4, o.z + 1.5); lb.schutzT = 99; la.schutzT = 99;
  await sleep(1500);
  ergebnis.platz = o;

  if (SZENEN.includes('m1')) {
  // a) Zombies nähern sich: fünf Zombies 22–30 m voraus (Norden), die Anna jagen
  const nord = Math.PI;   // Blickwinkel: +z ist Süden (sin 0, cos 0), Norden = -z
  const zs = [];
  for (let i = 0; i < 5; i++) { const w = nord + (i - 2) * 0.18, d = 22 + i * 2, z = r.zombies.spawn(o.x + Math.sin(w) * d, o.z + Math.cos(w) * d, i % 3); z.ziel = idA; z.reakT = 0; zs.push(z); }
  await blickZu(A, o.x, o.z, o.x, o.z - 20, 0.12, 4.5);
  for (const t of [A, B]) { await t.ev("__z3d.szene.qualitaetSetzen('mittel')"); await gr(t, 1280, 720); }
  const nahe = () => Math.min(...zs.filter(z => !z.tot).map(z => Math.hypot(z.x - la.x, z.z - la.z)));
  for (let i = 0; i < 100 && nahe() > 12; i++) await sleep(200);
  await sleep(800); await A.shot(path.join(bilder, 'a_zombies_naehern_sich.png'));
  ergebnis.a = { naechster: +nahe().toFixed(1), animIndizes: zs.map(z => z.anim), imClientA: await A.ev('__z3d.netz.zombies().length'), gezeichnet: await A.ev('JSON.stringify(__z3d.zd.statistik)') };

  // b) Nahkampf: nur ein stehender Zombie 1,3 m vor Anna; vier Schläge töten ihn
  r.zombies.liste.clear(); setze(la, o.x, o.z); setze(lb, o.x + 2.5, o.z + 0.5); la.lp = 100; la.schutzT = 99; la.unten = false;
  const nz = r.zombies.spawn(o.x, o.z - 1.3, 1); nz.steht = true; nz.wechsel = 999; nz.reakT = 999;
  await blickZu(A, o.x, o.z, o.x, o.z - 5, 0.15, 3.2); await blickZu(B, lb.x, lb.z, o.x, o.z - 1.3, 0.2, 5);
  await A.warteBis('__z3d.netz.zombies().length === 1', 10000); await sleep(1200);
  await A.ev('__z3d.schlagen()'); await sleep(250); await A.shot(path.join(bilder, 'b_nahkampf.png'));
  ergebnis.b = { lpNachSchlag1: nz.lp };
  for (let i = 0; i < 6 && !nz.tot; i++) { await sleep(1700);   /* bei 1–2 Bildern/s (Software-Renderer) läuft die Abklingzeit des Clients nur Bild für Bild */ nz.x = o.x; nz.z = o.z - 1.3; nz.taumelT = 0; await A.ev('__z3d.schlagen()'); }
  await sleep(1500); await A.ev('__z3d.vorspulen(3.5)'); await sleep(600);
  ergebnis.b.tot = nz.tot; ergebnis.b.animImClientA = await A.ev('JSON.stringify(__z3d.netz.zombies().map(z => z.anim))');
  await B.shot(path.join(bilder, 'b2_nahkampf_von_bernd.png'));

  // c) Anna geht zu Boden, Bernd belebt sie wieder (E halten)
  r.zombies.liste.clear(); la.schutzT = 0; setze(la, o.x, o.z); setze(lb, o.x + 1.3, o.z + 0.4);
  await sleep(1500);
  r.spielerGetroffen(idA, 25); await sleep(120); await A.shot(path.join(bilder, 'c0_treffer_roter_rand.png'));   // roter Rand
  ergebnis.c0 = { lpNachTreffer: la.lp }; la.schutzT = 0; la.lp = 100;
  r.spielerGetroffen(idA, 100);
  await A.warteBis("__z3d.netz.ich.unten === true", 8000);
  await blickZu(B, lb.x, lb.z, o.x, o.z, 0.35, 3.2); await blickZu(A, o.x, o.z, o.x, o.z - 4, 0.3, 3.5);
  await B.ev('__z3d.steuerung.tasten.KeyE = true');
  await B.warteBis('document.getElementById("helfen").hidden === false', 8000);
  await sleep(1800);
  for (const t of [A, B]) await t.ev('__z3d.vorspulen(1.2)');   // Sterbe-/Kniee-Clips vorspulen (langsames Software-Rendering)
  await sleep(700);
  await A.shot(path.join(bilder, 'c_am_boden_anna.png')); await B.shot(path.join(bilder, 'c2_wiederbeleben_bernd.png'));
  ergebnis.c = { hilfeMitten: la.hilfe, restAngezeigt: await A.ev("document.getElementById('unten-text').textContent") };
  ergebnis.c.belebt = await A.warteBis('__z3d.netz.ich.unten === false', 12000);
  await B.ev('__z3d.steuerung.tasten.KeyE = false');
  ergebnis.c.lpNachher = la.lp;

  // d) Überblick: 60 Zombies um Anna, Kamera hoch und weit
  r.zombies.liste.clear(); la.schutzT = 999; setze(la, o.x, o.z); setze(lb, o.x + 2, o.z + 1);
  for (let i = 0; i < 60; i++) { const w = i * 2.399, d = 6 + (i % 12) * 3.2, x = o.x + Math.sin(w) * d, z = o.z + Math.cos(w) * d; if (!r.welt.kollision.blockiert(x, z, 0.4)) { const q = r.zombies.spawn(x, z, i % 3); q.steht = i % 2 === 0; q.wechsel = 5 + i % 5; } }
  r.zombies.nachschubAn = false;
  await A.ev('(() => { const s = __z3d.steuerung; s.yaw = 0.6; s.pitch = 0.75; s.abstand = 26; })()');
  await sleep(4000); await A.shot(path.join(bilder, 'd_ueberblick_viele_zombies.png'));
  ergebnis.d = { imClient: await A.ev('__z3d.netz.zombies().length'), gezeichnet: await A.ev('JSON.stringify(__z3d.zd.statistik)') };
  r.zombies.liste.clear(); await sleep(800);

  }
  if (SZENEN.includes('m2')) {
    // ---- M2: Schusswaffen ----
    const m = ergebnis.m2 = {};
    for (const t of [A, B]) { await t.ev("__z3d.szene.qualitaetSetzen('mittel')"); await gr(t, 1280, 720); }
    r.zombies.liste.clear(); la.schutzT = 999; lb.schutzT = 999; la.lp = lb.lp = 100; la.unten = lb.unten = false;
    setze(la, o.x, o.z); setze(lb, o.x + 3.2, o.z + 1.2); lb.blick = 0; la.blick = Math.PI;
    // Kamera so drehen, dass das Fadenkreuz (Bildmitte) auf den Weltpunkt trifft (mehrere Rückkopplungs-Schritte über gezeichnete Bilder)
    const zielAuf = (t, x, y, z) => t.ev(`(async () => { const T = __z3d, c = T.szene.kamera, V = c.position.constructor, w = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      let p; for (let i = 0; i < 14; i++) { await w(); c.updateMatrixWorld(true); p = new V(${x}, ${y}, ${z}).project(c); const th = Math.tan(c.fov * Math.PI / 360);
        if (Math.abs(p.x) < 0.012 && Math.abs(p.y) < 0.012) break; T.steuerung.yaw -= Math.atan(p.x * th * c.aspect) * 0.9; T.steuerung.pitch = Math.max(-0.1, Math.min(1.3, T.steuerung.pitch - Math.atan(p.y * th) * 0.9)); }
      await w(); c.updateMatrixWorld(true); p = new V(${x}, ${y}, ${z}).project(c); return [+p.x.toFixed(3), +p.y.toFixed(3)]; })()`);
    const frames = (t, n = 2) => t.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    const hoehe = (x, z) => r.welt.gelaende.hoeheAn(x, z);
    const stehZombie = (x, zz, typ = 1) => { const q = r.zombies.spawn(x, zz, typ); q.steht = true; q.wechsel = 1e9; q.reakT = 1e9; q.x = x; q.z = zz; return q; };
    m.ton = await A.warteBis('__z3d.ton && __z3d.ton.bereit', 5000); m.inventarStart = await A.ev('JSON.stringify(__z3d.wk.inv)');
    // a) Zielen mit Pistole, zwei Schüsse auf den Rumpf, Kopfschuss
    const zp = stehZombie(o.x, o.z - 13, 1);
    await A.ev('__z3d.steuerung.zielen = true'); await sleep(1200);
    m.zielenKamera = await A.ev('JSON.stringify({ fov: __z3d.szene.kamera.fov, zielF: +__z3d.steuerung.zielF.toFixed(2) })');
    m.fadenkreuzRumpf = await zielAuf(A, zp.x, hoehe(zp.x, zp.z) + 1.15, zp.z);
    await A.warteBis('__z3d.netz.zombies().length === 1', 5000); await sleep(800); await frames(A, 3);
    await A.shot(path.join(bilder2, 'a_zielen_pistole.png'));
    const zpx = zp.x, zpz = zp.z, halte = setInterval(() => { zp.x = zpx; zp.z = zpz; zp.ziel = null; zp.reakT = 1e9; zp.taumelT = 0; zp.angriffT = 0; }, 20);   // der getroffene Zombie bleibt stehen (Rückstoß/Jagd würde die Prüfung verfälschen)
    await A.ev('__z3d.steuerung.feuer = true'); await A.warteBis(`document.getElementById('munition').textContent.startsWith('14')`, 8000); await A.ev('__z3d.steuerung.feuer = false');
    await sleep(600); m.lpNachSchuss1 = zp.lp; m.treffermarker = await A.ev('__z3d.hud.markerZahl ?? 0');
    m.fadenkreuzKopf = await zielAuf(A, zp.x, hoehe(zp.x, zp.z) + 1.64, zp.z);
    await sleep(500); la.w.feuerT = 0; await A.ev('__z3d.wk.feuerT = 0; __z3d.steuerung.feuer = true'); await A.warteBis(`document.getElementById('munition').textContent.startsWith('13')`, 8000); await A.ev('__z3d.steuerung.feuer = false');
    await sleep(600); m.lpNachKopfschuss = zp.lp; m.tot1 = zp.tot; clearInterval(halte); m.treffermarker2 = await A.ev('__z3d.hud.markerZahl ?? 0'); m.magNachSchuessen = la.w.plaetze[0].mag;
    // Nachladen (R), Waffenwechsel
    la.w.plaetze[0].mag = 2; await sleep(300);
    await A.ev('__z3d.wk.nachladen()'); await A.warteBis("document.getElementById('nachladen').hidden === false", 4000);
    m.nachladenBalken = true; m.nachladeServer = +la.w.nachladenT.toFixed(1); await sleep(4400); m.magNachNachladen = la.w.plaetze[0].mag; m.vorratNachNachladen = la.w.munition.pistole;
    await A.ev('__z3d.wk.waehlen(0)'); await sleep(500); m.nachFaust = la.w.aktiv; await A.ev('__z3d.wk.waehlen(1)'); await sleep(500); m.nachPlatz1 = la.w.aktiv;
    // d) Waffenkiste: neben die Kiste, E nimmt das Gewehr
    const k = r.kiste; setze(la, k.x + 1.6, k.z); la.blick = Math.atan2(k.x - la.x, k.z - la.z); r.zombies.liste.clear();
    await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${-(k.x - la.x)}, ${-(k.z - la.z)}) ; s.pitch = 0.35; s.abstand = 4.5; s.zielen = false; })()`);
    await sleep(1500); await frames(A, 3);
    m.kistenHinweis = await A.ev("document.getElementById('kistenhinweis').hidden === false ? document.getElementById('kistenhinweis').textContent : null");
    await A.shot(path.join(bilder2, 'd_kiste_hud.png'));
    await A.ev("__z3d.netz.senden2('oeffne', 'safe')"); await A.warteBis("!document.getElementById('fund').hidden", 6000);
    await A.ev("__z3d.netz.senden2('nimmAlles', 'safe')"); await A.warteBis("__z3d.ui.inv.p.some(e => e[0] === 'gewehr')", 4000); await A.ev("__z3d.ui.fundSchliessen()");
    await A.ev("__z3d.netz.senden2('ausruesten', __z3d.ui.inv.p.findIndex(e => e[0] === 'gewehr'))"); await A.warteBis("__z3d.wk.inv.p[1] && __z3d.wk.inv.p[1][0] === 'gewehr'", 4000);
    m.gewehrGenommen = await A.ev('JSON.stringify(__z3d.wk.inv)'); await A.ev('__z3d.wk.waehlen(2)'); await sleep(800);
    // b) Gewehr feuern: Zombie 16 m voraus, Rumpftreffer, Mündungsfeuer im Bild
    setze(la, o.x, o.z); await sleep(600);
    const zg = stehZombie(o.x + 0.5, o.z - 16, 0);
    await A.ev(`(() => { const s = __z3d.steuerung; s.abstand = 6; s.zielen = true; })()`); await sleep(1000);
    await A.warteBis('__z3d.netz.zombies().length === 1', 5000); await zielAuf(A, zg.x, hoehe(zg.x, zg.z) + 1.15, zg.z); await sleep(600);
    await A.ev('__z3d.steuerung.zielen = true; __z3d.wk.feuerT = 0; __z3d.wk.schiessen(__z3d.netz.vor)');
    await A.ev('__z3d.sfx.aktualisieren = () => {}'); await frames(A, 2);   // Effekte einfrieren: Mündungsfeuer und Leuchtspur bleiben im Bild
    await A.shot(path.join(bilder2, 'b_gewehr_feuer.png'));
    await B.shot(path.join(bilder2, 'b2_bernds_sicht.png'));
    await sleep(500); m.gewehrZombieTot = zg.tot; m.gewehrLp = zg.lp;
    // Bernd sieht Anna von der Seite (Waffe in der Hand, Zielhaltung)
    await blickZu(B, lb.x, lb.z, la.x, la.z, 0.2, 3.2); setze(lb, la.x + 3.2, la.z + 0.3); await sleep(1200); await frames(B, 3);
    await B.shot(path.join(bilder2, 'b3_anna_von_bernd.png'));
    // c) Ego-Sicht mit Waffe
    await A.ev('__z3d.steuerung.zielen = false'); await A.ev('__z3d.kameraUmschalten()'); await sleep(1500); await frames(A, 3);
    await A.shot(path.join(bilder2, 'c_ego_waffe.png'));
    await A.ev('__z3d.steuerung.zielen = true'); await sleep(900); await frames(A, 3); await A.shot(path.join(bilder2, 'c2_ego_zielen.png'));
    await A.ev('__z3d.steuerung.zielen = false; __z3d.kameraUmschalten()'); await sleep(500);
    m.fremdeWaffeBeiBernd = await B.ev('JSON.stringify(__z3d.netz.fremde().map(f => ({ waffe: f.waffe, flags: f.flags })))');
    m.serverWaffe = r.state.spieler.get(idA).waffe;
    // Zombie-LOD: nahe (voll) und ferne (vereinfachte Fassung, > 25 m) im selben Bild
    r.zombies.liste.clear(); setze(la, o.x, o.z); setze(lb, o.x + 30, o.z + 30);
    for (let i = 0; i < 5; i++) { stehZombie(o.x - 6 + i * 3, o.z - 9, i % 3); stehZombie(o.x - 14 + i * 7, o.z - 38, (i + 1) % 3); }
    await A.ev('(() => { const s = __z3d.steuerung; s.yaw = 0; s.pitch = 0.3; s.abstand = 5; })()'); await sleep(3500); await frames(A, 3);
    m.lodStatistik = await A.ev('JSON.stringify(__z3d.zd.statistik)'); await A.shot(path.join(bilder2, 'lod_vergleich.png'));
  }
  if (SZENEN.includes('m3')) {
    // ---- M3: Durchsuchen, Gegenstände, Inventar ----
    const m = ergebnis.m3 = {};
    for (const t of [A, B]) { await t.ev("__z3d.szene.qualitaetSetzen('mittel')"); await gr(t, 1280, 720); }
    const frames = (t, n = 2) => t.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    r.zombies.liste.clear(); r.zombies.nachschubAn = false; la.schutzT = 999; lb.schutzT = 999; la.lp = lb.lp = 100; la.unten = lb.unten = false;
    // M4a: Haustür-Behälter `haus` gibt es nur noch an Randhäusern; stattdessen ein Möbel in einem Haus (Kühlschrank), Anna steht 1,4 m davor
    const haeuserB = [...r.behaelter.liste.values()].filter(b => b.art === 'kuehlschrank' && !r.welt.kollision.blockiert(b.x + Math.sin(b.b) * 1.4, b.z + Math.cos(b.b) * 1.4, 0.5) && Math.hypot(b.x, b.z) > 40);
    const hb = haeuserB[3]; m.haus = hb.id; m.behaelterJeArt = {}; for (const b of r.behaelter.liste.values()) m.behaelterJeArt[b.art] = (m.behaelterJeArt[b.art] ?? 0) + 1;
    m.autos = r.welt.autos.length; r.einst.fundFaktor = 3;
    // a) Haus von außen durchsuchen: Anna steht an der Tür (blickt zur Tür, Kamera dahinter), Balken läuft
    const vor = (l, b, d) => setze(l, b.x + Math.sin(b.b) * d, b.z + Math.cos(b.b) * d);
    vor(la, hb, 1.4); vor(lb, hb, 1.4); lb.x += Math.cos(hb.b) * 0.35; lb.z -= Math.sin(hb.b) * 0.35; la.blick = hb.b + Math.PI;
    await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${hb.b}; s.pitch = 0.22; s.abstand = 3.6; })()`); await blickZu(B, lb.x, lb.z, hb.x, hb.z, 0.2, 4);
    await sleep(1500); m.hinweis = await A.ev("document.getElementById('kistenhinweis').hidden === false ? document.getElementById('kistenhinweis').textContent : null");
    const dauerAlt = BEHAELTER_ARTEN[hb.art].dauer; BEHAELTER_ARTEN[hb.art].dauer = 60;   // langsamer Software-Renderer: Balken soll beim Fotografieren noch laufen
    await A.ev(`__z3d.netz.senden2('oeffne', '${hb.id}')`); await A.warteBis("document.getElementById('aktion').hidden === false", 6000);
    await sleep(2500); for (const t of [A, B]) await t.ev('__z3d.vorspulen(1.5)'); await frames(A, 2); await frames(B, 2);
    m.balken = await A.ev("document.getElementById('aktion-text').textContent + ' ' + document.getElementById('aktion-fuell').style.width");
    m.animServer = r.state.spieler.get(idA).anim; m.animBeiBernd = await B.ev("JSON.stringify(__z3d.netz.fremde().map(f => f.anim))");
    await A.shot(path.join(bilder3, 'a_durchsuchen_haustuer.png')); await B.shot(path.join(bilder3, 'a2_bernd_sieht_suchen.png')); BEHAELTER_ARTEN[hb.art].dauer = dauerAlt;
    const a14 = r.lauf.get(idA).aktion; if (a14) a14.dauer = 1.0;
    // b) Fundfenster
    m.fund = await A.warteBis("!document.getElementById('fund').hidden", 9000); await sleep(400); await frames(A, 2);
    m.fundText = await A.ev("document.getElementById('fund-liste').innerText.replace(/\\s+/g, ' ')");
    await A.shot(path.join(bilder3, 'b_fundfenster.png'));
    await A.ev("document.querySelector('#fund-liste button')?.click()"); await sleep(500);   // Einzelnehmen
    await A.ev(`__z3d.netz.senden2('nimmAlles', '${hb.id}')`); await sleep(800); await A.ev('__z3d.ui.fundSchliessen()');
    m.inventarNachNehmen = await A.ev('JSON.stringify(__z3d.ui.inv)'); m.behaelterRest = (r.behaelter.liste.get(hb.id).inhalt ?? []).length;
    // Bernd öffnet denselben Behälter: bekommt den Rest bzw. „leer“ ohne Suchen
    vor(lb, hb, 1.2); await sleep(500); await B.ev(`__z3d.netz.senden2('oeffne', '${hb.id}')`); await sleep(900); m.bernd = await B.ev("document.getElementById('fund').hidden ? 'kein Fenster' : document.getElementById('fund-titel').textContent");
    await B.ev('__z3d.ui.fundSchliessen()');
    // c) Inventar: Gegenstände ergänzen, öffnen, Verband benutzen
    la.inv.rucksack = true;
    for (const [id, n, mag] of [['verband', 3], ['medikit', 1], ['taschenlampe', 1], ['schlaeger', 1], ['benzin', 1], ['mun_gewehr', 20], ['messer', 1]]) la.inv.hinzu(id, n, mag);
    la.lp = 55; la.w.aenderung = true; await sleep(700);
    await A.ev("__z3d.ui.umschalten()"); await A.ev("__z3d.ui.auswahl = 0; __z3d.ui.zeichnen()"); await sleep(400); await frames(A, 2);
    await A.shot(path.join(bilder3, 'c_inventar.png'));
    const idxV = la.inv.plaetze.findIndex(p => p.id === 'verband'); await A.ev(`__z3d.netz.senden2('benutze', ${idxV})`);
    await A.warteBis("document.getElementById('aktion').hidden === false", 4000); m.heilenAktion = await A.ev("document.getElementById('aktion-text').textContent");
    m.lpHeilen = await A.warteBis('__z3d.netz.ich.lp >= 99', 8000) ? 'ok' : 'nicht geheilt'; m.lpNachVerband = la.lp;
    await A.ev(`__z3d.netz.senden2('ausruesten', ${la.inv.plaetze.findIndex(p => p.id === 'schlaeger')})`); await sleep(700); m.nahkampf = la.w.nahkampf;
    await A.ev("__z3d.ui.schliessen()");
    // Gegenstand fallen lassen, Bernd hebt ihn auf
    setze(lb, la.x + 1.3, la.z); await sleep(600);
    await A.ev(`__z3d.netz.senden2('ablege', [${la.inv.plaetze.findIndex(p => p.id === 'benzin')}, 1])`); await B.warteBis('__z3d.behaelter.boden.size === 1', 4000);
    m.bodenBeiBernd = await B.ev("JSON.stringify([...__z3d.behaelter.boden.values()].map(b => [b.item, b.n]))"); await A.shot(path.join(bilder3, 'c2_boden_gegenstand.png'));
    const bid = await B.ev('[...__z3d.behaelter.boden.keys()][0]'); await B.ev(`__z3d.netz.senden2('aufheben', ${bid})`);
    m.bernHatBenzin = await B.warteBis("__z3d.ui.inv.p.some(e => e[0] === 'benzin')", 5000);
    // d) Straße mit Autos und Mülltonnen: dichteste Stelle
    let beste = null, bn = -1; const kb = [...r.behaelter.liste.values()];
    for (const a of r.welt.autos) { const n = r.welt.autos.filter(q => Math.hypot(q.x - a.x, q.z - a.z) < 28).length * 2 + kb.filter(q => (q.art === 'tonne' || q.art === 'kiste') && Math.hypot(q.x - a.x, q.z - a.z) < 28).length; if (n > bn) { bn = n; beste = a; } }
    let stand = null;
    for (let d = 7; d < 16 && !stand; d += 1.5) for (let w = 0; w < 12 && !stand; w++) { const x = beste.x + Math.sin(w * 0.52) * d, z = beste.z + Math.cos(w * 0.52) * d; if (!r.welt.kollision.blockiert(x, z, 1.5)) stand = { x, z }; }
    setze(la, stand.x, stand.z); setze(lb, stand.x + 20, stand.z + 20); m.strasse = { dichte: bn, auto: [beste.x, beste.z] };
    await A.ev('__z3d.kameraUmschalten && 0'); await blickZu(A, stand.x, stand.z, beste.x, beste.z, 0.28, 6); await sleep(2000); await frames(A, 3);
    await A.shot(path.join(bilder3, 'd_strasse_autos_tonnen.png'));
    // Bildzeit-Änderung durch die M3-Objekte: gleiche Ansicht mit und ohne Autos/Tonnen/Kisten
    const messen = () => A.ev(`(async () => { const i = __z3d.szene.renderer.info; const t0 = performance.now(); let f = 0; await new Promise(ok => { const h = () => { if (performance.now() - t0 > 5000) ok(); else { f++; requestAnimationFrame(h); } }; h(); }); return { fps: +(f / ((performance.now() - t0) / 1000)).toFixed(2), dreiecke: i.render.triangles, aufrufe: i.render.calls }; })()`);
    await A.ev("__z3d.szene.qualitaetSetzen('niedrig')"); await gr(A, 400, 225); await sleep(3000);
    m.bildzeitMit = await messen(); await A.ev('__z3d.weltobjekte.meshes.forEach(o => { o.visible = false; })'); await sleep(2500); m.bildzeitOhne = await messen();
    await A.ev('__z3d.weltobjekte.meshes.forEach(o => { o.visible = true; })'); await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await gr(A, 1280, 720); await sleep(1500);
    // zweite Ansicht: bei einem Haus mit Mülltonne und Garage
    const tn = kb.find(b => b.art === 'tonne' && Math.hypot(b.x, b.z) > 30 && !r.welt.kollision.blockiert(b.x + 3, b.z + 3, 1));
    setze(la, tn.x + 3, tn.z + 3); await blickZu(A, la.x, la.z, tn.x, tn.z, 0.25, 4); await sleep(1500); await frames(A, 3); await A.shot(path.join(bilder3, 'd2_muelltonne.png'));
    // e) Taschenlampe: Szene abdunkeln (Dämmerung), Lampe an (L), Kegel sichtbar
    await A.ev(`(() => { const sz = __z3d.szene; sz.scene.traverse(o => { if (o.isHemisphereLight) o.intensity = 0.25; if (o.isDirectionalLight) o.intensity = 0.3; }); sz.scene.background.setHex(0x1c2432); sz.scene.fog.color.setHex(0x1c2432); })()`);
    setze(la, stand.x, stand.z); await blickZu(A, la.x, la.z, beste.x, beste.z, 0.3, 4.5);
    await A.ev("__z3d.netz.senden2('lampe')"); m.lampeAn = await A.warteBis('(__z3d.netz.ich.flags & 4) === 4', 5000); await sleep(1500); await frames(A, 3);
    await A.shot(path.join(bilder3, 'e_taschenlampe.png'));
    m.lampeBeiBernd = await B.warteBis('__z3d.netz.fremde().some(f => (f.flags & 4) === 4)', 5000);
    await A.ev("__z3d.netz.senden2('lampe')");
    m.fehlerKonsole = A.fehler.length + B.fehler.length;
  }
  if (SZENEN.includes('m4')) {   // M4a: begehbare Häuser (tools/pruefen_m4.mjs, Bilder nach bilder_m4/)
    const { m4 } = await import('./pruefen_m4.mjs'); ergebnis.m4 = await m4({ A, B, r, la, lb, idA, idB, gr });
  }
  if (SZENEN.includes('m4b')) {   // M4b: Obergeschoss und Treppe (tools/pruefen_m4b.mjs, Bilder nach bilder_m4b/)
    const { m4b } = await import('./pruefen_m4b.mjs'); ergebnis.m4b = await m4b({ A, B, r, la, lb, idA, idB, gr });
  }
  if (SZENEN.includes('bildzeit')) {
  // Bildzeit: 0/10/30/60 gezeichnete Zombies (künstliche Liste im Client), kleine Auflösung, Grafik niedrig; B ruht
  await gr(B, 64, 36);
  for (const t of [A]) { await t.ev("__z3d.szene.qualitaetSetzen('niedrig')"); await gr(t, 400, 225); }
  await A.ev('(() => { const s = __z3d.steuerung; s.yaw = 0.6; s.pitch = 0.45; s.abstand = 7; })()');
  ergebnis.bildzeit = {};
  for (const n of [0, 10, 30, 60, 0]) {
    await A.ev(`__z3d.probeSetzen(${n})`);
    await sleep(n ? 9000 : 5000);   // Shader + erste Bilder
    const m = await A.ev(`(async () => { const i = __z3d.szene.renderer.info, z = __z3d.zd; const t0 = performance.now(); let f = 0; await new Promise(ok => { const h = () => { if (performance.now() - t0 > 6000) ok(); else { f++; requestAnimationFrame(h); } }; h(); }); return { fps: +(f / ((performance.now() - t0) / 1000)).toFixed(2), bildMs: +__z3d.perf.bild.toFixed(0), jsMs: +__z3d.perf.zd.toFixed(1), dreiecke: i.render.triangles, aufrufe: i.render.calls, gezeichnet: z.statistik.gezeichnet, animiert: z.statistik.animiert, lod: z.statistik.lod }; })()`);
    ergebnis.bildzeit[n + (ergebnis.bildzeit[n] ? 'b' : '')] = m;
    if (n === 30) await A.shot(path.join(bilder2, 'lod_30_zombies.png'));
  }
  await A.ev('__z3d.probeSetzen(0)');
  }
  ergebnis.fehlerA = A.fehler; ergebnis.fehlerB = B.fehler; ergebnis.logsA = A.logs.slice(0, 6);
  await A.schliessen(); await B.schliessen();
} catch (e) { ergebnis.abbruch = String(e.stack ?? e); }
finally { chrome.beenden(); chrome2.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
console.log(JSON.stringify(ergebnis, null, 1));
process.exit(ergebnis.abbruch || ergebnis.fehlerA?.length || ergebnis.fehlerB?.length ? 1 : 0);
