// E8: Ladeanzeige (Balken, Prozent, MB, geschätzte Restzeit – mit und ohne Service Worker) und Anmeldung des Offline-Speichers sw.js.
// Klassisches Skript vor den Modulen, damit die Anzeige sofort läuft und der Worker schon die großen Daten (Welt, Modelle, Töne) des ersten Besuchs mitnimmt.
// Offline-Speicher nur über https (im Heimnetz über http läuft das Spiel ohne ihn unverändert); auf localhost/127.0.0.1 nur mit ?sw=1
// (Entwicklung und Tests sollen immer die Dateien von der Platte sehen); ?sw=0 meldet den Worker ab und leert den Speicher.
//
// Ladeanzeige: /ladeliste nennt die Größe jeder Datei. Geladen = Summe der Größen aller fertig geladenen Dateien (Resource Timing; gleich ob aus Netz,
// Browser-Cache oder Offline-Speicher). Gesamt = die Dateien, die der letzte Start in dieser Phase gebraucht hat (im Browser gemerkt); beim ersten Besuch
// alles außer assets/ (leichte Überschätzung) bzw. nach dem Beitritt noch unbekannt (dann nur MB). Restzeit gleitend aus der Laderate der letzten Sekunden.

// Reine Rechnung (tests/offline.test.mjs): proben = [[Zeit s, geladene Bytes], …] aufsteigend; Fenster = so viele Sekunden zählen für die Rate
function z3dLadeSchaetzung(geladen, gesamt, proben, fenster = 4) {
  if (!(gesamt > 0)) return { prozent: null, rest: null };
  const prozent = Math.max(0, Math.min(99, Math.floor(geladen / gesamt * 100)));
  const letzte = proben[proben.length - 1]; if (!letzte || proben.length < 2) return { prozent, rest: null };
  let erste = proben[0]; for (const p of proben) { if (p[0] >= letzte[0] - fenster) { erste = p; break; } }
  let rate = letzte[0] > erste[0] ? (letzte[1] - erste[1]) / (letzte[0] - erste[0]) : 0;
  if (!(rate > 0)) { const a = proben[0]; rate = letzte[0] > a[0] ? (letzte[1] - a[1]) / (letzte[0] - a[0]) : 0; }   // gerade Stillstand (große Datei unterwegs): Durchschnitt seit Beginn
  if (!(rate > 0)) return { prozent, rest: null };
  return { prozent, rest: Math.max(0, (gesamt - geladen) / rate) };
}
function z3dLadeText(s, geladen, gesamt, ausSpeicher) {
  const mb = b => (b / 1048576).toFixed(1).replace('.', ','), rest = s.rest === null ? '' : s.rest < 1.5 ? ' · gleich fertig' : ` · noch ca. ${s.rest < 10 ? Math.ceil(s.rest) : Math.ceil(s.rest / 5) * 5} s`;
  if (s.prozent === null) return `${mb(geladen)} MB geladen` + (ausSpeicher ? ' · aus dem Speicher' : '');
  return `${s.prozent} % · ${mb(geladen)} von ${mb(Math.max(gesamt, geladen))} MB` + (ausSpeicher ? ' · aus dem Speicher' : rest);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') (() => {
  const Z = window.__z3dOffline = { an: false, grund: '', stand: null, cache: 0, netz: 0, bytes: 0, geprueft: 0, lade: null };
  const q = new URLSearchParams(location.search), lokal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), sw = navigator.serviceWorker;
  const scope = new URL('./', location.href);
  try { performance.setResourceTimingBufferSize(4000); } catch { /* egal */ }

  // ---- Ladeanzeige ----
  const MERK = 'zombi3d.ladeliste';
  let groessen = null, gemerkt = {}, phase = 'vor', el = null, proben = [], phasenStart = new Set(), t0 = performance.now();
  try { gemerkt = JSON.parse(localStorage.getItem(MERK) ?? '{}') ?? {}; } catch { /* ohne Speicher */ }
  fetch('ladeliste', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { groessen = j?.dateien ?? {}; }).catch(() => { groessen = {}; });
  const pfad = name => { try { const u = new URL(name); if (u.origin !== location.origin) return null; return decodeURIComponent(u.pathname.startsWith(scope.pathname) ? u.pathname.slice(scope.pathname.length) : u.pathname.replace(/^\/+/, '')); } catch { return null; } };
  const fertige = () => { const m = new Map(); for (const e of performance.getEntriesByType('resource')) { const p = pfad(e.name); if (p !== null && e.responseEnd > 0) m.set(p, e); } return m; };
  function bauen() {
    const knopf = document.getElementById('start-knopf'); if (!knopf || el) return !!el;
    el = document.createElement('div'); el.id = 'lade'; el.style.cssText = 'display:flex;flex-direction:column;gap:5px;font-size:13px';
    el.innerHTML = '<div style="height:10px;background:#fff3;border-radius:5px;overflow:hidden"><div id="lade-fuell" style="height:100%;width:0;background:#ffd34d;transition:width .25s"></div></div><span id="lade-text" role="status">Lade …</span><div id="lade-grafik" hidden style="display:flex;flex-direction:column;gap:5px"><div style="height:10px;background:#fff3;border-radius:5px;overflow:hidden"><div id="lade-grafik-fuell" style="height:100%;width:0;background:#7fd3ff;transition:width .25s"></div></div><span id="lade-grafik-text" role="status"></span></div>';
    knopf.before(el); return true;
  }
  function zeigen() {
    if (!phase || !groessen || !bauen()) return;
    const alle = fertige(), g = p => groessen[p] ?? 0;
    let geladen = 0, uebertragen = Z.bytes, erwartet = null; const da = [];
    for (const [p, e] of alle) { if (phasenStart.has(p)) continue; da.push(p); geladen += g(p) || e.decodedBodySize || 0; uebertragen += e.transferSize || 0; }
    const liste = Array.isArray(gemerkt[phase]) ? gemerkt[phase].filter(p => p in groessen) : null;
    if (liste?.length) erwartet = new Set(liste);
    else if (phase === 'vor') {   // Helden laden erst bei Auswahl, andere Ego-Arme erst bei Wahl in der Verwaltung, Menschen erst im Spiel; von einer großen Welt (viele Kacheln) laden wir nur die Umgebung
      const kacheln = Object.keys(groessen).filter(p => /^welt[^/]*\/kacheln\/h_/.test(p)).length, ferne = kacheln > 6 ? /^welt[^/]*\/(kacheln\/|luftbild_)/ : /^welt[^/]*\/luftbild_\d+_\d+\.jpg$/;   // scharfe Luftbilder gibt es nur bei der Bodenwahl „Luftbild“
      erwartet = new Set(Object.keys(groessen).filter(p => !p.startsWith('assets/') && !/^modelle\/(figuren\/(?!z[c_])|egoarme_|menschen\/)/.test(p) && !ferne?.test(p) && !/^welt[^/]*\/innen\/k\d+\.json$/.test(p) && !/^welt[^/]*\/kulisse\/k_/.test(p)));   // 0.37.0: Hauspläne laden je Kachel nach; 0.39.0: ebenso die Kulissenkacheln
    }
    let gesamt = null;
    if (erwartet) { gesamt = 0; for (const p of erwartet) gesamt += g(p); for (const p of da) if (!erwartet.has(p)) gesamt += g(p); }
    const t = (performance.now() - t0) / 1000; proben.push([t, geladen]); if (proben.length > 400) proben.splice(0, 100);
    const s = z3dLadeSchaetzung(geladen, gesamt, proben), ausSpeicher = geladen > 2e6 && uebertragen < geladen * 0.05;
    Z.lade = { phase, geladen, gesamt, prozent: s.prozent, rest: s.rest, ausSpeicher, dateien: da.length };
    el.hidden = false; el.querySelector('#lade-fuell').style.width = (s.prozent ?? 0) + '%'; el.querySelector('#lade-text').textContent = z3dLadeText(s, geladen, gesamt, ausSpeicher);
    grafikZeigen();
  }
  // 19.12. Grafik vorbereiten (client/grafikstand.mjs setzt Z.grafik): eigene Zeile mit Shader-Programmen und Zeit
  function grafikZeigen() {
    const box = el?.querySelector('#lade-grafik'), g = Z.grafik; if (!box) return;
    box.hidden = !g; box.style.display = g ? 'flex' : 'none'; if (!g) return;
    const sek = Math.floor(g.s), zeit = `${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, '0')}`;
    box.querySelector('#lade-grafik-fuell').style.width = (g.gesamt ? Math.round(g.fertig * 100 / g.gesamt) : 0) + '%';
    box.querySelector('#lade-grafik-text').textContent = `Grafik wird vorbereitet: ${g.fertig} von ${g.gesamt} Shadern fertig · ${zeit}`
      + grafikHinweis(g);
  }
  // 19.12. Windows-Log: bei „402 von 404“ stand die Zahl 90 s still und es sah nach Absturz aus – die letzten Shader brauchen unter Direct3D je bis ~2 min
  function grafikHinweis(g) {
    const rest = g.gesamt - g.fertig;
    if (g.s > 30 && rest > 0 && rest <= 5) return ` – ${rest === 1 ? 'ein Shader braucht' : rest + ' Shader brauchen'} ungewöhnlich lange (bis ca. 2 Min.), danach läuft das Spiel normal`;
    return g.s > 20 ? ' – der erste Start kann unter Windows einige Minuten dauern' : '';
  }
  setInterval(() => { zeigen(); if (!phase) grafikZeigen(); }, 250);
  // Phase wechseln: 'vor' (bis „Spielen“ bereit) läuft von selbst; spiel.mjs ruft phase(null) am Ende einer Phase und phase('nach') beim Beitritt. abbruch = nichts merken
  Z.phase = (neu, abbruch) => {
    if (phase && !abbruch && groessen) {   // beendete Phase: gebrauchte Dateien fürs nächste Mal merken
      zeigen(); gemerkt[phase] = [...fertige().keys()].filter(p => !phasenStart.has(p) && p in groessen);
      try { localStorage.setItem(MERK, JSON.stringify(gemerkt)); } catch { /* ohne Speicher */ }
    }
    phase = neu; proben = []; t0 = performance.now(); phasenStart = new Set(neu ? fertige().keys() : []);
    if (el) { el.hidden = !neu; if (neu) { el.querySelector('#lade-fuell').style.width = '0'; el.querySelector('#lade-text').textContent = 'Lade …'; } }
  };

  // ---- Offline-Speicher ----
  if (!sw || !window.isSecureContext) { Z.grund = 'nur über https'; return; }
  if (q.get('sw') === '0' || (lokal && q.get('sw') !== '1')) {
    Z.grund = 'aus';
    sw.getRegistrations().then(rs => { for (const r of rs) if (r.scope === scope.href) { r.active?.postMessage({ typ: 'leeren' }); r.unregister(); } }).catch(() => {});
    return;
  }
  sw.addEventListener('message', e => {
    const m = e.data; if (m?.typ !== 'z3d-sw') return;
    Object.assign(Z, { stand: m.stand, cache: m.cache, netz: m.netz, bytes: m.bytes, geprueft: m.geprueft, zuletzt: m.zuletzt });
    if (m.fertig) Z.fertig = true;
    // Der Worker kannte beim Laden einen anderen Stand als der Server jetzt nennt (z. B. Server während des Ladens neu gestartet): einmal neu laden
    if (m.neu) { let war = null; try { war = sessionStorage.getItem('z3d.neu'); sessionStorage.setItem('z3d.neu', String(m.stand)); } catch { /* egal */ } if (war !== String(m.stand)) { window.__z3dNeuladen = true; location.reload(); } }
  });
  sw.register('sw.js', { scope: './', updateViaCache: 'none' }).then(() => { Z.an = true; navigator.storage?.persist?.().catch(() => {}); }, e => { Z.grund = String(e?.message ?? e); });
  // von spiel.mjs gerufen, wenn alles geladen ist
  Z.bereit = info => {
    const stand = info?.stand ?? info?.version; if (!stand) return;
    const urls = performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin + '/'));
    sw.ready.then(r => r.active?.postMessage({ typ: 'bereit', stand: String(stand), urls })).catch(() => {});
  };
})();
