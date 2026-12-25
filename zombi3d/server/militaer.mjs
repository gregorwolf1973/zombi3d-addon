// Bundeswehrposten (0.48.0): Wachen an den großen Ausfallstraßen (Orte aus welt/grenze.json, gebaut von tools/raender_bauen.mjs). Erste Stufe: die Wachen stehen fest,
// halten mehrere Bisse aus (0.53.0, abschaltbar je Level) und schießen auf Zombies, die in Sicht und Reichweite kommen. Sie sind keine Spieler (keine Punkte, kein Zombie-Nachschub); gerechnet wird nur,
// solange ein Spieler in der Nähe ist. Server → Client: 'mil' [Wache, Ziel x, Ziel z (cm), getroffen 0/1]; Blut wie bei Spielerschüssen ('zt').
import { blickFrei, AUGE } from './sicht.mjs';
import { kampfGrenze } from '../gemeinsam/sichtweite.mjs';
import { zuCm, flugRichtung } from '../gemeinsam/regeln.mjs';
import { ZONEN, ZONEN_FAKTOR } from '../gemeinsam/waffen.mjs';
import { muendung, zielWinkel, schussBahn, flaechenSchaden, WAFFEN_TURM } from '../gemeinsam/kanone.mjs';
import { MARDER_NR, postenPanzer } from '../gemeinsam/postenpanzer.mjs';
import { ZOMBIE_TYPEN, ZOMBIE_TYPEN_MILITAER, ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { DAEMMERUNG } from '../gemeinsam/tageszeit.mjs';

import { sagen } from './stimmen.mjs';
import { FAHRT, fahrweg } from '../gemeinsam/panzerfahrt.mjs';
import { istWache } from '../gemeinsam/menschen.mjs';
import { DROHT } from './kolonne.mjs';   // 12.12. Panzer-KI: Reaktion auf Beschuss
export const MILITAER = Object.freeze({
  reichweite: 55,        // m
  pause: 1.1, streu: 0.9, // s zwischen zwei Schüssen je Wache (+ Zufall)
  trefferNah: 0.9, trefferFern: 0.55,   // Trefferchance nah bzw. am Rand der Reichweite
  schaden: 55,
  kopf: 0.35,            // Anteil Kopfschüsse unter den Treffern (doppelter Schaden)
  wach: 180,             // m: nur wenn ein Spieler so nah am Posten ist
  lp: 120,               // 0.53.0: so viel halten die Wachen aus (Zombieschaden 12 → 10 Bisse)
  erholt: 30,            // s ohne Biss, dann sind die Wunden vergessen
});
// 0.50.0: der Leopard an jedem Posten (Verwaltung je Level „Panzer an den Posten feuern“): sucht Gruppen ab `gruppe` Zombies im Ring min…max, dreht den Turm
// (`zielen` s, der Client dreht mit), feuert die Hauptkanone (Schaden/Radius wie beim fahrbaren Leopard) und wartet `pause` s. Nie, wenn ein Spieler näher als
// `frei` m am Einschlag oder `bahnFrei` m an der Schussbahn steht. Der Knall ist laut (Lärm wie beim fahrbaren Leopard) und lockt Zombies an.
export const POSTEN_PANZER = Object.freeze({ pause: 9, zielen: 1.6, min: 25, max: 160, gruppe: 3, frei: 9, bahnFrei: 2.5 });
// 0.51.8 Marder am Posten (Gregor): Bordkanone 20 mm – kurze Feuerstöße auch auf Einzelne, kleiner Radius; Kennung im Netz = Posten + MARDER_NR
export const POSTEN_MARDER = Object.freeze({ pause: 0.35, stoss: 4, stossPause: 2.2, zielen: 0.7, min: 8, max: 130, gruppe: 1, frei: 4, bahnFrei: 1.5 });
// 0.51.0 „Posten fallen“ (Verwaltung je Level, Vorgabe Tag 3, 0 = nie): Tage zählen ab Spielbeginn, ein neuer Tag beginnt mit dem Sonnenaufgang. Am Fall-Tag kommt
// `warnung` Spielstunden vor der Abenddämmerung ein Funkspruch; ab der Nacht (dunkel > 0,5) greift an jedem Posten eine Horde an (nur wenn ein Spieler in `nah` m ist,
// sonst fällt er still). Nach `halten` s fällt alle `abstand` s ein Soldat und steht als Flecktarn-Zombie wieder auf. Ist keiner mehr da, ist der Posten gefallen:
// Der Panzer schweigt, Nachschub und Munition sind dort wie überall, und am Posten liegt Beute (BEUTE, verfällt nicht).
// Server → Client: 'milw' [Indizes der gefallenen Wachen] (bei jeder Änderung und beim Beitritt).
export const POSTEN_FALL = Object.freeze({ warnung: 1, horde: 14, nah: 300, halten: 25, abstand: 4 });
// 0.51.7 Großangriff (Gregor): stehen alle aktiven Spieler (ohne Bots, nicht am Boden) halten s lang an einem Posten, stürmen `einst.militaer.angriff` Zombies in Wellen heran
export const POSTEN_ANGRIFF = Object.freeze({ nah: 35, halten: 5, welle: 25, takt: 8, rMin: 70, rMax: 120 });
export const BEUTE = [{ id: 'granate', n: 3 }, { id: 'mun_gewehr', n: 60 }, { id: 'mun_pistole', n: 45 }, { id: 'medikit', n: 1 }, { id: 'verband', n: 2 }];
const mod24 = h => ((h % 24) + 24) % 24;
const abstandStrecke = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)); return Math.hypot(ax + dx * t - px, az + dz * t - pz); };

export class Militaer {
  constructor(raum, rnd = Math.random) {
    this.raum = raum; this.rnd = rnd;
    this.wachen = (raum.welt.grenze?.posten ?? []).flatMap((p, posten) => p.soldaten.map(([x, z, blick, figur]) => ({ x, z, blick, figur, posten, ab: rnd() * MILITAER.pause, tot: false })));
    this.panzer = postenPanzer(raum.welt.grenze).map((f, p) => f && { ...f, ab: 2 + rnd() * 4, ziel: null, P: POSTEN_PANZER, waffe: 'kanone', nr: p });
    this.marder = postenPanzer(raum.welt.grenze, 'marder').map((f, p) => f && { ...f, ab: 1 + rnd() * 2, ziel: null, P: POSTEN_MARDER, waffe: 'mk', nr: p + MARDER_NR, stoss: 0 });
    this.neuStart();
  }
  // 0.58.0 Postenpanzer zurück an ihren Platz (Spielstart)
  panzerHeim() {
    this.raum.fahr?.postenZurueck?.();
    for (const f of [...this.panzer, ...this.marder]) {
      if (!f) continue; f.zerstoert = false; if (this.raum.welt.grenze?.kasten?.[f.kiste]) this.raum.welt.grenze.kasten[f.kiste].aus = false;
      f.heim ??= { x: f.x, z: f.z, w: f.w };
      const weg = f.fahrt && f.fahrt.zustand !== 'heim';
      Object.assign(f, f.heim, { turm: f.heim.w, ziel: null }); f.fahrt = { zustand: 'heim', s: 0, t: 0, pause: 4, melde: 0, weg: f.fahrt?.weg };
      this.kastenSetzen(f); if (weg) this.lageSenden(f, 0);
    }
  }
  kastenSetzen(f) { this.raum.welt.grenze?.setzeKasten?.(f.kiste, f.x + Math.sin(f.w) * f.kv, f.z + Math.cos(f.w) * f.kv, f.w); }
  lage(f, faehrt) { return [f.nr, zuCm(f.x), zuCm(f.z), Math.round(f.w * 1000), faehrt, Math.round(f.turm * 1000)]; }
  lageSenden(f, faehrt) { this.raum.broadcast?.('milf', this.lage(f, faehrt)); }
  // Weg einmal je Panzer: freie Fahrt ohne den eigenen Kasten, nicht durch die Wachen
  wegSuchen(f) {
    const welt = this.raum.welt, g = welt.grenze, eigen = g.kasten[f.kiste]; eigen.aus = true;
    const frei = (x, z) => !welt.kollision.blockiert(x, z, 0.15) && !this.wachen.some(w => Math.hypot(w.x - x, w.z - z) < 0.6);
    const weg = fahrweg(f.heim, f.art, frei); eigen.aus = false; return weg;
  }
  // Ist bei Lage (x, z, w) ein Spieler im Weg?
  imWeg(f, x, z, w, rand) {
    const [a, b] = FAHRT[f.art].kasten, s = Math.sin(w), c = Math.cos(w);
    return o => { const px = o.x - x - s * f.kv, pz = o.z - z - c * f.kv; return (o.ebene ?? 0) === 0 && Math.abs(px * s + pz * c) < a + rand && Math.abs(px * c - pz * s) < b + rand; };
  }
  fahrtSchritt(f, dt) {
    const raum = this.raum, F = FAHRT[f.art], t = f.fahrt, H = f.heim;
    if (t.zustand === 'heim') {
      if ((t.pause -= dt) > 0) return;
      t.pause = 1;
      if (!this.spielerNah(H.x, H.z, MILITAER.wach) || this.zombiesNah(H, F.nah) < F.ab) return;
      t.weg ??= this.wegSuchen(f); if (t.weg.l < FAHRT.mindest) { t.pause = 1e9; return; }
      Object.assign(t, { zustand: 'drehHin', s: 0, t: 0, ruhig: 0 }); this.melde(`📻 Funk: „Achtung, eigener ${f.art === 'marder' ? 'Marder' : 'Leopard'} stößt vor. Ende.“`);
      return;
    }
    const drehe = soll => { const d = Math.atan2(Math.sin(soll - f.w), Math.cos(soll - f.w)), m = FAHRT.dreh * dt; if (Math.abs(d) <= m) { f.w = soll; return true; } f.w += Math.sign(d) * m; return false; };
    if (t.zustand === 'halt') {
      t.t += dt; t.ruhig = this.zombiesNah(f, F.nah) < Math.ceil(F.ab / 2) ? t.ruhig + dt : 0;
      if (t.ruhig > FAHRT.ruhig || t.t > FAHRT.laengstens) t.zustand = 'zurueck';
      return;
    }
    const vorher = [f.x, f.z, f.w];
    if (t.zustand === 'drehHin') { if (drehe(t.weg.th)) t.zustand = 'vor'; }
    else if (t.zustand === 'drehHeim') { if (drehe(H.w)) { t.zustand = 'heim'; t.pause = FAHRT.pause; } }
    else {
      const vor = t.zustand === 'vor', s = vor ? Math.min(t.weg.l, t.s + FAHRT.tempo * dt) : Math.max(0, t.s - FAHRT.zurueck * dt);
      const x = H.x + Math.sin(t.weg.th) * s, z = H.z + Math.cos(t.weg.th) * s, spieler = [...raum.lauf.values()];
      if (spieler.some(this.imWeg(f, x, z, f.w, 1.2))) { if (vor && (t.t += dt) > 6) { t.zustand = 'halt'; t.t = 0; } }   // Spieler im Weg: warten
      else {
        t.s = s; f.x = x; f.z = z;
        const trifft = this.imWeg(f, x, z, f.w, 0.4);
        for (const y of [...raum.zombies.liste.values()]) if (!y.tot && trifft(y)) { const tot = raum.zombies.treffer(y, 999, x, z, null, { rueck: 2, taumel: 1 }); raum.broadcast('zt', [zuCm(y.x), zuCm(y.z), tot ? 1 : 0, 100, 0, Number(y.id), flugRichtung(x, z, y.x, y.z)]); }
        if (vor && s >= t.weg.l) { t.zustand = 'halt'; t.t = 0; } else if (!vor && s <= 0) t.zustand = 'drehHeim';
      }
    }
    this.kastenSetzen(f);
    const bewegt = vorher[0] !== f.x || vorher[1] !== f.z || vorher[2] !== f.w, fertig = t.zustand === 'halt' || t.zustand === 'heim';
    if ((t.melde -= dt) <= 0 || fertig) { t.melde = 0.1; this.lageSenden(f, bewegt && !fertig ? 1 : 0); }
  }
  zombiesNah(o, r) { let n = 0; for (const z of this.raum.zombies.liste.values()) if (!z.tot && (z.ebene ?? 0) === 0 && Math.hypot(z.x - o.x, z.z - o.z) < r) n++; return n; }
  neuStart() {
    this.panzerHeim();
    this.tag = 1; this.dunkelVor = 0; this.gewarnt = false; this.fall = new Map(); this.gefallen = new Set(); this.angriffe = new Set(); this.angriff = null; this.beiT = 0; this.beiP = -1;
    for (const w of this.wachen) { w.tot = false; w.lp = MILITAER.lp; w.biss = -1e9; }
    if (this.raum.zombies) this.raum.zombies.postenGefallen = this.gefallen;
    this.raum.broadcast?.('milw', []);
  }
  beitritt(client) {
    client.send('milw', this.toteWachen());
    for (const f of [...this.panzer, ...this.marder]) if (f?.fahrt && (f.x !== f.heim.x || f.z !== f.heim.z || f.w !== f.heim.w)) client.send('milf', this.lage(f, 0));
  }
  toteWachen() { return this.wachen.flatMap((w, i) => w.tot ? [i] : []); }
  melde(text) { this.raum.broadcast('meldung', text); }
  schritt(dt) {
    this.zeit = (this.zeit ?? 0) + dt;
    this.fallSchritt(dt);
    this.angriffSchritt(dt);
    this.wachenSchritt(dt);
    if (this.raum.einst.militaer?.panzer) for (const liste of [this.panzer, this.marder]) for (const [p, f] of liste.entries()) if (f && !f.zerstoert && !this.gefallen.has(p)) {
      if (this.raum.einst.militaer.vorfahren) this.fahrtSchritt(f, dt);
      this.panzerSchritt(p, f, dt);
    }
  }
  // Tage zählen, warnen, angreifen lassen, Soldaten fallen lassen
  fallSchritt(dt) {
    const zeit = this.raum.zeit; if (!zeit) return;
    const d = zeit.dunkel(); if (d === 0 && this.dunkelVor > 0) this.tag++; this.dunkelVor = d;
    const N = this.raum.einst.militaer?.fall ?? 0, posten = this.raum.welt.grenze?.posten ?? [];
    if (N > 0 && this.tag >= N && this.gefallen.size + this.fall.size < posten.length) {
      if (!this.gewarnt && (d > 0 || mod24(zeit.cfg.nachtBeginn - DAEMMERUNG - zeit.stunde()) <= POSTEN_FALL.warnung)) {
        this.gewarnt = true; this.melde('📻 Funk der Bundeswehr: „Hier Wendelstein: Wir können die Posten nicht halten. Heute Nacht werden sie überrannt. Ende.“');
      }
      if (d > 0.5) posten.forEach((p, i) => { if (!this.gefallen.has(i) && !this.fall.has(i)) this.fallBeginn(i, p); });
    }
    for (const [i, f] of this.fall) {
      if ((f.t += dt) < POSTEN_FALL.halten || (f.ab -= dt) > 0) continue;
      f.ab = POSTEN_FALL.abstand;
      const w = this.wachen.find(w => w.posten === i && !w.tot);
      if (w) { this.wacheFaellt(w); continue; }
      this.fall.delete(i); this.verloren(i);
    }
  }
  angriffSchritt(dt) {
    const N = this.raum.einst.militaer?.angriff ?? 0, posten = this.raum.welt.grenze?.posten ?? [], A = POSTEN_ANGRIFF;
    const g = this.angriff;
    if (g) {   // Wellen nachschicken
      if ((g.ab -= dt) > 0) return;
      g.ab = A.takt; g.rest -= this.hordeSchicken(posten[g.p], Math.min(A.welle, g.rest), A.rMin, A.rMax, g.gruppe);
      if (g.rest <= 0 || --g.versuche <= 0) this.angriff = null;
      return;
    }
    if (N <= 0) return;
    const aktiv = [...this.raum.lauf.values()].filter(l => !l.bot && !l.verwaist && !l.unten);
    let p = -1;
    if (aktiv.length) {
      const i = posten.findIndex((q, k) => !this.gefallen.has(k) && !this.fall.has(k) && !this.angriffe.has(k) && aktiv.every(l => Math.hypot(l.x - q.x, l.z - q.z) < A.nah && (l.ebene ?? 0) === 0));
      p = i;
    }
    if (p !== this.beiP) { this.beiP = p; this.beiT = 0; }
    if (p < 0 || (this.beiT += dt) < A.halten) return;
    const q = posten[p], zs = this.raum.zombies;
    this.angriffe.add(p); this.beiP = -1;
    this.angriff = { p, rest: N, ab: 0, versuche: Math.ceil(N / A.welle) * 3, gruppe: { bis: (zs.zeit ?? 0) + 900, ziel: { x: q.x, z: q.z, e: 0 }, v: 1, angriff: true } };
    this.melde(`⚠️ Großangriff! ${N} Zombies stürmen den Posten ${q.name}!`);
    if (this.raum.einst.boss?.an && this.raum.einst.boss.angriff) { const b = this.raum.boss?.rufen(); if (b) b.horde = this.angriff.gruppe; }   // 0.65.0: ein Boss führt ihn an
  }
  // n Zombies im Ring rMin…rMax um den Posten, alle als Horde zum Posten; Rückgabe: wie viele es wurden
  hordeSchicken(p, n, rMin, rMax, gruppe) {
    const zs = this.raum.zombies, k = this.raum.welt.kollision; let m = 0;
    for (let v = 0; v < n * 30 && m < n; v++) {
      const a = this.rnd() * Math.PI * 2, r = rMin + this.rnd() * (rMax - rMin), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (k.blockiert(x, z, ZOMBIE_RADIUS + 0.3) || (this.raum.welt.innen?.hausAn(x, z) ?? -1) >= 0 || this.spielerNah(x, z, 40)) continue;
      const zb = zs.spawn(x, z, undefined, 0, { horde: true }); if (zb) { zb.horde = gruppe; m++; }
    }
    return m;
  }
  fallBeginn(i, p) {
    const still = !this.spielerNah(p.x, p.z, POSTEN_FALL.nah);
    this.fall.set(i, { t: still ? POSTEN_FALL.halten : 0, ab: 0 });
    if (still) return;
    const zs = this.raum.zombies, k = this.raum.welt.kollision, ziel = { x: p.x, z: p.z, e: 0 }, gruppe = { bis: (zs.zeit ?? 0) + 300, ziel, v: 1, angriff: true };
    let n = 0;
    for (let v = 0; v < 400 && n < POSTEN_FALL.horde; v++) {
      const a = this.rnd() * Math.PI * 2, r = 45 + this.rnd() * 30, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (k.blockiert(x, z, ZOMBIE_RADIUS + 0.3) || (this.raum.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
      const zb = zs.spawn(x, z, undefined, 0, { horde: true }); if (zb) { zb.horde = gruppe; n++; }
    }
    if (n) this.melde(`⚠️ Eine Horde greift den Posten ${p.name} an!`);
  }
  // 0.53.0 Wachen als Ziel der Zombies: nur solange ein Spieler in der Nähe ist (sonst schießen sie auch nicht)
  ziele() {
    const aus = new Map(); if (!this.raum.einst.militaer?.sterblich) return aus;
    for (const [i, w] of this.wachen.entries()) if (!w.tot && this.spielerNah(w.x, w.z, MILITAER.wach)) aus.set('~w' + i, Object.assign(w.alsZiel ??= { ebene: 0, anim: 'gehen' }, { x: w.x, z: w.z }));
    return aus;
  }
  // Biss eines Zombies; true = galt einer Wache
  treffer(id, menge) {
    if (!istWache(id)) return false;
    const i = Number(id.slice(2)), w = this.wachen[i]; if (!w || w.tot) return true;
    const jetzt = this.zeit ?? 0; if (jetzt - w.biss > MILITAER.erholt) w.lp = MILITAER.lp; w.biss = jetzt;
    if ((w.lp -= menge) > 0) return true;
    this.wacheFaellt(w);
    const p = w.posten, name = this.raum.welt.grenze.posten[p].name;
    if (this.wachen.some(q => q.posten === p && !q.tot)) { this.melde(`📻 Funk: „Ausfall am Posten ${name} – ein Soldat gefallen!“`); return true; }
    if (!this.gefallen.has(p)) { this.fall.delete(p); this.verloren(p); }
    return true;
  }
  // Posten p ist verloren: Beute liegt aus, die Panzer stehen verlassen da und lassen sich übernehmen (0.69.0)
  verloren(p) {
    const posten = this.raum.welt.grenze.posten[p];
    this.gefallen.add(p); this.beute(posten);
    let frei = 0;
    for (const f of [this.panzer[p], this.marder[p]]) {
      if (!f || !this.raum.fahr?.postenFreigeben?.(f.nr, f.x, f.z, f.w, f.turm)) continue;
      const k = this.raum.welt.grenze.kasten?.[f.kiste]; if (k) k.aus = true;   // an seine Stelle tritt das Fahrzeug
      frei++;
    }
    const panzer = frei && this.raum.einst.fahr?.an?.panzer ? ' Die Panzer stehen verlassen da – steigt ein!' : '';
    this.melde(`📻 Funk: „Posten ${posten.name} verloren! Munition und Sanitätsmaterial bleiben vor Ort.“${panzer}`);
  }
  wacheFaellt(w) {
    w.tot = true;
    const typ = ZOMBIE_TYPEN.indexOf(ZOMBIE_TYPEN_MILITAER[(this.wachen.indexOf(w)) % ZOMBIE_TYPEN_MILITAER.length]);
    if (this.raum.einst.spielart !== 'gefecht') this.raum.zombies.spawn(w.x, w.z, typ >= 0 ? typ : undefined, 0, {});   // im Krieg steht niemand wieder auf
    this.raum.broadcast('milw', this.toteWachen());
  }
  beute(p) {
    const b = this.raum.boden; if (!b) return;
    BEUTE.forEach((e, j) => { const a = j / BEUTE.length * Math.PI * 2; const g = b.legeHin(e, p.x + Math.sin(a) * 1.5, p.z + Math.cos(a) * 1.5, 0); if (g) { g.t = Infinity; g.fest = true; } });
  }
  spielerNah(x, z, r) { for (const l of this.raum.lauf.values()) if (Math.hypot(l.x - x, l.z - z) < r) return true; return false; }
  // Ist der Schuss für die Spieler sicher? Weder am Einschlag noch an der Bahn steht jemand (auch nicht im Fahrzeug)
  sicher(f, ix, iz) {
    const P = f.P ?? POSTEN_PANZER;
    for (const l of this.raum.lauf.values()) if (Math.hypot(l.x - ix, l.z - iz) < P.frei || abstandStrecke(l.x, l.z, f.x, f.z, ix, iz) < P.bahnFrei) return false;
    return true;
  }
  // Ziel: der Zombie mit den meisten Nachbarn im Kanonenradius (mindestens `gruppe` zusammen), in Sicht, sicher für die Spieler
  zielSuchen(f) {
    const P = f.P ?? POSTEN_PANZER, raum = this.raum, R = raum.einst.fahr?.[f.waffe ?? 'kanone']?.radius ?? 5, liste = [], welt = raum.zeit?.weltSicht?.() ?? Infinity;   // 0.99.153 Paket K: nicht weiter als die Weltsicht
    for (const z of raum.zombies.liste.values()) { if (z.tot || z.seite === 'bw' || (z.ebene ?? 0) !== 0) continue; const d = Math.hypot(z.x - f.x, z.z - f.z); if (d >= P.min && d <= Math.min(P.max, welt)) liste.push(z); }
    let best = null, bestN = P.gruppe - 1;
    for (const z of liste) {
      let n = 0; for (const y of liste) if (Math.hypot(y.x - z.x, y.z - z.z) <= R) n++;
      if (n > bestN && this.sicher(f, z.x, z.z) && raum.welt.kollision.sichtfrei(f.x, f.z, z.x, z.z, 0) && !raum.welt.gelaende.kuppeZwischen?.(f, 2.4, z, 1.2)) { best = z; bestN = n; }
    }
    return best;
  }
  panzerSchritt(p, f, dt) {
    if ((f.ab -= dt) > 0) return;
    const P = f.P ?? POSTEN_PANZER, nr = f.nr ?? p;
    if (!this.spielerNah(f.x, f.z, MILITAER.wach + P.max)) { f.ab = 1; f.ziel = null; return; }
    const D = f.droht; if (D && (D.bis < (this.raum.zombies.zeit ?? 0) || D.soldat.tot || D.soldat.gefangen)) f.droht = null;
    if (f.droht && f.ziel !== f.droht.soldat) {   // 12.12. A: wer den Posten beschossen hat, ist sofort das Ziel – auch allein, auch nah, auch im Haus
      const z = f.droht.soldat;
      if (Math.hypot(z.x - f.x, z.z - f.z) <= P.max + 40 && this.sicher(f, z.x, z.z)) { f.ziel = z; f.turm = Math.atan2(z.x - f.x, z.z - f.z); f.ab = P.zielen; f.stoss = P.stoss ?? 1; this.raum.broadcast('milp', [nr, Math.round(f.turm * 1000)]); return; }
    }
    if (!f.ziel) {   // Ziel suchen und den Turm drehen
      const z = this.zielSuchen(f); if (!z) { f.ab = 1; return; }
      f.ziel = z; f.turm = Math.atan2(z.x - f.x, z.z - f.z); f.ab = P.zielen; f.stoss = P.stoss ?? 1;
      this.raum.broadcast('milp', [nr, Math.round(f.turm * 1000)]); return;
    }
    const z = f.ziel; f.ab = 1;
    if (z.tot || !this.raum.zombies.liste.has(z.id) || !this.sicher(f, z.x, z.z)) { f.ziel = null; return; }
    if (!this.feuern(nr, f, z)) { f.ziel = null; return; }   // Bahn nicht sicher: feuern() hat die Pause gesetzt
    if (--f.stoss > 0 && !z.tot) f.ab = P.pause; else { f.ziel = null; if (P.stoss) f.ab = P.stossPause; }   // Marder: Feuerstoß auf dasselbe Ziel
  }
  // 12.12. A: Postenpanzer f wurde von einem Soldaten getroffen (server/kriegswaffen.mjs gewarnt): DROHT.dauer s lang ist er das Ziel, nach dem Schreck der erste Schuss
  beschossen(f, q) {
    if (!f || f.zerstoert || !q?.soldat || q.soldat.seite === 'bw') return false;
    const jetzt = this.raum.zombies.zeit ?? 0, neu = f.droht?.soldat !== q.soldat;
    f.droht = { soldat: q.soldat, bis: jetzt + DROHT.dauer };
    if (neu) { f.ziel = null; f.ab = Math.min(f.ab, DROHT.schreck[0] + this.rnd() * (DROHT.schreck[1] - DROHT.schreck[0])); }   // E: Ladepause abbrechen
    return true;
  }
  feuern(p, f, z) {
    const waffe = f.waffe ?? 'kanone', P = f.P ?? POSTEN_PANZER, raum = this.raum, welt = raum.welt, w = raum.einst.fahr?.[waffe] ?? (waffe === 'mk' ? { schaden: 150, radius: 1.5 } : { schaden: 400, radius: 5 }), wd = WAFFEN_TURM[waffe], laerm = raum.einst.fahr?.laerm ?? 1;
    const y0 = welt.gelaende.terrainAn(f.x, f.z), zy = welt.gelaende.terrainAn(z.x, z.z);
    const zw = zielWinkel(f, y0, [z.x, zy + 0.9, z.z]); f.turm = zw.turm; f.rohr = zw.rohr;
    const mu = muendung(f, y0), zombies = [];
    for (const y of raum.zombies.liste.values()) if (!y.tot && y.seite !== 'bw' && (y.ebene ?? 0) === 0) zombies.push(y);
    const b = schussBahn({ m: mu.m, d: mu.d, reichweite: P.max + 40, kollision: welt.kollision, gelaende: welt.gelaende, zombies, k: -1, zaun: 'hart' }), [ix, iy, iz] = b.punkt;
    if (!this.sicher(f, ix, iz)) { f.ab = 2; return null; }   // die Bahn endet näher an einem Spieler als gedacht: nicht schießen
    f.ab = P.pause;
    let tote = 0;
    if (b.art !== 'luft') {
      for (const y of zombies) {
        const d = Math.hypot(y.x - ix, y.z - iz); if (d > w.radius || Math.abs(welt.gelaende.terrainAn(y.x, y.z) - iy) > w.radius + 2) continue;
        const tot = raum.zombies.treffer(y, flaechenSchaden(w.schaden, w.radius, b.id === y.id ? 0 : d), ix, iz, null, waffe === 'mk' ? { rueck: 0.4, taumel: 0.3 } : { rueck: 1.5, taumel: 0.8 }); if (tot) tote++;
        raum.broadcast('zt', [zuCm(y.x), zuCm(y.z), tot ? 1 : 0, 100, 0, Number(y.id), flugRichtung(ix, iz, y.x, y.z)]);
      }
      raum.fahr?.laerm(ix, iz, wd.laermEinschlag * laerm);
    }
    raum.fahr?.laerm(f.x, f.z, wd.laerm * laerm); raum.menschen?.schuss(f.x, f.z, 100);
    raum.broadcast('kn', [-1 - p, waffe === 'mk' ? 1 : 0, ...mu.m.map(zuCm), zuCm(ix), zuCm(iy), zuCm(iz), ['luft', 'boden', 'haus', 'baum', 'auto', 'zombie'].indexOf(b.art), Math.round(f.turm * 1000), Math.round(f.rohr * 1000)]);
    return { bahn: b, tote };
  }
  wachenSchritt(dt) {
    const raum = this.raum, M = MILITAER;
    for (const [i, w] of this.wachen.entries()) {
      if (w.tot || (w.ab -= dt) > 0) continue;
      if (![...raum.lauf.values()].some(l => Math.hypot(l.x - w.x, l.z - w.z) < M.wach)) { w.ab = 1; continue; }
      const nah = [], welt = raum.zeit?.weltSicht?.() ?? Infinity;   // 0.99.153 Paket K
      for (const z of raum.zombies.liste.values()) { if (z.tot || z.seite === 'bw' || (z.ebene ?? 0) !== 0) continue; const d = Math.hypot(z.x - w.x, z.z - w.z); if (d < Math.min(M.reichweite, welt)) nah.push({ z, d }); }
      for (const [sid, l] of raum.lauf) { if (l.seite !== 'n' || l.unten || l.fz != null || l.versteckt || l.suUnsichtbar || (l.ebene ?? 0) !== 0) continue; const d = Math.hypot(l.x - w.x, l.z - w.z); if (d < Math.min(M.reichweite, kampfGrenze(welt, l.geraetSicht))) nah.push({ z: l, d, sid }); }   // 0.77.0 Spieler der Seite N
      const ziel = nah.sort((a, b) => a.d - b.d).slice(0, 5).find(({ z }) => blickFrei(raum, w, z, AUGE.steht));
      if (!ziel) { w.ab = 0.4; continue; }
      if (ziel.sid) {
        const l = ziel.z, trifft = this.rnd() < (M.trefferNah + (M.trefferFern - M.trefferNah) * ziel.d / M.reichweite) * (l.hingelegt ? 0.4 : 1);
        w.blick = Math.atan2(l.x - w.x, l.z - w.z); w.ab = M.pause + this.rnd() * M.streu;
        raum.broadcast('mil', [i, zuCm(l.x), zuCm(l.z), trifft ? 1 : 0]);
        if (trifft) raum.spielerGetroffen(ziel.sid, M.schaden * 0.25 * raum.einst.waffenFaktor, false, 'schuss', 'rumpf', 'Gewehr – Wache der Bundeswehr');
        continue;
      }
      const { z, d } = ziel, trifft = this.rnd() < M.trefferNah + (M.trefferFern - M.trefferNah) * d / M.reichweite;
      w.blick = Math.atan2(z.x - w.x, z.z - w.z); w.ab = M.pause + this.rnd() * M.streu;
      raum.broadcast('mil', [i, zuCm(z.x), zuCm(z.z), trifft ? 1 : 0]); raum.menschen?.schuss(w.x, w.z, 70);
      if ((w.rufT ?? 0) <= this.zeit && this.rnd() < 0.4) { w.rufT = this.zeit + 6 + this.rnd() * 8; sagen(raum, 'soldat', 'soldat', w.x, w.z, this.rnd, /^bw_f/.test(w.figur) ? 'w' : 'm'); }   // 0.51.9: „Halt!“, „Stopp!“ …
      if (!trifft) continue;
      const kopf = this.rnd() < M.kopf, zone = kopf ? 'kopf' : 'rumpf';
      const tot = raum.zombies.treffer(z, M.schaden * ZONEN_FAKTOR[zone] * raum.einst.waffenFaktor, w.x, w.z, null, { rueck: 0.2, taumel: 0.3, schuss: true, kopf });
      raum.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0, kopf ? 160 : 120, ZONEN.indexOf(zone), Number(z.id), flugRichtung(w.x, w.z, z.x, z.z)]);
    }
  }
}
