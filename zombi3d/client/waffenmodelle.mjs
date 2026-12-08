// Waffenmodelle (Sketchfab CC BY 4.0, Sturmgewehr Quaternius CC0, siehe CREDITS.md; client/modelle/<datei>.glb, gebaut von tools/echt/waffen_bauen.mjs) laden.
// Alle Modelle liegen schon im Waffenrahmen: +x = Laufrichtung (Klinge/Schlagende), +y = oben, +z = rechts vom Schützen, Ursprung nahe dem Griff, Maße in Metern.
// Marker-Knoten im Modell: `muendung` (Mündungsfeuer), `vorder`, `griff` (Vorgaben aus dem Bau).
// Seit E5 (waffenlage.json Fassung 3) hat jede Waffe ZWEI PUNKTE – `griff` (Handfläche der Waffenhand) und `vorder` (Handfläche der Stützhand) – und je Held nur noch eine Größe;
// die Haltung rechnet client/griffhaltung.mjs (Waffe an Schulter/Brust, Hände per IK), die Ego-Ansicht client/egosicht.mjs. Die Comic-Helden (Kit-Skelett) halten ihre Waffen weiter
// nach der alten Lage relativ zum Hand-Socket (Block `alt` der Datei, client/haltung.mjs). Eingestellt wird in der Waffen-Werkstatt (werkstatt.html).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';

export const WAFFENDEF = {
  pistole: { dateien: ['pistole'], haltung: 'aim' },
  gewehr: { dateien: ['gewehr'], haltung: 'aim' },
  schrot: { dateien: ['schrot'], haltung: 'aim' },
  armbrust: { dateien: ['armbrust'], haltung: 'aim' },   // 0.54.0: tools/armbrust_bauen.py
  messer: { dateien: ['messer', 'fleischermesser'], haltung: 'idle', nahkampf: true },   // zwei Varianten, je Figur nach Name
  schlaeger: { dateien: ['schlaeger'], haltung: 'idle', nahkampf: true },
  // 0.73.0 Gefecht
  ak: { dateien: ['ak'], haltung: 'aim' }, pkm: { dateien: ['pkm'], haltung: 'aim' }, mg3: { dateien: ['mg3'], haltung: 'aim' }, scharf: { dateien: ['scharf'], haltung: 'aim' },
  rpg7: { dateien: ['rpg7'], haltung: 'aim' }, panzerfaust: { dateien: ['panzerfaust'], haltung: 'aim' },
};
export const KRIEGSWAFFEN = ['ak', 'pkm', 'mg3', 'scharf', 'rpg7', 'panzerfaust'];   // gehalten wie das Sturmgewehr, Griffpunkte aus dem Modell
// Modelldatei → Schlüssel in waffenlage.json
const KRIEGSWAFFEN_DATEI = ['ak', 'pkm', 'mg3', 'scharf', 'rpg7', 'panzerfaust'];
export const LAGE_SCHLUESSEL = { pistole: 'pistole', gewehr: 'gewehr', schrot: 'schrot', armbrust: 'armbrust', messer: 'messer_kampf', fleischermesser: 'messer_fleischer', schlaeger: 'schlaeger', ...Object.fromEntries(KRIEGSWAFFEN_DATEI.map(n => [n, n])) };
const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);

async function json(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(url + ': ' + r.status); return r.json(); }

// Alte Lage (Fassung 2, Block `alt`) auf ein Waffenobjekt anwenden: lokale Matrix relativ zum Socket, Stützhand-Marker, Anzug – nur noch für die Comic-Helden (haltung.mjs).
export function lageAnwenden(o, e) {
  const s = e.skala ?? 1;
  o.matrixAutoUpdate = false; o.matrix.compose(new THREE.Vector3(...e.pos), new THREE.Quaternion(...e.quat).normalize(), new THREE.Vector3(s, s, s)); o.matrixWorldNeedsUpdate = true;
  if (e.vorder) { let v = o.userData.vorder; if (!v) { v = new THREE.Object3D(); v.name = 'vorder'; o.add(v); o.userData.vorder = v; } v.position.set(...e.vorder); }
  else o.userData.vorder = null;   // kein Stützhand-Punkt (Nahkampf)
  o.userData.anzug = e.anzug ?? 0; o.userData.lage = e;
}
// Griffpunkte (Fassung 3) auf ein Waffenobjekt legen – auch für Live-Änderungen in der Werkstatt. e = waffen.<schlüssel>, skala = Größe für diesen Helden
export const KLASSE = { pistole: 'kurz', gewehr: 'lang', schrot: 'lang', armbrust: 'lang', ak: 'lang', pkm: 'lang', mg3: 'lang', scharf: 'lang', rpg7: 'lang', panzerfaust: 'lang' };   // Haltung: Langwaffe (Kolben an der Schulter), Kurzwaffe (beide Hände am Griff); alles andere 'nah' = in der Hand
export function punkteAnwenden(o, e, skala = 1) {
  const u = o.userData;
  (u.griffP ??= new THREE.Vector3()).set(...e.griff); (u.dreh ??= new THREE.Quaternion()).set(...(e.dreh ?? [0, 0, 0, 1])).normalize();
  u.vorder = e.vorder ? (u.vorder?.isVector3 ? u.vorder : new THREE.Vector3()).set(...e.vorder) : null;
  u.skala = skala; u.finger = e.finger ?? null; u.fingerL = e.fingerL ?? null;
}

// 0.85.2: kleine Himmelsumgebung (Verlauf wie beim Glas der Häuser) für Glanz auf Metallteilen (Stahl, Messing, Kupfer); nur Materialien mit Metallanteil
let umgebung = null;
export function waffenUmgebung() {
  if (umgebung) return umgebung;
  const B = 64, H = 32, d = new Uint8Array(B * H * 4), oben = new THREE.Color(0.55, 0.72, 1.0), rand = new THREE.Color(1.0, 0.98, 0.95), boden = new THREE.Color(0.30, 0.28, 0.24), c = new THREE.Color();
  for (let y = 0; y < H; y++) {
    const h = (y + 0.5) / H * 2 - 1;   // −1 unten … +1 oben
    if (h > 0) c.copy(oben).lerp(rand, Math.pow(1 - h, 2.5)); else c.copy(boden).lerp(new THREE.Color(0.8, 0.8, 0.78), Math.max(0, 1 + h * 2));
    for (let x = 0; x < B; x++) d.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * B + x) * 4);
  }
  umgebung = new THREE.DataTexture(d, B, H); umgebung.mapping = THREE.EquirectangularReflectionMapping; umgebung.colorSpace = THREE.SRGBColorSpace;
  umgebung.magFilter = umgebung.minFilter = THREE.LinearFilter; umgebung.needsUpdate = true;
  return umgebung;
}
// 0.87.0 die Himmelsumgebung ist fest hell: ihr Anteil folgt dem Licht (nachts und im Haus kaum Glanz), sonst leuchtet das Metall im Dunkeln
const GLANZ = new Set(); let glanzWert = 1;
export function glanzSetzen(f) { if (Math.abs(f - glanzWert) < 0.005) return; glanzWert = f; for (const m of GLANZ) m.envMapIntensity = f; }
function glanz(o) { for (const m of [o.material].flat()) if (m?.metalness > 0 && !m.envMap) { m.envMap = waffenUmgebung(); m.envMapIntensity = glanzWert; GLANZ.add(m); m.needsUpdate = true; } }

export async function waffenmodelleLaden() {
  const roh = {};   // Dateiname → Modell
  let lage = null, sockets = null;
  try { [lage, sockets] = await Promise.all([json('daten/waffenlage.json'), json('daten/handsockets.json')]); } catch (e) { console.warn('Hand-/Waffendaten fehlen, einfache Vorgaben:', e.message); }
  await Promise.all([...new Set(Object.values(WAFFENDEF).flatMap(d => d.dateien))].map(async f => {
    try {
      const g = (await lader.loadAsync(`modelle/${f}.glb`)).scene;
      g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; glanz(o); } });
      g.userData = { ...g.userData, muendung: g.getObjectByName('muendung'), vorder: g.getObjectByName('vorder'), griff: g.getObjectByName('griff') };
      roh[f] = g;
    } catch (e) { console.warn('Waffenmodell ' + f + ' fehlt:', e.message); }
  }));
  const datei = (art, nr = 0) => { const d = WAFFENDEF[art]; return d && roh[d.dateien[nr % d.dateien.length]] ? d.dateien[nr % d.dateien.length] : d?.dateien.find(x => roh[x]); };
  const feind = new Map();   // 0.70.0: Waffen der feindlichen Soldaten (ak, pkm), erst bei Bedarf
  const m = {
    feindBereit: f => feind.has(f),
    feindLaden(f) {
      return lader.loadAsync(`modelle/${f}.glb`).then(({ scene: g }) => { g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; glanz(o); } }); feind.set(f, g); })
        .catch(e => { console.warn('Waffenmodell ' + f + ' fehlt:', e.message); feind.set(f, null); });
    },
    // Waffenobjekt wie ein Sturmgewehr gehalten; Griffpunkte aus dem Modell
    erzeugeFeind(f) {
      const g = feind.get(f); if (!g) return null;
      const o = g.clone(true);
      o.userData = { muendung: o.getObjectByName('muendung'), datei: f, schluessel: 'gewehr', art: 'gewehr', haltung: 'aim', klasse: 'lang', hintenX: g.userData.zombi3d?.hintenX ?? 0, vorneX: g.userData.zombi3d?.vorneX ?? 0 };
      punkteAnwenden(o, { griff: [0, 0, 0], vorder: o.getObjectByName('vorder')?.position.toArray() ?? null });
      return o;
    },
    lage, sockets,   // die geladenen JSON (die Werkstatt ändert sie im Speicher; neue Waffenobjekte übernehmen die Werte)
    // Rohmodelle je Waffenart (erste Variante) – für die Ego-Ansicht
    roh: Object.fromEntries(Object.keys(WAFFENDEF).map(a => [a, roh[datei(a)]]).filter(([, x]) => x)),
    // neues Waffenobjekt: nr = Variante (z. B. Messer). alt = true: Comic-Helden, Lage relativ zum rechten Socket (Kind des Sockets); sonst Griffpunkte (Kind der Figurgruppe bzw. des Ego-Halters)
    erzeuge(art, nr = 0, held = null, alt = false) {
      const f = datei(art, nr); if (!f) return null;
      const o = roh[f].clone(true), k = LAGE_SCHLUESSEL[f];
      o.userData = { muendung: o.getObjectByName('muendung'), datei: f, schluessel: k, art, haltung: WAFFENDEF[art].haltung, klasse: KLASSE[art] ?? 'nah', hintenX: roh[f].userData.zombi3d?.hintenX ?? 0, vorneX: roh[f].userData.zombi3d?.vorneX ?? 0 };
      if (alt) { Object.assign(o.userData, { griff: o.getObjectByName('griff'), vorder: o.getObjectByName('vorder'), anzug: 0 }); const e = m.lageAlt(f, held); if (e) lageAnwenden(o, e); return o; }
      const wie = KRIEGSWAFFEN.includes(k) && lage?.waffen?.gewehr ? { ...lage.waffen.gewehr, vorder: o.getObjectByName('vorder')?.position.toArray() ?? null } : null;
      punkteAnwenden(o, lage?.waffen?.[k] ?? wie ?? { griff: [0, 0, 0], vorder: o.getObjectByName('vorder')?.position.toArray() ?? null }, m.groesse(held, k));
      return o;
    },
    groesse(held, k) { return lage?.groesse?.[held]?.[k] ?? 1; },
    // Fassung 2 (Block alt): helden.<held>.<waffe>, sonst die Vorgabe waffen.<waffe>
    lageAlt(f, held = null) { const k = LAGE_SCHLUESSEL[f]; return lage?.alt?.helden?.[held]?.[k] ?? lage?.alt?.waffen?.[k] ?? null; },
  };
  return m;
}

// Waffenkiste (Quaternius-Truhe, CC0): Objekt für die Szene
export async function kisteLaden() {
  try { const g = (await lader.loadAsync('modelle/kiste.glb')).scene; g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.scale.setScalar(1.6); return g; } catch (e) { console.warn('Kiste fehlt:', e.message); return null; }
}
