// Ego-Ansicht (E5) im echten Spiel (headless Chrome, ohne google-chrome übersprungen): Die eigene Figur wird in Ego nicht gezeichnet (Materialien ohne Farb-/Tiefenschreiben, Schatten bleibt),
// stattdessen das Viewmodel (eigene Szene, Waffe + Arme mit den Händen an den zwei Punkten); die Mündung liegt unten rechts im Bild, beim Zielen in der Mitte; zurück in Third-Person ist alles wie vorher.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';
import { EGO_ARME } from '../gemeinsam/egoarme.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Ego-Ansicht: Viewmodel statt Körper, Hände an Griff und Vorderschaft, Mündung unten rechts bzw. beim Zielen mittig, Faust und Nahkampf', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=ego&figur=lea&sprache=aus&ohnepaket`);   // gerechnete Ego-Arme (die animierten Pakete prüft egopaket.test.mjs)
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000), 'startet ' + JSON.stringify(A.fehler.slice(0, 3)));
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
    await A.warteBis('__z3d.fps > 1', 60000);
    const koerper = () => A.ev(`(() => { let n = 0, aus = 0; __z3d.eigene.gruppe.traverse(o => { if (o.isMesh) { n++; if ([].concat(o.material).every(m => m.colorWrite === false && m.depthWrite === false)) aus++; } }); return [n, aus, __z3d.eigene.gruppe.visible]; })()`);
    // Mündung des Viewmodels im Bild (−1…1, y nach oben) und Abstand der Ego-Hände zu den Punkten
    const ego = () => A.ev(`(() => { const e = __z3d.ego, o = e.obj, V = __z3d.szene.kamera.position.constructor, m = o.userData.muendung ? o.userData.muendung.getWorldPosition(new V()).project(e.kamera) : null;
      const d = (a, p) => p ? a.rahmen.getWorldPosition(new V()).distanceTo(o.localToWorld(p.clone())) : null; return { sichtbar: e.sichtbar, art: e.art, mx: m?.x, my: m?.y, r: d(e.arme.R, o.userData.griffP), l: d(e.arme.L, o.userData.vorder) }; })()`);
    // E14: kein Handgelenk verdreht, beide Unterarme kommen von unten (Ellbogen → Handgelenk zeigt nach oben), beim Gewehr/Schrot die linke Hand fast gerade
    const handgelenke = async was => {
      const m = await A.ev(`(() => { const e = __z3d.ego, V = __z3d.szene.kamera.position.constructor; return ['L', 'R'].map(S => { const a = e.arme[S]; return { S, art: e.art, hoch: a.ende.getWorldPosition(new V()).sub(a.unter.getWorldPosition(new V())).normalize().y, ...e.messen(S) }; }); })()`);
      for (const h of m) { assert.ok(h.dreh < 3, `${was} ${h.S}: Handgelenk nicht verdreht (${h.dreh.toFixed(1)}°)`); assert.ok(h.hoch > 0.25, `${was} ${h.S}: Unterarm kommt von unten (${h.hoch.toFixed(2)})`); if (h.S === 'L' && h.art !== 'pistole') assert.ok(h.knick < 26, `${was}: linkes Handgelenk gerade (${h.knick.toFixed(0)}°)`); }
    };
    for (const w of ['pistole', 'gewehr', 'schrot']) {
      await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 10], null] }; T.steuerung.egoModus = false; T.steuerung.zielen = false; T.steuerung.pitch = 0.05; })()`); await sleep(700);
      let k = await koerper(); assert.ok(k[0] > 1 && k[1] === 0 && k[2], w + ': Third-Person zeichnet die Figur'); assert.equal((await ego()).sichtbar, false, w + ': kein Viewmodel in Third-Person');
      await A.ev('__z3d.steuerung.egoModus = true'); await sleep(900);
      k = await koerper(); assert.ok(k[1] === k[0] && k[2], `${w}: in Ego ist die Figur unsichtbar, bleibt aber in der Szene (Schatten) – ${k}`);
      let e = await ego(); assert.equal(e.sichtbar, true); assert.equal(e.art, w);
      assert.ok(e.mx > 0.05 && e.mx < 0.6 && e.my < -0.1 && e.my > -0.95, `${w}: Mündung unten rechts (${e.mx.toFixed(2)}, ${e.my.toFixed(2)})`);
      assert.ok(e.r < 0.02 && e.l < 0.02, `${w}: Ego-Hände an Griff (${e.r.toFixed(3)}) und Vorderschaft (${e.l.toFixed(3)})`);
      await handgelenke(w + ' Hüfte');
      const mw = await A.ev(`(() => { const T = __z3d, V = T.szene.kamera.position.constructor, v = T.wk.muendung(new V(), T.eigene.gruppe.position), c = T.szene.kamera, r = new V(); c.getWorldDirection(r); return v.clone().sub(c.position).dot(r); })()`);
      assert.ok(mw > 0.3 && mw < 1.4, `${w}: Leuchtspur beginnt ${mw.toFixed(2)} m vor der Kamera`);
      await A.ev('__z3d.steuerung.zielen = true'); await sleep(900);
      await handgelenke(w + ' Zielen');
      e = await ego(); assert.ok(Math.abs(e.mx) < 0.05 && e.my < 0.02 && e.my > -0.6, `${w}: beim Zielen in der Bildmitte unter dem Fadenkreuz (${e.mx.toFixed(2)}, ${e.my.toFixed(2)})`);
      await A.ev('(() => { __z3d.steuerung.zielen = false; __z3d.wk.nachladenStart(2); })()'); await sleep(900);
      const kipp = await A.ev('__z3d.ego.lad'); assert.ok(kipp > 0.8, `${w}: beim Nachladen kippt die Waffe weg (${kipp.toFixed(2)})`);
      await sleep(1500); assert.ok(await A.ev('__z3d.ego.lad') < 0.1, w + ': nach der Nachladezeit ist sie zurück');
    }
    for (const [nk, art] of [[null, 'faust'], ['messer', 'messer'], ['schlaeger', 'schlaeger']]) {
      await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 0, nk: ${JSON.stringify(nk)} }; })()`); await sleep(600);
      const e = await ego(); assert.equal(e.art, art); assert.ok(e.sichtbar && e.r < 0.02, `${art}: rechte Ego-Hand am Griff (${e.r.toFixed(3)})`);
    }
    // 0.26.0: Armmodell in der Verwaltung wechseln – gilt ohne Neustart; jedes Modell greift an beiden Punkten, kein Handgelenk verdreht, nur ein Paar Arme in der Szene
    for (const a of [...EGO_ARME.slice(1), EGO_ARME[0]]) {
      server.einstellungenAnwenden({ egoansicht: { arme: a.id } });
      assert.ok(await A.warteBis(`__z3d.ego.armModell === '${a.id}'`, 30000), a.id + ': Modell geladen');
      for (const w of ['pistole', 'gewehr', 'schrot']) for (const zielen of [false, true]) {
        await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 10], null] }; T.steuerung.zielen = ${zielen}; })()`); await sleep(900);
        const e = await ego(), was = `${a.id} ${w}${zielen ? ' Zielen' : ' Hüfte'}`;
        assert.ok(e.r < 0.02 && e.l < (zielen ? 0.025 : 0.02), `${was}: Hände an Griff (${e.r?.toFixed(3)}) und Vorderschaft (${e.l?.toFixed(3)})`);   // beim Zielen setzt egolage die linke Hand gut 2 cm daneben
        await handgelenke(was);
      }
      assert.equal(await A.ev("__z3d.ego.scene.children.filter(o => o.getObjectByName('forearmR')).length"), 1, a.id + ': das alte Modell ist entfernt');
    }
    // wer später beitritt, bekommt die Wahl beim Beitritt
    server.einstellungenAnwenden({ egoansicht: { arme: 'arm6' } });
    const B = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=neu&figur=lea&sprache=aus`);
    assert.ok(await B.warteBis("window.__bereit === true && window.__z3d.ego.armModell === 'arm6'", 120000), 'Beitritt: gewählte Arme');
    await B.schliessen();
    await A.ev('__z3d.steuerung.zielen = false; __z3d.steuerung.egoModus = false'); await sleep(500);
    const k = await koerper(); assert.ok(k[1] === 0, 'zurück in Third-Person ist die Figur wieder zu sehen');
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
