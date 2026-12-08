// Texturdeckel (0.51.3, Tablet „Speicher voll“): Auf Touch-Geräten teilen sich Grafikchip und Arbeitsspeicher den RAM. Ungepackt mit Mipmaps kostet eine
// 1024×1024-Textur 5,6 MB, eine 512er nur 1,4 MB – beim Start lagen 167 Texturen bei ~370 MB, im Spiel über 300. Hier wird jede Bild-Textur, die größer als
// `max` ist, beim ersten needsUpdate (Laden, GLTFLoader) auf höchstens `max` Bildpunkte verkleinert, bevor sie auf die Grafikkarte geht.
// Daten-, Video-, Canvas- und komprimierte Texturen bleiben, wie sie sind. Geteilte Quellen (Source) werden nur einmal verkleinert.
import * as THREE from 'three';

const erledigt = new WeakSet();
export const zaehler = { verkleinert: 0, gespartMB: 0 };

export function texturDeckel(max = 512) {
  const proto = THREE.Texture.prototype, alt = Object.getOwnPropertyDescriptor(proto, 'needsUpdate');
  if (!alt?.set || alt.set.__deckel) return;
  const set = function (v) { if (v === true) verkleinern(this, max); alt.set.call(this, v); };
  set.__deckel = true;
  Object.defineProperty(proto, 'needsUpdate', { configurable: true, enumerable: alt.enumerable, get: alt.get, set });
}

function verkleinern(t, max) {
  if (t.isDataTexture || t.isCompressedTexture || t.isVideoTexture || t.isCanvasTexture || t.isCubeTexture || t.isRenderTargetTexture) return;
  const quelle = t.source, im = quelle?.data; if (!im || erledigt.has(quelle)) return;
  const bild = (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) || (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement);
  if (!bild) return;
  const w = im.width, h = im.height; if (!(w > max || h > max)) return;
  const f = max / Math.max(w, h), nw = Math.max(1, Math.round(w * f)), nh = Math.max(1, Math.round(h * f));
  try {
    const c = document.createElement('canvas'); c.width = nw; c.height = nh;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, nw, nh);
    erledigt.add(quelle); quelle.data = c;
    zaehler.verkleinert++; zaehler.gespartMB += (w * h - nw * nh) * 4 * 1.33 / 1048576;
  } catch { /* bleibt groß */ }
}
