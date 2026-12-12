// 0.99.152 Paket „PzF-Nachschub“ (Gregor: „liege oft vor einem Kampfpanzer und habe keine Panzerfaust-Munition mehr“). Zwei Wege, alles auf dem Server:
// (a) Befehl „Panzerabwehr-Munition!“ (Befehlsleiste, Chat): ein Bot der Gruppe im Umkreis PZF.weit gibt die nächste Panzerfaust oder 1–2 Geschosse ab
//     (nie die letzte Panzerabwehrwaffe; ein Bot mit nur einer Waffe gibt Geschosse). Er kommt heran, übergibt (Inventar des Spielers, was nicht passt, vor die Füße).
// (b) Zu Fuß an einem Schützenpanzer der Bundeswehr (Puma, Marder, Boxer) nachfassen: je Fahrzeug ein begrenzter Vorrat (NACHFASSEN), danach leer; ist das
//     Fahrzeug zerstört, gibt es nichts mehr. Der Server meldet dem Spieler nur das Angebot ('pzn' [übrig] bzw. []), 'pznehmen' löst die Abgabe aus.
import { FAHRNAME, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { werferArt } from './botbeute.mjs';
import { abstandZurHuelle } from './fahren.mjs';

export const PZF = { weit: 15, hand: 2.4, geschosse: 2, zeit: 14 };   // Bot: so weit darf er entfernt sein; Übergabe aus so vielen m; höchstens so viele Geschosse; so lange läuft er hin (s)
export const NACHFASSEN = { arten: ['puma', 'marder', 'boxer'], geschosse: 4, pzf: 1, reich: 2.6, takt: 0.4, pause: 0.7 };   // Vorrat je Fahrzeug; m Abstand zur Hülle; s Angebot-Takt; s zwischen zwei Griffen
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const SEITE_BW = 'bw';

// ---------- (a) was kann dieser Bot abgeben? { id, n, mag? , von: Inventarplatz } oder null ----------
export function botAbgabe(l) {
  const slots = l.w.plaetze.filter(p => p && werferArt(p.art)).length;
  const inv = l.inv.plaetze.map((p, i) => ({ p, i })).filter(({ p }) => werferArt(p.id));
  if (inv.length && slots + inv.length >= 2) {   // eine zweite Waffe im Rucksack: die darf gehen, die erste bleibt
    const { p, i } = inv.sort((a, b) => (b.p.mag ?? 0) - (a.p.mag ?? 0))[0];
    return { id: p.id, n: 1, mag: p.mag ?? 0, platz: i };
  }
  const n = l.inv.zaehle('mun_rakete');
  const geladen = l.w.plaetze.some(p => p && werferArt(p.art) && p.mag > 0) || inv.some(({ p }) => (p.mag ?? 0) > 0);
  const behalten = slots + inv.length > 0 && !geladen ? 1 : 0;   // wer nur eine leere Waffe hat, behält ein Geschoss zum Laden
  const gib = Math.min(PZF.geschosse, n - behalten);
  return gib > 0 ? { id: 'mun_rakete', n: gib } : null;
}
// Gegenstand an den Spieler an: ins Inventar (Tragegrenze gilt), der Rest vor seine Füße. Liefert { im, boden }
function anSpieler(raum, an, g) {
  const im = an.inv.hinzu(g.id, g.n, g.mag); an.w.aenderung = true;
  const rest = g.n - im;
  if (rest > 0) { const w = an.blick ?? 0; raum.boden.legeHin({ id: g.id, n: rest, ...(g.mag !== undefined ? { mag: g.mag } : {}) }, an.x + Math.sin(w) * 0.9, an.z + Math.cos(w) * 0.9, an.ebene ?? 0); }
  return { im, boden: rest };
}
// Der Bot übergibt jetzt (aus seinem Vorrat, frisch geprüft); liefert den abgegebenen Gegenstand oder null
export function botUebergibt(raum, l, an) {
  const g = botAbgabe(l); if (!g) return null;
  if (g.platz !== undefined) l.inv.nimm(g.platz, 1); else l.inv.entferne(g.id, g.n);
  l.w.aenderung = true;
  anSpieler(raum, an, g);
  return g;
}
// Auftrag „pzf“ im Planer (wie „hilf“): zum Sprecher laufen, übergeben. false = fertig
export function pzfSchritt(raum, sid, l, b, a, auftragEnde, tx) {
  const sys = raum.bots, an = raum.lauf.get(a.fuer);
  const ende = text => { if (text) sys.sagen(sid, text, true); b.befehl = null; auftragEnde(raum, b, 5); b.tun = null; return false; };
  if (!an || an.unten) return ende();
  if ((a.bis ??= sys.zeit + PZF.zeit) < sys.zeit) return ende(tx(b, 'Ich komme nicht hin.', "I can't get there."));
  if (l.aktion) { b.tun = null; return true; }
  if (abstand(l, an) > PZF.hand || (l.ebene ?? 0) !== (an.ebene ?? 0)) { b.tun = { key: 'pzf', ziel: { x: an.x, z: an.z, ebene: an.ebene ?? 0 }, halt: PZF.hand - 0.6, rennen: true }; return true; }
  const g = botUebergibt(raum, l, an);
  if (!g) return ende(tx(b, 'Ich habe nichts mehr abzugeben.', "I've got nothing left to give."));
  return ende(g.id === 'mun_rakete' ? tx(b, 'Hier, Panzerabwehr-Geschosse!', 'Here, anti-tank rounds!') : tx(b, 'Hier, eine Panzerfaust!', 'Here, an anti-tank launcher!'));
}
// Befehl „Panzerabwehr-Munition!“: der nächste angesprochene Bot im Umkreis, der etwas hat, kommt; sonst sagt einer, dass niemand etwas hat
export function pzfBefehl(raum, sid, ziele, en, frisch, tx) {
  const sys = raum.bots, an = raum.lauf.get(sid);
  const wer = ziele.filter(([, l]) => !l.unten && l.fz == null && (l.seite ?? SEITE_BW) === (an.seite ?? SEITE_BW) && (l.ebene ?? 0) === (an.ebene ?? 0))
    .sort((p, q) => abstand(p[1], an) - abstand(q[1], an));
  for (const [, , b] of ziele) b.en = en;
  const nah = wer.filter(([, l]) => abstand(l, an) <= PZF.weit), geber = nah.find(([, l]) => botAbgabe(l));
  if (!geber) {
    const [bid, , b] = nah[0] ?? wer[0] ?? ziele[0];
    sys.sagen(bid, nah.length || !wer.length ? tx(b, 'Keiner von uns hat Panzerabwehr-Munition.', 'None of us has any anti-tank ammo.') : tx(b, 'Zu weit weg – ich habe aber welche.', 'Too far away, but I have some.'), true);
    return 'pzf';
  }
  const [bid, l, b] = geber;
  frisch(raum, bid, l, b); b.befehl = { art: 'pzf', fuer: sid }; b.plan.auftrag = { art: 'pzf', fuer: sid };
  sys.sagen(bid, tx(b, 'Ich bringe dir Panzerabwehr-Munition!', 'Bringing you anti-tank ammo!'), true);
  return 'pzf';
}

// ---------- (b) Nachschub an Schützenpanzern ----------
export class PzfNachschub {
  constructor(raum) {
    this.raum = raum; this.vorrat = new Map(); this.t = 0; this.zuletzt = new Map(); this.pause = new Map();
    raum.onMessage('pznehmen', c => this.nehmen(c.sessionId));
  }
  neuStart() { this.vorrat.clear(); this.zuletzt.clear(); this.pause.clear(); this.t = 0; }
  // Fahrzeugschlüssel: Postenpanzer behalten ihre Nummer, auch wenn sie später freigegeben werden
  schluessel(e) { const f = e.f; return f.nr !== undefined ? `n${f.nr}` : `k${f.k}`; }
  rest(e) { const v = this.vorrat.get(this.schluessel(e)); return v ? v.geschosse + v.pzf : NACHFASSEN.geschosse + NACHFASSEN.pzf; }
  seite(e) {
    const r = this.raum;
    if (e.g) return e.g.kolonne?.K?.seite ?? (e.g.insassen?.length ? r.lauf.get(e.g.insassen[0])?.seite ?? null : null) ?? zielSeite(e.f.art);
    return zielSeite(e.f.art);
  }
  // das Fahrzeug, an dem l jetzt nachfassen kann (oder null): BW-Schützenpanzer, nicht zerstört, in Reichweite; fahrbare nur am Heck (vorn und seitlich gilt „Einsteigen“)
  fahrzeugFuer(l) {
    if (!this.raum.kriegswaffen?.an || (l.seite ?? SEITE_BW) !== SEITE_BW || l.unten || l.fz != null || (l.ebene ?? 0) !== 0 || l.versteckt || l.anBord) return null;
    let best = null, bd = Infinity;
    for (const e of this.raum.kriegswaffen.fahrzeuge()) {
      const f = e.f; if (!NACHFASSEN.arten.includes(f.art) || f.zerstoert || f.platt || e.g?.platt) continue;
      if (Math.abs(f.x - l.x) > 12 || Math.abs(f.z - l.z) > 12) continue;
      const d = abstandZurHuelle(f, l.x, l.z); if (d > NACHFASSEN.reich || d >= bd || this.seite(e) !== SEITE_BW) continue;
      if (e.g) { const lang = (l.x - f.x - Math.sin(f.w) * (f.kv ?? 0)) * Math.sin(f.w) + (l.z - f.z - Math.cos(f.w) * (f.kv ?? 0)) * Math.cos(f.w); if (lang > -(f.kl ?? f.l ?? 6) / 4) continue; }
      bd = d; best = e;
    }
    return best;
  }
  // alle NACHFASSEN.takt s: jedem Spieler sagen, ob und wie viel er hier nachfassen kann (nur bei Änderung)
  schritt(dt) {
    if ((this.t -= dt) > 0 || !this.raum.kriegswaffen?.an) return;
    this.t = NACHFASSEN.takt;
    for (const [sid, l] of this.raum.lauf) {
      if (l.bot || l.afkBot) continue;
      const e = this.fahrzeugFuer(l), neu = e ? this.rest(e) : -1;
      if ((this.zuletzt.get(sid) ?? -1) === neu) continue;
      this.zuletzt.set(sid, neu); this.raum.clientSenden(sid, 'pzn', neu < 0 ? [] : [neu]);
    }
    for (const sid of [...this.zuletzt.keys()]) if (!this.raum.lauf.has(sid)) { this.zuletzt.delete(sid); this.pause.delete(sid); }
  }
  // E am Fahrzeug: eine Einheit – eine Panzerfaust, wenn der Spieler keine hat (sonst zuerst Geschosse), sonst Geschosse, zuletzt die restliche Panzerfaust
  nehmen(sid) {
    const r = this.raum, l = r.lauf.get(sid); if (!l || l.aktion || l.aufT > 0) return false;
    const jetzt = r.bots?.zeit ?? 0, ab = this.pause.get(sid) ?? -1; if (jetzt < ab) return false;
    const e = this.fahrzeugFuer(l); if (!e) return false;
    const key = this.schluessel(e), v = this.vorrat.get(key) ?? { geschosse: NACHFASSEN.geschosse, pzf: NACHFASSEN.pzf }; this.vorrat.set(key, v);
    const name = FAHRNAME[e.f.art] ?? 'Fahrzeug';
    if (v.geschosse + v.pzf <= 0) { r.clientSenden(sid, 'meldung', `${name}: Der Vorrat an Panzerabwehr-Munition ist leer`); this.pause.set(sid, jetzt + NACHFASSEN.pause); return false; }
    const hat = l.w.plaetze.some(p => p && werferArt(p.art)) || l.inv.plaetze.some(p => werferArt(p.id));
    const waffe = v.pzf > 0 && (!hat || v.geschosse <= 0);
    const id = waffe ? 'panzerfaust' : 'mun_rakete', n = l.inv.platzFuer(id);
    if (n < 1) { r.clientSenden(sid, 'meldung', 'Kein Platz im Inventar'); this.pause.set(sid, jetzt + NACHFASSEN.pause); return false; }
    l.inv.hinzu(id, 1, waffe ? 1 : undefined);
    if (waffe) v.pzf--; else v.geschosse--;
    l.w.aenderung = true; this.pause.set(sid, jetzt + NACHFASSEN.pause);
    r.clientSenden(sid, 'meldung', `${waffe ? 'Panzerfaust' : 'Panzerabwehr-Geschoss'} genommen (${v.geschosse + v.pzf} übrig)`);
    this.zuletzt.set(sid, -2);   // Angebot gleich neu melden
    return true;
  }
}
