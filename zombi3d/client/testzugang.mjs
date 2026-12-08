// Testzugang aus dem laufenden Spiel (Esc-Menü): Passwort → Nachricht 'suAnmelden' (server/superuser.mjs prüft und begrenzt wie beim Beitritt).
// Deutsch oder Englisch wie in der Befehlsleiste gewählt. Das Passwort wird nirgends gespeichert.
import { spracheLaden } from './befehlsleiste.mjs';

export const TEXTE = {
  de: { titel: 'Testzugang', pw: 'Superuser-Passwort', knopf: 'Anmelden', pruefen: 'Wird geprüft …', keins: 'Es ist kein Superuser-Passwort eingerichtet (Verwaltung)', gesperrt: 'Zu viele Fehlversuche – bitte eine Minute warten', falsch: 'Falsches Passwort' },
  en: { titel: 'Test access', pw: 'Superuser password', knopf: 'Sign in', pruefen: 'Checking …', keins: 'No superuser password has been set up (admin page)', gesperrt: 'Too many failed attempts – please wait a minute', falsch: 'Wrong password' },
};
const $ = id => document.getElementById(id);

export class Testzugang {
  // k: { netz, beiEsc() }
  constructor({ netz, beiEsc }) {
    netz.ereignis.suAbgelehnt = m => { $('menu-teststand').textContent = TEXTE[spracheLaden()][m?.art] ?? m?.grund ?? ''; };
    $('menu-testform').onsubmit = e => {
      e.preventDefault(); const feld = $('menu-testpw'), pw = feld.value; if (!pw) return;
      feld.value = ''; feld.blur(); $('menu-teststand').textContent = TEXTE[spracheLaden()].pruefen;
      netz.senden2('suAnmelden', pw);
    };
    $('menu-testpw').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.target.blur(); beiEsc(); } };
  }
  beschriften() {
    const t = TEXTE[spracheLaden()];
    $('menu-testtitel').textContent = t.titel; $('menu-testpw').placeholder = t.pw; $('menu-testpw').setAttribute('aria-label', t.pw); $('menu-testknopf').textContent = t.knopf; $('menu-teststand').textContent = '';
  }
  angemeldet(an) { $('menu-testzugang').hidden = an; if (an) $('menu-teststand').textContent = ''; }
}
