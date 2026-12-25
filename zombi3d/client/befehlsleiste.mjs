// Befehlsleiste für die Bots: Taste Q oder Knopf „Befehle“; wählen mit 1–9 (0 = zweite Gruppe), Maus oder Finger; „Alle“ oder ein Bot (Tab). Gesendet wird der
// Chat-Satz in der gewählten Sprache (client/befehlslogik.mjs, gemerkt in localStorage); die Antworten der Bots erscheinen darunter in einem eigenen Kasten.
// Die Leiste ist kein „Fenster“: die Figur läuft weiter und die Wache (client/wacheklient.mjs) übernimmt nicht. Am Rechner bleibt der Mauszeiger gefangen
// (Zielen für „Dorthin“); Rechtsklick gibt ihn zum Klicken frei, nach dem Befehl wird er wieder gefangen. Stand je Bot: Nachricht 'botstand' (server/botbefehle.mjs).
import { BEFEHLE, SPRACHEN, TEXTE, befehlsSatz, botName, befehleFuer } from './befehlslogik.mjs';
import { krieg } from './spielart.mjs';
import { sprache } from './uebersetzung.mjs';

const SPEICHER = 'zombi3d.befehlssprache', ANTWORT_ZEIT = 6000, STAND_TAKT = 1000, GRUPPE = 9;
export const spracheLaden = () => { try { const s = localStorage.getItem(SPEICHER); return SPRACHEN.includes(s) ? s : sprache; } catch { return sprache; } };   // 0.99.39 Vorgabe: Sprache der Oberfläche
const spracheMerken = s => { try { localStorage.setItem(SPEICHER, s); } catch { /* privates Fenster */ } };
const neu = (art, eigenschaften = {}, ...kinder) => { const e = Object.assign(document.createElement(art), eigenschaften); e.append(...kinder); return e; };
// Knöpfe behalten nach dem Antippen nicht den Fokus (sonst drückt die Leertaste sie erneut)
const knopf = (eigenschaften, beim) => { const k = neu('button', { type: 'button', ...eigenschaften }); k.addEventListener('click', () => { k.blur(); beim(); }); return k; };

export class Befehlsleiste {
  // k: { netz, canvas, darf() (im Spiel, kein Fenster offen), touch() (Touch-Steuerung an), mausFangen(), ziel() (Punkt unter der Bildmitte) }
  constructor(k) {
    Object.assign(this, k);
    this.offen = false; this.sprache = spracheLaden(); this.wer = null; this.gruppe = 0; this.bots = []; this.mausGeloest = false; this.bis = 0; this.takt = null; this.antwortT = null;
    this.antworten = neu('div', { id: 'befehlantwort', hidden: true }); this.antworten.setAttribute('role', 'log');
    this.punkt = neu('div', { id: 'befehlziel', hidden: true });
    this.el = neu('div', { id: 'befehle', hidden: true }); this.el.setAttribute('role', 'dialog');
    document.body.append(this.punkt, this.el, this.antworten);
    this.bauen();
    this.netz.ereignis.botstand = l => { this.bots = Array.isArray(l) ? l : []; this.standZeigen(); };
    const leiste = document.getElementById('befehlknopf');
    leiste.onclick = () => { leiste.blur(); if (this.offen) this.schliessen(); else this.oeffnen(); };
    // Rechtsklick bei offener Leiste und gefangenem Zeiger: Maus freigeben statt zu zielen (vor der Steuerung)
    addEventListener('mousedown', e => { if (this.offen && e.button === 2 && document.pointerLockElement) { e.stopPropagation(); e.preventDefault(); this.mausGeloest = true; document.exitPointerLock(); } }, true);
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) this.mausGeloest = false; });
  }
  bauen() {
    const t = TEXTE[this.sprache];
    this.el.setAttribute('aria-label', t.titel); this.el.lang = this.sprache;
    const sprachen = neu('div', { className: 'bf-sprachen' }, ...SPRACHEN.map(s => { const k = knopf({ textContent: s.toUpperCase(), className: s === this.sprache ? 'an' : '', title: s === 'de' ? 'Deutsch' : 'English' }, () => this.spracheSetzen(s)); k.dataset.sprache = s; k.setAttribute('aria-pressed', String(s === this.sprache)); return k; }));
    this.werZeile = neu('div', { className: 'bf-wer' });
    this.liste = befehleFuer(krieg(), this.rampe?.() ?? false);   // 0.89.0 im Krieg die Gefechtsbefehle statt Barrikade/Safehouse
    this.knoepfe = this.liste.map((b, i) => {
      const k = knopf({ className: 'bf-befehl' }, () => this.waehlen(i));
      k.dataset.k = b.was ? `${b.k}-${b.was}` : b.k;
      k.append(neu('kbd', { textContent: (i < GRUPPE ? '' : '0 ') + (i % GRUPPE + 1) }), neu('span', { textContent: b[this.sprache][0] }));
      return k;
    });
    this.el.replaceChildren(neu('div', { className: 'bf-kopf' }, neu('b', { textContent: t.titel }), sprachen, knopf({ className: 'bf-zu', textContent: '✕', title: t.zu }, () => this.schliessen())),
      this.werZeile, neu('div', { className: 'bf-raster' }, ...this.knoepfe), neu('div', { className: 'bf-hinweis', textContent: this.touch() ? t.hinweisTouch : t.hinweis }));
    document.getElementById('befehlknopf').textContent = t.knopf;
    this.gruppeZeigen(); this.standZeigen();
  }
  spracheSetzen(s) { this.sprache = s; spracheMerken(s); this.bauen(); }
  // Auswahl „Alle“ + je Bot mit dem, was er gerade tut
  standZeigen() {
    if (!this.werZeile) return;
    const t = TEXTE[this.sprache];
    if (this.wer && !this.bots.some(b => b[0] === this.wer)) this.wer = null;
    const eintrag = (id, name, stand, klasse = '') => {
      let k = [...this.werZeile.children].find(e => e.dataset.id === id);
      if (!k) { k = knopf({}, () => { this.wer = id || null; this.standZeigen(); }); k.dataset.id = id; k.append(neu('b'), neu('small')); }
      k.firstChild.textContent = name; k.lastChild.textContent = stand; k.className = ((this.wer ?? '') === id ? 'an ' : '') + klasse; k.setAttribute('aria-pressed', String((this.wer ?? '') === id));
      return k;
    };
    const liste = [eintrag('', t.alle, ''), ...this.bots.map(([id, name, tun, m, lp]) => eintrag(id, botName(name),
      [m & 2 ? t.unten : m & 4 ? t.fz : t.tun[tun] ?? tun, m & 1 ? t.ruhig : '', !(m & 2) && lp < 40 ? `${lp} LP` : ''].filter(Boolean).join(' · '), (m & 1 ? 'ruhig ' : '') + (m & 2 ? 'unten' : '')))];
    // nur umhängen, wenn sich die Reihe ändert: sonst verlöre ein gerade gedrückter Knopf seinen Klick
    if (liste.length !== this.werZeile.children.length || liste.some((e, i) => this.werZeile.children[i] !== e)) this.werZeile.replaceChildren(...liste);
    this.el.classList.toggle('ohnebots', !this.bots.length);
    this.el.querySelector('.bf-hinweis').textContent = !this.bots.length && this.gefragt ? t.keine : this.touch() ? t.hinweisTouch : t.hinweis;
  }
  gruppeZeigen() { this.knoepfe.forEach((k, i) => k.classList.toggle('inaktiv', Math.floor(i / GRUPPE) !== this.gruppe)); }
  fragen() { this.netz.senden2('botstand'); }
  oeffnen() {
    if (this.offen || !this.darf()) return false;
    if (this.liste?.length !== befehleFuer(krieg(), this.rampe?.() ?? false).length) this.bauen();   // Spielart erst nach dem Bauen bekannt
    this.offen = true; this.gruppe = 0; this.gefragt = false; this.mausGeloest = false; this.el.hidden = false; this.punkt.hidden = false; document.body.classList.add('befehle');
    this.gruppeZeigen(); this.el.querySelector('.bf-hinweis').textContent = this.touch() ? TEXTE[this.sprache].hinweisTouch : TEXTE[this.sprache].hinweis;
    this.fragen(); this.takt = setInterval(() => { this.gefragt = true; this.fragen(); }, STAND_TAKT);
    return true;
  }
  // fangen: danach den Mauszeiger wieder fangen (nicht, wenn gerade ein Fenster aufgeht)
  schliessen(fangen = true) {
    if (!this.offen) return;
    this.offen = false; this.mausGeloest = false; this.el.hidden = true; this.punkt.hidden = true; document.body.classList.remove('befehle'); clearInterval(this.takt);
    if (fangen && !this.touch() && !document.pointerLockElement) this.mausFangen();
  }
  waehlen(i) {
    const b = (this.liste ?? BEFEHLE)[i]; if (!b || !this.offen) return;
    if (b.direkt) { this.netz.senden2(b.direkt); this.schliessen(); return; }   // 24.12. geht an den Server statt an die Bots
    const wer = this.wer ? this.bots.find(q => q[0] === this.wer)?.[1] ?? null : null;
    const ziel = ['dorthin', 'vor', 'flanke', 'einsickern'].includes(b.k) ? this.ziel() : null;   // 0.99.113 auch Marschbefehle haben ein Ziel
    this.antworten.replaceChildren(); this.antworten.hidden = true; this.bis = performance.now() + ANTWORT_ZEIT;
    this.netz.senden2('chat', { text: befehlsSatz(b, this.sprache, wer), ...(ziel ? { ziel } : {}) });
    this.schliessen();
  }
  // Tasten (von client/steuerung.mjs vor allen anderen gefragt): true = gehört der Leiste. Laufen, Rennen, Nachladen usw. gehen weiter.
  taste(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (!this.offen) return e.code === 'KeyQ' && !e.repeat && this.oeffnen();
    const z = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
    if (z !== undefined) { if (!e.repeat) { if (z === '0') { this.gruppe = 1 - this.gruppe; this.gruppeZeigen(); } else this.waehlen(this.gruppe * GRUPPE + Number(z) - 1); } return true; }
    if (e.code === 'Tab') { if (!e.repeat) { const ids = [null, ...this.bots.map(b => b[0])], i = ids.indexOf(this.wer); this.wer = ids[(i + (e.shiftKey ? ids.length - 1 : 1)) % ids.length]; this.standZeigen(); } return true; }
    if (e.code === 'KeyQ') { if (!e.repeat) this.schliessen(); return true; }
    if (e.code === 'Escape') { if (document.pointerLockElement) return false; this.schliessen(false); return true; }   // gefangen: den Zeiger löst der Browser, client/spiel.mjs menue() schließt dann
    if (e.code === 'Enter') this.schliessen(false);   // der Chat geht auf
    return false;
  }
  // Chat-Nachricht n eines Bots kurz nach einem Befehl: in den Antwortkasten (true = nicht zusätzlich als Meldung zeigen)
  antwort(n) {
    if (!String(n?.von).startsWith('bot-') || performance.now() > this.bis) return false;
    this.antworten.append(neu('div', {}, neu('b', { textContent: botName(n.name) + ': ' }), n.text));
    while (this.antworten.children.length > 6) this.antworten.firstChild.remove();
    this.antworten.hidden = false; clearTimeout(this.antwortT); this.antwortT = setTimeout(() => { this.antworten.hidden = true; }, ANTWORT_ZEIT);
    return true;
  }
}
