// Zeitbaum des Hauptfadens je Bild aus dem Chrome-Profiler (ms je Bild, Rekursion flach). A = Tab (tools/cdp.mjs), ab = kleinster gezeigter Wert in ms
export async function zeitbaum(A, { dauer = 6000, ab = 0.25, tief = 12 } = {}) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  await A.ev('(() => { window.__nb = 0; const raf = window.requestAnimationFrame; window.__nbAn = true; const z = () => { __nb++; if (__nbAn) raf(z); }; raf(z); })()');
  await A.rufe('Profiler.enable'); await A.rufe('Profiler.setSamplingInterval', { interval: 250 }); await A.ev('void (__nb = 0)'); await A.rufe('Profiler.start'); await sleep(dauer); const { profile } = (await A.rufe('Profiler.stop')).result, bilder = await A.ev('(__nbAn = false, __nb)');
  const dt = profile.timeDeltas, m = new Map(profile.nodes.map(n => [n.id, n])), zeit = new Map(); profile.samples.forEach((s, i) => zeit.set(s, (zeit.get(s) || 0) + dt[i]));
  const jeBild = v => v / 1000 / bilder, nam = n => `${n.callFrame.functionName || '(anonym)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`, ges = n => (zeit.get(n.id) || 0) + (n.children ?? []).reduce((s, c) => s + ges(m.get(c)), 0), aus = [`${bilder} Bilder`];
  const baum = (knoten, tiefe, oben) => {
    const g = new Map(), auf = n => { for (const x of n.children ?? []) { const c = m.get(x), k = nam(c); if (k === oben) auf(c); else (g.get(k) ?? g.set(k, []).get(k)).push(c); } }; knoten.forEach(auf);
    for (const [k, l, v] of [...g].map(([k, l]) => [k, l, l.reduce((s, n) => s + ges(n), 0)]).sort((a, b) => b[2] - a[2])) { if (jeBild(v) < ab) break; aus.push(jeBild(v).toFixed(2).padStart(6) + ' ms ' + '  '.repeat(tiefe) + k); if (tiefe < tief) baum(l, tiefe + 1, k); }
  };
  baum([profile.nodes[0]], 0, ''); return aus.join('\n');
}
