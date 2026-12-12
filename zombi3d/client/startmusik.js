// 0.99.135 Gregor: „Beim Laden soll die Musik Dominion laufen, mit Spielstart leiser bis 0 und stoppen.“ Klassisches Skript, damit sie vor allem anderen beginnt.
// Erlaubt der Browser keinen Ton ohne Berührung, startet sie beim ersten Klick, Tipp oder Tastendruck. Datei im Asset-Ordner (fehlt sie, bleibt es still).
// Musik: „Dominion“ von Hriday Talur, CC BY 3.0 (CREDITS.md).
(() => {
  if (new URLSearchParams(location.search).has('auto')) return;
  let e = {}; try { e = JSON.parse(localStorage.getItem('zombi3d.einstellungen') ?? '{}') ?? {}; } catch { /* Vorgaben */ }
  const laut = Math.max(0, Math.min(1, Number(e.lautstaerke ?? 0.8) * Number(e.lautMusik ?? 0.2)));
  if (!(laut > 0)) return;
  const a = new Audio('assets/toene/hriday-talur-dominion-ccby3.mp3'); a.loop = true; a.volume = laut;
  let aus = false;
  const arten = ['pointerdown', 'keydown', 'touchend'];
  const los = () => { if (!aus) a.play().then(horchenAus, () => {}); };
  const horchenAus = () => arten.forEach(n => removeEventListener(n, los, true));
  arten.forEach(n => addEventListener(n, los, true));
  los();
  // Spielstart: in dauer ms auf 0 und anhalten (iOS kennt keine Lautstärke: dort endet sie nach derselben Zeit)
  window.__startmusik = { ton: a, ausblenden(dauer = 4000) {
    if (aus) return; aus = true; horchenAus();
    const von = a.volume, t0 = Date.now(), uhr = setInterval(() => {
      const rest = Math.max(0, 1 - (Date.now() - t0) / dauer); a.volume = von * rest;
      if (!rest) { clearInterval(uhr); a.pause(); a.removeAttribute('src'); a.load(); }
    }, 100);
  } };
})();
