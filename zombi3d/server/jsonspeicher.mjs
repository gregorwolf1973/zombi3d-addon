// P3: kleine Datendatei im Datenordner (neben einstellungen.json, auf Home Assistant /data) – robust: eine unlesbare Datei wird als „.kaputt“ zur Seite gelegt
// und leer weitergemacht; geschrieben wird über eine Zwischendatei (nie halb). Ohne Datei (Tests, lokal) bleibt alles im Arbeitsspeicher.
import fs from 'node:fs';
import path from 'node:path';

export function jsonLesen(datei) {
  if (!datei) return null;
  let text;
  try { text = fs.readFileSync(datei, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') console.error(`${path.basename(datei)} nicht lesbar:`, e.message); return null; }
  try { const o = JSON.parse(text); if (o && typeof o === 'object') return o; throw new Error('kein Objekt'); }
  catch (e) { console.error(`${path.basename(datei)} ist kaputt (${e.message}) – beiseitegelegt als .kaputt`); try { fs.renameSync(datei, datei + '.kaputt'); } catch { /* bleibt liegen */ } return null; }
}
export const jsonSchreiben = (datei, wert) => !datei || textSchreiben(datei, JSON.stringify(wert, null, 1));
export function textSchreiben(datei, text) {
  if (!datei) return true;
  try {
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    fs.writeFileSync(datei + '.neu', text, { mode: 0o600 });
    fs.renameSync(datei + '.neu', datei);
    return true;
  } catch (e) { console.error(`${path.basename(datei)} nicht gespeichert:`, e.message); return false; }
}
// 24.12. Schreiben, ohne den Server anzuhalten: immer nur ein Schreibvorgang, dazwischen zählt nur der neueste Text. verwerfen(): ein laufender Vorgang ersetzt die Datei nicht mehr
// (danach wird sofort geschrieben oder gelöscht). offen: noch nicht alles auf der Platte.
export class TextNebenher {
  constructor(datei) { this.datei = datei; this.nr = 0; this.laeuft = false; this.wartet = null; }
  get offen() { return this.laeuft || this.wartet !== null; }
  verwerfen() { this.nr++; this.wartet = null; }
  schreiben(text) { if (!this.datei) return; this.wartet = text; if (!this.laeuft) this.los(); }
  async los() {
    this.laeuft = true; const neu = this.datei + '.neben';
    try {
      while (this.wartet !== null) {
        const text = this.wartet, nr = this.nr; this.wartet = null; await fs.promises.mkdir(path.dirname(this.datei), { recursive: true }); await fs.promises.writeFile(neu, text, { mode: 0o600 });
        if (nr === this.nr) fs.renameSync(neu, this.datei); else fs.rmSync(neu, { force: true });
      }
    } catch (e) { console.error(`${path.basename(this.datei)} nicht gespeichert:`, e.message); } finally { this.laeuft = false; }
  }
}
// 15.12. Konten (server/konten.mjs): auf die Platte kommen nur Einträge, deren Name zu einem Konto gehört (darf(name)). Einträge von vor den Konten bleiben so stehen,
// wie sie geladen wurden (fest: Schlüssel → JSON), bis sich jemand mit dem Namen registriert. Ohne darf (Tests, Werkzeuge): alles.
export const festhalten = liste => new Map([...liste].map(([k, e]) => [k, JSON.stringify(e)]));
export const zuSpeichern = (liste, fest, darf) => (darf ? [...liste].flatMap(([k, e]) => (darf(e.name) ? [e] : fest?.has(k) ? [JSON.parse(fest.get(k))] : [])) : [...liste.values()]);
// Spielername als Schlüssel (wie beim Spielstand: Groß/klein egal), ohne Steuerzeichen, höchstens 16 Zeichen; '' = unbrauchbar
export const nameSauber = n => (typeof n === 'string' ? n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) : '');
export const nameSchluessel = n => nameSauber(n).toLowerCase();
