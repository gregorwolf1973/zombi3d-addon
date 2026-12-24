// Sucht Code, der hinter einen Zeilenkommentar gerutscht ist und deshalb nie läuft („… = 5;   // Erklärung if (x) return;“).
// Je Kommentar wird ab jedem Wortanfang geprüft, ob der Rest bis zum Zeilenende als Anweisung lesbar ist. Deutsche Sätze sind das nicht.
// Aufruf: node tools/verschluckt_suchen.mjs   (Ausgabe datei:zeile, Ende 1 bei Funden) – geprüft auch in tests/verschluckt.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d');
const lesbar = s => { try { new vm.Script(`async function* f(){ l: for(;;){ switch(0){ default: ${s}\n} } }`); return true; } catch { return false; } };
const GLSL = /\b(?:const\s+)?(?:float|int|bool|vec[234]|mat[234]|ivec[234])\s+(?=[a-zA-Z_]\w*\s*(?:=|;|,|\[))/g;
// Tut die Anweisung etwas? Zuweisung, Aufruf mit Abschluss, return/continue/break – nicht nur ein Wort oder eine Zahl
const wirkt = s => /;\s*(?:\/\/.*|[})\s]*)$/.test(s) && /(?:^|[\s;{(])(?:[\w$.\]]+(?:\[[^\]]*\])?\s*(?:[-+*/|&]|\?\?|\|\|)?=(?!=)|(?:[\w$]+(?:\?)?\.)*[\w$]+(?:\?\.)?\([^]*\)\s*;|return\b|continue;|break;|(?:const|let)\s)/.test(s);

export function verschluckt(text) {
  const funde = [];
  text.split('\n').forEach((zeile, n) => {
    for (let i = zeile.indexOf('//'); i >= 0; i = zeile.indexOf('//', i + 2)) {
      if (/[:\\]/.test(zeile[i - 1] ?? '') || !zeile.slice(0, i).trim()) continue;   // Adresse (https://), Ende eines regulären Ausdrucks (…\//) bzw. reine Kommentarzeile
      const k = zeile.slice(i + 2);
      for (const m of k.matchAll(/(?<=[\s.)])(?=[a-zA-Z_$({])/g)) {
        if (!m.index || !/\S/.test(k.slice(0, m.index))) continue;       // ab dem ersten Wort: auskommentierter Code mit Absicht
        const rest = k.slice(m.index).trim(), js = rest.replace(GLSL, 'let ');
        if (wirkt(js) && (lesbar(js) || lesbar(js + '}') || lesbar(js + '}}'))) { funde.push({ zeile: n + 1, rest }); return; }
      }
    }
  });
  return funde;
}
export function alleDateien() {
  const aus = [];
  const lauf = o => { for (const d of fs.readdirSync(o, { withFileTypes: true })) {
    if (d.isDirectory()) { if (!['node_modules', 'vendor', 'lib', 'modelle', 'welt', 'toene'].includes(d.name)) lauf(path.join(o, d.name)); }
    else if (/\.(mjs|js)$/.test(d.name)) aus.push(path.join(o, d.name));
  } };
  for (const o of ['client', 'server', 'gemeinsam']) lauf(path.join(WURZEL, o));
  return aus;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let n = 0;
  for (const d of alleDateien()) for (const f of verschluckt(fs.readFileSync(d, 'utf8'))) { n++; console.log(`${path.relative(WURZEL, d)}:${f.zeile}  ${f.rest.slice(0, 200)}`); }
  console.log(`${n} Funde`); process.exitCode = n ? 1 : 0;
}
