// Waffen-Werkstatt (seit 0.8.2, mit E5 vereinfacht): je Waffe ZWEI PUNKTE – Griff (rechte Hand) und Vorderschaft (linke Hand) – und je Held die Waffengröße einstellen und ins Repo speichern.
// Läuft nur lokal (127.0.0.1) oder mit WERKSTATT=1 am Server (server/werkstatt.mjs). Die Figur ist dieselbe Klasse wie im Spiel (figur.mjs, griffhaltung.mjs): was hier stimmt, stimmt im Spiel.
// Geändert wird im Speicher (Live-Vorschau); „Speichern“ schreibt client/daten/waffenlage.json (Fassung 3; der Block `alt` mit den früheren Lagen bleibt unberührt).
// Die Comic-Helden (?helden=comic) halten ihre Waffen weiter nach den alten Lagen und lassen sich hier nur ansehen.
import * as THREE from 'three';
import { OrbitControls } from './lib/jsm/controls/OrbitControls.js';
import { heldenAuswahl, TEMPO_GEHEN, TEMPO_RENNEN } from '../gemeinsam/regeln.mjs';
import { Figur, figurLaden } from './figur.mjs';
import { waffenmodelleLaden, punkteAnwenden } from './waffenmodelle.mjs';
import { NAMEN as HELDENNAMEN } from './heldenwahl.mjs';

const $ = id => document.getElementById(id), GRAD = Math.PI / 180;
// [Schlüssel in waffenlage.json, Anzeigename, Waffenart im Spiel, Variante]
const WAFFEN = [['pistole', 'Pistole', 'pistole', 0], ['gewehr', 'Sturmgewehr', 'gewehr', 0], ['schrot', 'Schrotflinte', 'schrot', 0], ['armbrust', 'Armbrust', 'armbrust', 0], ['messer_kampf', 'Kampfmesser', 'messer', 0], ['messer_fleischer', 'Fleischermesser', 'messer', 1], ['schlaeger', 'Schläger', 'schlaeger', 0]];
const ZIEL = new THREE.Vector3(0, 1.45, 30);   // Fadenkreuz-Punkt: 30 m geradeaus (die Figur blickt nach +Z)
const BEWEGUNG = { gehen: ['gehen', TEMPO_GEHEN], rennen: ['rennen', TEMPO_RENNEN] };

const renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: true, preserveDrawingBuffer: true });
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fa6bd);
const cam = new THREE.PerspectiveCamera(40, 1, 0.03, 200);
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x8c8a78, 1.5)); const sonne = new THREE.DirectionalLight(0xfff1d6, 1.8); sonne.position.set(-3, 5, 2); scene.add(sonne);
const boden = new THREE.Mesh(new THREE.CircleGeometry(120, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6d7566 })); boden.position.y = -0.002; scene.add(boden);
const raster = new THREE.GridHelper(40, 80, 0x2b3036, 0x59626b); scene.add(raster);   // läuft beim Gehen/Rennen unter der Figur durch
const orbit = new OrbitControls(cam, $('cv')); orbit.enableDamping = false;

const modelle = await waffenmodelleLaden();
const AUSWAHL = heldenAuswahl(location.search);
const state = { held: AUSWAHL[0], waffe: 'gewehr', haltung: 'zielen', pause: false, schmutzig: false };
let figur = null, neueBasis = false;
for (const h of AUSWAHL) $('held').add(new Option(HELDENNAMEN?.[h] ?? h, h));
for (const [k, name] of WAFFEN) $('waffe').add(new Option(name, k));
$('waffe').value = state.waffe; $('haltung').value = state.haltung;
const zeile = () => WAFFEN.find(w => w[0] === state.waffe), eintrag = () => modelle.lage.waffen[state.waffe];
const groesse = () => modelle.lage.groesse?.[state.held]?.[state.waffe] ?? 1;
function groesseSetzen(held, waffe, s) { const g = (modelle.lage.groesse ??= {}); s = +(+s).toFixed(2); if (s === 1) { if (g[held]) { delete g[held][waffe]; if (!Object.keys(g[held]).length) delete g[held]; } } else (g[held] ??= {})[waffe] = s; }

// Marker der beiden Punkte (Kinder der Waffe, immer sichtbar)
const kugel = farbe => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.011, 16, 12), new THREE.MeshBasicMaterial({ color: farbe, depthTest: false, transparent: true, opacity: 0.95 })); m.renderOrder = 30; return m; };
const marker = { griff: kugel(0xff8a3d), vorder: kugel(0x4aa3ff) };

async function figurNeu() {
  if (figur) scene.remove(figur.gruppe);
  figur = new Figur(await figurLaden(state.held), '', modelle); figur.setzePose(0, 0, 0, 0); scene.add(figur.gruppe); figur.mixer?.update(0);
  waffeNeu();
}
function waffeNeu() { const [, , art, nr] = zeile(); figur.variante = nr; figur.waffe = ''; figur.waffeSetzen(art); anwenden(); felder(); }
// Daten → Waffenobjekt und Marker
function anwenden() {
  const o = figur?.waffenObjekt, e = eintrag(); if (!o) return;
  if (figur.griffH) punkteAnwenden(o, e, groesse());
  const s = 1 / (o.userData.skala || 1);
  o.add(marker.griff); marker.griff.position.fromArray(e.griff); marker.griff.scale.setScalar(s); marker.griff.visible = !!figur.griffH;
  o.add(marker.vorder); marker.vorder.visible = !!e.vorder && !!figur.griffH; if (e.vorder) { marker.vorder.position.fromArray(e.vorder); marker.vorder.scale.setScalar(s); }
}
// ---- Rückgängig/Wiederholen: Schnappschüsse der bearbeitbaren Daten
const undo = [], redo = [], schnapp = () => JSON.stringify({ w: modelle.lage.waffen, g: modelle.lage.groesse ?? {} });
let gespeichert = schnapp();
function vorEdit() { const s = schnapp(); if (undo.at(-1) !== s) undo.push(s); redo.length = 0; knoepfe(); }
function holen(von, nach) { if (!von.length) return; nach.push(schnapp()); const d = JSON.parse(von.pop()); modelle.lage.waffen = d.w; modelle.lage.groesse = d.g; anwenden(); felder(); geaendert(); knoepfe(); }
function knoepfe() { $('rueck').disabled = !undo.length; $('wieder').disabled = !redo.length; }
function geaendert() { state.schmutzig = schnapp() !== gespeichert; melde(state.schmutzig ? 'Ungespeicherte Änderungen' : '', 'schmutzig'); }
function melde(text, art = '') { $('meldung').textContent = text; $('meldung').className = art; }

// ---- Felder (cm) ↔ Daten
const aktiv = id => document.activeElement === $(id);
function felder() {
  const e = eintrag(), nah = !['pistole', 'gewehr', 'schrot', 'armbrust'].includes(state.waffe), kit = !figur?.griffH;
  ['gx', 'gy', 'gz'].forEach((id, i) => { if (!aktiv(id)) $(id).value = +(e.griff[i] * 100).toFixed(1); $(id).disabled = kit; });
  $('vzeile').hidden = !e.vorder; if (e.vorder) ['vx', 'vy', 'vz'].forEach((id, i) => { if (!aktiv(id)) $(id).value = +(e.vorder[i] * 100).toFixed(1); $(id).disabled = kit; });
  $('dzeile').hidden = !nah; if (nah) { const eu = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(...e.dreh), 'XYZ'); ['dx', 'dy', 'dz'].forEach((id, i) => { if (!aktiv(id)) $(id).value = Math.round([eu.x, eu.y, eu.z][i] / GRAD); $(id).disabled = kit; }); }
  if (!aktiv('groesse')) $('groesse').value = groesse(); $('groesseW').textContent = groesse().toFixed(2).replace('.', ','); $('groesse').disabled = kit;
  if (kit) melde('Comic-Helden nutzen die früheren Lagen (Block „alt“) und sind hier nur anzusehen.', 'schmutzig');
}
function ausFeldern() {
  const e = eintrag(), z = id => (Number($(id).value) || 0) / 100;
  e.griff = [z('gx'), z('gy'), z('gz')]; if (e.vorder) e.vorder = [z('vx'), z('vy'), z('vz')];
  if (!$('dzeile').hidden) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Number($('dx').value) * GRAD || 0, Number($('dy').value) * GRAD || 0, Number($('dz').value) * GRAD || 0, 'XYZ')); e.dreh = q.toArray().map(v => +v.toFixed(6)); }
  anwenden(); geaendert();
}
for (const id of ['gx', 'gy', 'gz', 'vx', 'vy', 'vz', 'dx', 'dy', 'dz']) { $(id).addEventListener('focus', vorEdit); $(id).addEventListener('input', ausFeldern); }
$('groesse').addEventListener('pointerdown', vorEdit); $('groesse').addEventListener('keydown', vorEdit);
$('groesse').addEventListener('input', () => { groesseSetzen(state.held, state.waffe, $('groesse').value); anwenden(); felder(); geaendert(); });
$('groesseAlle').onclick = () => { vorEdit(); const s = groesse(); for (const [k] of WAFFEN) groesseSetzen(state.held, k, s); anwenden(); felder(); geaendert(); };
$('groesseEins').onclick = () => { vorEdit(); groesseSetzen(state.held, state.waffe, 1); anwenden(); felder(); geaendert(); };

// ---- Punkte mit der Maus ziehen (in der Bildebene; die Animation hält dabei an)
const strahl = new THREE.Raycaster(), ebene = new THREE.Plane(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), maus = new THREE.Vector2();
let zieht = null;
const bildpunkt = o => { const p = o.getWorldPosition(new THREE.Vector3()).project(cam), r = $('cv').getBoundingClientRect(); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; };
function treffer(ev) {
  let best = null, bd = 16;   // Pixel
  for (const [name, m] of Object.entries(marker)) { if (!m.visible || !m.parent) continue; const [x, y] = bildpunkt(m), d = Math.hypot(ev.clientX - x, ev.clientY - y); if (d < bd) { bd = d; best = name; } }
  return best;
}
$('cv').addEventListener('pointerdown', ev => {
  const name = ev.button === 0 ? treffer(ev) : null; if (!name) return;
  ev.preventDefault(); ev.stopImmediatePropagation(); vorEdit(); zieht = { name, pause: state.pause }; state.pause = true; orbit.enabled = false; $('cv').setPointerCapture(ev.pointerId);
}, true);
$('cv').addEventListener('pointermove', ev => {
  if (!zieht) { $('cv').style.cursor = treffer(ev) ? 'grab' : ''; return; }
  const m = marker[zieht.name], o = figur.waffenObjekt, r = $('cv').getBoundingClientRect(); maus.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
  strahl.setFromCamera(maus, cam); ebene.setFromNormalAndCoplanarPoint(cam.getWorldDirection(_n), m.getWorldPosition(_p));
  if (!strahl.ray.intersectPlane(ebene, _p)) return;
  o.worldToLocal(_p); eintrag()[zieht.name] = _p.toArray().map(v => +v.toFixed(3)); anwenden(); felder(); geaendert();
});
const ziehEnde = () => { if (!zieht) return; state.pause = zieht.pause; zieht = null; orbit.enabled = true; pauseKnopf(); };
$('cv').addEventListener('pointerup', ziehEnde); $('cv').addEventListener('pointercancel', ziehEnde);

// ---- Bedienung
function pauseKnopf() { $('pause').textContent = state.pause ? 'Weiter' : 'Pausieren'; $('pause').classList.toggle('an', state.pause); }
$('pause').onclick = () => { state.pause = !state.pause; pauseKnopf(); };
$('held').onchange = async () => { state.held = $('held').value; await figurNeu(); };
$('waffe').onchange = () => { state.waffe = $('waffe').value; waffeNeu(); };
$('haltung').onchange = () => { state.haltung = $('haltung').value; };
function kamera(name) {
  const z = new THREE.Vector3(0, 1.15, 0.2), ort = { links: [3, 1.3, 0.3], rechts: [-3, 1.3, 0.3], vorne: [0.4, 1.3, 3.2], oben: [0.01, 4, 0.3], nah: [1.1, 1.35, 0.9] }[name] ?? [3, 1.3, 0.3];
  if (name === 'nah') z.set(0, 1.25, 0.35);
  cam.position.fromArray(ort); orbit.target.copy(z); orbit.update();
  for (const k of document.querySelectorAll('[data-kam]')) k.classList.toggle('an', k.dataset.kam === name);
}
for (const k of document.querySelectorAll('[data-kam]')) k.onclick = () => kamera(k.dataset.kam);
$('rueck').onclick = () => holen(undo, redo); $('wieder').onclick = () => holen(redo, undo);
addEventListener('keydown', e => { if (e.target.matches('input,select')) return; if (e.ctrlKey && e.code === 'KeyZ') { e.preventDefault(); holen(undo, redo); } if (e.ctrlKey && e.code === 'KeyY') { e.preventDefault(); holen(redo, undo); } });
$('zurueck').onclick = () => { if (state.schmutzig && !confirm('Alle ungespeicherten Änderungen verwerfen?')) return; const d = JSON.parse(gespeichert); modelle.lage.waffen = d.w; modelle.lage.groesse = d.g; undo.length = redo.length = 0; anwenden(); felder(); geaendert(); knoepfe(); };
async function speichern() {
  try {
    const r = await fetch('werkstatt/speichern', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ waffenlage: modelle.lage }) }), j = await r.json();
    if (!r.ok) throw new Error(j.fehler ?? r.status);
    gespeichert = schnapp(); state.schmutzig = false; melde('Gespeichert: ' + j.geschrieben.join(', '), 'gut');
  } catch (e) { melde('Nicht gespeichert: ' + e.message, 'fehler'); }
}
$('speichern').onclick = speichern;
addEventListener('beforeunload', e => { if (state.schmutzig) e.preventDefault(); });
function bildGroesse() { const c = $('cv'); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(c.clientWidth, c.clientHeight, false); cam.aspect = c.clientWidth / c.clientHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', bildGroesse); bildGroesse();

// ---- Schleife
const uhr = new THREE.Clock();
function bild() {
  requestAnimationFrame(bild); if (!figur) return;
  const dt = Math.min(0.05, uhr.getDelta()), h = state.haltung, art = zeile()[2], bew = BEWEGUNG[h], alt = figur.schluessel;
  figur.setzeAnim(bew ? bew[0] : 'stehen', { waffe: art, zielt: h === 'zielen' });
  if (bew && !state.pause) raster.position.z = (raster.position.z - bew[1] * dt) % 0.5;   // Boden zieht entgegen der Bewegung durch
  if (h === 'nachladen') { if (!figur.ueberArt) figur.ueberlagern('nachladen', 4); if (figur.ueberT < 0.2) figur.ueberlagern('nachladen', 4); } else if (figur.ueberArt) figur.ueberAus();
  if (state.pause && figur.schluessel !== alt) { figur.mixer?.update(0.25); neueBasis = true; }   // beim Wechsel in der Pause die Überblendung zu Ende rechnen
  figur.aktualisieren(state.pause ? 0 : dt);
  // Pause: Der Mixer schreibt bei unveränderter Zeit keine Knochen neu → Basis-Pose herstellen, sonst rechnet sich die Haltung jedes Bild neu auf die schon korrigierte Pose (Zappeln)
  if (!state.pause || neueBasis) { figur.basisMerken(); neueBasis = false; } else figur.basisHerstellen();
  figur.haltungAnwenden(state.pause ? 0.016 : dt, ZIEL, h === 'zielen');
  renderer.render(scene, cam);
}
window.__w = { state, modelle, marker, bildpunkt, undo, redo, cam, orbit, kamera, eintrag, groesse, speichern, get figur() { return figur; }, waffeNeu, figurNeu };
await figurNeu(); kamera('links'); pauseKnopf(); bild(); window.__bereit = true;
