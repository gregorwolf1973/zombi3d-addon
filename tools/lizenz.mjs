// 18.12.2026 Lizenzschlüssel für die PC-Fassung Gefecht3D erzeugen (Prüfung: zombi3d/server/lizenz.mjs).
// Der private Schlüssel liegt NUR lokal: ~/code/zombi3d-quellen/lizenz/privat.pem (nie ins Repo, nie verschicken; Sicherung auf dem NAS).
//   node tools/lizenz.mjs <von> <bis>   → Schlüssel Nr. von..bis, eine Zeile je Schlüssel (Datei für itch.io „External keys“)
//   node tools/lizenz.mjs pruefen <schlüssel>
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { lizenzErzeugen, lizenzPruefen } from '../zombi3d/server/lizenz.mjs';
const ORDNER = path.join(os.homedir(), 'code/zombi3d-quellen/lizenz');
const [a, b] = process.argv.slice(2);
if (a === 'pruefen') { const s = lizenzPruefen(b); console.log(s ? `gültig: Nr. ${s.nr}` : 'ungültig'); process.exit(s ? 0 : 1); }
const von = Number(a), bis = Number(b ?? a);
if (!(von >= 1 && bis >= von && bis - von < 100000)) { console.error('Aufruf: node tools/lizenz.mjs <von> <bis> | pruefen <schlüssel>'); process.exit(2); }
const privat = fs.readFileSync(path.join(ORDNER, 'privat.pem'), 'utf8');
const liste = []; for (let nr = von; nr <= bis; nr++) { const k = lizenzErzeugen(nr, privat); if (!lizenzPruefen(k)) throw new Error('Schlüssel passt nicht zum öffentlichen Schlüssel im Spiel'); liste.push(k); }
const datei = path.join(ORDNER, `schluessel-${String(von).padStart(4, '0')}-${String(bis).padStart(4, '0')}.txt`);
if (fs.existsSync(datei)) { console.error('gibt es schon:', datei); process.exit(1); }
fs.writeFileSync(datei, liste.join('\n') + '\n', { mode: 0o600 });
console.log(`${liste.length} Schlüssel → ${datei}`);
