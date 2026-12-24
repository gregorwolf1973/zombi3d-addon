// 22.12. Gregor: „auf Weiter klicken und dann soll es laden“ – EIN Balken für den ganzen Start. Jeder Schritt des Starts (ladeZeit.marke in client/spiel.mjs) hat eine
// erwartete Dauer: aus dem letzten Start auf diesem Gerät (localStorage), beim ersten Mal die Vorgabe. Fertige Schritte zählen voll, der laufende nach seinem gemeldeten
// Anteil (teil) oder nach der verstrichenen Zeit. Die Prozentzahl fällt nie zurück. Reine Rechnung: tests/startverlauf.test.mjs
export const VOR = [['auswahl', 1], ['daten', 2], ['start', 7], ['spiel', 0.3]], VORAB = [['vshader', 20], ['vschatten', 3], ['vtexturen', 3], ['vzeichnen', 5], ['vmuster', 5], ['vmusterbild', 8]],
  NACH = [['verbunden', 0.4], ['held', 0.2], ['kacheln', 1], ['ton', 0.3], ['systeme', 0.6], ['welt', 0.2], ['rest', 2], ['shader', 1], ['aufbau', 0.1], ['texturen', 0.4], ['vorab', 1], ['einschwingen', 3], ['rundum', 3]];
const ALLE = [...VOR, ...VORAB, ...NACH], MERK = 'zombi3d.startdauer', klemm = (v, a, b) => Math.max(a, Math.min(b, v));

export class StartVerlauf {
  constructor({ uhr = () => performance.now() / 1000, gemerkt = undefined } = {}) {
    this.uhr = uhr; this.dauer = new Map(ALLE); this.echt = new Map(); this.fertig = new Set(); this.anteil = new Map(); this.zuletzt = uhr(); this.prozent = 0; this.tempo = 1; this.weiter = false;
    if (gemerkt === undefined) try { gemerkt = JSON.parse(localStorage.getItem(MERK) ?? 'null'); } catch { gemerkt = null; }
    for (const [n, s] of Object.entries(gemerkt ?? {})) if (this.dauer.has(n) && s >= 0 && s < 600) this.dauer.set(n, s);
  }
  // Schritt n ist fertig; 'klick' = „Weiter“ gedrückt (die Bedenkzeit davor zählt nicht)
  marke(n) {
    const t = this.uhr(); if (n === 'klick') { this.weiter = true; this.zuletzt = t; return; }
    if (!this.dauer.has(n) || this.fertig.has(n)) return;
    const s = t - this.zuletzt, soll = this.dauer.get(n); this.echt.set(n, s); this.fertig.add(n); this.zuletzt = t;
    if (soll > 0.3 || s > 0.3) this.tempo = klemm(this.tempo * 0.6 + 0.4 * klemm(s / Math.max(0.3, soll), 0.2, 5), 0.3, 4);   // dieser Start schneller oder langsamer als erwartet
  }
  teil(n, f) { if (this.dauer.has(n)) this.anteil.set(n, klemm(f || 0, 0, 1)); }
  // dateien: Anteil der Dateien (0..1) vor „Weiter“ – trägt die ersten Schritte, solange sie laden (langsames Netz)
  stand(dateien = 0) {
    const summe = l => l.reduce((a, [n]) => a + this.dauer.get(n), 0), t = this.uhr();
    const offen = ALLE.find(([n]) => !this.fertig.has(n))?.[0], teil = n => this.fertig.has(n) ? 1 : Math.max(this.anteil.get(n) ?? 0, n === offen ? klemm((t - this.zuletzt) / Math.max(0.2, this.dauer.get(n) * this.tempo), 0, 0.9) : 0);
    const getan = l => l.reduce((a, [n]) => a + this.dauer.get(n) * teil(n), 0), vorS = summe(VOR), vor = Math.max(getan(VOR), Math.min(dateien, 0.95) * vorS * (this.fertig.has('start') ? 0 : 1));
    const ges = summe(ALLE), da = vor + getan(VORAB) + getan(NACH);
    this.prozent = Math.max(this.prozent, klemm(Math.floor(da / ges * 100), 0, 99));
    return { prozent: this.prozent, rest: Math.max(0, (ges - da) * this.tempo), vorab: klemm((vor + getan(VORAB)) / (vorS + summe(VORAB)), 0, 1), vorabFertig: [...VOR, ...VORAB].every(([n]) => this.fertig.has(n)), weiter: this.weiter };
  }
  text(s) {
    if (!s.weiter) return s.vorabFertig ? 'Alles vorgeladen' : `Lädt im Hintergrund … ${Math.floor(s.vorab * 100)} %`;
    return `${s.prozent} %` + (s.rest < 1.5 ? ' · gleich fertig' : ` · noch ca. ${s.rest < 10 ? Math.ceil(s.rest) : Math.ceil(s.rest / 5) * 5} s`);
  }
  // Start vorbei: Dauern fürs nächste Mal merken
  ende() { try { localStorage.setItem(MERK, JSON.stringify(Object.fromEntries([...this.echt].map(([n, s]) => [n, Math.round(s * 100) / 100])))); } catch { /* ohne Speicher */ } }
}
