// 10.12. Gregor: Helm und Schutzweste am Körper zeigen, wenn der Spieler sie trägt (Server: Spieler.flags Bit 7 Helm, Bit 8 Weste, server/netzfeld.mjs).
// Helm: eigenes Netz „helm“ im Figurmodell (tools/helm_tauschen.mjs), dafür verschwindet das Netz „muetze“. Weste: Ausrüstungsteil am Brustknochen (client/ausruestung.mjs TRACHT).
// Zunächst nur die Figuren in TRACHT.figuren (Test mit Tobias, bw_m5).
import { TRACHT, anlegen, ausruestungBereit, ausruestungLaden } from './ausruestung.mjs';
import { patchesSetzen, westenPatch } from './patches.mjs';
import { heldBasis } from '../gemeinsam/bwgesichter.mjs';
import { SPAREN } from './sparen.mjs';

export const TRACHT_HELM = 128, TRACHT_WESTE = 256;

// fig: client/figur.mjs Figur; figur: Heldenname (auch Gesichtshelden bw_m5_g1 …); quelle: ungeklonte Szene der Figurdaten (Ruhepose zum Messen)
// vorschau: Heldenwahl (client/heldenbuehne.mjs) – dort immer mit allen Aufnähern, auch im Sparmodus (nur eine Figur, kostet nichts)
export function trachtSetzen(fig, figur, flags, quelle, vorschau = false) {
  anziehen(fig, figur, flags, quelle, vorschau);
  // Ego-Sicht: die eigene Figur wirft nur Schatten (figur.mjs nurSchatten). Was erst danach dazukommt (Weste, Aufnäher), muss das nachholen – sonst
  // schwebt es sichtbar vor der Kamera.
  const stand = `${!!fig?.patchesFertig}${!!fig?.trachtWeste}${!!fig?.trachtWeste?.[0]?.userData.patch}`;
  if (fig && fig.trachtStand !== stand) { fig.trachtStand = stand; if (fig.nurS) { fig.nurS = false; fig.nurSchatten(true); } }
}
function anziehen(fig, figur, flags, quelle, vorschau) {
  if (fig?.koerper) patchesSetzen(fig, heldBasis(figur).figur, figur, quelle, SPAREN && !vorschau);   // 10.12. Aufnäher (client/patches.mjs); 12.12. Gregor: im Sparmodus (Tablet) im Spiel nur die Flaggen, in der Vorschau alle
  if (!fig?.koerper || !TRACHT.figuren.has(heldBasis(figur).figur)) return;
  const helm = !!(flags & TRACHT_HELM), weste = !!(flags & TRACHT_WESTE);
  if (fig.trachtHelm !== helm) {
    fig.trachtHelm = helm;
    fig.koerper.traverse(o => { if (o.name === 'helm') o.visible = helm; else if (o.name === 'muetze') o.visible = !helm; });
  }
  if (weste && !fig.trachtWeste) {   // Weste beim ersten Anziehen anhängen (Modell erst laden)
    if (!ausruestungBereit()) ausruestungLaden();
    else anlegen(fig, 'tracht', heldBasis(figur).figur, 0, 'bw', quelle, [{ t: TRACHT.weste }], 'trachtWeste');
  }
  westenPatch(fig, weste && !!fig.trachtWeste);
  if (fig.trachtWeste && fig.trachtWesteAn !== weste) { fig.trachtWesteAn = weste; for (const o of fig.trachtWeste) o.visible = weste; }
}
