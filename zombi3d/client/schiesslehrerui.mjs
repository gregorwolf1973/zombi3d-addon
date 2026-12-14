// Fenster des Schießlehrers (Ausbildung 3d): Lektionswahl an der Tafel, Erklärung (gesprochen, mit Untertitel), während der Übung nur eine kleine
// Auftragstafel oben rechts (man muss frei schießen und laufen können), danach drei Fragen. Der Server führt den Ablauf (server/schiesslehrer.mjs),
// Texte aus client/schiesslehrer/lektionen.json (deutsch „text“, englisch „en“). Stimme: EhStimme (client/ausbilder.mjs) mit Ordner toene/schiess/.
import { englisch } from './uebersetzung.mjs';

const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };
const tx = o => (englisch ? o?.en ?? o?.text : o?.text) ?? '';
const fr = (f, k) => (englisch ? f[k + '_en'] ?? f[k] : f[k]);
const T = englisch
  ? { bahn: 'Lane', pruefung: 'Test', pruefZu: 'complete all 7 lessons first', pirsch: 'Get within 30 m of the post unseen', abstand: 'Distance', schaut: '👁 He is looking – lie still!', zehn: 'Ten shots at the pop-up targets', stufeT: ['not passed', 'bronze', 'silver', 'gold', 'master marksman'], schnur: 'Marksmanship cord', lektionen: 'Lessons', zurUebung: 'To the exercise', zuFragen: 'To the questions', nochmal: 'Try again', abbrechen: 'Stop', weiter: 'Next lesson', tafel: 'Back to the board', richtig: 'Correct', falsch: 'Wrong', frage: 'Question', fertig: 'done', schuss: 'shots', treffer: 'hits', spruenge: 'rushes', zeit: 's', bestanden: 'Lesson completed.', nicht: 'Not all questions right – read again and retry.', liegen: 'Lie down (Z) – this only counts lying.', waffe: 'Wrong weapon – take it from the crate.', lange: 'Too long upright – max. 5 s.', langsam: 'Too slow – 5 m in 10 s.', zuschauen: 'Watch: the instructor shoots through the bush.', sandsack: 'Now lie down behind the sandbags.', wechsel: 'Fire one shot, then move at least 5 m.', zeigen: 'Show exercise' }
  : { bahn: 'Bahn', pruefung: 'Prüfung', pruefZu: 'erst alle 7 Lektionen', pirsch: 'Unbemerkt bis auf 30 m an den Posten heran', abstand: 'Abstand', schaut: '👁 Er schaut her – still liegen!', zehn: 'Zehn Schuss auf die Klappscheiben', stufeT: ['nicht bestanden', 'Bronze', 'Silber', 'Gold', 'Meisterschütze'], schnur: 'Schützenschnur', lektionen: 'Lektionen', zurUebung: 'Zur Übung', zuFragen: 'Zu den Fragen', nochmal: 'Nochmal', abbrechen: 'Abbrechen', weiter: 'Nächste Lektion', tafel: 'Zurück zur Tafel', richtig: 'Richtig', falsch: 'Falsch', frage: 'Frage', fertig: 'erledigt', schuss: 'Schuss', treffer: 'Treffer', spruenge: 'Sprünge', zeit: 's', bestanden: 'Lektion geschafft.', nicht: 'Nicht alle Fragen richtig – noch einmal lesen und wiederholen.', liegen: 'Hinlegen (Z) – das zählt nur liegend.', waffe: 'Falsche Waffe – aus der Kiste nehmen.', lange: 'Zu lange aufrecht – höchstens 5 s.', langsam: 'Zu langsam – 5 m in 10 s.', zuschauen: 'Zuschauen: der Lehrer schießt durch den Busch.', sandsack: 'Jetzt hinter die Sandsäcke legen.', wechsel: 'Einen Schuss abgeben, dann mindestens 5 m Stellung wechseln.', zeigen: 'Übung zeigen' };
const zufall = l => l?.[Math.floor(Math.random() * (l?.length ?? 0))];

export class SchiesslehrerUi {
  // senden(art, daten); beiAuf()/beiZu(): Maus freigeben/fangen; stimme: EhStimme oder null
  constructor({ senden, beiAuf = () => {}, beiZu = () => {}, stimme = null }) {
    Object.assign(this, { senden, beiAuf, beiZu, stimme });
    this.texte = null; this.a = null; this.menueDaten = null; this.gesagt = '';
    this.titel = el('b', { id: 'sl-titel' }); this.inhalt = el('div', { id: 'sl-inhalt' });
    const zu = el('button', { type: 'button', className: 'sl-zu', textContent: '✕' }); zu.setAttribute('aria-label', 'Schließen'); zu.onclick = () => this.schliessen();
    // 13.12. Gregor „Pausenknopf beim Vortrag“: hält Brandls Stimme an und lässt sie an derselben Stelle weitersprechen (gilt für alle Stationen, die dieses Fenster nutzen)
    const pause = this.pauseKnopf = el('button', { type: 'button', className: 'sl-pause', textContent: '⏸' }); pause.setAttribute('aria-label', 'Pause'); pause.title = 'Pause';
    pause.onclick = () => this.stimme?.anhalten();
    if (stimme) stimme.beiPause = an => { pause.textContent = an ? '▶' : '⏸'; pause.title = an ? (englisch ? 'Resume' : 'Weiter') : 'Pause'; pause.setAttribute('aria-label', pause.title); };
    this.karte = el('div', { className: 'karte' }, el('div', { className: 'kopfzeile' }, el('div', {}, el('span', { className: 'sl-name', textContent: '🎯 Brandl' }), this.titel), el('div', { className: 'sl-oben' }, pause, zu)), this.inhalt);
    this.fenster = el('div', { id: 'sl', hidden: true }, this.karte); this.fenster.setAttribute('role', 'dialog');
    this.auftrag = el('div', { id: 'sl-auftrag', hidden: true }); this.auge = el('div', { id: 'sl-auge', hidden: true, textContent: '👁' }); this.untertitel = el('div', { id: 'sl-untertitel', hidden: true });
    document.body.append(this.fenster, this.auftrag, this.untertitel, this.auge);
    if (stimme) stimme.beiSatz = t => { this.untertitel.textContent = t ?? ''; this.untertitel.hidden = !t; };
    addEventListener('keydown', e => { if (this.taste(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
    fetch('schiesslehrer/lektionen.json').then(r => r.json()).then(d => { this.texte = d; if (this.a) this.zeigen(this.a); else if (this.menueDaten) this.menue(this.menueDaten); }).catch(() => {});
  }
  get offen() { return !this.fenster.hidden; }
  // 12.12. drei Bahnen: Brandl sagt die Bahn an; Kreuzschuss (server/schiesslehrer.mjs 'slRuf')
  bahnSatz() { return []; }   // 13.12. nur noch eine Bahn (gemeinsam/schiesslehrer.mjs BAHNEN): keine Ansage „Du schießt auf Bahn …“
  ruf(art) { if (art === 'kreuz') { const s = zufall(this.texte?.allgemein?.kreuz); if (s) this.sagen([s]); } }
  lektion(id) { return this.texte?.lektionen.find(l => l.id === id); }
  sagen(liste) { this.stimme?.sagen(liste.map(tx)); }
  auf() { if (!this.offen) { this.fenster.hidden = false; this.beiAuf(); } }
  schliessen() { this.senden(this.abcAktiv ? 'abcZu' : this.pzaAktiv ? 'pzaZu' : this.gkAktiv ? 'gkZu' : 'slZu'); this.zu(); }
  zu() { this.stimme?.stopp(); this.fenster.hidden = true; this.auftrag.hidden = true; this.auge.hidden = true; this.a = null; this.beiZu(); }

  menue(m) {
    this.menueDaten = m; this.a = null; this.auftrag.hidden = true; if (!this.texte) return;
    if (!this.gegruesst) { this.gegruesst = true; this.sagen(this.texte.begruessung); }
    this.titel.textContent = T.lektionen; this.inhalt.replaceChildren();
    const liste = el('div', { className: 'sl-lektionen' });
    m.lektionen.forEach((l, i) => {
      const L = this.lektion(l.id), b = el('button', { type: 'button', className: 'sl-lektion' + (l.fertig ? ' fertig' : '') }, el('kbd', { textContent: String(i + 1) }), el('span', { textContent: (englisch ? L?.titel_en ?? L?.titel : L?.titel) ?? l.id }), el('small', { textContent: l.fertig ? '✓ ' + T.fertig : '' }));
      b.onclick = () => this.senden('slStart', l.id); liste.append(b);
    });
    const P = m.pruefung ?? {}, pb = el('button', { type: 'button', className: 'sl-lektion sl-pruef' + (P.stufe ? ' fertig' : ''), disabled: !P.frei }, el('kbd', { textContent: '8' }), el('span', { textContent: T.pruefung }), el('small', { textContent: P.stufe ? `${T.schnur}: ${T.stufeT[P.stufe]}` : P.frei ? '' : T.pruefZu }));
    pb.onclick = () => this.senden('slStart', 'pruefung'); liste.append(pb);
    // 4a ABC-Abwehr: vier Stufen der Reihe nach (server/abc.mjs, client/abcui.mjs)
    const abc = m.abc && this.texte.abc ? el('div', { className: 'sl-lektionen sl-abc' }, el('b', { textContent: englisch ? '☣ NBC defence' : '☣ ABC-Abwehr' }), ...m.abc.stufen.map(st => {
      const S = this.texte.abc.stufen.find(x => x.stufe === st.stufe), b = el('button', { type: 'button', className: 'sl-lektion' + (st.fertig ? ' fertig' : ''), disabled: !st.frei },
        el('kbd', { textContent: 'A' + st.stufe }), el('span', { textContent: (englisch ? S?.titel_en ?? S?.titel : S?.titel) ?? '' }), el('small', { textContent: st.fertig ? '✓ ' + T.fertig : '' }));
      b.onclick = () => this.senden('abcStart', st.stufe); return b;
    })) : null;
    // 12.12. Panzerabwehr: Visier der Panzerfaust 3 und RPG-7, vier Stufen (server/panzerabwehr.mjs, client/pzaui.mjs)
    const pza = m.pza && this.texte.pzf ? el('div', { className: 'sl-lektionen sl-abc sl-pza' }, el('b', { textContent: englisch ? '🎯 Anti-tank' : '🎯 Panzerabwehr' }), ...m.pza.stufen.map(st => {
      const S = this.texte.pzf.stufen.find(x => x.stufe === st.stufe), b = el('button', { type: 'button', className: 'sl-lektion' + (st.fertig ? ' fertig' : ''), disabled: !st.frei },
        el('kbd', { textContent: 'P' + st.stufe }), el('span', { textContent: (englisch ? S?.titel_en ?? S?.titel : S?.titel) ?? '' }), el('small', { textContent: st.fertig ? '✓ ' + T.fertig : '' }));
      b.onclick = () => this.senden('pzaStart', st.stufe); return b;
    })) : null;
    const vtZ = this.texte.begruessung?.find(x => x.stumm);   // 14.12. was die Schießausbildung bringt (Zahlen)
    this.inhalt.append(el('p', { className: 'sl-hinweis', textContent: tx(this.texte.begruessung?.[1]) }), ...(vtZ ? [el('p', { className: 'sl-hinweis', textContent: tx(vtZ) })] : []), liste, ...(abc ? [abc] : []), ...(pza ? [pza] : [])); this.auf();
  }

  // a = lektionAusgabe des Servers oder null
  zeigen(a) {
    if (!a) { this.zu(); return; }
    const vorher = this.a; this.a = a; if (a.id === 'pruefung') { this.pruefZeigen(a, vorher); return; } const L = this.lektion(a.id); if (!L) return;
    const neu = !vorher || vorher.id !== a.id || vorher.phase !== a.phase;
    this.titel.textContent = (englisch ? L.titel_en ?? L.titel : L.titel);
    if (a.phase === 'uebung') { if (neu) { this.fenster.hidden = true; this.beiZu(); this.sagen([...(L.uebung?.auftrag ?? []), ...this.bahnSatz(a)]); } this.auftragZeigen(a, L); return; }
    this.auftrag.hidden = true;
    if (!neu && a.phase !== 'fragen') return;
    this.inhalt.replaceChildren();
    if (a.phase === 'erklaerung') {
      this.inhalt.append(el('ol', { className: 'sl-saetze' }, ...L.erklaerung.map(s => el('li', { textContent: tx(s) }))));
      const b = el('button', { type: 'button', className: 'sl-haupt', textContent: L.uebung ? T.zurUebung : T.zuFragen }); b.onclick = () => this.senden('slUebung');
      this.inhalt.append(el('div', { className: 'sl-knoepfe' }, b)); if (neu) this.sagen(L.erklaerung);
    } else if (a.phase === 'nochmal') {
      const t = zufall(L.uebung?.nochmal); this.inhalt.append(el('p', { className: 'sl-hinweis schlecht', textContent: tx(t) }));
      const n = el('button', { type: 'button', className: 'sl-haupt', textContent: T.nochmal }); n.onclick = () => this.senden('slNochmal');
      const z = el('button', { type: 'button', textContent: T.tafel }); z.onclick = () => this.senden('slMenue');
      this.inhalt.append(el('div', { className: 'sl-knoepfe' }, n, z)); if (neu && t) this.sagen([t]);
    } else if (a.phase === 'fragen') {
      if (neu && a.frage === 0 && a.bestanden) { const g = zufall(L.uebung?.gut); if (g) this.sagen([g]); }
      if (a.letzte) { const f0 = L.fragen[a.frage - 1]; this.inhalt.append(el('p', { className: 'sl-hinweis ' + (a.letzte.ok ? 'gut' : 'schlecht'), textContent: `${a.letzte.ok ? T.richtig : T.falsch}: ${fr(f0, 'erklaerung') ?? ''}` })); }
      const f = L.fragen[a.frage]; if (!f) return;
      this.inhalt.append(el('b', { className: 'sl-frage', textContent: `${T.frage} ${a.frage + 1}/3: ${fr(f, 'frage')}` }));
      const ant = el('div', { className: 'sl-antworten' });
      fr(f, 'antworten').forEach((t, i) => { const b = el('button', { type: 'button', className: 'sl-antwort' }, el('kbd', { textContent: 'ABC'[i] }), el('span', { textContent: t })); b.onclick = () => this.senden('slAntwort', i); ant.append(b); });
      this.inhalt.append(ant);
    } else if (a.phase === 'ende') {
      const f0 = L.fragen[a.frage - 1]; if (a.letzte && f0) this.inhalt.append(el('p', { className: 'sl-hinweis ' + (a.letzte.ok ? 'gut' : 'schlecht'), textContent: `${a.letzte.ok ? T.richtig : T.falsch}: ${fr(f0, 'erklaerung') ?? ''}` }));
      this.inhalt.append(el('p', { className: 'sl-ergebnis ' + (a.fragenOk ? 'gut' : 'schlecht'), textContent: `${a.richtig}/3 · ${a.fragenOk ? T.bestanden : T.nicht}` }));
      const i = this.texte.lektionen.findIndex(l => l.id === a.id), naechste = this.texte.lektionen[i + 1];
      const knoepfe = el('div', { className: 'sl-knoepfe' });
      if (naechste && a.fragenOk) { const w = el('button', { type: 'button', className: 'sl-haupt', textContent: T.weiter }); w.onclick = () => this.senden('slStart', naechste.id); knoepfe.append(w); }
      if (!a.fragenOk) { const n = el('button', { type: 'button', className: 'sl-haupt', textContent: T.nochmal }); n.onclick = () => this.senden('slStart', a.id); knoepfe.append(n); }
      const z = el('button', { type: 'button', textContent: T.tafel }); z.onclick = () => this.senden('slMenue'); knoepfe.append(z);
      this.inhalt.append(knoepfe); if (neu && a.fragenOk) this.sagen([zufall(this.texte.allgemein?.weiter)].filter(Boolean));
    }
    this.auf();
  }
  auftragZeigen(a, L) {
    const U = L.uebung, teile = a.bahn ? [`${T.bahn} ${a.bahn}`] : [];
    if (a.von) teile.push(`${T.treffer} ${a.treffer}/${a.soll} · ${T.schuss} ${a.schuss}/${a.von}`);
    if (a.id === 'bewegen') teile.push(`${T.spruenge} ${a.spruenge}/3 · ${a.t} ${T.zeit}`);
    if (a.id === 'deckung') teile.push(a.gezeigt ? T.sandsack : T.zuschauen);
    if (a.id === 'tarnen') teile.push(T.wechsel);
    const h = a.hinweis ? T[a.hinweis] : '';
    this.auftrag.replaceChildren(el('b', { textContent: '🎯 ' + this.titel.textContent }), el('p', { textContent: (U?.auftrag ?? []).map(tx).join(' ') }), el('p', { className: 'stand', textContent: teile.join(' · ') }), ...(h ? [el('p', { className: 'warn', textContent: h })] : []), el('small', { textContent: englisch ? 'Esc menu → stop at the board' : 'Abbrechen: an der Tafel E' }));
    this.auftrag.hidden = false;
  }
  // Prüfung: Pirsch und Schießen mit der kleinen Auftragstafel, „gesehen“ und Ergebnis im Fenster
  pruefZeigen(a, vorher) {
    if (!this.texte) return;
    const P = this.texte.pruefung, neu = !vorher || vorher.id !== a.id || vorher.phase !== a.phase;
    this.titel.textContent = T.pruefung; this.auge.hidden = !(a.phase === 'pirsch' && a.schaut); 
    if (a.phase === 'pirsch' || a.phase === 'schiessen') {
      if (neu) { this.fenster.hidden = true; this.beiZu(); if (a.phase === 'pirsch') this.sagen(P.einleitung); else this.sagen(this.bahnSatz(a)); }
      const zeile = a.phase === 'pirsch' ? `${T.abstand} ${a.abstand ?? '–'} m · ${a.t} s` : `${a.bahn ? `${T.bahn} ${a.bahn} · ` : ''}${T.treffer} ${a.treffer} · ${T.schuss} ${a.schuss}/${a.von}`;
      this.auftrag.replaceChildren(el('b', { textContent: '🎯 ' + T.pruefung }), el('p', { textContent: a.phase === 'pirsch' ? T.pirsch : T.zehn }), el('p', { className: 'stand', textContent: zeile }), ...(a.schaut ? [el('p', { className: 'warn', textContent: T.schaut })] : []));
      this.auftrag.hidden = false; return;
    }
    this.auftrag.hidden = true; if (!neu) return;
    this.inhalt.replaceChildren();
    const knoepfe = el('div', { className: 'sl-knoepfe' }), n = el('button', { type: 'button', className: 'sl-haupt', textContent: T.nochmal }), z = el('button', { type: 'button', textContent: T.tafel });
    n.onclick = () => this.senden('slStart', 'pruefung'); z.onclick = () => this.senden('slMenue'); knoepfe.append(n, z);
    if (a.phase === 'gesehen') { const t = zufall(P.gesehen); this.inhalt.append(el('p', { className: 'sl-hinweis schlecht', textContent: tx(t) }), knoepfe); this.sagen([t]); }
    else { const ok = a.stufe > 0, t = ok ? zufall(P.bestanden) : null; this.inhalt.append(el('p', { className: 'sl-ergebnis ' + (ok ? 'gut' : 'schlecht'), textContent: `${a.treffer}/${a.von} · ${T.schnur}: ${T.stufeT[a.stufe]}` }), ...(ok ? [el('p', { className: 'sl-hinweis', textContent: tx(P.stufen[a.stufe - 1]) })] : []), knoepfe); if (t) this.sagen([t, P.stufen[a.stufe - 1]]); }
    this.auf();
  }
  // Tasten im offenen Fenster: 1–7 Lektion, A/B/C Antwort
  taste(e) {
    if (!this.offen || !this.texte) return false;
    if (!this.a && this.menueDaten && /^Digit[1-8]$/.test(e.code)) { const k = Number(e.code.slice(5)), l = this.menueDaten.lektionen[k - 1]; if (l) { this.senden('slStart', l.id); return true; } if (k === 8 && this.menueDaten.pruefung?.frei) { this.senden('slStart', 'pruefung'); return true; } }
    if (this.a?.phase === 'fragen' && /^Key[ABC]$/.test(e.code)) { this.senden('slAntwort', 'ABC'.indexOf(e.code.slice(3))); return true; }
    if (e.code === 'Escape') { this.schliessen(); return true; }
    return false;
  }
}
