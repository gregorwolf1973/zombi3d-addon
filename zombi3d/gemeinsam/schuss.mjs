// Schuss-Strahl in 3D (Server maßgeblich, Client nur für die sofortige Darstellung): Treffer auf Zombies (Kopf-Kugel, Rumpf- und Beinzylinder),
// Wände (Grundrisse), Baumstämme und Gelände. Reine Geometrie, ohne Netz – wird auch von den Tests genutzt.
import { rumpfStrahl } from './flugrumpf.mjs';
import { KARTEN_RAND, ZOMBIE_NENNHOEHE, zombieHoehe, zombieForm } from './regeln.mjs';
import { SCHUSS_AUGEN, HAUS_HOEHE } from './waffen.mjs';
import { AUTO_HOEHE, WANNE } from './hindernisse.mjs';
import { STAMM_LIEGT_HOEHE } from './kollision.mjs';
import { SCHEIBEN } from './scheiben.mjs';
import { stammSchnittWelt } from './baeume.mjs';
import { kugelVersatz } from './ballistik.mjs';
import { ZAHN, IGEL, IGEL_MITTE, igelTraeger } from './sperren.mjs';
import { UG } from './tiefgarage.mjs';

// 0.86.1 Durchschuss (Gregor): Gewehre schießen durch Scheiben und dünnes Blech ziviler Fahrzeuge, Pistole und Schrot nur durch Glas. Motorblock (vor der
// Frontscheibe, unter der Fensterlinie), Räder und Schweller (unter DURCH.unten m) halten jede Kugel auf, Panzer und Wracks ebenso. Je Fahrzeug verliert die Kugel DURCH.verlust.
export const DURCH = { unten: 0.35, verlust: 0.35, motor: 0.1 };
// Zone am Treffpunkt (y m über dem Boden, vor m längs ab Fahrzeugmitte): 'glas', 'blech' oder null (hält auf); art = 'glas' | 'blech' (was die Waffe durchschlägt)
export function durchZone(a, y, vor, art) {
  if (a?.kiste) return art === 'blech' ? 'blech' : null;   // Holzkisten und Palettenstapel: Gewehrkugeln gehen durch (Mülltonnen halten ohnehin nichts auf)
  const S = a && !a.platt && SCHEIBEN[a.art]; if (!S || !art || y < DURCH.unten) return null;
  if (y >= S.s[2]) return 'glas';   // ab der Unterkante der Seitenscheiben: Scheiben und Dach
  if (art !== 'blech' || (S.v && vor > S.v[0] - DURCH.motor)) return null;   // Motorraum vor der Frontscheibe
  return 'blech';
}

export const KOERPER = { kopfY: 1.62, kopfR: 0.2, rumpfR: 0.3, rumpfOben: 1.5, rumpfUnten: 0.85, beinR: 0.25, armAb: 0.2 };   // m, Zombie 1,8 m hoch; armAb: ab diesem seitlichen Abstand der Kugel von der Körpermitte sind es die Arme
export const NAH_SCHUSS = 2.5, BRUST_UNTER_AUGE = 0.25;   // m: Zombies näher als das am Schützen werden zusätzlich von der Brust aus (Augenpunkt − 0,25 m) auf den Fadenkreuzpunkt getroffen
export const STAMM_ANTEIL = 0.45, STAMM_MAX = 7, STAMM_GROB = 3, STAMM_RAND = 0.9;   // Suchkreis um den Baum als Vielfaches des Laufkreises (der schiefe Stamm ragt darüber hinaus)
export const _STAMM = 0;   // Stamm blockiert bis 45 % der Baumhöhe (höchstens 7 m), die Krone lässt Schüsse durch

// erstes t in [t0, tmax], an dem der Strahl im sichtbaren Stamm liegt, sonst tmax
function stammTreffer(b, o, d, t0, tmax, gelaende) {
  const flach = Math.hypot(d[0], d[2]); if (flach < 1e-6) return tmax;
  const nah = ((b[0] - o[0]) * d[0] + (b[1] - o[2]) * d[2]) / (flach * flach), weit = 3 / flach;   // m: mehr ragt kein Stamm vom Platz weg
  const fuss = gelaende.hoeheAn(b[0], b[1]), oben = Math.min(b[2] * STAMM_ANTEIL, STAMM_MAX);
  for (let t = Math.max(t0, nah - weit), ende = Math.min(tmax, nah + weit); t < ende; t += 0.04) {
    const y = o[1] + d[1] * t - fuss; if (y >= oben) continue;
    const [cx, cz, r] = stammSchnittWelt(b, Math.max(0, y));
    if (Math.hypot(o[0] + d[0] * t - cx, o[2] + d[2] * t - cz) < r * STAMM_RAND) return t;
  }
  return tmax;
}

const LIEGEND_SCHUSS = 0.8;   // m über dem Boden
const abstandRechteck = (a, x, z) => { const dx = x - a.x, dz = z - a.z; return Math.hypot(Math.max(0, Math.abs(dx * a.ux + dz * a.uz) - a.hl), Math.max(0, Math.abs(dx * a.uz - dz * a.ux) - a.hb)); };

// Strahl (o + t·d, |d| = 1) gegen senkrechten Zylinder (Mitte cx,cz, Höhe y0..y1, Radius r); kleinstes t in [tmin, tmax] oder null
export function zylinderTreffer(ox, oy, oz, dx, dy, dz, cx, cz, y0, y1, r, tmin, tmax) {
  const a = dx * dx + dz * dz, px = ox - cx, pz = oz - cz;
  let best = null;
  const nimm = t => { if (t >= tmin && t <= tmax && (best === null || t < best)) best = t; };
  if (a > 1e-9) {
    const b = 2 * (px * dx + pz * dz), c = px * px + pz * pz - r * r, disc = b * b - 4 * a * c;
    if (disc >= 0) { const s = Math.sqrt(disc); for (const t of [(-b - s) / (2 * a), (-b + s) / (2 * a)]) { const y = oy + dy * t; if (y >= y0 && y <= y1) nimm(t); } }
  }
  if (Math.abs(dy) > 1e-9) for (const y of [y0, y1]) { const t = (y - oy) / dy, x = px + dx * t, z = pz + dz * t; if (x * x + z * z <= r * r) nimm(t); }
  return best;
}
export function kugelTreffer(ox, oy, oz, dx, dy, dz, cx, cy, cz, r, tmin, tmax) {
  const px = ox - cx, py = oy - cy, pz = oz - cz, b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - r * r, disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc), t1 = -b - s, t2 = -b + s;
  return t1 >= tmin && t1 <= tmax ? t1 : t2 >= tmin && t2 <= tmax ? t2 : null;
}

// Kleinster Treffer eines Ziels (Zombie oder Spieler) {x, z, y (Fuß)}: { t, zone } oder null
export function zielTreffer(o, d, ziel, tmin, tmax) {
  const form = zombieForm(ziel.typ, ziel.anim, ziel.merkmal), K0 = form.koerper ?? KOERPER, y = ziel.y, es = [];   // Zombie-Art mit eigenem Körper (Kriecherin, dicke Comic-Zombies), Haltung (P6: liegend, kriechend, geduckt), Brecher größer
  // Zombies haben je ID eine Größe 1,6–1,9 m (regeln.mjs zombieGroesse): Trefferzonen wachsen mit (Körperumfang wie Höhe, damit es zur skalierten Figur passt)
  const f = ziel.groesse ? ziel.groesse / ZOMBIE_NENNHOEHE * form.faktor : 1, K = f === 1 ? K0 : Object.fromEntries(Object.entries(K0).map(([k, v]) => [k, typeof v === 'number' ? v * f : v]));
  const vor = K.kopfVor ?? 0, kx = ziel.x + (vor ? Math.sin(ziel.blick ?? 0) * vor : 0), kz = ziel.z + (vor ? Math.cos(ziel.blick ?? 0) * vor : 0);
  const tk = kugelTreffer(o[0], o[1], o[2], d[0], d[1], d[2], kx, y + K.kopfY, kz, K.kopfR, tmin, tmax); if (tk !== null) es.push({ t: tk, zone: 'kopf' });
  const tr = zylinderTreffer(o[0], o[1], o[2], d[0], d[1], d[2], ziel.x, ziel.z, y + K.rumpfUnten, y + K.rumpfOben, K.rumpfR, tmin, tmax);
  if (tr !== null) es.push({ t: tr, zone: K.armAb && Math.abs((ziel.x - o[0]) * d[2] - (ziel.z - o[2]) * d[0]) > K.armAb * Math.hypot(d[0], d[2]) ? 'arm' : 'rumpf' });   // 25.12. Streift die Kugel nur den Rand des Rumpfs, trifft sie einen Arm (gemeinsam/waffen.mjs ZONEN_FAKTOR)
  const tb = zylinderTreffer(o[0], o[1], o[2], d[0], d[1], d[2], ziel.x, ziel.z, y + (K.beinUnten ?? 0), y + K.rumpfUnten, K.beinR, tmin, tmax); if (tb !== null) es.push({ t: tb, zone: 'bein' });
  for (const [kv, ky, kr] of K.knie ?? []) {   // 0.99.150 Sitzende: Oberschenkel/Knie vor dem Körper (gemeinsam/regeln.mjs SITZ_KOERPER; Maße wie die übrigen mit der Größe f)
    const tq = kugelTreffer(o[0], o[1], o[2], d[0], d[1], d[2], ziel.x + Math.sin(ziel.blick ?? 0) * kv * f, y + ky * f, ziel.z + Math.cos(ziel.blick ?? 0) * kv * f, kr * f, tmin, tmax); if (tq !== null) es.push({ t: tq, zone: 'bein' });
  }
  return es.sort((a, b) => a.t - b.t)[0] ?? null;
}

// Ziel für zielTreffer: Zombies mit Größe und Haltung (Spieler: nur Ort; ihr `anim` ist ein Text und zählt nicht)
const zielForm = (z, y, art) => (art === 'zombie' ? { x: z.x, z: z.z, y: y + (z.hoch ?? 0), typ: z.typ, anim: z.anim, merkmal: z.merkmal, groesse: zombieHoehe(z.id, z.typ), blick: z.blick } : { x: z.x, z: z.z, y, groesse: 0 });

// Ein Schuss. o = [x,y,z] Ursprung des Strahls (Kamera), d = Richtung (Länge 1), auge = [x,y,z] des Schützen (Reichweite zählt von hier, Treffer hinter dem
// Schützen zählen nicht), reichweite in m; ziele = [{ id, x, z }] (Zombies, bei Verzugsausgleich schon zurückgerechnet) und optional spieler (gleiche Form).
// Rückgabe: { art: 'zombie'|'spieler'|'wand'|'auto'|'baum'|'boden'|'nichts', t, punkt [x,y,z], id, zone }
// 24.12. Führt der Strahl durch die Tiefgarage (gelaende.tg), wird er geteilt: über der Straße gilt alles wie immer, im Hohlraum zählen Boden, Decke, Wände und
// Stützen der Garage – nicht das Gelände, die Autos und die Bäume darüber.
export function schiesse(a) {
  const tg = a.gelaende?.tg, { o, d, auge } = a, t0 = tg ? Math.max(0, (auge[0] - o[0]) * d[0] + (auge[1] - o[1]) * d[1] + (auge[2] - o[2]) * d[2]) : 0;
  const weg = tg?.schussWeg?.(o, d, t0, t0 + a.reichweite); if (!weg?.length) return strahlStueck(a);
  const durchs = []; let r = null;
  for (const [i, s] of weg.entries()) {
    const von = i ? s.von : 0, p = i ? [o[0] + d[0] * von, o[1] + d[1] * von, o[2] + d[2] * von] : o;
    r = strahlStueck({ ...a, o: p, auge: i ? p : auge, reichweite: Math.max(1e-6, s.bis - s.von), nah: !i && a.nah !== false, ebene: s.unten ? a.ebene : i || a.ebene === UG ? 0 : a.ebene, unten: s.unten ? { fest: s.fest } : null });
    r.t += von; if (r.durch) durchs.push(...r.durch.map(e => ({ ...e, t: e.t + von })));
    if (r.art !== 'nichts') break;
  }
  if (durchs.length) r.durch = durchs; else delete r.durch;
  return r;
}
function strahlStueck({ o, d, auge, reichweite, ziele = [], spieler = [], kollision, gelaende, ebene = 0, durch = null, nah = true, unten = null, ohneK = -1 }) {   // durch: 'glas' | 'blech' | null (DURCH); nah: false = ohne Nahbereich (Teilstück einer Kugelbahn, kugelSchuss); unten: Stück im Hohlraum der Tiefgarage { fest }
  const hoehe = unten ? (x, z) => gelaende.hoeheAn(x, z, UG) : (x, z) => gelaende.hoeheAn(x, z), hier = a => (unten ? (a?.eb ?? 0) === UG || !!gelaende.tg.zoneAn(a.x, a.z) : (a?.eb ?? 0) !== UG);   // Fahrzeuge nur im eigenen Stockwerk
  const t0 = Math.max(0, (auge[0] - o[0]) * d[0] + (auge[1] - o[1]) * d[1] + (auge[2] - o[2]) * d[2]), tEnde = t0 + reichweite;
  const am = t => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  let best = { art: unten?.fest ?? 'nichts', t: tEnde }; const durchs = [];   // unten.fest: Boden, Decke, Wand oder Stütze der Garage am Ende des Stücks (schussWeg)
  const probe = (t, art, extra = {}) => { if (t < best.t) best = { art, t, ...extra }; };
  const p0 = am(t0), p1 = am(tEnde), horiz = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
  if (kollision && horiz > 1e-6) {
    if (!unten) {
    const f = (kollision.strahlOben ?? kollision.strahl).call(kollision, p0[0], p0[2], p1[0], p1[2], ebene, null, [p0[1], p1[1]]);   // Wand (0.75.0 mit Höhe: durch Fenster, beide Geschosse): Anteil der waagerechten Strecke = Anteil von t
    if (f < 1) { const t = t0 + f * (tEnde - t0), q = am(t), top = kollision.innen?.haushoehe(q[0], q[2]); if (kollision.mitHoehen || q[1] < (top ?? gelaende.hoeheAn(q[0], q[2]) + HAUS_HOEHE)) probe(t, 'wand'); }   // 24.12. mitHoehen: der Strahl kennt die Oberkanten schon (vorher flog der Schuss oberhalb von 12 m durch die Wand hoher Häuser)   // begehbare Häuser: bis zum First (M4b), sonst 12 m
    if (kollision.grenze) { const g = kollision.grenze.strahl(p0[0], p0[2], p1[0], p1[2]); if (g.t < 1) { const t = t0 + g.t * (tEnde - t0), q = am(t); if (q[1] < gelaende.hoeheAn(q[0], q[2]) + g.hoehe) probe(t, 'wand'); } }   // Zaun, Wand, Sperre (0.39.0): hält, was darunter fliegt
    if (kollision.zaeune && !ebene) { const h = kollision.zaeune.strahl(p0[0], p0[2], p1[0], p1[2], true); if (h.t < 1) { const t = t0 + h.t * (tEnde - t0), q = am(t); if (q[1] < gelaende.hoeheAn(q[0], q[2]) + h.h) probe(t, 'wand'); } }   // Mauern (0.66.0; Hecken seit 0.75.0 durchschießbar)
    const fd = kollision.innen?.deckeTreffer(p0, p1);   // Decke/Boden zwischen den Geschossen (M4b)
    if (fd != null) probe(t0 + fd * (tEnde - t0), 'wand');
    }
    if (kollision.hind) {   // Autos: nur Treffer unterhalb AUTO_HOEHE zählen (darüber fliegt der Schuss hinweg)
      // 20.12. Drachenzahn (Pyramidenstumpf ZAHN, client/sperren.mjs) und Panzerigel (drei Träger durch die Mitte 0,55 m über dem Boden): den Weg durch den Quader
      // in 3-cm-Schritten abtasten und den ersten Punkt im Beton bzw. Stahl nehmen – sonst saßen Treffer an den leeren Quaderecken in der Luft
      const formTreffer = (fa, fb, a) => {
        const gy = hoehe(a.x, a.z), n = Math.max(2, Math.ceil(horiz * Math.max(0, fb - fa) / 0.03));
        for (let i = 0; i <= n; i++) {
          const f = fa + (fb - fa) * i / n, q = am(t0 + f * (tEnde - t0)), dx = q[0] - a.x, dz = q[2] - a.z, y = q[1] - gy;
          if (a.form === 'zahn') {
            if (y < -0.15 || y > ZAHN.h) continue; const halb = (ZAHN.unten + (ZAHN.oben - ZAHN.unten) * Math.max(0, y) / ZAHN.h) / 2;
            if (Math.abs(dx * a.ux + dz * a.uz) <= halb && Math.abs(dx * a.uz - dz * a.ux) <= halb) return f;
          } else if (igelTraeger(a).some(u => { const s = dx * u[0] + (y - IGEL_MITTE) * u[1] + dz * u[2]; return Math.abs(s) <= IGEL.arm / 2 && Math.hypot(dx - u[0] * s, y - IGEL_MITTE - u[1] * s, dz - u[2] * s) <= 0.1; })) return f;
        }
        return false;
      };
      const yAn = f2 => am(t0 + f2 * (tEnde - t0))[1] - hoehe(p0[0] + (p1[0] - p0[0]) * f2, p0[2] + (p1[2] - p0[2]) * f2);   // Höhe über dem Boden
      const trifft = (f2, a, aus, auf) => {   // 0.83.1 Wanne (volle Fläche) und schmalerer Aufbau, Eintritt oder Austritt
        if (!hier(a) || a?.k === ohneK) return false;   // 25.12. ohneK: das eigene Fahrzeug (Bord-MG)
        if (a?.form) return formTreffer(f2, aus, a);   // 20.12. Höcker/Igel: echte Form statt Quader (Gregor: „Schusslöcher in der Luft“)
        const h = a?.h ?? AUTO_HOEHE, w = h * WANNE;
        // 11.12. Gregor: „Ich liege unter einem LKW und treffe nicht“ – das eigene Fahrzeug mit Bodenfreiheit zählt nicht, wenn der Schuss tief (liegend) darunter beginnt
        if (a?.frei && !a.platt && yAn(f2) < LIEGEND_SCHUSS && abstandRechteck(a, auge[0], auge[2]) <= 1) return false;
        if (yAn(f2) < w) return true;
        if (yAn(aus) < w) return f2 + (aus - f2) * Math.max(0, Math.min(1, (yAn(f2) - w) / Math.max(1e-6, yAn(f2) - yAn(aus))));   // sinkt in die Wanne
        if (auf && (yAn(auf[0]) < h || yAn(auf[1]) < h)) return auf[0];
        return false;
      };
      const fa = kollision.hind.strahl(p0[0], p0[2], p1[0], p1[2], (f2, a, aus = f2, auf = null) => {
        const f = trifft(f2, a, aus, auf); if (f === false || !durch) return f;
        const fh = f === true ? f2 : f, q = am(t0 + fh * (tEnde - t0)), dx = q[0] - a.x, dz = q[2] - a.z, vor = dx * a.ux + dz * a.uz, quer = dx * a.uz - dz * a.ux;
        const zone = durchZone(a, yAn(fh), vor + a.kv, durch); if (!zone) return f;
        durchs.push({ k: a.k, t: t0 + fh * (tEnde - t0), glas: zone === 'glas', seite: Math.abs(vor) / a.hl > Math.abs(quer) / a.hb ? (vor > 0 ? 0 : 2) : (quer > 0 ? 1 : 3), punkt: q });
        return false;   // durch: weiter zum nächsten Hindernis
      });
      if (fa < 1) probe(t0 + fa * (tEnde - t0), 'auto');
    }
    // 25.12. Sandsackwälle, Kisten und Feldküche der Vorposten, Wagen und Betten der Sanitätsstelle, stehender A400M: hielten bisher nur Körper auf, nicht die Kugel
    for (const H of [unten ? null : kollision.zus, unten ? null : kollision.vp, (kollision.sanEb === UG) === !!unten && kollision.san]) {
      if (!H) continue; const yAn = f2 => am(t0 + f2 * (tEnde - t0))[1] - hoehe(p0[0] + (p1[0] - p0[0]) * f2, p0[2] + (p1[2] - p0[2]) * f2);
      const f = H.strahl(p0[0], p0[2], p1[0], p1[2], (f2, a, aus = f2) => { const h = a?.h ?? 1, y0 = yAn(f2), y1 = yAn(aus); return y0 < h ? true : y1 < h ? f2 + (aus - f2) * (y0 - h) / Math.max(1e-6, y0 - y1) : false; });
      if (f < 1) probe(t0 + f * (tEnde - t0), 'auto');
    }
    if (!unten && kollision.flug) { const f = rumpfStrahl(kollision.flug, { x: p0[0], y: p0[1], z: p0[2] }, { x: p1[0], y: p1[1], z: p1[2] }); if (f < 1) probe(t0 + f * (tEnde - t0), 'auto'); }
    if (!unten && kollision.baeume.length) {
      // grob: weiter Kreis um jeden Baum (Neigung), genau: stammTreffer tastet den Stamm in der Höhe der Kugel ab
      let tb = best.t;
      kollision.baumStrahl(p0[0], p0[2], p1[0], p1[2], k => { tb = Math.min(tb, stammTreffer(kollision.baeume[k], o, d, t0, tb, gelaende)); return false; }, STAMM_GROB);
      probe(tb, 'baum');
    }
    if (!unten && kollision.staemme?.length) {   // liegende Stämme: Deckung bis Stammhöhe
      const fs = kollision.stammStrahl(p0[0], p0[2], p1[0], p1[2], f2 => { const t = t0 + f2 * (tEnde - t0), q = am(t); return q[1] < gelaende.hoeheAn(q[0], q[2]) + STAMM_LIEGT_HOEHE; });
      if (fs < 1) probe(t0 + fs * (tEnde - t0), 'baum');
    }
  }
  const R = gelaende?.r ?? kollision?.r ?? { xw: -Infinity, xe: Infinity, zn: -Infinity, zs: Infinity };   // Karte endet am Rahmen: dahinter nichts mehr
  const klX = x => Math.max(R.xw + KARTEN_RAND, Math.min(R.xe - KARTEN_RAND, x)), klZ = z => Math.max(R.zn + KARTEN_RAND, Math.min(R.zs - KARTEN_RAND, z));
  if (gelaende && !unten) {   // Gelände: in 0,5-m-Schritten, am Treffer per Halbierung genauer
    let vorher = t0;
    for (let t = t0; t <= best.t + 0.5; t += 0.5) {
      const p = am(Math.min(t, tEnde)), h = gelaende.hoeheAn(klX(p[0]), klZ(p[2]));
      if (p[1] < h) { let a = vorher, b = Math.min(t, tEnde); for (let i = 0; i < 6; i++) { const m = (a + b) / 2, q = am(m); if (q[1] < gelaende.hoeheAn(q[0], q[2])) b = m; else a = m; } probe(b, 'boden'); break; }
      vorher = t;
    }
  }
  const pruefe = (liste, art) => {
    for (const z of liste) {
      const gy = gelaende.hoeheAn(z.x, z.z, z.e ?? 0), r = zielTreffer(o, d, zielForm(z, gy, art), t0, best.t);
      if (r && r.t < best.t) { best = { art, t: r.t, id: z.id, zone: r.zone }; }
    }
  };
  // Nahbereich (< NAH_SCHUSS): Die Kamera sitzt hinter/über dem Schützen, der Kamerastrahl geht deshalb oft über einen dicht davor stehenden Zombie hinweg.
  // Zusätzlich zählt darum ein Strahl von der Brust des Schützen auf den Fadenkreuzpunkt (20 m hinter dem Augenpunkt auf dem Kamerastrahl); er gilt, wenn er
  // einen nahen Zombie trifft, keine Wand dazwischen liegt und der Treffer näher am Schützen liegt als der des Kamerastrahls.
  const nahTreffer = (liste, art) => {
    const b = [auge[0], auge[1] - BRUST_UNTER_AUGE, auge[2]], ziel = am(t0 + 20), dv = [ziel[0] - b[0], ziel[1] - b[1], ziel[2] - b[2]], dl = Math.hypot(...dv) || 1, dn = dv.map(c => c / dl);
    for (const z of liste) {
      if (Math.hypot(z.x - auge[0], z.z - auge[2]) > NAH_SCHUSS || (z.e ?? z.ebene ?? 0) !== ebene) continue;
      const gy = gelaende.hoeheAn(z.x, z.z, z.e ?? 0), r = zielTreffer(b, dn, zielForm(z, gy, art), 0, NAH_SCHUSS + 1);
      if (!r || r.t >= best.t - t0) continue;
      const q = [b[0] + dn[0] * r.t, b[1] + dn[1] * r.t, b[2] + dn[2] * r.t];
      if (kollision && kollision.strahl(b[0], b[2], q[0], q[2], ebene) < 1) continue;   // Wand zwischen Brust und Zombie
      best = { art, t: t0 + r.t, id: z.id, zone: r.zone, punkt: q };
    }
  };
  pruefe(ziele, 'zombie'); pruefe(spieler, 'spieler');
  if (nah) { nahTreffer(ziele, 'zombie'); nahTreffer(spieler, 'spieler'); }
  best.punkt ??= am(best.t);
  if (durchs.length) best.durch = durchs.filter(e => e.t < best.t).sort((x, y) => x.t - y.t);   // 0.86.1 durchschlagene Fahrzeuge vor dem Treffer
  return best;
}

// Strahl für die Nachricht 'schuss' aus dem Kamerastrahl (o, d). Die Third-Person-Kamera sitzt weit hinter dem Schützen; der Server nimmt nur Ursprünge bis
// SCHUSS_URSPRUNG_MAX vom Spieler an und schösse sonst vom Augenpunkt mit derselben Richtung – parallel versetzt (Schulterblick rund 0,6 m), also am Ziel vorbei.
// Darum wandert der Ursprung auf demselben Strahl bis auf die Höhe des Schützen (Fußpunkt des Augenpunkts auf dem Strahl); die Treffer bleiben gleich, weil
// schiesse() ohnehin erst ab dort zählt. Liegt zwischen Augenpunkt und diesem Punkt eine Wand (Schulter in der Wand, Hausecke), geht der Schuss vom Augenpunkt
// auf den Punkt, den das Fadenkreuz zeigt (erster Treffer des Kamerastrahls) – nie durch die Wand.
export function schussUrsprung({ o, d, auge, reichweite, ziele = [], kollision, gelaende, ebene = 0 }) {
  const t = Math.max(0, (auge[0] - o[0]) * d[0] + (auge[1] - o[1]) * d[1] + (auge[2] - o[2]) * d[2]), p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  if (!kollision || kollision.sichtfrei(auge[0], auge[2], p[0], p[2], ebene)) return { o: p, d };
  const vorn = ziele.filter(z => (z.x - auge[0]) * d[0] + (z.z - auge[2]) * d[2] > 0).map(z => ({ ...z, e: z.e ?? z.ebene ?? 0 }));   // nichts hinter dem Schützen
  const q = schiesse({ o, d, auge: o, reichweite: t + reichweite, ziele: vorn, kollision, gelaende, ebene }).punkt, v = [q[0] - auge[0], q[1] - auge[1], q[2] - auge[2]], l = Math.hypot(...v);
  return { o: [...auge], d: l > 0.05 ? v.map(c => c / l) : d };
}

// Richtung d im Kegel (Halbwinkel streu) streuen; rnd() gleichverteilt 0..1
export function streuen(d, streu, rnd) {
  if (streu <= 0) return d;
  const th = Math.tan(streu * Math.sqrt(rnd())), ph = rnd() * Math.PI * 2;
  let ux = -d[2], uz = d[0]; const ul = Math.hypot(ux, uz);
  if (ul < 1e-6) { ux = 1; uz = 0; } else { ux /= ul; uz /= ul; }                       // u: waagerecht, senkrecht zu d
  const vx = d[1] * uz, vy = d[2] * ux - d[0] * uz, vz = -d[1] * ux;                    // v = d × u
  const x = d[0] + th * (Math.cos(ph) * ux + Math.sin(ph) * vx), y = d[1] + th * Math.sin(ph) * vy, z = d[2] + th * (Math.cos(ph) * uz + Math.sin(ph) * vz), l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

// Plan Ausbildung 3b (12.12.): Gewehrkugel mit Fall und Windabdrift (gemeinsam/ballistik.mjs kugelVersatz). Die Bahn läuft in geraden Stücken von KUGEL_STUECK m
// durch die Punkte o + d·s + Versatz(s) (s ab dem Schützen); jedes Stück ist ein schiesse-Strahl, der erste Treffer zählt. Bei 50 m liegt die Sehne höchstens
// ~0,5 cm neben der Kurve. Ein einzelner Probestrahl genügte nicht: Wer gegen den Wind vorhält, zielt am Ziel vorbei, und der gerade Strahl mäße die Entfernung
// zu etwas dahinter. Rückgabe wie schiesse, dazu richtung = Sehne vom Ursprung zum Einschlag.
export const KUGEL_STUECK = 50;
export function kugelSchuss(art, a, wind) {
  const { o, d, auge, reichweite } = a, t0 = Math.max(0, (auge[0] - o[0]) * d[0] + (auge[1] - o[1]) * d[1] + (auge[2] - o[2]) * d[2]), tEnde = t0 + reichweite;
  const punkt = t => { const v = kugelVersatz(art, Math.max(0, t - t0), d, wind); return [o[0] + d[0] * t + v[0], o[1] + d[1] * t + v[1], o[2] + d[2] * t + v[2]]; };
  let p = o, t = 0, r = null; const durch = [];
  while (t < tEnde - 1e-6) {
    const t1 = Math.min(tEnde, t === 0 ? t0 + KUGEL_STUECK : t + KUGEL_STUECK), q = punkt(t1), v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...v), dir = v.map(c => c / l);
    const erst = t === 0, ta = erst ? Math.max(0, (auge[0] - p[0]) * dir[0] + (auge[1] - p[1]) * dir[1] + (auge[2] - p[2]) * dir[2]) : 0;
    r = schiesse({ ...a, o: p, d: dir, auge: erst ? auge : p, reichweite: Math.max(0.01, l - ta), nah: erst });
    if (r.durch) durch.push(...r.durch);
    if (r.art !== 'nichts') break;
    p = q; t = t1;
  }
  if (durch.length) r.durch = durch; else delete r.durch;
  const w = [r.punkt[0] - o[0], r.punkt[1] - o[1], r.punkt[2] - o[2]], wl = Math.hypot(...w) || 1;
  r.richtung = w.map(c => c / wl);
  return r;
}
