// Mülltonnen (9.12., Gregor: überall das neue Modell „Trash Can“ von Lyskilde, CC BY, client/modelle/strasse/muelleimer.glb, in vier Farben).
// Das Modell hat eine dunkelgraue Textur (Rumpf mittelgrau, Deckel und Räder fast schwarz, Aufdruck heller). Die Farbe kommt je Tonne über die Instanzfarbe;
// der Shader färbt nach der Helligkeit der Textur um: Rumpf = Farbe, Deckel/Räder bleiben entsprechend dunkel, der Aufdruck hell.
import * as THREE from 'three';

export const TONNEN_FARBEN = [0x6e7276, 0x3f7a45, 0xd9b42a, 0x7a5236];   // Restmüll grau, Papier/Bio grün, Gelbe Tonne, braun
const VERSTAERKUNG = 14;   // Texturhelligkeit (linear, Rumpf ≈ 0,045) → Anteil der Farbe
// Klon des Modellmaterials, der die Instanzfarbe als Farbton nimmt (nur mit setColorAt/instanceColor wirksam)
export function tonnenMaterial(mat) {
  const m = mat.clone();
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#ifdef USE_COLOR
      { float L = dot(diffuseColor.rgb, vec3(0.3333)); diffuseColor.rgb = vColor.rgb * min(1.0, L * ${VERSTAERKUNG.toFixed(1)}); }
    #endif`);
  };
  m.customProgramCacheKey = () => 'tonne' + VERSTAERKUNG;
  return m;
}
