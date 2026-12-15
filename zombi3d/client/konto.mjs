// 15.12. Benutzerkonto auf der Startseite (server/konten.mjs): anmelden, registrieren, Passwort ändern, abmelden, Konto löschen. Die Sitzung (Zufallswert vom Server)
// liegt im Browser; angemeldet steht der Spielername fest und der Zugangscode entfällt. Das Passwort wird nie gespeichert.
const $ = id => document.getElementById(id), SPEICHER = 'z3d_sitzung';
export const sitzungLesen = () => { try { return localStorage.getItem(SPEICHER) ?? ''; } catch { return ''; } };
const sitzungMerken = s => { try { s ? localStorage.setItem(SPEICHER, s) : localStorage.removeItem(SPEICHER); } catch { /* privates Fenster */ } };
export const sitzungKopf = () => { const s = sitzungLesen(); return s ? { 'x-zombi3d-sitzung': s } : {}; };

async function rufen(pfad, daten) {
  try {
    const r = await fetch('konto' + (pfad ? '/' + pfad : ''), { cache: 'no-store', ...(daten ? { method: 'POST', body: JSON.stringify(daten) } : {}), headers: { ...sitzungKopf(), ...(daten ? { 'Content-Type': 'application/json' } : {}) } });
    return await r.json();
  } catch { return { ok: false, netz: true, grund: 'Der Server antwortet nicht' }; }
}

const ARTEN = { anmelden: ['Anmelden', 'Anmelden'], registrieren: ['Konto anlegen', 'Registrieren'], konto: ['Dein Konto', ''], passwort: ['Passwort ändern', 'Passwort ändern'], loeschen: ['Konto löschen', 'Endgültig löschen'] };
const FELDER = { anmelden: ['mail', 'pw'], registrieren: ['name', 'mail', 'pw', 'pw2', 'code'], konto: [], passwort: ['pw', 'neu', 'pw2'], loeschen: ['pw'] };

export class KontoFenster {
  // codeNoetig: verlangt der Server den Zugangscode?; code()/name(): schon auf der Startseite Eingetipptes; beiWechsel(konto | null); beiCode(code): richtiger Code zum Merken
  constructor({ codeNoetig = false, code = () => '', name = () => '', beiWechsel = () => {}, beiCode = () => {} }) {
    Object.assign(this, { codeNoetig, code, nameVorgabe: name, beiWechsel, beiCode }); this.konto = null; this.art = 'anmelden'; this.laeuft = false;
    this.f = $('kontofenster'); this.form = $('konto-form');
    $('start-konto').onclick = () => this.oeffnen();
    $('konto-zu').onclick = () => this.schliessen();
    this.f.onclick = e => { if (e.target === this.f) this.schliessen(); };
    this.f.addEventListener('keydown', e => { if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); this.schliessen(); } });
    for (const k of this.f.querySelectorAll('[data-konto]')) k.onclick = () => this.zeigen(k.dataset.konto);
    $('konto-abmelden').onclick = async () => { await rufen('abmelden', {}); this.setzen(null); this.schliessen(); };
    this.form.onsubmit = e => { e.preventDefault(); this.absenden(); };
  }
  // beim Laden: gilt die gemerkte Sitzung noch?
  async starten() {
    if (!sitzungLesen()) return this.setzen(null);
    const a = await rufen(''); if (a.ok) this.setzen(a); else if (!a.netz) this.setzen(null);
  }
  setzen(a, sitzung) {
    if (!a) sitzungMerken(''); else if (sitzung) sitzungMerken(sitzung);
    this.konto = a ? { name: a.name, mail: a.mail } : null;
    const k = $('start-konto'); k.textContent = '👤 ' + (a ? a.name : 'Anmelden'); k.toggleAttribute('data-roh', !!a); k.classList.toggle('an', !!a);
    this.beiWechsel(this.konto);
  }
  get offen() { return !this.f.hidden; }
  oeffnen(art = this.konto ? 'konto' : 'anmelden', text = '') { this.f.hidden = false; this.zeigen(art, text); }
  schliessen() { this.f.hidden = true; for (const i of this.form.querySelectorAll('input[type=password]')) i.value = ''; $('start-konto').focus({ preventScroll: true }); }
  zeigen(art, text = '') {
    this.art = art; const felder = FELDER[art], an = felder.length > 0;
    $('konto-titel').textContent = ARTEN[art][0]; $('konto-los').textContent = ARTEN[art][1]; $('konto-los').hidden = !an; $('konto-meldung').textContent = text;
    for (const z of this.form.querySelectorAll('[data-feld]')) { const da = felder.includes(z.dataset.feld) && (z.dataset.feld !== 'code' || this.codeNoetig); z.hidden = !da; const i = z.querySelector('input'); i.disabled = !da; i.required = da; if (i.type === 'password' && !da) i.value = ''; }
    $('konto-pw').autocomplete = art === 'registrieren' ? 'new-password' : 'current-password'; $('konto-pw').minLength = art === 'registrieren' ? 8 : 0;
    $('konto-pw-text').textContent = art === 'passwort' ? 'Bisheriges Passwort' : 'Passwort';
    for (const e of this.f.querySelectorAll('[data-bei]')) e.hidden = !e.dataset.bei.split(' ').includes(art);
    if (art === 'registrieren') { if (!$('konto-name').value) $('konto-name').value = this.nameVorgabe(); if (!$('konto-code').value) $('konto-code').value = this.code(); }
    if (art === 'konto') { $('konto-wer').textContent = this.konto?.name ?? ''; $('konto-mailtext').textContent = this.konto?.mail ?? ''; }
    (this.form.querySelector('[data-feld]:not([hidden]) input') ?? $('konto-zu')).focus({ preventScroll: true });
  }
  async absenden() {
    if (this.laeuft) return; const art = this.art, w = id => $(id).value, sag = t => { $('konto-meldung').textContent = t; };
    if ((art === 'registrieren' && w('konto-pw') !== w('konto-pw2')) || (art === 'passwort' && w('konto-neu') !== w('konto-pw2'))) return sag('Die beiden Passwörter sind nicht gleich');
    this.laeuft = true; $('konto-los').disabled = true; sag('Einen Moment …');
    const a = await rufen(art, art === 'anmelden' ? { mail: w('konto-mail'), passwort: w('konto-pw') }
      : art === 'registrieren' ? { name: w('konto-name').trim(), mail: w('konto-mail'), passwort: w('konto-pw'), code: w('konto-code').trim() }
        : art === 'passwort' ? { passwort: w('konto-pw'), neu: w('konto-neu') } : { passwort: w('konto-pw') });
    this.laeuft = false; $('konto-los').disabled = false;
    if (!a.ok) return sag(a.grund || 'Das hat nicht geklappt');
    for (const i of this.form.querySelectorAll('input[type=password]')) if (i.id !== 'konto-code') i.value = '';
    if (art === 'registrieren' && this.codeNoetig) this.beiCode(w('konto-code').trim());
    if (art === 'loeschen') { this.setzen(null); return this.zeigen('anmelden', 'Das Konto ist gelöscht.'); }
    this.setzen(a, a.sitzung);
    if (art === 'passwort') this.zeigen('konto', 'Das Passwort ist geändert. Andere Geräte sind abgemeldet.'); else this.schliessen();
  }
}
