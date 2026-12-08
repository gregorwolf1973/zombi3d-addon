// Quizfenster beim Durchsuchen (0.15.0; Vorbild: Rätselfenster des 2D-Spiels). Der Server stellt die Frage ('quiz' { id, thema, frage, antworten, zeit, bonus })
// und löst auf ('quizErgebnis' { richtig, index, loesung, grund, link }); danach kommt wie immer das Fundfenster. Bedienung: große Knöpfe (Maus, Finger)
// oder die Tasten 1/2/3; ✕ bzw. Esc = nicht antworten (normaler Fund). Solange das Fenster offen ist, ruht die Figur (spiel.mjs: blockiert()).
// Die Elemente baut das Modul selbst, Aussehen in aufgaben.css.
const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };

export class QuizUi {
  // beiAuf(): Maus freigeben; beiZu(): zurück ins Spiel
  constructor({ netz, beiAuf = () => {}, beiZu = () => {} }) {
    this.netz = netz; this.beiAuf = beiAuf; this.beiZu = beiZu; this.id = null; this.phase = ''; this.wahl = -1; this.t0 = 0; this.zeit = 30; this.zuT = 0;
    this.titel = el('b', { id: 'quiz-titel', textContent: 'Quizfrage' });
    const zu = el('button', { id: 'quiz-zu', type: 'button', textContent: '✕' }); zu.setAttribute('aria-label', 'Nicht antworten');
    this.hinweis = el('p', { id: 'quiz-hinweis' }); this.frage = el('p', { id: 'quiz-frage' }); this.antworten = el('div', { id: 'quiz-antworten' });
    this.uhr = el('div', { id: 'quiz-uhr' }); this.ergebnisText = el('p', { id: 'quiz-ergebnis' }); this.ergebnisText.setAttribute('role', 'status');
    this.weiter = el('button', { id: 'quiz-weiter', type: 'button', textContent: 'Weiter', hidden: true });
    this.fenster = el('div', { id: 'quiz', hidden: true }, el('div', { className: 'karte' }, el('div', { className: 'kopfzeile' }, this.titel, zu), this.hinweis, this.frage, this.antworten, el('div', { className: 'fortschritt' }, this.uhr), this.ergebnisText, this.weiter));
    this.fenster.setAttribute('role', 'dialog'); this.fenster.setAttribute('aria-modal', 'true'); this.fenster.setAttribute('aria-labelledby', 'quiz-titel');
    document.body.append(this.fenster);
    zu.onclick = () => this.schliessen(); this.weiter.onclick = () => this.schliessen();
    netz.ereignis.quiz = m => this.zeigen(m); netz.ereignis.quizErgebnis = m => this.ergebnis(m);
  }
  get offen() { return !this.fenster.hidden; }

  zeigen(m) {
    clearTimeout(this.zuT);
    this.id = m.id; this.phase = 'frage'; this.wahl = -1; this.t0 = performance.now(); this.zeit = m.zeit || 30;
    this.titel.textContent = 'Quizfrage' + (m.thema ? ' · ' + m.thema : '');
    this.hinweis.textContent = m.bonus > 0 ? `Richtig beantwortet: ${m.bonus === 1 ? 'ein zusätzlicher Fund' : m.bonus + ' zusätzliche Funde'} im Behälter.` : 'Richtig beantwortet gibt es bessere Funde.';
    this.frage.textContent = m.frage; this.ergebnisText.replaceChildren(); this.weiter.hidden = true; this.uhr.style.width = '100%';
    this.antworten.replaceChildren(...m.antworten.map((t, i) => { const b = el('button', { type: 'button', className: 'antwort' }, el('kbd', { textContent: String(i + 1) }), el('span', { textContent: t })); b.onclick = () => this.antworte(i); return b; }));
    this.fenster.hidden = false; this.beiAuf();
  }

  // Taste 1/2/3 (index 0–2); true = verbraucht
  taste(index) { if (!this.offen) return false; if (this.phase === 'frage' && index >= 0 && index < this.antworten.children.length) this.antworte(index); return true; }

  antworte(i) {
    if (this.phase !== 'frage') return;
    this.phase = 'warten'; this.wahl = i;
    [...this.antworten.children].forEach((b, k) => { b.disabled = true; b.classList.toggle('gewaehlt', k === i); });
    this.netz.senden2('quizAntwort', { id: this.id, index: i });
  }

  ergebnis(m) {
    if (!this.offen || m.id !== this.id) return;
    this.phase = 'ergebnis';
    [...this.antworten.children].forEach((b, k) => { b.disabled = true; b.classList.toggle('richtig', k === m.index); b.classList.toggle('falsch', k === this.wahl && k !== m.index); });
    const text = m.richtig ? 'Richtig! Im Behälter liegt mehr.' : m.grund === 'zeit' ? `Zeit um. Richtig wäre: ${m.loesung}` : `Leider falsch. Richtig ist: ${m.loesung}`;
    this.ergebnisText.replaceChildren(text); this.ergebnisText.className = m.richtig ? 'richtig' : 'falsch';
    if (m.link && /^https?:\/\//i.test(m.link)) this.ergebnisText.append(' ', el('a', { href: m.link, target: '_blank', rel: 'noopener', textContent: 'Im Wiki nachlesen' }));
    this.weiter.hidden = false;
    clearTimeout(this.zuT); this.zuT = setTimeout(() => { if (this.phase === 'ergebnis') this.schliessen(); }, m.richtig ? 4000 : 9000);
  }

  schliessen() {
    if (!this.offen) return;
    clearTimeout(this.zuT);
    if (this.phase === 'frage') this.netz.senden2('quizAbbruch');
    this.phase = ''; this.id = null; this.fenster.hidden = true; this.beiZu();
  }

  // jedes Bild: Zeitbalken
  aktualisieren() {
    if (this.phase !== 'frage' && this.phase !== 'warten') return;
    this.uhr.style.width = Math.max(0, 100 - (performance.now() - this.t0) / (this.zeit * 10)) + '%';
  }
}
