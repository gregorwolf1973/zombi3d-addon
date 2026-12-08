// Netzform eines Zombies (klein halten: ca. 12 Byte je Patch). Rechenwerte bleiben in zombies.mjs (einfache Objekte, kein Schema-Getter).
import { schema, t } from '@colyseus/schema';

// x, z in cm (int32), blick in 256 Stufen, anim = Index in ZOMBIE_ANIM (regeln.mjs), typ = Index in ZOMBIE_TYPEN, lp = Lebensstufe 0–20,
// merkmal = Rolle (Bits 0–2), kriecht (8), geduckt (16), trommelt an einer Scheibe (32) – regeln.mjs zombieMerkmal (P6; neu am Ende, alte Felder unverändert),
// aus = verwandelter Mensch: Gestalt (gemeinsam/menschen.mjs gestaltCode, 0 = gewöhnlicher Zombie; 0.34.0)
export const Zombie = schema({
  x: t.int32(), z: t.int32(), blick: t.uint8(), anim: t.uint8(), typ: t.uint8(), lp: t.uint8(), ebene: t.uint8(), merkmal: t.uint8(), aus: t.uint8(),
}, 'Zombie');
