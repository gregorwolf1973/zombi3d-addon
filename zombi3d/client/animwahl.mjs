// Welcher Clip läuft? Reine Auswahl (auch für Tests): Spielzustand → Clipname im Quaternius-Kit (Idle, Walk, Run, Idle_Gun, Walk_Gun, Run_Gun, Punch, HitReact, Death, Duck, Slash, Stab).
// Das Kit hat keine Strafe-/Rückwärts-Clips: seitwärts laufen dieselben Clips wie vorwärts, rückwärts läuft der Gehen-/Rennen-Clip rückwärts (timeScale < 0).

// Waffen, die in Schusshaltung getragen werden (Idle_Gun/Walk_Gun/Run_Gun)
export const SCHUSSWAFFEN = ['pistole', 'gewehr', 'schrot', 'armbrust'];
// Nahkampfwaffe → Clip beim Schlag (ohne Waffe: Punch). Schläger: Helden mit Griffpunkten (o.schwung) schwingen ihn aus dem Code (client/schwung.mjs),
// der Clip „Slash“ (ein Schwerthieb) bleibt nur den Comic-Helden
export const NAHKAMPF_CLIP = { messer: 'Stab', schlaeger: 'Slash' };
// Einmal-Clips: Animationsname (vom Server/Client) → { clip, rueck (rückwärts abspielen), halt (nur bis zu diesem Anteil, dann halten) }
export const EINMAL = {
  schlagen: { clip: 'Punch' },
  treffer: { clip: 'HitReact' },
  boden: { clip: 'Death' },                       // letztes Bild = liegt
  aufstehen: { clip: 'Death', rueck: true },      // Sterbe-Clip rückwärts
  helfen: { clip: 'Duck', halt: 0.5 },            // kniet beim Wiederbeleben
  aufheben: { clip: 'Duck' },
};
export const SCHLEIFE = { durchsuchen: { clip: 'Duck', halt: 0.5 } };   // hockt beim Durchsuchen (Halte-Clip bleibt in der Hocke)

// Schleifen-Clip für stehen/gehen/rennen; vorhanden(name) → Clip existiert?
export function laufClip(waffe, anim, vorhanden = () => true) {
  const mit = SCHUSSWAFFEN.includes(waffe);
  const name = { stehen: mit ? 'Idle_Gun' : 'Idle', gehen: mit ? 'Walk_Gun' : 'Walk', rennen: mit ? 'Run_Gun' : 'Run' }[anim];
  if (!name) return null;
  const fallback = { Idle_Gun: 'Idle', Walk_Gun: 'Walk', Run_Gun: 'Run', Run: 'Walk' };
  for (let n = name; n; n = fallback[n]) if (vorhanden(n)) return n;
  return null;
}

// Vollständige Auswahl: { clip, einmal (Spezifikation oder null), rueckwaerts }
// o = { waffe, zielt, richtung }; für Rückwärts läuft der Clip gegen die Zeit (nur Gehen/Rennen).
export function clipWahl(anim, o = {}, vorhanden = () => true) {
  const waffe = o.waffe ?? 'faust', richtung = o.richtung ?? 'vor';
  let e = EINMAL[anim] ?? SCHLEIFE[anim] ?? null;
  if (anim === 'schlagen' && waffe === 'schlaeger' && o.schwung) return { clip: laufClip(waffe, 'stehen', vorhanden), einmal: null, rueckwaerts: false };   // Schwung aus dem Code
  if (anim === 'schlagen' && NAHKAMPF_CLIP[waffe] && vorhanden(NAHKAMPF_CLIP[waffe])) e = { clip: NAHKAMPF_CLIP[waffe] };
  if (e) return { clip: vorhanden(e.clip) ? e.clip : laufClip(waffe, 'stehen', vorhanden), einmal: e, rueckwaerts: false };
  let clip = laufClip(waffe, anim, vorhanden);
  if (anim === 'stehen' && o.zielt && SCHUSSWAFFEN.includes(waffe) && vorhanden('Aim_Gun')) clip = 'Aim_Gun';   // Comic-Helden: waagerechte Zielpose statt Idle_Gun (figur.mjs zielClipBauen)
  return { clip, einmal: null, rueckwaerts: richtung === 'rueck' && (anim === 'gehen' || anim === 'rennen') };
}

// Bewegungsrichtung relativ zur Blickrichtung (Weltrichtung dx, dz; Blick: Vorwärts = (sin b, cos b)): vor | rueck | links | rechts
export function richtungZuBlick(dx, dz, blick) {
  const vor = dx * Math.sin(blick) + dz * Math.cos(blick), links = dx * Math.cos(blick) - dz * Math.sin(blick);   // links = Blick um 90° nach links gedreht (x Ost, z Süd)
  return Math.abs(vor) >= Math.abs(links) * 0.8 ? (vor >= 0 ? 'vor' : 'rueck') : (links > 0 ? 'links' : 'rechts');
}

// ---- Mixamo-Clips (optional, assets/anim/<held>.glb; Namen P_* Pistole, G_* Gewehr/Schrot; Richtungen F B L R FL FR BL BR)
// Bewegungsrichtung relativ zur Blickrichtung in 8 Sektoren zu je 45° (Weltrichtung dx, dz; Blick: Vorwärts = (sin b, cos b))
export const RICHTUNGEN8 = ['vor', 'vorlinks', 'links', 'rueckLinks', 'rueck', 'rueckRechts', 'rechts', 'vorRechts'];
const KUERZEL = { vor: 'F', vorlinks: 'FL', links: 'L', rueckLinks: 'BL', rueck: 'B', rueckRechts: 'BR', rechts: 'R', vorRechts: 'FR' };
export function richtung8(dx, dz, blick) {
  const vor = dx * Math.sin(blick) + dz * Math.cos(blick), links = dx * Math.cos(blick) - dz * Math.sin(blick);
  return RICHTUNGEN8[(Math.round(Math.atan2(links, vor) / (Math.PI / 4)) % 8 + 8) % 8];
}
// 8 → 4 Richtungen (für die UAL-Clips ohne Strafe-Varianten): Diagonalen zählen als vor/rueck
export const richtungVier = r => ({ vorlinks: 'vor', vorRechts: 'vor', rueckLinks: 'rueck', rueckRechts: 'rueck' })[r] ?? r;
// Clipname im Mixamo-Satz oder null (dann gelten die UAL-Clips). o = { zielt, richtung (8er), duckt, stufe }; anim: stehen | gehen | rennen | sprinten.
// stufe 'lauf' erzwingt Run statt Sprint; Pistole hat nur Walk/Run (+Strafe links/rechts, rückwärts), Diagonalen laufen dort als vorwärts/rückwärts.
export function mixamoClip(waffe, anim, o = {}, vorhanden = () => true) {
  if (!SCHUSSWAFFEN.includes(waffe)) return null;
  const pist = waffe === 'pistole', k = KUERZEL[o.richtung ?? 'vor'] ?? 'F', duck = !!o.duckt;
  let name = null;
  if (anim === 'stehen') name = pist ? (duck ? 'P_Kneel_Idle' : 'P_Idle') : duck ? (o.zielt ? 'G_Crouch_Aim' : 'G_Crouch_Idle') : (o.zielt ? 'G_Aim' : 'G_Idle');
  else if (anim === 'gehen' || anim === 'rennen' || anim === 'sprinten') {
    if (pist) {
      const schnell = anim !== 'gehen', rueck = k.startsWith('B') && k.length === 1;
      name = k === 'L' ? 'P_StrafeL' : k === 'R' ? 'P_StrafeR' : k[0] === 'B' ? (schnell ? 'P_RunBack' : 'P_WalkBack') : (schnell ? 'P_Run' : 'P_Walk');
    } else name = `G_${duck ? 'CrouchWalk' : anim === 'gehen' ? 'Walk' : anim === 'sprinten' ? 'Sprint' : 'Run'}_${k}`;
  }
  return name && vorhanden(name) ? name : null;
}
// Schrittgeschwindigkeit: Abspielgeschwindigkeit so, dass Füße nicht gleiten (Spielertempo / gemessenes Clip-Tempo), begrenzt auf 0,6–1,6; null = Clip passt nicht (Aufrufer nimmt den nächsten Gang)
export function schrittSkala(tempoSpiel, tempoClip) { if (!tempoClip || !tempoSpiel) return { skala: 1, passt: true }; const s = tempoSpiel / tempoClip; return { skala: Math.min(1.6, Math.max(0.6, s)), passt: s >= 0.6 && s <= 1.6 }; }

// Zombies: Netz-Animationsindex (ZOMBIE_ANIM: stehen, gehen, rennen, angreifen, sterben, treffer) → Clip je nach Art; vorhanden(name) prüft das Skelett der Art
// (z_ribcage hat weder Run_Arms noch Idle_Attack/Punch: Angriff = Idle mit Vorlehnen, siehe zombiefiguren.mjs).
export function zombieClip(index, vorhanden = () => true) {
  const erste = l => l.find(vorhanden) ?? null;
  switch (index) {
    case 1: return erste(['Walk', 'Idle']);
    case 2: return erste(['Run_Arms', 'Run', 'Walk']);
    case 3: return erste(['Idle_Attack', 'Punch']);
    case 4: return erste(['Death']);
    case 5: return erste(['HitReact']);
    // P6 (liegen, aufstehen, ansatz, sprung, schrei): vorhandene Clips, Haltung prozedural (zombiehaltung.mjs)
    case 6: case 7: return erste(['Death']);
    case 8: return erste(['Idle']);
    case 9: return erste(['Run_Arms', 'Run', 'Walk']);
    case 10: return erste(['Eigen_Schrei', 'Idle']);
    default: return erste(['Idle']);
  }
}

// ---- Eigene Zombie-Bewegungen (optional assets/zombieanim/<art>.glb aus Mixamo, nicht im Repo; tote Kriecher immer, zur Not mit dem gerechneten Clip „Tot_Flach“, zombieflach.mjs)
// Server-Zeiten in s (Vorgabe: Stärke normal); der Server schickt die geltenden Werte beim Beitritt und nach Änderungen ('kiZeiten', server/ki_staerke.mjs zombieZeiten)
export const ZOMBIE_ZEITEN = Object.freeze({ sprungVorlauf: 0.75, sprungFlug: 0.45, schreiS: 1.3, liegtS: 1.7, aufstehS: 1.2, kriechSturz: 0.7, kriechTempo: 0.35 });
const FALL_ANTEIL = 0.85;   // der Sturz ist nach diesem Anteil der Liegezeit vorbei
// index = Netz-Animationsindex (ZOMBIE_ANIM); o = { kriecher (eigene Kriecher-Art), verletzt (kriecht nach Beinschüssen), geduckt, lauerer }.
// Ergebnis null = gewohnte Darstellung (zombieClip + zombiehaltung.mjs), sonst { clip, einmal, halt (stehendes erstes Bild), dauer (auf so viele Sekunden strecken; null = Clip-Tempo),
// hoechstens (nur beschleunigen, nie bremsen), tempo ('stehen'|'gehen'|'rennen' → an das Gehtempo anpassen), rate (feste Abspielgeschwindigkeit), fade (Überblendung in s) }
export function zombieSonderClip(index, o = {}, vorhanden = () => false, zeiten = ZOMBIE_ZEITEN) {
  const w = (clip, mehr = {}) => (vorhanden(clip) ? { clip, einmal: false, halt: false, dauer: null, hoechstens: false, tempo: null, rate: 1, fade: 0.2, ...mehr } : null);
  const einmal = (clip, dauer, mehr = {}) => w(clip, { einmal: true, dauer, ...mehr });
  if (index === 4) return o.kriecher || o.verletzt ? einmal('Z_Tod_Kriech', null, { fade: 0.25 }) ?? einmal('Tot_Flach', null, { fade: 0.45 }) : null;
  if (o.kriecher) return null;   // die Kriecher-Arten bringen ihre eigenen Kriech-Bewegungen mit
  if (o.verletzt) {
    if (index === 6) return w('Z_Crawl', { halt: true, fade: zeiten.kriechSturz * 0.8 });   // Beine geben nach: er sinkt in die Kriechhaltung
    const tempo = index === 1 ? 'gehen' : index === 2 || index === 9 ? 'rennen' : null;
    return w('Z_Crawl', { tempo, rate: index === 0 ? 0.12 : index === 3 ? 2 : 0.35, fade: 0.3 });
  }
  switch (index) {
    case 0: return o.geduckt ? w('Z_Geduckt', { rate: 0.2, fade: 0.3 }) : null;
    case 1: case 2: return o.geduckt ? w('Z_Geduckt', { tempo: index === 1 ? 'gehen' : 'rennen', fade: 0.3 }) : null;
    case 6: return o.lauerer ? w('Z_Aufstehen', { halt: true }) : einmal('Z_Fall', zeiten.liegtS * FALL_ANTEIL, { hoechstens: true, fade: 0.15 });   // Lauerer liegt schon so, wie er aufsteht
    case 7: return einmal('Z_Aufstehen', zeiten.aufstehS, { fade: 0.3 });
    case 8: return einmal('Z_Ansatz', zeiten.sprungVorlauf, { fade: 0.15 });
    case 9: return einmal('Z_Flug', zeiten.sprungFlug, { fade: 0.08 });
    case 10: return einmal('Z_Schrei', zeiten.schreiS, { fade: 0.15 });
    default: return null;
  }
}
// Abspielgeschwindigkeit einer Wahl: clipDauer in s, tempoSpiel/tempoClip = Gehtempo im Spiel und im Clip (m/s)
export function sonderRate(wahl, clipDauer, tempoSpiel = 0, tempoClip = 0) {
  if (wahl.halt) return 0;
  if (wahl.dauer) { const r = clipDauer / wahl.dauer; return wahl.hoechstens ? Math.max(1, r) : r; }
  if (wahl.tempo) return Math.min(2.6, Math.max(0.6, tempoSpiel / (tempoClip || 0.6)));
  return wahl.rate;
}
