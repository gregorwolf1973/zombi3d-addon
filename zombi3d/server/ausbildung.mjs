// Ausbildung (Plan zombi3d-quellen/plan-ausbildung.md): bestandene Stufen je Spielername, dauerhaft in ausbildung.json im Datenordner (neben erfahrung.json,
// robust wie dort: server/jsonspeicher.mjs). Schritt 2 trägt nur Erste Hilfe ein ('eh'); Anzeige als Abzeichen und kleiner Vorteil kommen in Schritt 3.
// Eintrag: { name, eh: { '1': { zeit, fehler, am }, … } } – zeit/fehler = bestes Ergebnis (weniger Fehler, dann schneller), am = Tag des ersten Bestehens.
import { jsonLesen, jsonSchreiben, nameSauber, nameSchluessel, festhalten, zuSpeichern } from './jsonspeicher.mjs';

export const AUSBILDUNG_MAX = 2000;   // Namen (älteste fallen heraus)
const BEREICHE = ['eh', 'schiessen', 'ls', 'abc', 'pza', 'gk'];   // 14.12. gk: Grabenkampf G1–G3 (wurde bisher verworfen)   // 4a: ABC-Abwehr Stufe 1–4 (server/abc.mjs); 12.12.: Panzerabwehr Stufe 1–4 (server/panzerabwehr.mjs)
// 12.12. 3d: Schützenschnur der Schießlehrer-Prüfung (Stufe 1–4); 3a: Lehrsaal (ls: { vorsorge1: … }, gemeinsam/lehrsaal.mjs)
const LEKTION_OK = /^[a-z][a-z0-9_]{0,23}$/;   // 14.12.: auch hk_haus, drohne_parcours … (vorher ohne Unterstrich – Stationsübungen wurden nie gespeichert)
const STUFE_OK = (b, k) => (b === 'ls' ? /^[a-z]{2,10}[1-4]$/ : /^[1-4]$/).test(k);

const ergebnisSauber = e => {
  const zeit = Math.round(Number(e?.zeit)), fehler = Math.round(Number(e?.fehler)), am = typeof e?.am === 'string' ? e.am.slice(0, 10) : '';
  return Number.isFinite(zeit) && zeit >= 0 && Number.isFinite(fehler) && fehler >= 0 ? { zeit: Math.min(zeit, 99999), fehler: Math.min(fehler, 99), am } : null;
};

export class AusbildungDatei {
  constructor(datei = null, darf = null) {
    this.datei = datei; this.darf = darf; this.liste = new Map(); this.geaendert = false;
    for (const e of jsonLesen(datei)?.liste ?? []) {
      const name = nameSauber(e?.name); if (!name) continue;
      const eintrag = { name };
      for (const b of BEREICHE) { const s = {}; for (const [k, v] of Object.entries(e?.[b] ?? {})) { const r = ergebnisSauber(v); if (r && STUFE_OK(b, k)) s[k] = r; } eintrag[b] = s; }
      const sl = Array.isArray(e?.sl) ? e.sl.filter(x => typeof x === 'string' && LEKTION_OK.test(x)).slice(0, 40) : []; if (sl.length) eintrag.sl = sl;   // 3d: erledigte Lektionen des Schießlehrers
      this.liste.set(nameSchluessel(name), eintrag);
    }
    this.fest = festhalten(this.liste);
  }
  lesen(name) { return this.liste.get(nameSchluessel(name)) ?? null; }
  // 3d Schießlehrer: erledigte Lektionen (Übung bestanden und Fragen beantwortet)
  lektionen(name) { return this.lesen(name)?.sl ?? []; }
  lektionEintragen(name, id) {
    const n = nameSauber(name), k = nameSchluessel(name); if (!n || !LEKTION_OK.test(id)) return false;
    let e = this.liste.get(k);
    if (!e) { this.platzMachen(); e = { name: n }; for (const b of BEREICHE) e[b] = {}; this.liste.set(k, e); }
    if ((e.sl ??= []).includes(id)) return false;
    e.sl.push(id); this.geaendert = true; this.speichern(); return true;
  }
  // 3a Lehrsaal: Schlüssel der bestandenen Prüfungen
  lehrsaal(name) { return Object.keys(this.lesen(name)?.ls ?? {}); }
  // höchste bestandene Stufe eines Bereichs (0 = keine)
  stufe(name, bereich = 'eh') { const s = this.lesen(name)?.[bereich] ?? {}; let n = 0; while (s[n + 1]) n++; return n; }
  // Ergebnis eintragen (nur bestanden); true = besser als bisher oder neu
  eintragen(name, bereich, stufe, { zeit, fehler }, heute = new Date().toISOString().slice(0, 10)) {
    const n = nameSauber(name), k = nameSchluessel(name); if (!n || !BEREICHE.includes(bereich) || !STUFE_OK(bereich, String(stufe))) return false;
    let e = this.liste.get(k);
    if (!e) {
      this.platzMachen();
      e = { name: n }; for (const b of BEREICHE) e[b] = {}; this.liste.set(k, e);
    }
    const alt = e[bereich][stufe], neu = ergebnisSauber({ zeit, fehler, am: alt?.am || heute }); if (!neu) return false;
    if (alt && (alt.fehler < neu.fehler || (alt.fehler === neu.fehler && alt.zeit <= neu.zeit))) return false;
    e[bereich][stufe] = neu; this.geaendert = true; this.speichern(); return true;
  }
  speichern() { if (!this.geaendert) return; this.geaendert = false; jsonSchreiben(this.datei, { liste: zuSpeichern(this.liste, this.fest, this.darf) }); }
  platzMachen() { if (this.liste.size < AUSBILDUNG_MAX) return; const gast = [...this.liste].find(([, e]) => !this.darf?.(e.name)); this.liste.delete(gast?.[0] ?? this.liste.keys().next().value); }   // zuerst Gäste
  merken() { this.geaendert = true; }
  vergessen(name) { const k = nameSchluessel(name); this.liste.delete(k); this.fest.delete(k); this.geaendert = true; this.speichern(); }   // Konto gelöscht
}
