// Spreng- und Wurfplatz bei Brandl (server/stationen.mjs): Lektionswahl an der Tafel „Sprengplatz“, Erklärung und Fragen im Fenster des Schießlehrers
// (client/schiesslehrerui.mjs: Fenster, Untertitel, Stimme), während Vorführung, Ansehen und Wurfübung eine kleine Auftragstafel. Pfeifen der
// anfliegenden Artilleriegranate selbst erzeugt (WebAudio, fallender Ton mit Rauschen). Texte: client/schiesslehrer/stationen.json.
// Taste E in der Wurfübung: entsichern (statt der üblichen Aktion), auf dem Tablet der Knopf „Entsichern“.
import { englisch } from './uebersetzung.mjs';

const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };
const tx = o => (englisch ? o?.en ?? o?.text : o?.text) ?? '';
const fr = (f, k) => (englisch ? f[k + '_en'] ?? f[k] : f[k]);
const zufall = l => l?.[Math.floor(Math.random() * (l?.length ?? 0))];
const T = englisch
  ? { titel: 'Demolition area', los: 'Start', zuFragen: 'To the questions', vorf: 'Demonstration', warten: 'Waiting – someone is inside the danger area!', hinter: 'Stay behind the wall.', ansehen: 'Go and look at the effect, then back to the board.', schritte: ['Hand grenade coming …', 'Hand grenade', 'Artillery shell coming …', 'Artillery shell'], kreis: 'Target circle', entsichern: 'Arm', entsichert: 'Armed – throw (4)', gesichert: 'E = arm (pull the pin)', unterwegs: 'Grenade in the air – take cover!', ergebnis: { gut: 'Hit', zu_kurz: 'Too short', zu_weit: 'Too far', daneben: 'Off to the side', ohne_deckung: 'Not in cover' }, frage: 'Question', richtig: 'Correct', falsch: 'Wrong', bestanden: 'Lesson completed.', nicht: 'Not all questions right – try again.', nochmal: 'Try again', tafel: 'Back to the board', fertig: 'done', abbrechen: 'Stop: Esc menu or walk away' ,
      hk: { titel: 'Urban combat', frei: 'Reported clear', zeit: 'Time', fehler: 'Mistakes', melden: 'In the room: E = “room clear!”', knopf: 'Room clear', ziel: 'Room 2 (back left): grenade in, then room clear', drin: 'Grenade in the room – go in now!', ergebnis: { gut: 'House clear', fehler: 'Clear, but with mistakes' } },
      dp: { titel: 'Drones', tor: 'Gate', zeit: 'Flight time', starten: 'Onto the launch pad (H), key C', startenO: 'Onto the launch pad (H), key O', fliegt: 'Drone in flight', gefunden: 'Found', ziel: 'Target: APC behind the demolition area', ergebnis: { verloren: 'Drone lost – start again', gut: 'Done', langsam: 'Done, but slow', treffer: 'Hit', daneben: 'Missed' } } }
  : { titel: 'Sprengplatz', los: 'Los', zuFragen: 'Zu den Fragen', vorf: 'Vorführung', warten: 'Warten – jemand ist im Gefahrenbereich!', hinter: 'Hinter der Mauer bleiben.', ansehen: 'Hingehen, Wirkung ansehen, dann zurück zur Tafel.', schritte: ['Gleich: Handgranate …', 'Handgranate', 'Gleich: Artilleriegranate …', 'Artilleriegranate'], kreis: 'Zielkreis', entsichern: 'Entsichern', entsichert: 'Entsichert – werfen (4)', gesichert: 'E = entsichern (Splint ziehen)', unterwegs: 'Granate fliegt – in Deckung!', ergebnis: { gut: 'Treffer', zu_kurz: 'Zu kurz', zu_weit: 'Zu weit', daneben: 'Daneben', ohne_deckung: 'Nicht in Deckung' }, frage: 'Frage', richtig: 'Richtig', falsch: 'Falsch', bestanden: 'Lektion geschafft.', nicht: 'Nicht alle Fragen richtig – noch einmal.', nochmal: 'Nochmal', tafel: 'Zurück zur Tafel', fertig: 'erledigt', abbrechen: 'Abbrechen: Esc-Menü oder weggehen',
      hk: { titel: 'Häuserkampf', frei: 'Gemeldet frei', zeit: 'Zeit', fehler: 'Fehler', melden: 'Im Raum: E = „Raum frei!“', knopf: 'Raum frei', ziel: 'Raum 2 (hinten links): Granate rein, dann Raum frei', drin: 'Granate im Raum – jetzt rein!', ergebnis: { gut: 'Haus frei', fehler: 'Frei, aber mit Fehlern' } },
      dp: { titel: 'Drohnen', tor: 'Tor', zeit: 'Flugzeit', starten: 'Aufs Startfeld (H), Taste C', startenO: 'Aufs Startfeld (H), Taste O', fliegt: 'Drohne fliegt', gefunden: 'Gefunden', ziel: 'Ziel: Schützenpanzer hinter dem Sprengplatz', ergebnis: { verloren: 'Drohne verloren – nochmal von vorn', gut: 'Geschafft', langsam: 'Geschafft, aber langsam', treffer: 'Treffer', daneben: 'Daneben' } } };

export class StationUi {
  // sl: SchiesslehrerUi (Fenster, Untertitel, Stimme); senden(art, daten)
  constructor({ sl, senden, eFrei = () => false }) {
    this.eFrei = eFrei;   // 14.12. Gregor: woanders gibt E frei (Tafel, Kiste …), statt zu entsichern oder „Raum frei“ zu melden
    Object.assign(this, { sl, senden }); this.a = null; this.texte = null; this.menueDaten = null;
    this.auftrag = el('div', { id: 'st-auftrag', hidden: true });
    this.knopf = el('button', { type: 'button', id: 'st-knopf', hidden: true, textContent: '🧷 ' + T.entsichern }); this.knopf.onclick = () => this.senden(this.a?.platz === 'hk' ? 'stMelden' : 'stEntsichern');
    this.knopf.style.cssText = 'position:fixed;right:16px;bottom:190px;z-index:6;font:inherit;font-size:15px;padding:10px 14px;border-radius:8px;border:1px solid rgba(255,255,255,.3);background:rgba(120,30,20,.85);color:#fff';
    document.body.append(this.auftrag, this.knopf, el('style', { textContent: '#st-auftrag[hidden]{display:none}#st-auftrag{position:fixed;z-index:30;top:70px;right:12px;width:min(340px,42vw);box-sizing:border-box;padding:10px 12px;border-radius:10px;background:#1b2733e6;border:1px solid #ff8a5c88;color:#e8edf2;font-size:14px;line-height:1.35;pointer-events:none}#st-auftrag b{color:#ffb38a}#st-auftrag p{margin:6px 0 0}#st-auftrag .stand{color:#fff;font-weight:700}#st-auftrag .warn{color:#ff9d8b;font-weight:700}#st-auftrag small{display:block;margin-top:6px;opacity:.7}' }));
    // Schließen des gemeinsamen Fensters beendet die Station (nicht die Lektion des Schießlehrers)
    const schliessen = sl.schliessen.bind(sl); sl.schliessen = () => { if (this.a || this.menueOffen) { this.senden('stZu'); this.zu(); return; } schliessen(); };
    addEventListener('keydown', e => { if (this.taste(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
    fetch('schiesslehrer/stationen.json').then(r => r.json()).then(d => { this.texte = d; if (this.a) this.zeigen(this.a); else if (this.menueDaten) this.menue(this.menueDaten); }).catch(() => {});
  }
  get offen() { return !!this.a || this.menueOffen; }
  sagen(liste) { this.sl.stimme?.sagen(liste.filter(Boolean).map(tx)); }
  L(id) { return this.texte?.[id] ?? null; }
  fensterAuf() { this.sl.menueDaten = null; this.sl.a = null; this.sl.auf(); }
  zu() { this.a = null; this.menueOffen = false; this.auftrag.hidden = true; this.knopf.hidden = true; this.sl.zu(); }

  menue(m) {
    this.menueDaten = m; this.a = null; this.auftrag.hidden = true; this.knopf.hidden = true; if (!this.texte) return;
    this.menueOffen = true; this.sl.titel.textContent = m.platz === 'dp' ? T.dp.titel : m.platz === 'hk' ? T.hk.titel : T.titel; this.sl.inhalt.replaceChildren();
    const liste = el('div', { className: 'sl-lektionen' });
    m.lektionen.forEach((l, i) => {
      const L = this.L(l.id), b = el('button', { type: 'button', className: 'sl-lektion' + (l.fertig ? ' fertig' : '') }, el('kbd', { textContent: String(i + 1) }), el('span', { textContent: (englisch ? L?.titel_en : L?.titel) ?? l.id }), el('small', { textContent: l.fertig ? '✓ ' + T.fertig : '' }));
      b.onclick = () => this.senden('stStart', l.id); liste.append(b);
    });
    this.sl.inhalt.append(liste); this.fensterAuf();
  }
  // a = Ausgabe des Servers oder null
  zeigen(a) {
    if (!a) { this.zu(); return; }
    const vorher = this.a, neu = !vorher || vorher.id !== a.id || vorher.phase !== a.phase; this.a = a; this.menueOffen = false;
    const L = this.L(a.id); if (!L) return;
    this.sl.titel.textContent = englisch ? L.titel_en ?? L.titel : L.titel;
    const hkKnopf = a.platz === 'hk' && a.phase === 'uebung' && !a.unterwegs && !(a.id === 'hk_granate' && !a.granateDrin && a.entsichert);
    this.knopf.textContent = a.platz === 'hk' ? (a.id === 'hk_granate' && !a.granateDrin ? '🧷 ' + T.entsichern : '✋ ' + T.hk.knopf) : '🧷 ' + T.entsichern;
    this.knopf.hidden = !((a.id === 'handgranate' && a.phase === 'uebung' && !a.entsichert && !a.unterwegs) || hkKnopf) || !matchMedia('(pointer: coarse)').matches;
    if (a.phase === 'vorfuehrung' || a.phase === 'ansehen' || a.phase === 'uebung') {
      if (neu) { this.sl.fenster.hidden = true; this.sl.beiZu(); if (a.phase === 'uebung') this.sagen([...(L.uebung?.auftrag ?? []), L.stufen?.[a.stufe]?.auftrag]); }
      else if (a.id === 'handgranate' && vorher.stufe !== a.stufe && a.phase === 'uebung') this.sagen([L.stufen?.[a.stufe]?.auftrag]);
      this.auftragZeigen(a, L); return;
    }
    this.auftrag.hidden = true;
    if (!neu && a.phase !== 'fragen') return;
    const I = this.sl.inhalt; I.replaceChildren();
    if (a.phase === 'erklaerung') {
      I.append(el('ol', { className: 'sl-saetze' }, ...L.erklaerung.map(s => el('li', { textContent: tx(s) }))));
      const b = el('button', { type: 'button', className: 'sl-haupt', textContent: a.id === 'sprengplatz' ? T.vorf : T.los }); b.onclick = () => this.senden('stLos');
      I.append(el('div', { className: 'sl-knoepfe' }, b)); this.sagen(L.erklaerung);
    } else if (a.phase === 'fragen' || a.phase === 'ende') {
      if (a.letzte) { const f0 = L.fragen[a.letzte.frage]; if (f0) I.append(el('p', { className: 'sl-hinweis ' + (a.letzte.ok ? 'gut' : 'schlecht'), textContent: `${a.letzte.ok ? T.richtig : T.falsch}: ${fr(f0, 'erklaerung') ?? ''}` })); }
      if (a.phase === 'fragen') {
        const f = L.fragen[a.fragen[a.frage]]; if (!f) return;
        I.append(el('b', { className: 'sl-frage', textContent: `${T.frage} ${a.frage + 1}/${a.fragen.length}: ${fr(f, 'frage')}` }));
        const ant = el('div', { className: 'sl-antworten' });
        fr(f, 'antworten').forEach((t, i) => { const b = el('button', { type: 'button', className: 'sl-antwort' }, el('kbd', { textContent: 'ABC'[i] }), el('span', { textContent: t })); b.onclick = () => this.senden('stAntwort', i); ant.append(b); });
        I.append(ant);
      } else {
        I.append(el('p', { className: 'sl-ergebnis ' + (a.fragenOk ? 'gut' : 'schlecht'), textContent: `${a.richtig}/${a.fragen.length} · ${a.fragenOk ? T.bestanden : T.nicht}` }));
        const k = el('div', { className: 'sl-knoepfe' });
        if (!a.fragenOk) { const n = el('button', { type: 'button', className: 'sl-haupt', textContent: T.nochmal }); n.onclick = () => this.senden('stStart', a.id); k.append(n); }
        const z = el('button', { type: 'button', textContent: T.tafel }); z.onclick = () => this.senden('stMenue'); k.append(z); I.append(k);
      }
    }
    this.fensterAuf();
  }
  auftragZeigen(a, L) {
    const zeilen = [];
    let kopf = (a.platz === 'dp' ? '🚁 ' : a.platz === 'hk' ? '🏠 ' : '💥 ') + (englisch ? L.titel_en ?? L.titel : L.titel), warn = '';
    if (a.platz === 'hk') {
      const H = T.hk;
      if (a.id === 'hk_granate' && !a.granateDrin) zeilen.push(H.ziel, a.unterwegs ? T.unterwegs : a.entsichert ? T.entsichert : T.gesichert);
      else { if (a.id === 'hk_granate') zeilen.push(H.drin); zeilen.push(`${H.frei} ${a.frei}/${a.raeume}`, H.melden); }
      zeilen.push(`${H.zeit} ${a.t} s`);
      if (a.fehler) zeilen.push(`${H.fehler}: ${a.fehler}`);
      if (a.unterwegs) warn = T.unterwegs;
    } else if (a.platz === 'dp') {
      const D = T.dp;
      if (!a.fliegt) zeilen.push(a.id === 'drohne_beob' ? D.startenO : D.starten); else zeilen.push(D.fliegt);
      if (a.id === 'drohne_parcours') zeilen.push(`${D.tor} ${Math.min(a.tor + 1, a.tore)}/${a.tore}`, a.flugT != null ? `${D.zeit} ${a.flugT} s` : '');
      if (a.id === 'drohne_beob') zeilen.push(`${D.gefunden} ${a.gefunden}/${a.ziele}`);
      if (a.id === 'drohne_angriff') zeilen.push(D.ziel);
      if (a.ergebnis) zeilen.push(`${D.ergebnis[a.ergebnis.e] ?? ''}${a.ergebnis.zeit != null ? ` · ${a.ergebnis.zeit} s` : ''}${a.ergebnis.e === 'daneben' && a.ergebnis.d != null ? ` · ${a.ergebnis.d} m` : ''}`);
    } else if (a.phase === 'vorfuehrung') { zeilen.push(T.schritte[a.schritt] ?? '', T.hinter); if (a.warten) warn = T.warten; }
    else if (a.phase === 'ansehen') zeilen.push(T.ansehen, `${a.t} s`);
    else {
      const ab = a.ziel ?? '–'; zeilen.push(`${T.kreis} ${ab} m (${(a.stufe ?? 0) + 1}/3)`, a.unterwegs ? T.unterwegs : a.entsichert ? T.entsichert : T.gesichert);
      if (a.ergebnis) zeilen.push(`${T.ergebnis[a.ergebnis.e] ?? ''} · ${a.ergebnis.ab} m`);
      if (a.unterwegs) warn = T.unterwegs;
    }
    this.auftrag.replaceChildren(el('b', { textContent: kopf }), ...zeilen.filter(Boolean).map(t => el('p', { className: 'stand', textContent: t })), ...(warn ? [el('p', { className: 'warn', textContent: warn })] : []), el('small', { textContent: T.abbrechen }));
    this.auftrag.hidden = false;
  }
  // Ereignisse des Servers: Satzgruppen aus den Texten oder 'pfeifen'
  rufen(e) {
    if (e === 'pfeifen') { this.pfeifen(); return; }
    if (this.a?.platz === 'dp' || this.a?.platz === 'hk') { const g = this.L(this.a.id)?.uebung?.[e]; if (g) this.sagen([Array.isArray(g) ? zufall(g) : g]); return; }
    const S = this.L('sprengplatz'), H = this.L('handgranate'); if (!S || !H) return;
    const V = S.vorfuehrung, U = H.uebung;
    const gruppen = { achtung: V.achtung, zaehlen: V.zaehlen, handgranate_danach: V.handgranate_danach, artillerie_an: V.artillerie_an, artillerie_danach: V.artillerie_danach, ansehen: V.ansehen, ansehen_ende: V.ansehen_ende, warnung_gefahrenbereich: S.warnung_gefahrenbereich,
      hinweis_entsichern: U.hinweis_entsichern, entsichert: U.entsichert, deckung: U.deckung, gut: [zufall(U.gut)], zu_kurz: [zufall(U.zu_kurz)], zu_weit: [zufall(U.zu_weit)], daneben: [zufall(U.daneben)], ohne_deckung: U.ohne_deckung };
    const g = gruppen[e]; if (g) this.sagen([g].flat());
  }
  // fallender Pfeifton der anfliegenden Granate (2 s), dann still – den Einschlag macht client/truemmer.mjs
  pfeifen() {
    try {
      const C = this.ac ??= new (window.AudioContext || window.webkitAudioContext)(), t = C.currentTime, o = C.createOscillator(), g = C.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(380, t + 2.2);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g).connect(C.destination); o.start(t); o.stop(t + 2.5);
    } catch { /* ohne Ton */ }
  }
  taste(e) {
    if (e.code === 'KeyE' && this.eFrei()) return false;
    if (e.code === 'KeyE' && this.a?.id === 'handgranate' && this.a.phase === 'uebung' && !e.repeat) { this.senden('stEntsichern'); return true; }
    if (e.code === 'KeyE' && this.a?.platz === 'hk' && this.a.phase === 'uebung' && !e.repeat) { this.senden('stMelden'); return true; }
    if (!this.sl.offen || !this.texte) return false;
    if (this.menueOffen && /^Digit[1-3]$/.test(e.code)) { const l = this.menueDaten?.lektionen[Number(e.code.slice(5)) - 1]; if (l) { this.senden('stStart', l.id); return true; } }
    if (this.a?.phase === 'fragen' && /^Key[ABC]$/.test(e.code)) { this.senden('stAntwort', 'ABC'.indexOf(e.code.slice(3))); return true; }
    if (e.code === 'Escape' && this.offen) { this.sl.schliessen(); return true; }
    return false;
  }
}
