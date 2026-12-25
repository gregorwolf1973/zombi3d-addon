// 22.12. Gregor: „Laden soll es möglichst viel schon vorab im Hintergrund“. Soldaten, Waffen, Fahrzeuge und Menschen kamen bisher erst nach dem Beitritt: Dateien, dann ihre
// Shader (rund 140 der 380) und ihr erstes Zeichnen – alles hinter dem Ladebild. Hier entsteht während der Auswahl von jeder Art EIN Muster, so gebaut wie im Spiel, unter
// einer unsichtbaren Gruppe; Vorwärmer und vorzeichnen (client/vorwaermen.mjs) machen es fertig. Das Spiel klont danach dieselben Vorlagen: Netze, Bilder und Programme
// sind schon da. Die Muster bleiben hängen, damit three ihre Programme nicht wieder freigibt. Nicht im Sparmodus (Tablet: Speicher).
import * as THREE from 'three';
import { Figur } from './figur.mjs';
import { WAFFENDEF } from './waffenmodelle.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { ZIELARTEN, zielAktiv } from '../gemeinsam/fahrzeuge.mjs';
import { MENSCH_ARTEN } from '../gemeinsam/menschen.mjs';
import { menschLaden, menschKlon } from './menschenmodelle.mjs';
import { ausruestungLaden } from './ausruestung.mjs';
import { luft, istEilig } from './luft.mjs';

// ohne den Umweg über add(): der Vorwärmer (add-Haken) übersetzte sonst jedes Muster sofort und am Stück
const anhaengen = (g, o) => { if (!o) return; o.removeFromParent(); g.children.push(o); o.parent = g; };

// krieg: Gefecht (Soldaten, Militärfahrzeuge); held: Name der gewählten Figur; fahrzeuge: weltobjekte.fahrzeuge; stand(Anteil)
export async function musterBauen({ scene, held, heldHolen, waffenModelle, fahrzeuge, krieg, stand = null }) {
  const g = new THREE.Group(); g.name = 'muster'; g.visible = false; g.position.y = -400; scene.children.push(g); g.parent = scene;
  const figuren = [...new Set([held, ...(krieg ? Object.entries(GEGNER).map(([n, d]) => d.figur ?? n) : [])])], wagen = krieg ? ['leopard', 'marder', ...ZIELARTEN.filter(zielAktiv)] : [], n = figuren.length + wagen.length + MENSCH_ARTEN.length + 2;
  let fertig = 0; const weiter = async () => { stand?.(++fertig / n); await luft(); };
  const versuch = async f => { try { await f(); } catch (e) { console.warn('[muster]', e?.message ?? e); } await weiter(); };
  await versuch(() => ausruestungLaden());
  let erste = null;
  for (const name of figuren) await versuch(async () => { const d = await heldHolen(name); if (!d) return; await luft(); const f = new Figur(d, '', waffenModelle); erste ??= f; anhaengen(g, f.gruppe); });
  await versuch(async () => {   // jede Waffe einmal in der Hand (Spielerwaffen) und die der Feinde
    if (erste) for (const art of Object.keys(WAFFENDEF)) { erste.waffeSetzen(art); const w = erste.waffenObjekt; if (w) { erste.waffenObjekt = null; anhaengen(g, w); } await luft(); }
    if (krieg) for (const datei of new Set(Object.values(GEGNER).map(d => d.waffe))) if (!WAFFENDEF[datei]) { if (!waffenModelle.feindBereit(datei)) await waffenModelle.feindLaden(datei); anhaengen(g, waffenModelle.erzeugeFeind(datei)); await luft(); }
  });
  for (const art of new Set(wagen)) await versuch(async () => { if (istEilig()) return;   // „Weiter“ ist gedrückt: nur noch das Nötige (Soldaten, Waffen), der Rest kommt im Spiel nach Bedarf
    await Promise.all([fahrzeuge?.nachladen?.(art), fahrzeuge?.fernLaden?.(art)]);
    for (const m of [fahrzeuge?.modelle.get(art), fahrzeuge?.fern.get(art)]) if (m) { await luft(); const k = m.clone(true); k.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); anhaengen(g, k); }   // wie client/fahrzeugdarstellung.mjs bauen
  });
  for (let typ = 0; typ < MENSCH_ARTEN.length; typ++) if (!MENSCH_ARTEN[typ].nur) await versuch(async () => { if (istEilig()) return; const d = await menschLaden(typ); if (d) anhaengen(g, menschKlon(d).wurzel); });
  g.updateMatrixWorld(true); return g;
}

// Dateien, die der letzte Start erst nach „Weiter“ brauchte (gemerkt von client/offline.js), schon jetzt in den Browser-Speicher holen: zwei gleichzeitig, nachrangig
export async function dateienVorab({ stand = null } = {}) {
  let liste = []; try { liste = JSON.parse(localStorage.getItem('zombi3d.ladeliste') ?? '{}')?.nach ?? []; } catch { return; }
  const da = new Set(performance.getEntriesByType('resource').map(e => decodeURIComponent(new URL(e.name).pathname))), offen = liste.filter(p => typeof p === 'string' && !da.has(new URL(p, location.href).pathname)), n = offen.length; if (window.__z3dOffline) window.__z3dOffline.vorgeholt = [...offen];
  const holen = async () => { for (let p; !istEilig() && (p = offen.shift());) { try { const r = await fetch(p.split('/').map(encodeURIComponent).join('/'), { priority: 'low' }); await r.arrayBuffer(); } catch { /* lädt später */ } stand?.(1 - offen.length / n); await luft(); } };
  if (n) await Promise.all([holen(), holen()]);
}
