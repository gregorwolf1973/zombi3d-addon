import { tasteVon } from './tastenbelegung.mjs';
// 0.90.2 Lage (Gregor: „Sehen wer online ist, Truppstärke“): im Krieg eine feste Zeile links oben (Spieler, Mann, Fahrzeuge je Seite),
// Taste U oder Antippen der Zeile öffnet das Lagefenster: alle Spieler und Bots mit Seite und Zustand, Soldaten nach Waffe, Fahrzeuge nach Art,
// laufender Großangriff. Das Fenster ist nur zum Lesen – das Spiel läuft weiter, die Maus bleibt gefangen. Stand vom Server ('lage', server/lage.mjs).
export const SEITEN_NAME = { bw: 'Bundeswehr', n: 'Seite N' }, KUERZEL = { bw: 'BW', n: 'N' };
const ZUSTAND = ['', ' – am Boden', ' – im Fahrzeug'], WAFFEN = ['Schützen', 'MG', 'Panzerabwehr', 'Scharfschützen'];
const summe = a => a.reduce((x, y) => x + y, 0);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// eine Seite kurz: „3 Spieler · 24 Mann · 5 Fz“
export function kurz(m, seite) {
  const sp = m.sp.filter(p => p[2] === seite).length, s = m.s?.[seite];
  return `${sp} Spieler · ${s ? summe(s.m) : 0} Mann · ${s ? summe(Object.values(s.fz)) : 0} Fz`;
}

export function fensterHtml(m, ich = '') {
  const teile = [];
  const spieler = seite => m.sp.filter(p => !m.krieg || p[2] === seite)
    .map(([n, bot, , z]) => `<li${n === ich ? ' class="ich"' : ''}>${bot ? '🤖' : '👤'} ${esc(String(n).replace(/\s*🤖\s*/gu, ' ').trim())}${ZUSTAND[z] ?? ''}</li>`).join('') || '<li>niemand</li>';
  if (!m.krieg) return `<h3>Online (${m.sp.length})</h3><ul>${spieler()}</ul>`;
  for (const seite of ['bw', 'n']) {
    const s = m.s?.[seite], fz = Object.entries(s?.fz ?? {}).sort((a, b) => b[1] - a[1]);
    teile.push(`<section><h3>${SEITEN_NAME[seite]}</h3><ul>${spieler(seite)}</ul>`
      + `<p><b>${s ? summe(s.m) : 0} Mann</b>${s && summe(s.m) ? ': ' + s.m.map((n, i) => n ? `${n} ${WAFFEN[i]}` : '').filter(Boolean).join(', ') : ''}</p>`
      + `<p><b>${summe(fz.map(e => e[1]))} Fahrzeuge</b>${fz.length ? ': ' + fz.map(([n, z]) => `${z} × ${esc(n)}`).join(', ') : ''}</p></section>`);
  }
  if (m.ga) teile.push(`<p class="ga">⚔ Großangriff an ${m.ga.stellen} Stellen: noch ${m.ga.jetzt} von ${m.ga.start}${m.ga.gegen ? ' · Gegenstoß läuft' : ''}</p>`);
  return teile.join('');
}

export class LageKlient {
  constructor({ netz }) {
    this.netz = netz; this.m = null;
    this.zeile = Object.assign(document.createElement('button'), { id: 'lage-zeile', type: 'button', title: 'Lage (U)', hidden: true });
    this.fenster = Object.assign(document.createElement('div'), { id: 'lage', hidden: true });
    document.body.append(this.zeile, this.fenster);
    this.zeile.onclick = () => this.umschalten();
    netz.ereignis.lage = m => this.setzen(m);
    if (netz.lage) this.setzen(netz.lage);
    addEventListener('keydown', e => {
      if (e.code !== tasteVon('lage') || e.repeat || e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      this.umschalten();
    });
  }
  get offen() { return !this.fenster.hidden; }
  get ich() { return this.netz.raum?.state?.spieler?.get(this.netz.id)?.name ?? ''; }
  umschalten(an = !this.offen) { this.fenster.hidden = !an || !this.m; if (an) this.zeichnen(); }
  setzen(m) {
    this.m = m; const ich = m.sp.find(p => p[0] === this.ich), meine = ich?.[2] ?? 'bw', andere = meine === 'bw' ? 'n' : 'bw';
    this.zeile.hidden = !m.krieg;
    if (m.krieg) { const t = `${KUERZEL[meine]}: ${kurz(m, meine)} │ ${KUERZEL[andere]}: ${kurz(m, andere)}`; if (this.zeile.textContent !== t) this.zeile.textContent = t; }
    if (this.offen) this.zeichnen();
  }
  zeichnen() { if (this.m) this.fenster.innerHTML = fensterHtml(this.m, this.ich); }
}
