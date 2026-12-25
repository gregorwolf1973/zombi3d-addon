// 0.99.135 Gregor: „Beim Laden soll die Musik Dominion laufen, mit Spielstart leiser bis 0 und stoppen.“ Klassisches Skript, damit sie vor allem anderen beginnt.
// Erlaubt der Browser keinen Ton ohne Berührung, startet sie beim ersten Klick, Tipp oder Tastendruck. Datei im Asset-Ordner (fehlt sie, bleibt es still).
// Musik: „Dominion“ von Hriday Talur, CC BY 3.0 (CREDITS.md).
// 0.99.239 Gregor 13.12.: Statt Dominion läuft die „Rede von Generalmajor Trull“ (Januar 2005) ab 52 s und spielt nach dem Spielstart in der Kirche weiter
// (client/kirchenmusik.mjs, ersetzt dort Bachs „Air“). Nur ein Verweis auf die öffentliche Folge des Podcasts „Bundeswehr Ansprachen“ (Anchor), keine Datei im Spiel.
// Lädt sie nicht (offline, gelöscht), spielt wie bisher Dominion und in der Kirche die „Air“.
// 14.12. Gregor: Adresse und Startsekunde stellt die Verwaltung ein (Gruppe „Anfangsmusik“, server/index.mjs liefert /anfangsmusik.js vor diesem Skript).
// Aus, leer oder nicht geladen: Dominion beim Laden, „Air“ in der Kirche.
// 0.99.270 Gregor 15.12.: Vorgabe ist das eigene Lied „Geretsried“ (toene/geretsried.mp3), der Stream bleibt in der Verwaltung wählbar. Das Lied beginnt bei jedem
// Laden von vorn (keine gemerkte Stelle) und läuft leiser als eine Rede (LIED_LAUT), weil es viel dichter gemischt ist.
// 25.12. Gregor: „Das Startlied bis zu Ende weiterlaufen lassen, bei Spielbeginn die Lautstärke langsam um 30 % drosseln. Lied stoppen, wenn es zu Ende ist. Dann die
// Hintergrundmusik starten.“ – gilt für jede Anfangsmusik (Lied, eigene Adresse, Dominion): window.__startlied sagt dem Spiel (client/startlied.mjs), ob sie noch läuft.
const ANFANG = window.__anfangsmusik ?? {}, REDE = ANFANG.an && typeof ANFANG.adresse === 'string' ? ANFANG.adresse : '', REDE_AB = Math.max(0, Math.floor(Number(ANFANG.ab) || 0)), LIED = !!ANFANG.lied, LIED_LAUT = 0.6;
// 0.99.241 Gregor: eigener Regler „Rede (Kirche)“ im Spielmenü (einst.lautRede, Vorgabe 0,5 → 0,8 × 0,5 = 0,4); 0 = aus, dann Dominion/„Air“. Die Datei lädt erst, wenn die Rede gebraucht wird.
const redeLaut = e => Math.max(0, Math.min(1, Number(e.lautstaerke ?? 0.8) * Number(e.lautRede ?? 0.5) * (LIED ? LIED_LAUT : 1)));
(() => {
  if (new URLSearchParams(location.search).has('auto')) return;
  let e = {}; try { e = JSON.parse(localStorage.getItem('zombi3d.einstellungen') ?? '{}') ?? {}; } catch { /* Vorgaben */ }
  const musikLaut = e => Math.max(0, Math.min(1, Number(e.lautstaerke ?? 0.8) * Number(e.lautMusik ?? 0.2)));
  let laut = musikLaut(e);   // 16.12. auch bei 0 alles anlegen: die Regler auf dem Anmeldebildschirm können sie einschalten (setzen)
  const a = new Audio('assets/toene/hriday-talur-dominion-ccby3.mp3'); a.loop = true; a.volume = laut;
  // 0.99.246 Gregor: Stelle merken (im Browser) und beim nächsten Mal dort weiterspielen; am Ende wieder ab der Startsekunde
  // Stelle je Adresse merken: eine neue Adresse in der Verwaltung beginnt wieder bei der Startsekunde
  const MERK = 'zombi3d.anfangsmusikStelle', gemerkt = () => { const m = JSON.parse(localStorage.getItem(MERK) ?? 'null'); const s = Number(m?.s); return m?.u === REDE && s >= REDE_AB ? s : REDE_AB; };
  const merken = () => { try { if (REDE && !LIED && r.currentTime >= REDE_AB) localStorage.setItem(MERK, JSON.stringify({ u: REDE, s: Math.floor(r.currentTime) })); } catch { /* voll/gesperrt */ } };
  let ab = REDE_AB; try { if (!LIED) ab = gemerkt(); } catch { /* ohne Speicher */ }
  const r = new Audio(); r.preload = 'auto'; r.volume = redeLaut(e);
  const laden = () => { if (REDE && !r.getAttribute('src')) r.src = REDE + '#t=' + ab; };
  r.addEventListener('timeupdate', () => { if (Math.abs(r.currentTime - (r.__gemerkt ?? 0)) >= 3) { r.__gemerkt = r.currentTime; merken(); } });
  r.addEventListener('pause', merken); addEventListener('pagehide', merken);
  // imSpiel: das Spiel hat begonnen; vorbei: zu Ende (oder gar nicht erst gelaufen); ton: welches der beiden Stücke läuft
  const lied = window.__startlied = { imSpiel: false, vorbei: false, ton: null, grund: () => (lied.ton === a ? musikLaut(lied.einst ?? e) : redeLaut(lied.einst ?? e)) };
  let aus = false, redeOk = REDE ? null : false;   // null = noch unbekannt, false = aus oder nicht ladbar → Dominion
  r.addEventListener('loadedmetadata', () => { if (Number.isFinite(r.duration) && ab >= r.duration - 1) ab = REDE_AB < r.duration - 1 ? REDE_AB : 0; if (r.currentTime < ab - 1) r.currentTime = ab; });
  const schluss = () => { if (!lied.imSpiel || lied.vorbei) return false; lied.vorbei = true; return true; };
  r.addEventListener('ended', () => { ab = REDE_AB; r.currentTime = REDE_AB; merken(); if (!schluss()) r.play().catch(() => {}); });   // im Spiel ist nach dem Ende Schluss, auf der Startseite wieder ab der Startsekunde
  a.addEventListener('ended', schluss);
  r.addEventListener('playing', () => { redeOk = true; if (!a.paused) a.pause(); if (r.currentTime < REDE_AB - 1) r.currentTime = ab; });   // falls ein Browser den Sprung beim Laden übergeht
  r.addEventListener('error', () => { redeOk = false; if (lied.imSpiel) lied.vorbei = true; else los(); });
  window.__kirchenrede = { lied: LIED, ton: r, laut: redeLaut, laden, get ok() { return redeOk; } };
  const arten = ['pointerdown', 'keydown', 'touchend'];
  const los = () => { if (aus || document.hidden) return; if (redeOk !== false && redeLaut(e) > 0) { laden(); r.play().then(horchenAus, () => {}); } else if (laut > 0) a.play().then(horchenAus, () => {}); };
  const horchenAus = () => arten.forEach(n => removeEventListener(n, los, true));
  arten.forEach(n => addEventListener(n, los, true));
  // 15.12. Seite verdeckt (anderer Tab, minimiert): Musik und Rede auf der Startseite halten an, danach weiter; im Spiel übernimmt client/tonruhe.mjs
  document.addEventListener('visibilitychange', () => { a.muted = document.hidden; if (aus) return; if (document.hidden) { a.pause(); r.pause(); } else los(); });
  los();
  // Spielstart: in dauer ms auf 0 und anhalten (iOS kennt keine Lautstärke: dort endet sie nach derselben Zeit)
  window.__startmusik = { ton: a,
    // Regler auf dem Anmeldebildschirm (client/startmenue.mjs): sofort hörbar; auf 0 anhalten, die andere Musik übernimmt wie beim Laden
    setzen(neu) {
      e = { ...e, lautstaerke: neu.lautstaerke, lautMusik: neu.lautMusik, lautRede: neu.lautRede }; if (aus) return;
      laut = musikLaut(e); a.volume = laut; const rl = redeLaut(e); r.volume = rl;
      if (rl > 0 && redeOk !== false) { if (r.paused) los(); } else { if (!r.paused) r.pause(); if (laut > 0) { if (a.paused) los(); } else if (!a.paused) a.pause(); }
    },
    // Spielstart: was gerade läuft, läuft bis zum Ende weiter (Lautstärke regelt client/startlied.mjs); läuft nichts (Regler auf 0, Browser stumm), ist es gleich vorbei
    ausblenden() {
    if (aus) return; aus = true; horchenAus(); lied.imSpiel = true; a.loop = false;
    lied.ton = !r.paused ? r : !a.paused ? a : null; if (!lied.ton) lied.vorbei = true;
    if (lied.ton !== a) { a.pause(); a.removeAttribute('src'); a.load(); }
  } };
})();
