// Netzform eines Menschen (0.32.0, klein wie die Zombies): x, z in cm, blick in 256 Stufen, anim = Index in MENSCH_ANIM, typ = Index in MENSCH_ARTEN, farbe = Farbe des Oberteils (0.34.0),
// lp = Fortschritt der Verwandlung in % (0 = gesund, ab 1 = gebissen). Feldnamen wie beim Zombie: derselbe Puffer im Client (client/zombiepuffer.mjs).
import { schema, t } from '@colyseus/schema';

export const Mensch = schema({ x: t.int32(), z: t.int32(), blick: t.uint8(), anim: t.uint8(), typ: t.uint8(), lp: t.uint8(), farbe: t.uint8() }, 'Mensch');
