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
export function jsonSchreiben(datei, wert) {
  if (!datei) return true;
  try {
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    fs.writeFileSync(datei + '.neu', JSON.stringify(wert, null, 1), { mode: 0o600 });
    fs.renameSync(datei + '.neu', datei);
    return true;
  } catch (e) { console.error(`${path.basename(datei)} nicht gespeichert:`, e.message); return false; }
}
// 15.12. Konten (server/konten.mjs): auf die Platte kommen nur Einträge, deren Name zu einem Konto gehört (darf(name)). Einträge von vor den Konten bleiben so stehen,
// wie sie geladen wurden (fest: Schlüssel → JSON), bis sich jemand mit dem Namen registriert. Ohne darf (Tests, Werkzeuge): alles.
export const festhalten = liste => new Map([...liste].map(([k, e]) => [k, JSON.stringify(e)]));
export const zuSpeichern = (liste, fest, darf) => (darf ? [...liste].flatMap(([k, e]) => (darf(e.name) ? [e] : fest?.has(k) ? [JSON.parse(fest.get(k))] : [])) : [...liste.values()]);
// Spielername als Schlüssel (wie beim Spielstand: Groß/klein egal), ohne Steuerzeichen, höchstens 16 Zeichen; '' = unbrauchbar
export const nameSauber = n => (typeof n === 'string' ? n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) : '');
export const nameSchluessel = n => nameSauber(n).toLowerCase();
