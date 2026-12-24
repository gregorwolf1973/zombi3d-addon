// Ganzer Testlauf, je Datei ein eigener Prozess mit Speicherdeckel und Zeitgrenze (25.11.2026: ein Testprozess mit 27,7 GB ließ den PC einfrieren).
// Aufruf: node tools/testlauf.mjs [--nur=<Teil des Namens>,…] [--ohne=browser] [--parallel=6] [--deckel=3G] [--frist=240] [--aus=<json>] [--teil=1/4]
// Ergebnis je Datei: gruen | rot (mit Namen der roten Prüfungen) | speicher | zeit
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d'), arg = (n, v) => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? v;
const nur = arg('nur', '').split(',').filter(Boolean), ohne = arg('ohne', '').split(',').filter(Boolean), parallel = Number(arg('parallel', 6)), deckel = arg('deckel', '3G'), frist = Number(arg('frist', 240)), aus = arg('aus', ''), [teil, von] = arg('teil', '1/1').split('/').map(Number);
const dateien = fs.readdirSync(path.join(ORT, 'tests')).filter(f => f.endsWith('.test.mjs') && (!nur.length || nur.some(n => f.includes(n))) && !ohne.some(n => f.includes(n))).sort().filter((_, i) => i % von === teil - 1);
const erg = {}, start = Date.now();
const nachfahren = pid => { const l = execFileSync('ps', ['-eo', 'pid=,ppid='], { encoding: 'utf8' }).trim().split('\n').map(z => z.trim().split(/\s+/).map(Number)), aus = []; for (const rand = [pid]; rand.length;) { const p = rand.pop(); for (const [k, v] of l) if (v === p) { aus.push(k); rand.push(k); } } return aus; };
function einer(datei) {
  return new Promise(ok => {
    const t0 = Date.now(); let text = '', zeit = false;
    const einheit = `z3dtest-${process.pid}-${datei.replace(/\W/g, '_')}`;
    const p = spawn('systemd-run', ['--user', '--scope', '-q', `--unit=${einheit}`, '-p', `MemoryMax=${deckel}`, '-p', 'MemorySwapMax=0', 'nice', '-n', '12', process.execPath, '--test', '--test-reporter=tap', `tests/${datei}`], { cwd: ORT, env: { ...process.env } });
    p.stdout.on('data', d => { text += d; }); p.stderr.on('data', d => { text += d; });
    // Chrome zieht in einen eigenen Bereich um und überlebte sonst (23.12.: 14 verwaiste Test-Browser, 336 % Prozessor, 12 GB): vorher die Nachfahren merken und mitbeenden
    const uhr = setTimeout(() => { zeit = true; const kinder = nachfahren(p.pid); spawn('systemctl', ['--user', 'kill', '-s', 'KILL', `${einheit}.scope`]); for (const k of kinder) try { process.kill(k, 'SIGKILL'); } catch { /* schon beendet */ } }, frist * 1000);
    p.on('close', code => {
      clearTimeout(uhr); const rot = [...text.matchAll(/^( *)not ok \d+ - (.*)$/gm)].map(m => m[2]).filter(n => !n.endsWith(datei));
      const stand = zeit ? 'zeit' : code === 0 ? 'gruen' : /SIGKILL|signal: 'SIGKILL'/.test(text) || code === 137 ? 'speicher' : 'rot';
      const grund = stand === 'gruen' ? '' : (text.match(/error: (?:\|-\n\s*)?(.*(?:\n {4,}.*){0,3})/) ?? [])[1] ?? '';
      erg[datei] = { stand, s: Math.round((Date.now() - t0) / 100) / 10, rot: [...new Set(rot)], grund: grund.slice(0, 400) };
      if (stand !== 'gruen') console.log(`${stand.padEnd(8)} ${datei} (${erg[datei].s} s) ${erg[datei].rot.join(' · ').slice(0, 220)}`);
      if (aus) fs.writeFileSync(aus, JSON.stringify(erg, null, 1)); ok();
    });
  });
}
const warte = [...dateien]; await Promise.all(Array.from({ length: parallel }, async () => { while (warte.length) await einer(warte.shift()); }));
const zahl = s => Object.values(erg).filter(e => e.stand === s).length;
console.log(`${dateien.length} Dateien in ${Math.round((Date.now() - start) / 1000)} s: ${zahl('gruen')} grün, ${zahl('rot')} rot, ${zahl('speicher')} am Speicherdeckel, ${zahl('zeit')} über der Zeitgrenze`);
process.exitCode = zahl('gruen') === dateien.length ? 0 : 1;
