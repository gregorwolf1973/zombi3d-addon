// Misst, wie Zombies durch Türen gehen: je Tür ein Zombie in der Mitte des einen Raums und ein stehender Spieler in der Mitte des anderen (beide Richtungen; Haustür: draußen seitlich versetzt), 20 s Spielzeit.
// Ausgabe: Anteil, der die Tür innerhalb von 5/10/20 s passiert hat, Anteil mit Hin-und-Her (mehr als eine Durchquerung der Türebene), mittlere und 95-%-
// Drehrate der Blickrichtung (Grad/s, nur Schritte mit Bewegung) und Anteil mit Zittern (Richtungswechsel der Drehung mehr als 6 je Sekunde).
// Aufruf: node tools/messen_tueren.mjs [Wurzel (Standard ../zombi3d)] [Anzahl Türen, Standard alle] [haus]   ('haus' = Haustüren, offen, statt Innentüren)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const wurzel = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d'));
const lade = p => import(pathToFileURL(path.join(wurzel, p)).href);
const { ladeWelt } = await lade('server/welt.mjs'), { ZombieSystem } = await lade('server/zombies.mjs'), { ausOptionen } = await lade('server/einstellungen.mjs');
const welt = ladeWelt(path.join(wurzel, 'client', 'welt')), inn = welt.innen, k = welt.kollision;
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const maxTueren = Number(process.argv[3]) || Infinity, haus = process.argv[4] === 'haus' || process.argv[3] === 'haus';
const DT = 0.05, SEK = 20, SCHRITTE = SEK / DT;

// Punkt nahe (x, z), an dem ein Zombie steht (frei, im gewünschten Raum der Ebene 0)
const frei = (h, raum, x, z) => { for (let r = 0; r <= 1.5; r += 0.25) for (let a = 0; a < 12; a++) { const px = x + Math.cos(a * 0.5236) * r, pz = z + Math.sin(a * 0.5236) * r; if (!k.blockiert(px, pz, 0.45, 0) && (raum === null ? inn.hausAn(px, pz) < 0 : inn.hausAn(px, pz) === inn.nachNr.get(h.nr) && inn.raumAn(inn.nachNr.get(h.nr), px, pz, 0) === raum)) return [px, pz]; } return null; };
const faelle = [];
for (const h of inn.haeuser) {
  if (h.plan.halle) continue;
  for (const t of h.plan.tueren) {
    if (!!t.haus !== haus) continue;
    if (!haus && (t.r1 < 0 || t.r2 < 0)) continue;
    for (const s of [1, -1]) {   // s: Seite des Zombies (der Spieler steht auf der anderen); Start und Ziel in der Mitte der Räume (nicht in Sichtlinie der Tür), bei Haustüren draußen 5 m vor der Tür seitlich versetzt
      const ra = (s === 1 ? t.r1 : t.r2), rb = (s === 1 ? t.r2 : t.r1), mitte = r => h.plan.raeume[r];
      // r1 liegt auf der Seite −n (Normale zeigt von a nach b), bei der Haustür ist r1 = −1 (draußen) auf der Seite +n
      const a0 = haus ? [t.x + t.nx * 5 + -t.nz * 3 * s, t.z + t.nz * 5 + t.nx * 3 * s] : [mitte(t.r1).x, mitte(t.r1).z], b0 = haus ? [mitte(0).x, mitte(0).z] : [mitte(t.r2).x, mitte(t.r2).z];
      let z, p;
      if (process.env.VERSETZT) {   // 3 m vor und hinter der Tür, 1,8 m seitlich versetzt (kein Blick durch die Tür)
        const q = s * 1.8, tx = -t.nz, tz = t.nx; const aa = [t.x + t.nx * 3 + tx * q, t.z + t.nz * 3 + tz * q], bb = [t.x - t.nx * 3 - tx * q, t.z - t.nz * 3 - tz * q];
        z = haus ? frei(h, null, ...aa) : frei(h, t.r2, ...aa); p = haus ? frei(h, 0, ...bb) : frei(h, t.r1, ...bb);
        if (!haus && z && inn.raumAn(inn.nachNr.get(h.nr), ...z, 0) !== t.r2) z = null; if (!haus && p && inn.raumAn(inn.nachNr.get(h.nr), ...p, 0) !== t.r1) p = null;
        if (!z || !p) continue;
        const seiteVon = o => Math.sign((o[0] - t.x) * t.nx + (o[1] - t.z) * t.nz) || 1;
        faelle.push({ h, t, s: seiteVon(z), z, p }); faelle.push({ h, t, s: seiteVon(p), z: p, p: z }); continue;
      }
      z = haus ? frei(h, null, ...a0) : frei(h, t.r1, ...a0), p = haus ? frei(h, 0, ...b0) : frei(h, t.r2, ...b0);
      if (!z || !p) continue;
      if (s === -1) [z, p] = [p, z];   // umgekehrte Richtung
      void ra; void rb;
      faelle.push({ h, t, s: Math.sign((z[0] - t.x) * t.nx + (z[1] - t.z) * t.nz) || 1, z, p });
    }
  }
}
if (process.env.NUR) { const l = faelle.filter(f => f.t.id === process.env.NUR); faelle.length = 0; faelle.push(...l); }
faelle.length = Math.min(faelle.length, maxTueren);

const erg = []; 
for (const f of faelle) {
  if (haus) inn.setzeTuer(f.t.id, 1);
  const s = new ZombieSystem({ welt, einst: ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 }), rnd: mulberry(7) }); s.nachschubAn = false;
  const sp = new Map([['s0', { x: f.p[0], z: f.p[1], ebene: 0, anim: 'stehen', blick: 0, zielt: 0, lp: 100 }]]);
  const z = s.spawn(f.z[0], f.z[1], s.arten()[0]); z.ziel = 's0'; z.reakT = 0; z.blick = Math.atan2(f.p[0] - f.z[0], f.p[1] - f.z[1]);
  const seite = o => ((o.x - f.t.x) * f.t.nx + (o.z - f.t.z) * f.t.nz) * f.s;   // >0: Seite des Starts
  let tZiel = null, gesamt = 0, pass = null, kreuz = 0, vor = Math.sign(seite(z)), drehSumme = 0, drehN = 0, drehung = [], wechsel = 0, letzteRichtung = 0, wechselFenster = [], maxWechsel = 0, vx = z.x, vz = z.z, bl = z.blick;
  for (let i = 0; i < SCHRITTE; i++) {
    s.schritt(DT, sp, () => {});
    if (process.env.SPUR && i % (Number(process.env.SPURT) || 4) === 0 && i < (Number(process.env.SPURN) || 160)) { const l = inn.lenken(z.x, z.z, f.p[0], f.p[1], 0, 0, z); if (i === 0) console.log('Tür', JSON.stringify(f.t), 'Z', f.z, 'P', f.p); console.log(((i + 1) * DT).toFixed(2), 'z', z.x.toFixed(2), z.z.toFixed(2), 'blick', z.blick.toFixed(2), z.zustand, z.anim, 'lenken', l ? [l.x.toFixed(2), l.z.toFixed(2), l.tuer] : null, 'raum', inn.raumAn(inn.nachNr.get(f.h.nr), z.x, z.z, 0), 'ziel', z.ziel, 'punkt', !!z.punkt, 'umg', z.umgehT?.toFixed?.(1), z.umgehW, 'seit', z.seitT?.toFixed?.(1), 'hN', z.haengtN, 'pfZ', z.pfZwang?.toFixed?.(1), 'umwegT', z.umwegT?.toFixed?.(1), 'direkt?', k.sichtfrei(z.x, z.z, f.p[0], f.p[1])); }
    const sd = seite(z), sg = Math.abs(sd) > 0.25 ? Math.sign(sd) : vor;
    if (sg !== vor) { kreuz++; vor = sg; if (sg < 0 && pass === null) pass = (i + 1) * DT; }
    const bew = Math.hypot(z.x - vx, z.z - vz) > 0.004;
    const dw = Math.atan2(Math.sin(z.blick - bl), Math.cos(z.blick - bl)); bl = z.blick; vx = z.x; vz = z.z;
    if (bew && i >= 20 && Math.hypot(z.x - f.p[0], z.z - f.p[1]) > 1.8) {   // die erste Sekunde (Wenden zum ersten Wegpunkt) zählt nicht
      drehung.push(Math.abs(dw) / DT * 180 / Math.PI); gesamt += Math.abs(dw);
      const r = Math.abs(dw) > 0.01 ? Math.sign(dw) : 0; if (r && letzteRichtung && r !== letzteRichtung) wechselFenster.push(i);
      if (r) letzteRichtung = r;
      while (wechselFenster.length && wechselFenster[0] < i - 20) wechselFenster.shift();
      maxWechsel = Math.max(maxWechsel, wechselFenster.length);
    }
    if (Math.hypot(z.x - f.p[0], z.z - f.p[1]) < 1.6) { tZiel = (i + 1) * DT; break; }
  }
  const imZiel = Math.hypot(z.x - f.p[0], z.z - f.p[1]) < 1.8;
  drehung.sort((a, b) => a - b);
  erg.push({ id: f.t.id, tZiel, kreisen: gesamt > 4 * Math.PI, gesamt, pass, imZiel, kreuz, drehM: drehung.length ? drehung.reduce((a, b) => a + b, 0) / drehung.length : 0, dreh95: drehung[Math.floor(drehung.length * 0.95)] ?? 0, zittern: maxWechsel > 6 });
  s.liste?.clear?.();
}
const n = erg.length, anteil = x => (100 * erg.filter(x).length / n).toFixed(1) + ' %', mw = l => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1);
console.log(`${haus ? 'Haustüren' : 'Innentüren'}: ${n} Läufe (${faelle.length} Seiten, je Zombie 20 s)`);
console.log(`Ziel (Spieler im anderen Raum) erreicht in 5 s: ${anteil(e => e.tZiel !== null && e.tZiel <= 5)}, 10 s: ${anteil(e => e.tZiel !== null && e.tZiel <= 10)}, 20 s: ${anteil(e => e.tZiel !== null)}; mittlere Dauer ${mw(erg.filter(e => e.tZiel !== null).map(e => e.tZiel))} s`);
console.log(`Tür selbst passiert (Ebene der Tür in 20 s gekreuzt): ${anteil(e => e.pass !== null)}; Hin und Her (mehr als 1 Durchquerung): ${anteil(e => e.kreuz > 1)}`);
console.log(`Im Kreis (Gesamtdrehung nach der 1. Sekunde über 720 Grad): ${anteil(e => e.kreisen)}; Zittern (mehr als 6 Drehrichtungswechsel in 1 s): ${anteil(e => e.zittern)}; Drehrate Mittel ${mw(erg.map(e => e.drehM))} Grad/s`);
if (process.env.IDS) console.log([...new Set(erg.filter(e => e.tZiel === null).map(e => e.id))].join(' '));
if (process.env.AUSFUEHRLICH) for (const e of erg.filter(e => e.tZiel === null || e.kreuz > 1 || e.zittern || e.kreisen).slice(0, 40)) console.log(JSON.stringify(e));
