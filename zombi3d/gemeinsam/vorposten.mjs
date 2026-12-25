// 24.12. Gregor: „Der A400M soll öfter Panzer und Soldaten bringen … die ihren eigenen Auftrag haben: Sie kämpfen ein Haus frei oder richten einen Stützpunkt mit Nachschub ein
// oder bauen einen Verbandsplatz auf und eine Abschussrampe für X-Wing-Panzerabwehrdrohnen.“ Reine Regeln und Maße (Server server/vorposten.mjs, Client client/vorpostenklient.mjs).
// Jede Maschine bringt einen Trupp (VP.mann) und einen Puma; der Trupp läuft zu seinem Ort, baut auf (mit Hilfe eines Spielers doppelt so schnell) oder fällt vorher.
import { FAHRZEUGE } from './fahrzeuge.mjs';

export const VP = Object.freeze({
  arten: ['haus', 'stuetzpunkt', 'verband', 'rampe'],   // Reihenfolge der Maschinen; Netzkennung = Index
  gruppen: 4,                    // so viele Vierergruppen steigen aus
  da: 13, braucht: 3,            // m, Mann: ab hier beginnt der Aufbau
  bau: { stuetzpunkt: 60, verband: 60, rampe: 75 },   // s mit mindestens `braucht` Mann
  hilfe: 12, hilfeMal: 2,        // m: ein Spieler so nah hilft mit → so viel schneller
  lpF: 1.5,                      // so viel mehr Leben (Splitterwesten)
  bauplatz: [[-2.6, 1.2], [2.6, 1.6], [-1.4, -1.8], [2.2, -1.6]],   // vier Mann bauen dort (u, v)
  frist: 900,                    // s nach der Landung: bis dahin muss der Trupp am Ort sein
  sammeln: [40, 16], sturmAb: 70, sturmMann: 4, versuche: 3,   // m, Mann, Anläufe beim Haus
  verlust: { feind: 14, eigene: 25, mann: 2, s: 20 },   // so viele Feinde so nah und kein eigener Mann in der Nähe: nach s verloren
  tiefe: { stuetzpunkt: [35, 95], verband: [80, 170], rampe: [100, 220] },   // m hinter der eigenen Linie
  abstand: 45,                   // m zwischen zwei Orten
  fuellPause: 180, essenR: 10,   // Stützpunkt: s zwischen zwei Füllungen je Spieler, m um die Feldküche
  heilR: 9, heilLp: 4, aufhelfen: 6,   // Verbandsplatz: m, LP je s, s bis ein Bewusstloser wieder steht
});
// Panzerabwehrdrohne nach dem Vorbild HX-2 (X-Flügel, 1,2 m lang, 12 kg, elektrisch, Katapultstart). Im Spiel langsamer als echt (60 m/s), damit man sie sieht
export const HX2_DATEN = Object.freeze({ reich: 800, vorrat: 4, max: 6, nach: 70, selbst: [25, 45], tempo: 30, sturzTempo: 46, hoch: 58, sturz: 85, nah: 2.2, drehung: 1.5, wirkung: { kpz: 0.5 }, spreng: { radius: 4, soldat: 90, spieler: 25 }, blick: 0.2, blickWeit: 900 });

// Aufbau je Art, Maße in m um den Ort: u nach rechts, v zum Feind (Blick w); zelte [u, v, Drehung, groß], kisten [u, v, Drehung, Palette]
export const PLAN = Object.freeze({
  stuetzpunkt: { zelte: [[-5.6, -3.6, 0, 1]], kueche: [4.6, -4.2, 0], tische: [[0.4, -4.4, 0.2]], kisten: [[-0.6, 0.4, 0.1, 1], [1.5, 0.2, -0.15, 1], [3.6, 0.6, 0.5, 0]], betten: [], schienen: [], saecke: [[-6, 6.2, 5], [1.2, 6.6, 5]], fuellen: [0.6, 2.3] },
  verband: { zelte: [[-4.4, -3, 0, 1], [4.4, -3, 0, 1]], kueche: null, tische: [], kisten: [[0, -5.4, 0, 1]], betten: [[-4.8, 4, 0], [-2.4, 4, 0], [2.4, 4, 0], [4.8, 4, 0]], schienen: [], saecke: [] },
  rampe: { zelte: [[0, -6.4, Math.PI / 2, 0]], kueche: null, tische: [], kisten: [[-4.6, -1.4, 0.1, 1], [4.7, -1.2, -0.1, 1]], betten: [], schienen: [[-2, 1.4, -0.06], [2, 1.4, 0.06]], saecke: [[-3, 7.4, 5]], mast: [5.6, -4.4] },
});
export const BETT = { l: 1.95, b: 0.75, h: 0.45 }, SCHIENE = { l: 3.4, b: 0.7, h: 1.3, winkel: 0.42, hoch: 1.75 };
export const vpWelt = (p, u, v) => ({ x: p.x + Math.cos(p.w) * u + Math.sin(p.w) * v, z: p.z - Math.sin(p.w) * u + Math.cos(p.w) * v });
// Punkte [u, v, Radius], die beim Aufbau frei sein müssen
export function vpPunkte(art) {
  const P = PLAN[art], aus = []; if (!P) return aus;
  for (const [u, v, , g] of P.zelte) for (const a of [-1, 0, 1]) aus.push([u, v + a * (g ? 3.2 : 2.2), 2]);
  if (P.kueche) aus.push([P.kueche[0], P.kueche[1], 1.6]); for (const l of [P.tische, P.kisten, P.betten]) for (const [u, v] of l) aus.push([u, v, 1.1]);
  for (const [u, v] of P.schienen) aus.push([u, v, 1.4]); for (const [u, v, l] of P.saecke) aus.push([u, v, 0.5], [u + l, v, 0.5]); if (P.mast) aus.push([...P.mast, 0.5]); aus.push([0, 0, 1]);
  return aus;
}
// Hindernisse eines fertigen Platzes (gemeinsam/hindernisse.mjs); in die Zelte kann man hinein, über Kisten, Betten und Säcke steigt man
export function vpHindernisse(p) {
  const P = PLAN[p.art]; if (!P) return []; const an = (u, v, w, l, b, h, kiste = true) => ({ ...vpWelt(p, u, v), w: p.w + w, l, b, h, kiste });
  return [...P.kisten.map(([u, v, w, pal]) => an(u, v, w, pal ? 1.6 : 1.1, 1.2, pal ? 0.95 : 0.7)), ...P.betten.map(([u, v, w]) => an(u, v, w, BETT.l, BETT.b, BETT.h)), ...P.schienen.map(([u, v, w]) => an(u, v, w, SCHIENE.l, SCHIENE.b, SCHIENE.h, false)),
    ...P.saecke.map(([u, v, l]) => an(u + l / 2, v, Math.PI / 2, l, 0.5, 0.75)), ...(P.kueche ? [an(P.kueche[0], P.kueche[1], P.kueche[2], 2.6, 1.6, 1.7, false)] : [])];
}
// vordere Spitze der Startschiene i: Ort und Richtung (Höhe über dem Boden)
export function rampenSpitze(p, i = 0) {
  const [u, v, dw] = PLAN.rampe.schienen[i % 2], o = vpWelt(p, u, v), w = p.w + dw, l = SCHIENE.l / 2 * Math.cos(SCHIENE.winkel); return { x: o.x + Math.sin(w) * l, z: o.z + Math.cos(w) * l, hoch: SCHIENE.hoch, w, steig: SCHIENE.winkel };
}
export const KPZ = art => FAHRZEUGE[art] && ['t80', 'leopard'].includes(art);
