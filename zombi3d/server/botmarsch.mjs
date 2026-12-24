// 0.99.113 Gregor: „Die Soldaten führen die Befehle nicht gut aus, vor allem 4, 02, 03, 04.“ Vorrücken, Flankieren und Einsickern haben jetzt ein Marschziel
// (Punkt unter dem Fadenkreuz, sonst der nächste gemeldete Feind, sonst MARSCH.blick m in Blickrichtung) und gehen auch ohne Feindsicht los; „Dorthin“ geht
// vor dem Kämpfen (nur unter direktem Beschuss kurz in Deckung). Angekommen bzw. nicht durchgekommen: „In Stellung!“ / „Komme nicht durch!“, dann dort bleiben.
import { team, feindBekannt } from './botlage.mjs';
import { ZUG, botAuftragStufe, auftragsZiele } from './botauftrag.mjs';
import { zielPruefen, MARSCH } from './botbefehle.mjs';

const ab = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const tx = (b, de, en) => (b?.en ? en : de);

// Marschziel für den Befehl: { ort: {x, z}, feind: true, wenn dort der Feind gemeldet ist }
function marschZiel(raum, von, ziel) {
  const jetzt = raum.bots.zeit, meld = [...team(raum, von.seite ?? 'bw').meld.values()].filter(m => jetzt - m.t < 15);
  const r = zielPruefen(raum, von, ziel, MARSCH.weit);
  // 0.99.117 Gregor: „Flankieren – Bots kommen zu mir“: ein Ziel dicht beim Spieler (Fadenkreuz am Boden) oder ein Feind im Rücken zählt nicht
  const w0 = von.blick ?? 0, vorn = m => (m.x - von.x) * Math.sin(w0) + (m.z - von.z) * Math.cos(w0) > 0;
  if (r.ort && ab(r.ort, von) >= MARSCH.mind) return { ort: r.ort, feind: meld.some(m => ab(m, r.ort) < MARSCH.beiFeind) };
  let nah = null; for (const m of meld.filter(vorn)) if (!nah || ab(m, von) < ab(nah, von)) nah = m;
  if (nah) return { ort: { x: nah.x, z: nah.z }, feind: true };
  const w = von.blick ?? 0;
  for (const f of [1, 0.75, 0.5]) {
    const p = zielPruefen(raum, von, [von.x + Math.sin(w) * MARSCH.blick * f, von.z + Math.cos(w) * MARSCH.blick * f, 0], MARSCH.weit);
    if (p.ort) return { ort: p.ort, feind: false };
  }
  return { ort: { x: von.x + Math.sin(w) * MARSCH.blick, z: von.z + Math.cos(w) * MARSCH.blick }, feind: false };
}

// Marsch an die Bots verteilen: nebeneinander (MARSCH.neben m), beim Flankieren zuerst MARSCH.seite m zur Seite
export function marschBefehl(raum, sid, ziele, ziel) {
  const von = raum.lauf.get(sid), k = raum.welt.kollision, M = marschZiel(raum, von, ziel);
  const d = Math.hypot(M.ort.x - von.x, M.ort.z - von.z) || 1, ux = (M.ort.x - von.x) / d, uz = (M.ort.z - von.z) / d, rx = -uz, rz = ux;   // rechts
  const frei = (x, z) => !k.blockiert(x, z, 0.45, 0) && !((raum.welt.innen?.hausAn(x, z) ?? -1) >= 0);
  ziele.forEach(([, l, b], i) => {
    if (l.fz != null) raum.fahr.aussteigen(ziele[i][0]);
    const quer = (i - (ziele.length - 1) / 2) * MARSCH.neben;
    let p = { x: M.ort.x + rx * quer, z: M.ort.z + rz * quer };
    if (!frei(p.x, p.z)) p = { x: M.ort.x, z: M.ort.z };
    let via = null;
    if (b.taktik === 'flanke') for (const s of [MARSCH.seite, MARSCH.seite * 0.75, MARSCH.seite * 0.5]) {
      const q = { x: von.x + ux * d * 0.5 + rx * s * b.flankeS, z: von.z + uz * d * 0.5 + rz * s * b.flankeS };
      if (frei(q.x, q.z)) { via = q; break; }
    }
    b.marschVon = sid;
    b.marsch = { art: b.taktik, ziel: p, via, feind: M.feind, gruppe: i % 2, versuch: 0 };
    b.erg = null; b.tun = null; b.pfad = null; b.wp = null; b.mess = null;
  });
  return M.ort;
}

// Marsch beenden: hier bleiben (wie „Hier bleiben“) und melden
function stellung(raum, sid, l, b, text) {
  b.marsch = null; b.taktik = 'halten'; b.gf = null; b.tun = null;
  const ort = { x: l.x, z: l.z, ebene: l.ebene ?? 0 }, wer = [...raum.lauf].find(([id]) => id === b.marschVon)?.[1];
  b.befehl = { art: 'wache', ort, nach: wer ? { sid: b.marschVon, x: wer.x, z: wer.z, t: raum.bots.zeit } : null }; b.plan.auftrag = { art: 'posten', ...ort };
  raum.bots.sagen(sid, text, true);
}

// 0.99.117 Gregor: „ich greife an, Bots bleiben stehen“: nach dem Marsch bleiben sie nur, bis der Befehlende MARSCH.nachziehen m weitergegangen ist
export function nachziehen(raum, sid, b) {
  const n = b.befehl?.nach; if (!n) return;
  // 24.12. ist ein Auftrag offen, geht es nach ZUG.nachBefehl s ohne Feind von selbst weiter
  const weiter = botAuftragStufe(raum) && raum.bots.zeit - (n.t ?? raum.bots.zeit) > ZUG.nachBefehl && !feindBekannt(raum) && auftragsZiele(raum).length > 0;
  const p = raum.lauf.get(n.sid); if (!weiter && p && !p.unten && ab(p, n) <= MARSCH.nachziehen) return;
  b.befehl = null; b.taktik = null; b.plan.auftrag = null; b.tun = null; raum.bots.planBis = 0;
  if (!weiter) raum.bots.sagen(sid, tx(b, 'Ich komme nach!', 'Moving up!'), true);
}

// Ein Denk-Takt auf Befehl: true = hier entschieden. ziel = Kampfziel des Bots (oder null), reich = Schussweite (0 = schießt nicht)
export function marschSchritt(raum, sid, l, b, ziel, reich) {
  const sys = raum.bots, jetzt = sys.zeit, eb = l.ebene ?? 0, beschossen = (raum.zombies?.zeit ?? 0) - (b.beschossen ?? -1e9);
  const bf = b.befehl;
  if (bf?.art === 'dorthin') {
    if (b.erg?.key === 'posten' && b.erg.r === 'fest') return false;   // meldet planSchritt („Da komme ich nicht hin.“)
    if (eb === (bf.ort.ebene ?? 0) && ab(l, bf.ort) <= MARSCH.da) { if (!bf.da) { bf.da = true; sys.sagen(sid, tx(b, 'In Stellung!', 'In position!'), true); } return false; }
    if (bf.da || beschossen < MARSCH.beschuss) return false;
    if (b.lageT > 0) b.mess = null;
    if (!ziel || ziel.d > MARSCH.nah) b.feuer = null;
    b.tun = { key: 'posten', ziel: bf.ort, halt: 0.7, rennen: true }; b.gedanke = 'Befehl: dorthin';
    return true;
  }
  const M = b.marsch; if (!M || b.taktik !== M.art) { b.marsch = null; return false; }
  if (M.via && (ab(l, M.via) < 4)) M.via = null;
  if (ab(l, M.ziel) <= (M.feind && !M.via ? MARSCH.vorFeind : MARSCH.da) && !eb) { stellung(raum, sid, l, b, tx(b, 'In Stellung!', 'In position!')); return false; }
  if (b.erg?.key === 'marsch' && b.erg.r === 'fest') {   // hängt: erst ohne Umweg bzw. seitlich versuchen, dann aufgeben
    b.erg = null; b.pfad = null; b.wp = null; b.mess = null;
    if (M.via) M.via = null;
    else if (++M.versuch > 2) { stellung(raum, sid, l, b, tx(b, 'Komme nicht durch!', "Can't get through!")); return false; }
    else { const s = M.versuch % 2 ? 8 : -8, d = ab(l, M.ziel) || 1; M.via = { x: l.x - (M.ziel.z - l.z) / d * s, z: l.z + (M.ziel.x - l.x) / d * s }; }
  }
  const feindDa = ziel && reich && (ziel.z.soldat || ziel.z.spieler), leise = M.art === 'einsickern';
  if (feindDa && ziel.d < (leise ? MARSCH.leiseNah : 9)) return false;   // ganz nah: stehen und schießen
  const entdeckt = !leise || beschossen < 3 || (ziel && (ziel.z.ziel === sid || ziel.d < MARSCH.leiseNah));
  const kampf = feindDa && entdeckt;
  // Feuer und Bewegung: zwei Gruppen im Wechsel – eine liegt und schießt, die andere springt
  if (kampf && Math.floor(jetzt / MARSCH.takt) % 2 !== M.gruppe) {
    b.tun = null; b.liegt = true; b.liegtFeuer = true; b.mess = null; b.gedanke = 'Befehl: Feuerschutz';
    return true;
  }
  b.feuer = null;
  if (b.lageT > 0) b.mess = null;   // Aufstehen ist kein Festhängen
  const w = M.via ?? M.ziel;
  b.tun = { key: 'marsch', ziel: { x: w.x, z: w.z, ebene: 0 }, halt: 1.2, rennen: !leise };
  b.gedanke = 'Befehl: ' + { vor: 'rückt vor', flanke: M.via ? 'holt aus' : 'umgeht', einsickern: 'sickert ein' }[M.art];
  return true;
}
