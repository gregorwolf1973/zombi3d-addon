// Text-Chat (aus dem 2D-Vorbild zombies-addon client/spiel.mjs „Chat“ übernommen): Verlauf rechts als Leiste, Knopf „Chat“ mit Zähler ungelesener Nachrichten,
// Enter öffnet und sendet, Esc schließt. Nachrichten 'chat' / 'chatVerlauf' kommen über netz.ereignis (der Verlauf vom Beitritt liegt in netz.vorab).
const $ = id => document.getElementById(id);
const farbe = sid => { let h = 0; for (const c of String(sid)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${h % 360} 70% 70%)`; };   // Namensfarbe je Absender

export class ChatUi {
  // k: { netz, meldung(text, nachricht), beiAuf(), beiZu(), ziel() }
  constructor(k) {
    Object.assign(this, k); this.ungelesen = 0;
    $('chatknopf').onclick = () => this.umschalten();
    $('chatzu').onclick = () => this.schliessen();
    $('chatform').onsubmit = e => {
      e.preventDefault();
      const text = $('chattext').value.trim(); if (!text) return;
      const ziel = this.ziel?.();   // für „Dorthin“ an die Bots: der Punkt unter der Bildmitte
      this.netz.senden2('chat', { text, ...(ziel ? { ziel } : {}) }); $('chattext').value = '';
    };
    $('chattext').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); this.schliessen(); } });
    this.netz.ereignis.chatVerlauf = m => this.verlauf(m?.nachrichten ?? []);
    this.netz.ereignis.chat = n => this.neu(n);
    this.verlauf([]);
  }
  get offen() { return !$('chat').hidden; }
  get tippt() { return this.offen && document.activeElement === $('chattext'); }   // solange getippt wird, steuern Tasten nicht die Spielfigur
  vonMir(n) { return n.von === this.netz.id; }
  zaehler() { const z = $('chatzaehler'); z.textContent = this.ungelesen > 99 ? '99+' : String(this.ungelesen); z.hidden = !this.ungelesen; }
  zeile(n) {
    const d = document.createElement('div'), ich = this.vonMir(n);
    d.className = 'nachricht' + (ich ? ' ich' : '');
    if (!ich) { const a = document.createElement('div'); a.className = 'absender'; a.dataset.roh = ''; a.textContent = n.name; a.style.color = farbe(n.von); d.appendChild(a); }
    const t = document.createElement('div'); t.dataset.roh = ''; t.textContent = n.text;   // textContent: kein HTML aus fremden Nachrichten; data-roh: Spielertext nicht übersetzen (client/uebersetzung.mjs)
    const f = document.createElement('div'), z = new Date(n.zeit); f.className = 'fuss';
    f.textContent = String(z.getHours()).padStart(2, '0') + ':' + String(z.getMinutes()).padStart(2, '0') + (n.ort ? ' · ' + n.ort : '');
    d.append(t, f);
    return d;
  }
  anhaengen(n) {
    const liste = $('chatliste');
    liste.querySelector('.leer')?.remove();
    const unten = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 40;
    liste.appendChild(this.zeile(n));
    while (liste.children.length > 100) liste.firstElementChild.remove();
    if (unten || this.vonMir(n)) liste.scrollTop = liste.scrollHeight;
  }
  verlauf(liste) {
    $('chatliste').replaceChildren();
    if (!liste.length) { const l = document.createElement('div'); l.className = 'leer'; l.textContent = 'Noch keine Nachrichten. Schreib etwas an alle.'; $('chatliste').appendChild(l); }
    for (const n of liste) this.anhaengen(n);
    $('chatliste').scrollTop = $('chatliste').scrollHeight;
  }
  neu(n) {
    this.anhaengen(n);
    if (this.vonMir(n) || this.offen) return;
    this.ungelesen++; this.zaehler();
    this.meldung(`${n.name}: ${n.text.length > 60 ? n.text.slice(0, 59) + '…' : n.text}`, n);
  }
  // fokus: Eingabefeld gleich anwählen (Tastatur/Enter); auf Touch-Geräten erst beim Antippen des Felds, sonst springt die Bildschirmtastatur auf
  oeffnen(fokus = true) {
    $('chat').hidden = false; this.ungelesen = 0; this.zaehler();
    $('chatliste').scrollTop = $('chatliste').scrollHeight;
    this.beiAuf?.();
    if (fokus) $('chattext').focus();
  }
  schliessen() { if (!this.offen) return; $('chattext').blur(); $('chat').hidden = true; this.beiZu?.(); }
  umschalten(fokus) { if (this.offen) this.schliessen(); else this.oeffnen(fokus); }
}
