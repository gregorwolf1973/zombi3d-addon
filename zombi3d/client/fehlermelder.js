// 23.12.2026 Fehler im Browser ins Add-on-Protokoll melden ([clientfehler], server/clientfehler.mjs): Bisher sah sie niemand, der nicht gerade die Konsole offen hatte.
// Klassisches Skript vor allen anderen, damit auch Fehler beim Laden der Module ankommen. Gemeldet werden unbehandelte Fehler, abgelehnte Zusagen, console.error
// (three.js meldet so kaputte Shader), nicht ladbare Skripte und ein verlorener Grafikkontext. Derselbe Fehler nur beim 1., 10., 100. und 1000. Mal, höchstens 40 Meldungen je Seitenaufruf.
// Keine Namen, keine Adresszeile, keine Parameter: nur Text, Stelle im Code und Browserkennung.
(() => {
  const gesehen = new Map(), STUFEN = [1, 10, 100, 1000], HOECHSTENS = 40; let gesendet = 0;
  const sauber = s => String(s ?? '').replaceAll(location.origin + '/', '').replace(/\?[^\s:)'"]*/g, '');
  const text = a => { if (a instanceof Error) return `${a.name}: ${a.message}`; if (typeof a === 'object' && a) { try { return JSON.stringify(a).slice(0, 200); } catch { return String(a); } } return String(a); };
  function melde(art, was, stapel = was?.stack) {
    try {
      const t = sauber(text(was)).slice(0, 500), st = sauber(stapel).split('\n').filter(z => /:\d+:\d+/.test(z)).slice(0, 5).map(z => z.trim()).join(' < ').slice(0, 600);
      const k = art + t.slice(0, 160) + st.slice(0, 120), n = (gesehen.get(k) ?? 0) + 1;
      if (n === 1 && gesehen.size >= 300) return; gesehen.set(k, n);
      if (!STUFEN.includes(n) || gesendet >= HOECHSTENS) return; gesendet++;
      fetch('clientfehler', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ art, text: t, stapel: st, n, s: Math.round(performance.now() / 1000) }) }).catch(() => {});
    } catch { /* der Melder darf selbst nie stören */ }
  }
  addEventListener('error', e => {
    if (e.target && e.target !== window) { const u = e.target.tagName === 'SCRIPT' ? e.target.src : ''; if (u) melde('datei', u); return; }
    melde('fehler', e.error ?? e.message, e.error?.stack ?? `${e.filename}:${e.lineno}:${e.colno}`);
  }, true);
  addEventListener('unhandledrejection', e => melde('zusage', e.reason));
  addEventListener('webglcontextlost', e => { if (!e?.target?.dataset?.abgebaut) melde('grafik', 'WebGL-Kontext verloren'); }, true);
  const alt = console.error;
  console.error = function (...a) { alt.apply(console, a); melde('konsole', a.map(text).join(' '), a.find(x => x instanceof Error)?.stack ?? new Error().stack?.split('\n').slice(2).join('\n')); };
  window.__z3dFehler = melde;
})();
