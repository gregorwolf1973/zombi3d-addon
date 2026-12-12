// Ausbildung (Plan zombi3d-quellen/plan-ausbildung.md): bestandene Stufen je Spielername, dauerhaft in ausbildung.json im Datenordner (neben erfahrung.json,
// robust wie dort: server/jsonspeicher.mjs). Schritt 2 trägt nur Erste Hilfe ein ('eh'); Anzeige als Abzeichen und kleiner Vorteil kommen in Schritt 3.
// Eintrag: { name, eh: { '1': { zeit, fehler, am }, … } } – zeit/fehler = bestes Ergebnis (weniger Fehler, dann schneller), am = Tag des ersten Bestehens.
import { jsonLesen, jsonSchreiben, nameSauber, nameSchluessel } from './jsonspeicher.mjs';

export const AUSBILDUNG_MAX = 2000;   // Namen (älteste fallen heraus)
const BEREICHE = ['eh'];

const ergebnisSauber = e => {
  const zeit = Math.round(Number(e?.zeit)), fehler = Math.round(Number(e?.fehler)), am = typeof e?.am === 'string' ? e.am.slice(0, 10) : '';
  return Number.isFinite(zeit) && zeit >= 0 && Number.isFinite(fehler) && fehler >= 0 ? { zeit: Math.min(zeit, 99999), fehler: Math.min(fehler, 99), am } : null;
};

export class AusbildungDatei {
  constructor(datei = null) {
    this.datei = datei; this.liste = new Map(); this.geaendert = false;
    for (const e of jsonLesen(datei)?.liste ?? []) {
      const name = nameSauber(e?.name); if (!name) continue;
      const eintrag = { name };
      for (const b of BEREICHE) { const s = {}; for (const [k, v] of Object.entries(e?.[b] ?? {})) { const r = ergebnisSauber(v); if (r && /^[1-4]$/.test(k)) s[k] = r; } eintrag[b] = s; }
      this.liste.set(nameSchluessel(name), eintrag);
    }
  }
  lesen(name) { return this.liste.get(nameSchluessel(name)) ?? null; }
  // höchste bestandene Stufe eines Bereichs (0 = keine)
  stufe(name, bereich = 'eh') { const s = this.lesen(name)?.[bereich] ?? {}; let n = 0; while (s[n + 1]) n++; return n; }
  // Ergebnis eintragen (nur bestanden); true = besser als bisher oder neu
  eintragen(name, bereich, stufe, { zeit, fehler }, heute = new Date().toISOString().slice(0, 10)) {
    const n = nameSauber(name), k = nameSchluessel(name); if (!n || !BEREICHE.includes(bereich)) return false;
    let e = this.liste.get(k);
    if (!e) {
      if (this.liste.size >= AUSBILDUNG_MAX) this.liste.delete(this.liste.keys().next().value);
      e = { name: n }; for (const b of BEREICHE) e[b] = {}; this.liste.set(k, e);
    }
    const alt = e[bereich][stufe], neu = ergebnisSauber({ zeit, fehler, am: alt?.am || heute }); if (!neu) return false;
    if (alt && (alt.fehler < neu.fehler || (alt.fehler === neu.fehler && alt.zeit <= neu.zeit))) return false;
    e[bereich][stufe] = neu; this.geaendert = true; this.speichern(); return true;
  }
  speichern() { if (!this.geaendert) return; this.geaendert = false; jsonSchreiben(this.datei, { liste: [...this.liste.values()] }); }
}
