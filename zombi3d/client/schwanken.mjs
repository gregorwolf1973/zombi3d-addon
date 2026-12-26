// Plan Ausbildung Schritt 3b (12.12.): Waffenschwanken beim Zielen und Atem anhalten (nur Menschen, nur Darstellung im Client: geschossen wird dorthin,
// wohin die Kamera gerade zeigt – das Schwanken bewegt also wirklich das Ziel). Der Server kennt es nicht; die Streuung (gemeinsam/waffen.mjs) kommt obendrauf.
// - Langsame liegende Acht (Periode ACHT_S) plus Atembewegung hoch/runter (Periode ATEM_S). Stehend deutlich, gehend mehr, liegend kaum,
//   MG auf dem Zweibein fast ruhig, MG aus der Hand stark.
// - Puls (0…1): steigt beim Rennen, sinkt in Ruhe – danach schwankt die Waffe stärker (Erschöpfung).
// - Atem anhalten (Umschalt beim Zielen): solange Luft da ist (LUFT_S), nur noch ein Rest Schwanken und keine Atembewegung; danach Zittern, nach ZITTER_MAX_S
//   muss man ausatmen. Luft füllt sich beim normalen Atmen wieder; wer wenig Luft hat, atmet danach schwerer (mehr Schwanken).
export const SCHWANK = {
  grund: 0.0035,                                       // rad Ausschlag der Acht (seitlich) stehend, ruhig, Gewehr
  anim: { stehen: 1, gehen: 1.6, rennen: 2.2, liegen: 0.2, kriechen: 0.6 },
  waffe: { pistole: 1.3, mgHand: 1.6, mgZweibein: 0.4 },
  puls: 2.5,                                           // bei vollem Puls (1) schwankt es 1 + 2,5 = 3,5-fach
  atemAnteil: 0.6,                                     // Atembewegung (senkrecht) im Verhältnis zur Acht
  halten: 0.25,                                        // Rest beim Atem anhalten
  zittern: 0.8,                                        // je Sekunde ohne Luft so viel mehr
  zitterFein: 0.35,                                    // schnelles Zittern (Anteil am Ausschlag)
  schwer: 0.8,                                         // nach dem Ausatmen mit leerer Lunge so viel mehr (klingt mit der Luft ab)
  geuebt: 0.75,
  druck: 1.2,                                          // 19.12. A1: unter vollem Beschuss (e.druck = 1, client/beschuss.mjs) so viel mehr, dazu feines Zittern
  druckFein: 0.3,                                        // 3a: mit Schützenschnur Gold (Abzeichen Schießen ≥ 3) so viel Schwanken
};
// Tablet (Gregor 12.12.: „Knopf weglassen, Atem anhalten automatisch“): e.auto – beim Zielen von selbst anhalten; ist die Luft aus, ohne Zittern ausatmen
// und erst wieder anhalten, wenn AUTO_WIEDER der Luft zurück ist
export const AUTO_WIEDER = 0.85;
export const ACHT_S = 3.4, ATEM_S = 4.2, LUFT_S = 6, LUFT_ZURUECK_S = 6, ZITTER_MAX_S = 3, PULS_AUF_S = 8, PULS_AB_S = 14, WEICH = 3;   // 14.12. Gregor: Atem anhalten 6 s (vorher 4)
const MG = new Set(['pkm', 'mg3', 'mg5']);

// Faktor des Grundausschlags für Haltung und Waffe (ohne Puls und Atem)
export function haltungsFaktor(art, anim) {
  let f = SCHWANK.anim[anim] ?? 1;
  if (art === 'pistole') f *= SCHWANK.waffe.pistole;
  if (MG.has(art)) f *= anim === 'liegen' ? SCHWANK.waffe.mgZweibein : anim === 'kriechen' ? 1 : SCHWANK.waffe.mgHand;
  return f;
}

export class Schwanken {
  constructor() { this.t = 0; this.atemPhase = 0; this.puls = 0; this.luft = 1; this.haelt = false; this.ohneLuft = 0; this.a = 0; this.atemA = 0; this.y = 0; this.p = 0; this.sperre = false; }
  // e: { zielt, anim, art, atem (Taste gehalten) } → { dy, dp } (rad, Änderung gegenüber dem letzten Bild: auf yaw/pitch addieren)
  schritt(dt, e) {
    dt = Math.min(Math.max(dt, 0), 0.1); this.t += dt;
    const anim = e.anim ?? 'stehen';
    this.puls = anim === 'rennen' ? Math.min(1, this.puls + dt / PULS_AUF_S) : Math.max(0, this.puls - dt / PULS_AB_S);
    // Atem: halten nur beim Zielen und mit Luft; ohne Luft zittert es, nach ZITTER_MAX_S wird ausgeatmet (Taste erst loslassen, dann wieder halten)
    if (e.auto && e.zielt) { if (this.luft <= 0) this.autoPause = true; else if (this.luft >= AUTO_WIEDER) this.autoPause = false; }
    const will = !!e.zielt && (e.auto ? !this.autoPause : !!e.atem);
    if (!will) this.sperre = false;
    this.haelt = will && !this.sperre;
    if (this.haelt) { this.luft = Math.max(0, this.luft - dt / LUFT_S); if (e.auto && this.luft <= 0) { this.haelt = false; this.autoPause = true; } }
    if (this.haelt) { this.ohneLuft = this.luft > 0 ? 0 : this.ohneLuft + dt; if (this.ohneLuft >= ZITTER_MAX_S) { this.haelt = false; this.sperre = true; this.ohneLuft = 0; } }
    else { this.luft = Math.min(1, this.luft + dt / LUFT_ZURUECK_S); this.ohneLuft = 0; }
    const grund = e.zielt ? SCHWANK.grund * haltungsFaktor(e.art, anim) * (1 + SCHWANK.puls * this.puls) * (e.geuebt ? SCHWANK.geuebt : 1) * (1 + SCHWANK.druck * (e.druck ?? 0)) : 0;   // 3a: Schützenschnur Gold ruhiger
    const atemF = this.haelt ? (this.luft > 0 ? SCHWANK.halten : SCHWANK.halten + SCHWANK.zittern * this.ohneLuft) : 1 + SCHWANK.schwer * (1 - this.luft);
    const k = 1 - Math.exp(-WEICH * dt);   // Ausschlag weich nachführen (kein Sprung beim Hinlegen, Zielen, Luftholen)
    this.a += (grund * atemF - this.a) * k;
    this.atemA += ((this.haelt ? 0 : grund * SCHWANK.atemAnteil * (1 + this.puls)) - this.atemA) * k;
    this.atemPhase = (this.atemPhase + dt * 2 * Math.PI / ATEM_S * (1 + this.puls)) % (2 * Math.PI);   // schneller atmen mit Puls (Phase aufsummieren, sonst springt sie)
    const w = 2 * Math.PI * this.t / ACHT_S, fein = (this.haelt && this.luft <= 0 ? this.a * SCHWANK.zitterFein : 0) + this.a * SCHWANK.druckFein * (e.druck ?? 0), ft = this.t * 2 * Math.PI;
    const y = this.a * Math.sin(w) + fein * (Math.sin(ft * 7.3) * 0.6 + Math.sin(ft * 11.1) * 0.4);
    const p = this.a * 0.5 * Math.sin(2 * w) + this.atemA * Math.sin(this.atemPhase) + fein * Math.sin(ft * 9.7 + 1);
    const r = { dy: y - this.y, dp: p - this.p };
    this.y = y; this.p = p;
    return r;
  }
  // Anzeige: null = normal atmen, sonst Anteil Luft (0…1) und ob es schon zittert
  get anzeige() { return this.haelt ? { luft: this.luft, zittert: this.luft <= 0 } : this.luft < 1 ? { luft: this.luft, zittert: false, atmet: true } : null; }
}

// 26.12. Gregor: „mache das Fadenkreuz schwarz, es soll auch wackeln, damit ich damit nicht auf weiter Entfernung gut treffen kann“ – ohne Zielen wandert der Lauf um die Blickrichtung.
// Der Blick bleibt ruhig; Fadenkreuz, Waffe und Schuss folgen der Abweichung { x: rechts, y: hoch } in rad (client/waffenklient.mjs). Auf 5 m sind das im Stand höchstens 10 cm, auf 50 m rund 1 m.
export const HUEFT = Object.freeze({ grund: 0.017, anim: { stehen: 1, gehen: 1.6, rennen: 2.4, sprinten: 2.6, knien: 0.7, liegen: 0.45, kriechen: 1.1 }, waffe: { pistole: 1.15, mgHand: 1.35, mgZweibein: 0.4 }, druck: 0.6, weich: 5,
  bahn: [[2.9, 0.62, 0], [1.13, 0.38, 1.7]], hoch: [[2.17, 0.45, 0.6], [0.83, 0.3, 2.9]] });   // [Periode s, Anteil, Phase] seitlich und in der Höhe: laufen nie gleich, man kann den Augenblick nicht abpassen
export class Hueftschwank {
  constructor(saat = Math.random() * 100) { this.t = saat; this.a = 0; this.x = 0; this.y = 0; }
  schritt(dt, { an, art, anim = 'stehen', druck = 0, zielF = 0 }) {
    dt = Math.min(Math.max(dt, 0), 0.1); const H = HUEFT, mg = MG.has(art), f = (H.anim[anim] ?? 1) * (mg ? (anim === 'liegen' ? H.waffe.mgZweibein / H.anim.liegen : H.waffe.mgHand) : H.waffe[art] ?? 1) * (1 + H.druck * druck);
    this.t += dt * (anim === 'gehen' ? 1.35 : anim === 'rennen' || anim === 'sprinten' ? 1.8 : 1); this.a += ((an ? H.grund * f : 0) - this.a) * (1 - Math.exp(-H.weich * dt));
    const summe = L => L.reduce((s, [T, g, p]) => s + g * Math.sin(2 * Math.PI * this.t / T + p), 0), k = this.a * (1 - Math.min(1, Math.max(0, zielF)));
    this.x = k * summe(H.bahn); this.y = k * summe(H.hoch); return this;
  }
}
