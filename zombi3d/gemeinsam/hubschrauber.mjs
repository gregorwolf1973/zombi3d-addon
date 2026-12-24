// 13.12. Gregor: Ein NH90 bringt die Bundeswehr vom Dach des Safehouse zum Einbruch (Server: server/hubschrauber.mjs, Client: client/hubschrauberklient.mjs).
// Hier stehen Maße, Takte und Lagen, die beide Seiten gleich rechnen.
//  massstab: Modell nh90.glb (Waroxed, CC BY) · reise: m über dem Höchsten unter der Bahn · tempo m/s, beschl m/s² · abflugS: ab dem ersten Mitspieler an Bord
//  dachWarten: s ohne Mitspieler, dann fliegt er leer zurück · fern: m Einbruch–Safehouse, ab da kommt der Transport · leiterReich m, leiterS s Hinaufsteigen
//  abholSuche m um den Abholpunkt nach einer Landezone, abholReich m zur Maschine zum Einsteigen, einsteigS s (13.12. Abholung)
//  seilTempo m/s Abseilen, seilPause s nach dem letzten Abseilenden, dann fliegt er weiter · landeAbst m vor dem Einbruch (eigene Seite), landeR m frei um den Landeplatz
export const HELI = {
  massstab: 1.15, reise: 20, tempo: 32, beschl: 5, steig: 5, abflugS: 120, startS: 3, dachWarten: 300, fern: 350, leiterReich: 2.6, leiterS: 4, leiterSeite: -5,
  seilTempo: 3.5, seilPause: 3, seilBot: 1.2, landeAbst: [150, 260], landeR: 9, abholSuche: 80, abholReich: 6, einsteigS: 1.5, absitzenS: 6, anflugWeit: 650, rueckWeit: 900, tuerSeite: 1.5,
};
// Gerüst am Safehouse: breit m entlang der Wand, tief m nach außen, abstand m Luft zur Wand
export const GERUEST = { breit: 3.0, tief: 1.3, abstand: 1.4 };   // abstand: vor die Säulenreihe der Kirchenfront
// 13.12. Gregor: „Ein Doorgunner wäre auch geil, der immer wieder mal rausschießt“ – MG3 in der rechten Tür (server/hubschrauber.mjs gunnerSchritt):
// reich m, winkel rad zur Seite der Tür, pause s zwischen Feuerstößen, stoss Schuss je Stoß, takt s je Schuss, fehler Streuung (aus dem schwankenden Hubschrauber groß),
// radius/soldat/spieler/voll wie das Koax-MG (server/kolonne.mjs KOAX), phasen: wann er schießt
export const GUNNER = { reich: 280, winkel: 1.15, pause: [2.5, 6], stoss: [5, 10], takt: 0.09, fehler: 0.035, radius: 0.6, soldat: 45, spieler: 10, voll: 16, phasen: ['flug', 'schweben', 'landen', 'rueck', 'start'] };
export const PHASEN = ['', 'anflug', 'dach', 'start', 'flug', 'schweben', 'landen', 'rueck'];

// Dach und Leiter des Safehouse aus haeuser_info.json: hausInfo = info.haeuser, start = info.start ({ haus, hx, hz }); null ohne Angaben
// Die Leiter steht außen an der Wand mit der Haustür, HELI.leiterSeite m daneben; fuss = Standplatz davor; nx, nz = nach außen
// 13.12. Gregor: statt der schwer erkennbaren Leiter ein Gerüst (client/hubschrauberklient.mjs geruestBauen), GERUEST.tief m tief, der Fuß davor
// 22.12. Haustür des Safehouse, auch wenn die Höhe des Hauses fehlt (Hangar in Königsdorf: kein Dach zum Landen): { x, z, nx, nz } oder null
export function safeTuer(hausInfo, start) {
  const t = hausInfo?.find?.(q => q?.id === start?.haus)?.tuer; return t ? { x: t[0], z: t[2], nx: t[3], nz: t[4] } : null;
}
export function safeLage(hausInfo, start) {
  const h = hausInfo?.find?.(q => q?.id === start?.haus); if (!h?.tuer || !Number.isFinite(h.hf)) return null;
  const [tx, , tz, nx, nz] = h.tuer, ux = -nz, uz = nx, s = HELI.leiterSeite, y0 = Number.isFinite(h.zg) ? h.zg : h.tuer[1];
  return {
    dach: { x: start.hx, z: start.hz, y: y0 + h.hf - 0.05 },
    leiter: { x: tx + ux * s + nx * 0.25, z: tz + uz * s + nz * 0.25, nx, nz, y0, y1: y0 + h.hf - 0.6, fx: tx + ux * s + nx * (GERUEST.abstand + GERUEST.tief + 0.6), fz: tz + uz * s + nz * (GERUEST.abstand + GERUEST.tief + 0.6) },
  };
}

// Bahn aus Punkten [{ x, y, z }]: Länge je Abschnitt, Gesamtlänge
export function bahn(punkte) {
  const p = punkte.map(q => ({ ...q })); let s = 0; p[0].s = 0;
  for (let i = 1; i < p.length; i++) { s += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y, p[i].z - p[i - 1].z); p[i].s = s; }
  return { p, lang: s };
}
// Ort auf der Bahn bei s (m); w = Richtung des Abschnitts in der Fläche (null bei senkrechten Abschnitten)
export function bahnOrt(b, s) {
  const p = b.p; if (s <= 0) return { x: p[0].x, y: p[0].y, z: p[0].z, w: null };
  for (let i = 1; i < p.length; i++) if (s <= p[i].s || i === p.length - 1) {
    const a = p[i - 1], e = p[i], u = e.s > a.s ? Math.min(1, (s - a.s) / (e.s - a.s)) : 1, dx = e.x - a.x, dz = e.z - a.z;
    return { x: a.x + dx * u, y: a.y + (e.y - a.y) * u, z: a.z + dz * u, w: Math.hypot(dx, dz) > 1 ? Math.atan2(dx, dz) : null };
  }
  return null;
}
// Reiseflug von (x0, z0) nach (x1, z1): Höhe = Höchstes unter der Bahn (hoch(x, z): Dach, Baum oder Boden) im Umkreis ± fenster m + HELI.reise,
// Steigen und Sinken höchstens steil (Anteil je m); Punkte alle schritt m
export function reiseHoehen(x0, z0, x1, z1, hoch, { schritt = 10, fenster = 40, steil = 0.22 } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / schritt)), roh = [];
  for (let i = 0; i <= n; i++) roh.push(hoch(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n));
  const k = Math.ceil(fenster / schritt), y = roh.map((_, i) => Math.max(...roh.slice(Math.max(0, i - k), i + k + 1)) + HELI.reise), d = steil * L / n;
  for (let i = 1; i <= n; i++) y[i] = Math.max(y[i], y[i - 1] - d);
  for (let i = n - 1; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - d);
  return y.map((h, i) => ({ x: x0 + (x1 - x0) * i / n, y: h, z: z0 + (z1 - z0) * i / n }));
}
