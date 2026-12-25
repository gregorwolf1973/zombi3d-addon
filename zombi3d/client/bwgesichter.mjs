// Soldatengesichter im Bild (gemeinsam/bwgesichter.mjs; BW 0.99.7, Seite N 1.0): Ein Rocketbox-Soldat behält seine Figur (GLB, Clips, Uniform, Helm); nur das Material des Kopfes (bei manchen auch des
// Körpers, für die Hände) wird gegen eine Kopie mit der Textur der Variante getauscht. Die Variante folgt fest aus der Id des Soldaten; Variante 0 = eigenes Gesicht.
// Texturen (modelle/bwgesichter/<figur>_<n>[_koerper].webp, je rund 100 KB) laden erst, wenn ein Soldat sie braucht; bis dahin trägt er sein eigenes Gesicht.
import * as THREE from 'three';
import { GESICHTER, gesichtVariante } from '../gemeinsam/bwgesichter.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { SPAREN, TEXTUR_MAX } from './sparen.mjs';

const texturen = new Map();     // Datei → Promise<Texture|null>
const materialien = new Map();  // Material-uuid + Datei → Promise<Material|null>

function textur(datei, vorbild) {
  if (!texturen.has(datei)) texturen.set(datei, (async () => {
    const antwort = await fetch(datei.includes('/') ? `modelle/figuren/${datei}.webp` : `modelle/bwgesichter/${datei}.webp`); if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
    const bild = await createImageBitmap(await antwort.blob(), SPAREN ? { resizeWidth: TEXTUR_MAX, resizeHeight: TEXTUR_MAX, resizeQuality: 'high', premultiplyAlpha: 'none' } : { premultiplyAlpha: 'none' });
    const t = new THREE.Texture(bild); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;   // wie die Texturen aus der GLB (GLTFLoader)
    if (vorbild) { t.wrapS = vorbild.wrapS; t.wrapT = vorbild.wrapT; t.anisotropy = vorbild.anisotropy; t.minFilter = vorbild.minFilter; t.magFilter = vorbild.magFilter; } else { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
    t.needsUpdate = true; return t;
  })().catch(err => { console.warn('Soldatengesicht ' + datei + ' nicht geladen:', err.message); return null; }));
  return texturen.get(datei);
}
function material(alt, datei) {
  const k = alt.uuid + '|' + datei;
  if (!materialien.has(k)) materialien.set(k, textur(datei, alt.map).then(t => { if (!t) return null; const m = alt.clone(); m.map = t; m.needsUpdate = true; return m; }));
  return materialien.get(k);
}

// fig: Figur (client/figur.mjs) einer Soldatenfigur (bw_m5, g_s1, …; Figuren ohne Liste bleiben), id: Netz-Id des Soldaten (oder ein anderer fester Schlüssel). Gibt die Variante zurück.
export function gesichtAnlegen(fig, figur, id) {
  const v = gesichtVariante(figur, id); if (v) gesichtSetzen(fig, figur, v);
  return v;
}
// 24.12. ukrainische Soldaten (gemeinsam/gegner.mjs land: 'ua'): Uniform, Helm und Tragegurte aus modelle/figuren/ua (tools/ua_uniform_bauen.mjs), dazu ein erlaubtes Gesicht (nur Kopf)
const UNIFORM = /_(body|helmet|equipment)$/;
export const UA_TEXTUREN = Object.freeze({ g_s1: 'sm002', g_s3: 'sm004', g_s4: 'sm005' });
export function uniformAnlegen(fig, art, id) {
  const G = GEGNER[art]; if (G?.land !== 'ua' || !fig?.koerper) return null;
  let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const v = G.gesicht[h % G.gesicht.length], warten = [];
  fig.koerper.traverse(o => { if (!o.isMesh || Array.isArray(o.material) || !UNIFORM.test(o.material?.name ?? '')) return; const alt = o.material; warten.push(material(alt, 'ua/' + alt.name).then(m => { if (m && o.material === alt) o.material = m; })); });
  if (v) fig.koerper.traverse(o => { if (!o.isMesh || Array.isArray(o.material) || !/_head$/.test(o.material?.name ?? '')) return; const alt = o.material; warten.push(material(alt, `${G.figur}_${v}`).then(m => { if (m && o.material === alt) o.material = m; })); });
  return Promise.all(warten);
}
let uaBereit = null;   // null: noch nicht angefordert; die Uniformen laden, bevor der erste Ukrainer erscheint (sonst trüge er kurz die der Seite N)
export function uniformBereit(art) {
  if (GEGNER[art]?.land !== 'ua') return true;
  if (uaBereit === null) { uaBereit = false; Promise.all(Object.values(UA_TEXTUREN).flatMap(n => ['body', 'helmet', 'equipment'].map(t => textur(`ua/${n}_${t}`, null)))).then(() => { uaBereit = true; }); }
  return uaBereit;
}
// Gesicht v (1…) fest auflegen (1.0 Gesichtshelden „<figur>_g<v>“, client/figur.mjs); fig braucht nur `koerper`. Promise: erfüllt, wenn die Texturen sitzen (Auswahlbilder)
export function gesichtSetzen(fig, figur, v) {
  const e = GESICHTER[figur]?.[v - 1]; if (!e || !fig?.koerper) return Promise.resolve();
  const name = `${figur}_${v}`, warten = [];
  fig.koerper.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const alt = o.material, datei = /_head$/.test(alt.name) ? name : e.koerper && /_body$/.test(alt.name) ? name + '_koerper' : null;
    if (datei) warten.push(material(alt, datei).then(m => { if (m && o.material === alt) o.material = m; }));
  });
  return Promise.all(warten);
}
