// Sammelt alles, was Ausbilder Jan an der Station Erste Hilfe sagt (gemeinsam/erstehilfe.mjs), satzweise auf Deutsch und Englisch (client/texte/en.json).
// Aufruf im Repo: node tools/eh_sprechtexte.mjs <ausgabe.json> [freetts-liste.txt]
// Ausgabe: [{ schluessel, sprache, text }] für tools/eh_stimme.py; die Liste enthält dieselben Sätze lesbar (für eine spätere Vertonung mit anderer Stimme).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d');
const E = await import(path.join(WURZEL, 'gemeinsam/erstehilfe.mjs'));
const { Woerterbuch } = await import(path.join(WURZEL, 'client/uebersetzung.mjs'));
const W = new Woerterbuch(JSON.parse(fs.readFileSync(path.join(WURZEL, 'client/texte/en.json'), 'utf8')));

// kern: was Jan von selbst sagt (Luvvoice-Kontingent, 11.12.2026); sonst nur über „Antworten vorlesen“ (Handgriffe, Übergabe-Antworten) bzw. „Zu früh – zuerst: …“
const texte = new Map(), dazu = (t, kern = true) => { if (t) texte.set(t, (texte.get(t) ?? false) || kern); };
const flach = v => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(flach) : v && typeof v === 'object' ? Object.values(v).flatMap(flach) : []);
flach(E.EH_SAETZE).forEach(t => dazu(t));
for (const g of Object.values(E.GRIFFE)) { dazu(g.t, false); dazu(g.falsch); dazu(E.zuFrueh([g.t]), false); }
dazu('Gehört hier nicht dazu.');
for (const f of E.FAELLE) { dazu(f.lage); dazu(f.merke); flach(f.befund).forEach(t => dazu(t)); flach(f.falsch).forEach(t => dazu(t)); }
for (const u of Object.values(E.UEBERGABE)) { dazu(u[0], false); dazu(u[1][0], false); dazu(u[2][0], false); dazu(u[1][1]); dazu(u[2][1]); } flach(E.ZONEN).forEach(t => dazu(t)); flach(E.BEFUND_TEXT).forEach(t => dazu(t));

const aus = new Map(), fehltEn = [];
for (const [t, kern] of texte) {
  for (const s of E.saetze(t)) { const k = E.sprechSchluessel(s, 'de'); aus.set(k, { schluessel: k, sprache: 'de', text: s, kern: (aus.get(k)?.kern ?? false) || kern }); }
  const en = W.t(t);
  if (en === t) { fehltEn.push(t); continue; }
  for (const s of E.saetze(en)) { const k = E.sprechSchluessel(s, 'en'); aus.set(k, { schluessel: k, sprache: 'en', text: s }); }
}
const liste = [...aus.values()];
fs.writeFileSync(process.argv[2] ?? 'eh_saetze.json', JSON.stringify(liste, null, 1));
if (process.argv[3]) fs.writeFileSync(process.argv[3], ['# Ausbilder Jan (Zombi3D, Station Erste Hilfe) – alle Sätze, Datei = client/toene/eh/<schlüssel>.ogg', '# erzeugt mit tools/eh_sprechtexte.mjs; Spalten: Schlüssel <TAB> Sprache <TAB> Satz', '',
  ...liste.map(x => `${x.schluessel}\t${x.sprache}\t${x.text}`)].join('\n') + '\n');
const kernDe = liste.filter(x => x.sprache === 'de' && x.kern);
console.log(`Kern deutsch: ${kernDe.length} Sätze, ${kernDe.reduce((n, x) => n + x.text.length, 0)} Zeichen`);
console.log(`${texte.size} Texte, ${liste.filter(x => x.sprache === 'de').length} deutsche und ${liste.filter(x => x.sprache === 'en').length} englische Sätze` + (fehltEn.length ? `; ohne Englisch: ${fehltEn.length}` : ''));
if (fehltEn.length) console.log(fehltEn.slice(0, 10).join('\n'));
