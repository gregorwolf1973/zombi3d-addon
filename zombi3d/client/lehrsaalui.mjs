// Ausbildung 3a: Fenster des Lehrsaals (server/lehrsaal.mjs). Erst die Wahl der Prüfung (Bereich und Stufe), dann Frage für Frage mit drei Antworten;
// nach jeder Antwort sieht man, ob sie stimmte (bei Fehlern mit Link zur Wiki-Seite), am Ende bestanden oder nicht. Die Fragen sind nur deutsch (Wiki-Seite).
// Tasten: 1–3 Antwort, Leertaste/Enter weiter, Esc schließen. Aussehen wie das Fenster des Schießlehrers (client/lehrsaal.css).
import { englisch } from './uebersetzung.mjs';
import { ABZ_STUFEN, LS_ABZ } from '../gemeinsam/lehrsaal.mjs';
import { vtZeile } from '../gemeinsam/vorteile.mjs';   // 14.12. was die Ausbildung bringt

const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };
const T = englisch
  ? { titel: 'Classroom', wahl: 'Choose a test', zuWenig: 'too few questions', bestanden: 'passed', frage: 'Question', von: 'of', richtig: 'correct', weiter: 'Next', fertig: 'Back to the list', zu: 'Close',
      gut: '✔ Correct', falsch: '✘ Wrong – correct is:', mehr: 'Read more', bestandenT: 'Passed!', nicht: 'Not passed – try again.', nurDe: 'The questions are in German.',
      regel: (n, p) => `${n} questions, ${p}% correct to pass. Badge: bronze from ${LS_ABZ[0]} passed tests, silver from ${LS_ABZ[1]}, gold with all.`, stufe: 'Level', fragenN: n => `${n} questions`, ergebnis: (r, n) => `${r} of ${n} correct` }
  : { titel: 'Lehrsaal', wahl: 'Prüfung wählen', zuWenig: 'zu wenige Fragen', bestanden: 'bestanden', frage: 'Frage', von: 'von', richtig: 'richtig', weiter: 'Weiter', fertig: 'Zurück zur Liste', zu: 'Schließen',
      gut: '✔ Richtig', falsch: '✘ Falsch – richtig ist:', mehr: 'Mehr dazu', bestandenT: 'Bestanden!', nicht: 'Nicht bestanden – versuch es noch einmal.', nurDe: '',
      regel: (n, p) => `${n} Fragen, ${p} % richtig zum Bestehen. Abzeichen: Bronze ab ${LS_ABZ[0]} bestandenen Prüfungen, Silber ab ${LS_ABZ[1]}, Gold mit allen.`, stufe: 'Stufe', fragenN: n => `${n} Fragen`, ergebnis: (r, n) => `${r} von ${n} richtig` };

export class LehrsaalUi {
  constructor({ senden, beiAuf = () => {}, beiZu = () => {} }) {
    Object.assign(this, { senden, beiAuf, beiZu }); this.a = null;
    this.titel = el('b', { id: 'ls-titel' }); this.inhalt = el('div', { id: 'ls-inhalt' });
    const zu = el('button', { type: 'button', className: 'sl-zu', textContent: '✕' }); zu.setAttribute('aria-label', T.zu); zu.onclick = () => this.schliessen();
    this.karte = el('div', { className: 'karte' }, el('div', { className: 'kopfzeile' }, el('div', {}, el('span', { className: 'sl-name', textContent: '📖 ' + T.titel }), this.titel), zu), this.inhalt);
    this.fenster = el('div', { id: 'ls', hidden: true }, this.karte); this.fenster.setAttribute('role', 'dialog');
    document.body.append(this.fenster);
    addEventListener('keydown', e => { if (this.taste(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  get offen() { return !this.fenster.hidden; }
  auf() { if (!this.offen) { this.fenster.hidden = false; this.beiAuf(); } }
  schliessen() { this.senden('lsZu'); this.zu(); }
  zu() { this.fenster.hidden = true; this.a = null; this.beiZu(); }

  menue(m) {
    this.a = null; this.titel.textContent = T.wahl; this.inhalt.replaceChildren(el('p', { className: 'sl-hinweis', textContent: vtZeile('ls', englisch) }));
    const liste = el('div', { className: 'sl-lektionen' });
    for (const p of m.liste ?? []) {
      const b = el('button', { type: 'button', className: 'sl-lektion' + (p.bestanden ? ' fertig' : ''), disabled: !p.frei },
        el('span', { textContent: `${p.name} · ${T.stufe} ${p.stufe}` }),
        el('small', { textContent: !p.frei ? T.zuWenig : p.bestanden ? `✔ ${T.bestanden}` : T.fragenN(p.fragen) }));
      b.onclick = () => this.senden('lsStart', { id: p.id, stufe: p.stufe }); liste.append(b);
    }
    const zahl = (m.liste ?? []).filter(p => p.bestanden && p.frei).length, abz = zahl >= (m.offen || Infinity) ? 3 : zahl >= LS_ABZ[1] ? 2 : zahl >= LS_ABZ[0] ? 1 : 0;
    this.inhalt.append(el('p', { className: 'sl-hinweis', textContent: T.regel(m.fragen, Math.round(m.noetig * 100)) + (T.nurDe ? ' ' + T.nurDe : '') }),
      el('p', { className: 'sl-hinweis', textContent: `${zahl} / ${m.offen} ${T.bestanden}` + (abz ? ` · ${ABZ_STUFEN[abz]}` : '') }), liste);
    this.auf();
  }

  // a = lsAusgabe des Servers oder null
  zeigen(a) {
    if (!a) { this.zu(); return; }
    this.a = a; this.titel.textContent = `${a.name} · ${T.stufe} ${a.stufe}`; this.inhalt.replaceChildren();
    if (a.ende) {
      const e = a.ende;
      this.inhalt.append(el('p', { className: 'sl-ergebnis ' + (e.bestanden ? 'gut' : 'schlecht'), textContent: (e.bestanden ? T.bestandenT : T.nicht) }),
        el('p', { className: 'sl-hinweis', textContent: T.ergebnis(e.richtig, e.n) + ` (≥ ${e.noetig})` }));
      const k = el('div', { className: 'sl-knoepfe' }, Object.assign(el('button', { type: 'button', className: 'sl-haupt', textContent: T.fertig }), { onclick: () => { this.senden('lsZu'); this.senden('lsMenue'); } }));
      this.inhalt.append(k); this.auf(); return;
    }
    const f = a.frage, L = a.letzte;
    this.inhalt.append(el('p', { className: 'sl-hinweis', textContent: `${T.frage} ${a.nr + 1} ${T.von} ${a.n} · ${a.richtig} ${T.richtig}` + (f.thema ? ` · ${f.thema}` : '') }),
      el('p', { className: 'sl-frage', textContent: f.text }));
    const antw = el('div', { className: 'sl-antworten' });
    f.antworten.forEach((t, i) => {
      const b = el('button', { type: 'button', className: 'sl-antwort' + (L ? (i === L.korrekt ? ' richtig' : i === L.gewaehlt ? ' falsch' : '') : ''), disabled: !!L }, el('kbd', { textContent: String(i + 1) }), el('span', { textContent: t }));
      b.onclick = () => this.senden('lsAntwort', i); antw.append(b);
    });
    this.inhalt.append(antw);
    if (L) {
      const p = el('p', { className: 'sl-hinweis ' + (L.ok ? 'gut' : 'schlecht'), textContent: L.ok ? T.gut : `${T.falsch} ${f.antworten[L.korrekt]}` });
      if (!L.ok && L.seite && a.wiki) p.append(' ', el('a', { href: `${a.wiki}/doku.php?id=${encodeURIComponent(L.seite)}`, target: '_blank', rel: 'noopener', textContent: T.mehr }));
      this.inhalt.append(p, el('div', { className: 'sl-knoepfe' }, Object.assign(el('button', { type: 'button', className: 'sl-haupt', textContent: T.weiter }), { onclick: () => this.senden('lsWeiter') })));
    }
    this.auf();
  }
  taste(e) {
    if (!this.offen) return false;
    if (e.code === 'Escape') { this.schliessen(); return true; }
    const a = this.a; if (!a || a.ende) return false;
    const n = /^(Digit|Numpad)([1-3])$/.exec(e.code)?.[2];
    if (n && !a.letzte) { this.senden('lsAntwort', Number(n) - 1); return true; }
    if ((e.code === 'Space' || e.code === 'Enter') && a.letzte) { this.senden('lsWeiter'); return true; }
    return false;
  }
}
