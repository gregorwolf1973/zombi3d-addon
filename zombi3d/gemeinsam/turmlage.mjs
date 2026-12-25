// 0.96.0 Landestelle des abgesprengten Turms (Gregor), Server UND Client: aus der Fahrzeugnummer fest – alle sehen den Turm an derselben Stelle (client/turmwurf.mjs),
// und der Server/die Vorhersage kennen sein Hindernis (gemeinsam/kollision.mjs setzeTurm): ein gelandeter Turm ist niedrig und wird übersteigen wie ein niedriger Busch (≤ 1,4 m).
import { hash01 } from './front.mjs';
import { FAHRZEUGE } from './fahrzeuge.mjs';
import { KLETTER_HOCH } from './zaeune.mjs';

// 20.12. Gregor (Video T-80, Munitionsexplosion: Turm fliegt sehr hoch, im Spiel gewünscht 25–30 m): echte Schwere, 4,8 s in der Luft → Scheitel g·T²/8 ≈ 28 m,
// Landung 10–20 m neben der Wanne (vorher 2,6 s, 20 m/s², ~17 m hoch, 5–10 m). Wer an der Landestelle steht, wird getroffen (server/fahren.mjs turmFaellt)
// 25.12. Gregor: „der Turm soll 40 m hoch fliegen“ (T-80: die Munition liegt im Karussell unter dem Turm) – je Art ein eigener Scheitel, die Flugzeit folgt daraus
export const FLUG = { dauer: 4.8, schwere: 9.81, weit: [10, 20], hoch: { t80: 40 } };   // s in der Luft, m/s² Fallbeschleunigung, m von der Mitte, m Scheitel
export const flugDauer = art => (FLUG.hoch[art] ? Math.sqrt(8 * FLUG.hoch[art] / FLUG.schwere) : FLUG.dauer);
// Richtung a, Abstand, Drehung um die Hochachse, Lage (0 aufrecht, 2 kopfüber – seit 0.96.0 nie mehr hochkant oder auf der Seite), kleine Schräglage
export function landung(k) {
  const a = hash01(k, 1, 851) * Math.PI * 2, weit = FLUG.weit[0] + (FLUG.weit[1] - FLUG.weit[0]) * hash01(k, 2, 851), u = hash01(k, 3, 851);
  return { a, weit, gier: hash01(k, 4, 851) * Math.PI * 2, lage: u < 0.65 ? 0 : 2, kipp: (hash01(k, 5, 851) - 0.5) * 0.2 };
}
// Hindernis des gelandeten Turms: Kreis um die Landestelle; x, z = Mitte des zerstörten Fahrzeugs
export function turmKreis(art, k, x, z) {
  const L = landung(k), b = FAHRZEUGE[art]?.b ?? 3;
  return { x: x + Math.sin(L.a) * L.weit, z: z + Math.cos(L.a) * L.weit, r: Math.max(1.3, Math.min(2.0, b * 0.5)), h: Math.min(1.3, KLETTER_HOCH) };
}
