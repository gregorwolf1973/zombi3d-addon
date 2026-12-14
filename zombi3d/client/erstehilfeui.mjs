// Fenster der Station Erste Hilfe (server/erstehilfe.mjs, gemeinsam/erstehilfe.mjs): Stufenwahl ('ehMenue'), Übung ('eh'), Minispiele, Übergabe, Nachbesprechung.
// 11.12.2026 (Gregor): Stufenwahl als Hauptmenü in der Mitte; Ausbilder Jan (client/ausbilder.mjs) liest alles vor.
// 12.12. (Gregor: „Das Textfeld verdeckt das meiste der Szene“): Während eines Falls ist das Fenster eine Seitenleiste rechts (hochkant auf dem Handy unten),
// die Kamera rückt den Verletzten in die freie Fläche (freiNdc), untersucht wird per Klick auf die Figur in der Szene (spiel.mjs → untersuchen),
// Jans Satz steht als Untertitel unten. Üben (jede freie Stufe, alle Fälle): Jan zeigt nach Fehlern oder mit H den nächsten Schritt, W = Fall von vorn.
// Bedienung: Maus/Finger; Tasten 1–9, 0 = Handgriffe (bei der Übergabe 1–3), Leertaste = drücken/halten, B = beatmen, Enter = weiter, H = Tipp, V = Antworten vorlesen,
// W = Fall wiederholen (Üben), Esc = schließen (eine laufende Übung zählt dann als abgebrochen).
// Herzdruckmassage: im Takt tippen; gezählt wird, wie viele Abstände im Bereich 100–120 pro Minute liegen (mit kleiner Toleranz für die Tastatur).
import { EH, EH_SAETZE, ZONEN, FAELLE } from '../gemeinsam/erstehilfe.mjs';
import { vtZeile } from '../gemeinsam/vorteile.mjs';   // 14.12. was die Ausbildung bringt
import { englisch } from './uebersetzung.mjs';

const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder.filter(k => k != null)); return e; };
const uhr = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const TASTEN = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const TAKT_TOL = [0.48, 0.62];   // s zwischen zwei Drücken, die als „im Takt“ zählen (≈ 97–125/min)
const zufall = a => a[Math.floor(Math.random() * a.length)];

export class ErsteHilfeUi {
  // senden(art, daten); beiAuf(): Maus freigeben; beiZu(): zurück ins Spiel; beiUebung(a | null): Puppen zeigen; stimme: EhStimme (client/ausbilder.mjs) oder null
  constructor({ senden, beiAuf = () => {}, beiZu = () => {}, beiUebung = () => {}, stimme = null }) {
    Object.assign(this, { senden, beiAuf, beiZu, beiUebung, stimme });
    this.a = null; this.vorher = null; this.ansicht = ''; this.mini = null; this.lokal = { zeit: 0, t: 0 }; this.puppeWahl = 1; this.gegruesst = false; this.knappGesagt = false;
    this.titel = el('b', { id: 'eh-titel' }); this.zusatz = el('span', { id: 'eh-zusatz' });
    const zu = el('button', { id: 'eh-zu', type: 'button', textContent: '✕' }); zu.setAttribute('aria-label', 'Schließen'); zu.onclick = () => this.schliessen();
    this.tonKnopf = el('button', { type: 'button', className: 'eh-werkzeug' }); this.tonKnopf.onclick = () => { this.stimme?.anSetzen(!this.stimme.an); this.werkzeugeZeigen(); };
    this.tempoKnopf = el('button', { type: 'button', className: 'eh-werkzeug' }); this.tempoKnopf.onclick = () => { this.stimme?.tempoWeiter(); this.werkzeugeZeigen(); };
    const werkzeuge = el('div', { className: 'eh-werkzeuge' }, this.tonKnopf, this.tempoKnopf, zu);
    this.inhalt = el('div', { id: 'eh-inhalt' });
    this.karte = el('div', { className: 'karte' }, el('div', { className: 'kopfzeile' }, el('div', {}, el('span', { className: 'eh-jan', textContent: '🩺 Jan' }), this.titel, this.zusatz), werkzeuge), this.inhalt);
    this.fenster = el('div', { id: 'eh', hidden: true }, this.karte);
    this.fenster.setAttribute('role', 'dialog'); this.fenster.setAttribute('aria-labelledby', 'eh-titel');
    this.untertitel = el('div', { id: 'eh-untertitel', hidden: true }); this.zonenSchild = el('div', { id: 'eh-zone', hidden: true });
    document.body.append(this.fenster, this.untertitel, this.zonenSchild); this.werkzeugeZeigen();
    if (stimme) stimme.beiSatz = t => { this.untertitel.textContent = t ?? ''; this.untertitel.hidden = !t || !this.offen; };
    addEventListener('keydown', e => this.taste(e), true); addEventListener('keyup', e => { if (e.code === 'Space' && this.offen && this.mini?.art === 'halten') { this.mini.halten = false; e.preventDefault(); e.stopPropagation(); } }, true);
  }
  get offen() { return !this.fenster.hidden; }
  werkzeugeZeigen() {
    this.tonKnopf.hidden = this.tempoKnopf.hidden = !this.stimme;
    if (!this.stimme) return;
    this.tonKnopf.textContent = this.stimme.an ? '🔊' : '🔇'; this.tonKnopf.title = this.stimme.an ? 'Jan stumm schalten' : 'Jan sprechen lassen';
    this.tempoKnopf.textContent = { langsam: 'Tempo: langsam', normal: 'Tempo: normal', schnell: 'Tempo: schnell' }[this.stimme.tempoName];
  }
  sag(texte, vorn = true) { this.stimme?.sagen(texte, { vorn }); }
  oeffnen() { if (!this.offen) { this.fenster.hidden = false; this.beiAuf(); } }
  schliessen() {
    if (!this.offen) return;
    this.fenster.hidden = true; this.mini = null; this.ansicht = ''; this.stimme?.stopp(); this.zonenSchild.hidden = true;
    if (this.a) { this.senden('ehZu'); this.a = null; this.vorher = null; this.beiUebung(null); }
    this.beiZu();
  }

  // ---- Stufenwahl: je freie Stufe „Üben“ (alle Fälle, wahlweise ab einem bestimmten) und „Prüfung“
  menue(m) {
    this.a = null; this.vorher = null; this.ansicht = 'menue'; this.beiUebung(null);
    this.titel.textContent = 'Erste-Hilfe-Ausbildung'; this.zusatz.textContent = ''; this.fenster.classList.remove('seite');
    const liste = el('div', { className: 'eh-stufen' }, ...m.stufen.map(s => {
      const pruef = el('button', { type: 'button', className: 'eh-start', textContent: 'Prüfung', disabled: !s.frei }); pruef.onclick = () => this.senden('ehStart', s.n);
      const faelle = FAELLE.filter(f => f.stufe === s.n);
      const wahl = el('select', { className: 'eh-fallwahl', disabled: !s.frei, title: 'Mit welchem Fall beginnen?' }, el('option', { value: '', textContent: `Alle ${faelle.length} Fälle, gemischt` }), ...faelle.map(f => el('option', { value: f.id, textContent: f.titel })));
      const lern = el('button', { type: 'button', className: 'eh-start lernen', textContent: 'Üben mit Jan', disabled: !s.frei }); lern.onclick = () => this.senden('ehStart', { n: s.n, lernen: true, fall: wahl.value || undefined });
      return el('div', { className: 'eh-stufe' + (s.bestanden ? ' bestanden' : '') + (s.frei ? '' : ' zu') },
        el('b', { textContent: `${s.n}. ${s.name}` }, el('span', { className: 'abz abz' + s.n, textContent: s.abzeichen })),
        el('span', { className: 'kurz', textContent: s.kurz }),
        el('span', { className: 'stand', textContent: !s.frei ? `🔒 Erst Stufe ${s.n - 1} bestehen` : s.bestanden ? `✓ bestanden – beste Zeit ${uhr(s.bestanden.zeit)}, ${s.bestanden.fehler} Fehler` : `Prüfung: ${m.faelle} Fälle, Zeit ${uhr(s.zeit)}` }),
        wahl, el('div', { className: 'eh-start-knoepfe' }, lern, pruef));
    }));
    this.inhalt.replaceChildren(el('p', { className: 'eh-hinweis eh-vorteil', textContent: vtZeile('eh', englisch) }), el('p', { className: 'eh-hinweis', textContent: `Üben: alle Fälle der Stufe, Jan hilft (H), ohne Zeit, ein Fall lässt sich wiederholen (W). Prüfung: ${m.faelle} zufällige Fälle, höchstens ${m.fehlerMax} Fehler, die Zeit muss reichen – bestandene Stufen werden für deinen Namen gespeichert.` }), liste);
    this.oeffnen(); liste.querySelector('button:not(:disabled)')?.focus();
    this.sag(this.gegruesst ? [EH_SAETZE.wieder] : [EH_SAETZE.gruss, EH_SAETZE.wahl]); this.gegruesst = true;
  }

  // ---- Übung (Nachricht 'eh'; null = beendet)
  zeigen(a) {
    if (!a) { this.a = null; this.vorher = null; if (this.ansicht !== 'menue') { this.fenster.hidden = true; this.ansicht = ''; this.mini = null; this.stimme?.stopp(); this.beiZu(); } this.beiUebung(null); return; }
    const alt = this.vorher, neuerFall = !alt || alt.nr !== a.nr || alt.stufe !== a.stufe;
    this.a = a; this.vorher = a; this.lokal = { zeit: a.zeit, t: performance.now() }; this.beiUebung(a);
    this.titel.textContent = `Erste Hilfe · ${a.stufeName}`; this.fenster.classList.toggle('seite', !a.ende);
    this.sprechen(a, alt, neuerFall);
    if (a.ende) { this.mini = null; this.nachbesprechung(a); this.oeffnen(); return; }
    const f = a.fall; this.ansicht = 'fall';
    if (neuerFall) { this.puppeWahl = (f.puppen?.length ?? 1) > 1 ? 1 : 0; this.knappGesagt = false; }
    if (f.mini && (!this.mini || this.mini.griff !== f.mini.griff)) this.miniStarten(f.mini); else if (!f.mini) this.mini = null;
    this.zeitAnzeige = el('span', { className: 'eh-zeit' }); this.zusatz.replaceChildren(el('br'), `Fall ${a.nr} von ${a.anzahl} · `, this.zeitAnzeige, a.lernen ? ' · Üben' : ` · Fehler ${a.fehler} / ${a.fehlerMax}`);
    this.zusatz.classList.toggle('viele', !a.lernen && a.fehler > a.fehlerMax);
    const lage = el('div', { className: 'eh-lage' }, el('b', { textContent: f.titel + ': ' }), f.lage);
    const tippG = new Set(f.tipp?.griffe ?? []);
    const verlauf = el('ol', { className: 'eh-verlauf' }, ...f.verlauf.map(v => el('li', { className: v.info ? 'info' : v.ok ? 'ok' : 'falsch' },
      v.info ? el('span', {}, '🔍 ', f.namen ? f.namen[v.p] + ' – ' : null, v.ort, ': ', v.text) : el('span', { textContent: (v.ok ? '✓ ' : '✗ ') + v.t }), !v.info && v.text ? el('small', { textContent: v.text }) : null)));
    const rechts = [lage];
    if (f.geloest) {
      const w = el('button', { type: 'button', className: 'eh-weiter', textContent: a.nr < a.anzahl ? 'Nächster Fall (Enter)' : 'Auswertung (Enter)' }); w.onclick = () => this.senden('ehWeiter');
      rechts.push(el('div', { className: 'eh-geloest' }, el('b', { textContent: '✓ Fall gelöst' }), el('p', { textContent: f.merke })), w);
      if (a.lernen) {
        const noch = el('button', { type: 'button', className: 'eh-klein', textContent: '↺ Fall wiederholen (W)' }); noch.onclick = () => this.senden('ehNochmal');
        const ende = el('button', { type: 'button', className: 'eh-klein', textContent: 'Üben beenden' }); ende.onclick = () => this.senden('ehLernEnde');
        rechts.push(el('div', { className: 'eh-leiste' }, noch, ende));
      }
    } else if (f.uebergabe) {
      rechts.push(el('div', { className: 'eh-uebergabe' }, el('b', { textContent: '🚑 Übergabe an den Rettungsdienst' }), el('p', { className: 'eh-hinweis', textContent: f.uebergabe.mist ? 'Schema MIST: Was ist passiert, Verletzungen, Zustand, Maßnahmen.' : 'Was sagst du dem Rettungsdienst?' }),
        el('div', { className: 'eh-griffe eins' }, ...f.uebergabe.wahl.map((w, i) => {
          const b = el('button', { type: 'button', className: 'eh-griff' + (w.falsch ? ' falsch' : '') + (f.tipp?.uebergabe === i ? ' tipp' : ''), disabled: w.falsch }, el('kbd', { textContent: TASTEN[i] }), el('span', { textContent: w.t }));
          b.onclick = () => this.senden('ehUebergabe', i); return b;
        }))));
    } else if (this.mini) rechts.push(this.mini.knoten);
    else {
      rechts.push(el('div', { className: 'eh-griffe' }, ...f.knoepfe.map((k, i) => {
        const b = el('button', { type: 'button', className: 'eh-griff' + (k.erledigt ? ' erledigt' : '') + (k.falsch ? ' falsch' : '') + (tippG.has(k.id) ? ' tipp' : ''), disabled: k.erledigt || k.falsch }, el('kbd', { textContent: TASTEN[i] ?? '' }), el('span', { textContent: k.t }));
        b.onclick = () => this.senden('ehGriff', k.id); return b;
      })));
      const vor = el('button', { type: 'button', className: 'eh-klein', textContent: '🔊 Antworten vorlesen (V)' }); vor.onclick = () => this.vorlesen();
      const leiste = el('div', { className: 'eh-leiste' }, vor);
      if (a.lernen) {
        const tipp = el('button', { type: 'button', className: 'eh-klein', textContent: '💡 Tipp (H)' }); tipp.onclick = () => this.senden('ehTipp');
        const noch = el('button', { type: 'button', className: 'eh-klein', textContent: '↺ Von vorn (W)' }); noch.onclick = () => this.senden('ehNochmal');
        leiste.append(tipp, noch);
      }
      rechts.push(leiste, el('p', { className: 'eh-hinweis eh-untersuchen', textContent: (f.puppen?.length ?? 1) > 1 ? '🔍 Klick auf einen Verwundeten untersucht ihn (Kopf, Brust, Bauch, Arme, Beine).' : '🔍 Klick auf den Verletzten untersucht ihn (Kopf, Brust, Bauch, Arme, Beine).' }));
    }
    rechts.push(verlauf);
    this.inhalt.replaceChildren(el('div', { className: 'eh-rechts' }, ...rechts));
    this.oeffnen(); this.uhrZeigen();
    this.karte.scrollTop = 0; verlauf.scrollTop = verlauf.scrollHeight; if (neuerFall) this.inhalt.scrollTop = 0;   // nicht scrollIntoView: das schöbe auch die Karte (overflow hidden) samt Kopfzeile weg
    if (f.geloest) this.inhalt.querySelector('.eh-weiter')?.focus();
  }
  // Was Jan zu einer neuen Nachricht sagt (alt = vorige Nachricht)
  sprechen(a, alt, neuerFall) {
    if (a.ende) { if (!alt?.ende) this.sag([a.ende.lernen ? EH_SAETZE.lernEnde : a.ende.bestanden ? EH_SAETZE.bestanden : EH_SAETZE.nicht]); return; }
    const f = a.fall; if (!f) return;
    if (neuerFall) {
      const vorweg = a.nr === 1 ? (a.lernen ? [EH_SAETZE.lernen, EH_SAETZE.koerper] : [EH_SAETZE.pruefung]) : [];
      this.sag([...vorweg, f.lage]); return;
    }
    const neu = f.verlauf.slice(alt.fall?.verlauf?.length ?? 0), teile = [];
    for (const v of neu) teile.push(...(v.info ? [v.ort, v.text] : v.ok ? [v.text || zufall(EH_SAETZE.richtig)] : [/^Zu früh/.test(v.text) ? EH_SAETZE.zuFrueh : v.text]));
    if (f.mini && !alt.fall?.mini) teile.push(f.mini.art === 'takt' ? EH_SAETZE.takt : EH_SAETZE.halten[f.mini.griff] ?? EH_SAETZE.halten.tq);
    if (f.uebergabe && !alt.fall?.uebergabe) teile.push(EH_SAETZE.uebergabe, ...(f.uebergabe.mist ? [EH_SAETZE.uebergabeMist] : []));
    if (f.geloest && !alt.fall?.geloest) teile.push(EH_SAETZE.geloest, f.merke);
    if (f.tipp && !alt.fall?.tipp) teile.push(EH_SAETZE.tipp);
    if (teile.length) this.sag(teile);
  }
  vorlesen() {
    const f = this.a?.fall; if (!f || f.geloest) return;
    this.sag(f.uebergabe ? f.uebergabe.wahl.filter(w => !w.falsch).map(w => w.t) : f.knoepfe.filter(k => !k.erledigt && !k.falsch).map(k => k.t));
  }
  // Untersuchen per Klick auf die Figur in der Szene (spiel.mjs: Raycast → ErsteHilfeStation.zoneBei)
  get untersuchbar() { const f = this.a?.fall; return this.offen && this.ansicht === 'fall' && !!f && !f.geloest && !f.mini && !f.uebergabe && !this.a.ende; }
  untersuchen(t) { if (t && this.untersuchbar) this.senden('ehKoerper', { zone: t.zone, p: t.p }); }
  // Schild am Mauszeiger über der Figur (t = { zone, p } oder null)
  zoneZeigen(t, x, y) {
    const zeigen = !!t && this.untersuchbar; this.zonenSchild.hidden = !zeigen; document.body.classList.toggle('eh-zeigt', zeigen);
    if (!zeigen) return;
    const n = this.a.fall.namen?.[t.p]; this.zonenSchild.textContent = `🔍 ${n ? n + ' – ' : ''}${ZONEN[t.zone] ?? t.zone}`;
    this.zonenSchild.style.left = `${x + 16}px`; this.zonenSchild.style.top = `${y + 12}px`;
  }
  // Mitte der freien Bildfläche neben dem Fenster in Bildkoordinaten (−1 … 1) – passt zu erstehilfe.css (#eh.seite)
  freiNdc() {
    const B = innerWidth, H = innerHeight;
    if (B < H && B <= 700) return { x: 0, y: 0.46 };   // hochkant: Leiste unten (46 vh)
    const breite = B <= 900 ? 0.44 * B : Math.min(430, 0.38 * B);
    return { x: -(breite + 10) / B, y: 0 };
  }
  uhrZeigen() {
    const a = this.a; if (!a || a.ende || !this.zeitAnzeige) return;
    const z = a.fall?.geloest ? this.lokal.zeit : this.lokal.zeit + (performance.now() - this.lokal.t) / 1000, rest = a.limit - z;
    if (a.lernen) { this.zeitAnzeige.textContent = '⏱ ohne Zeitgrenze'; return; }
    this.zeitAnzeige.textContent = `⏱ ${uhr(rest)}`; this.zeitAnzeige.classList.toggle('knapp', rest < 30);
    if (rest < 30 && rest > 0 && !this.knappGesagt && !a.fall?.geloest) { this.knappGesagt = true; this.sag([EH_SAETZE.knapp], false); }
  }

  // ---- Minispiele
  miniStarten(m) {
    const knoten = el('div', { className: 'eh-mini' });
    this.mini = { ...m, druckeSoll: m.druecke || EH.druecke, knoten, druecke: [], zyklus: 0, beatmet: 0, halten: false, wert: 0 };   // druecke: Zeitpunkte der Drücke
    if (m.art === 'takt') {
      const knopf = el('button', { type: 'button', className: 'eh-druck', textContent: 'DRÜCKEN' }), zahl = el('b', { className: 'eh-zahl' }), takt = el('div', { className: 'eh-takt' }), info = el('p', { className: 'eh-hinweis' });
      const beatmen = el('button', { type: 'button', className: 'eh-beatmen', textContent: 'Beatmen (B)', hidden: true });
      knopf.onpointerdown = e => { e.preventDefault(); this.druck(); }; beatmen.onclick = () => this.beatmen();
      Object.assign(this.mini, { knopf, zahl, takt, info, beatmen });
      knoten.append(el('div', { className: 'eh-mini-kopf' }, el('b', { textContent: 'Herzdruckmassage' }), zahl), el('div', { className: 'eh-mini-zeile' }, knopf, el('div', {}, info, takt)), beatmen);
      this.taktZeigen();
    } else {
      const knopf = el('button', { type: 'button', className: 'eh-halten', textContent: 'Halten (Leertaste)' }), balken = el('div', { className: 'eh-balken' }, el('i'));
      knopf.onpointerdown = e => { e.preventDefault(); knopf.setPointerCapture?.(e.pointerId); this.mini.halten = true; };
      knopf.onpointerup = knopf.onpointercancel = () => { if (this.mini) this.mini.halten = false; };
      Object.assign(this.mini, { knopf, balken });
      knoten.append(el('div', { className: 'eh-mini-kopf' }, el('b', { textContent: this.a?.fall?.knoepfe.find(k => k.id === m.griff)?.t ?? '' })), el('p', { className: 'eh-hinweis', textContent: EH_SAETZE.halten[m.griff] ?? EH_SAETZE.halten.tq }), knopf, balken);
    }
  }
  druck() {
    const m = this.mini; if (!m || m.art !== 'takt' || m.druecke.length >= m.druckeSoll) return;
    m.druecke.push(performance.now() / 1000); this.taktZeigen();
    if (m.druecke.length >= m.druckeSoll) { m.knopf.disabled = true; m.beatmen.hidden = false; m.beatmen.focus(); this.sag([EH_SAETZE.beatmen]); }
  }
  beatmen() {
    const m = this.mini; if (!m || m.art !== 'takt' || m.druecke.length < m.druckeSoll) return;
    if (++m.beatmet < 2) { m.beatmen.textContent = 'Noch einmal beatmen (B)'; return; }
    m.alle = (m.alle ?? []).concat([m.druecke]); m.zyklus++;
    if (m.zyklus >= m.zyklen) { this.miniFertig(); return; }
    m.druecke = []; m.beatmet = 0; m.knopf.disabled = false; m.beatmen.hidden = true; m.beatmen.textContent = 'Beatmen (B)'; this.taktZeigen();
  }
  taktZeigen() {
    const m = this.mini;
    const d = m.druecke, ab = d.slice(1).map((t, i) => t - d[i]).slice(-4), rate = ab.length ? Math.round(60 / (ab.reduce((s, x) => s + x, 0) / ab.length)) : 0;
    m.zahl.textContent = `${d.length} / ${m.druckeSoll}` + (m.zyklen > 1 ? ` · Durchgang ${m.zyklus + 1} von ${m.zyklen}` : '');
    m.info.textContent = d.length < 2 ? 'Leertaste oder Knopf im Takt: 100–120 pro Minute, etwa wie „Stayin’ Alive“.' : `Takt: ${rate} pro Minute`;
    m.info.className = 'eh-hinweis' + (d.length >= 2 ? (rate >= EH.taktMin && rate <= EH.taktMax ? ' gut' : ' schlecht') : '');
    const pos = Math.max(0, Math.min(1, (rate - 60) / 120));   // 60 … 180 pro Minute
    m.takt.replaceChildren(el('i'), Object.assign(el('s'), { style: `left:${pos * 100}%`, hidden: d.length < 2 }));
  }
  miniFertig() {
    const m = this.mini; if (!m) return;
    if (m.art === 'takt') {
      const ab = m.alle.flatMap(d => d.slice(1).map((t, i) => t - d[i])), mittel = ab.reduce((s, x) => s + x, 0) / Math.max(1, ab.length);
      this.senden('ehMini', { rate: Math.round(60 / Math.max(0.05, mittel)), anteil: ab.filter(x => x >= TAKT_TOL[0] && x <= TAKT_TOL[1]).length / Math.max(1, ab.length) });
    } else this.senden('ehMini', { fertig: true });
    m.fertig = true;
  }

  // je Bild: Uhr, Halten-Balken
  aktualisieren(dt) {
    if (!this.offen) return;
    this.uhrZeigen();
    const m = this.mini; if (!m || m.art !== 'halten' || m.fertig) return;
    m.wert = m.halten ? Math.min(1, m.wert + dt / Math.max(0.5, m.dauer)) : 0;   // loslassen = von vorn
    m.balken.firstChild.style.width = `${m.wert * 100}%`; m.knopf.classList.toggle('aktiv', m.halten);
    if (m.wert >= 1) this.miniFertig();
  }

  // ---- Nachbesprechung
  nachbesprechung(a) {
    this.ansicht = 'ende'; const e = a.ende;
    this.zusatz.textContent = ' · Nachbesprechung';
    const link = f => (a.wiki ? el('a', { href: `${a.wiki}/doku.php?id=${encodeURIComponent(f.seite)}${f.anker ? '#' + f.anker : ''}`, target: '_blank', rel: 'noopener', textContent: 'Im Wiki nachlesen' }) : null);
    const faelle = e.faelle.map(f => el('section', { className: 'eh-fall' },
      el('h3', { textContent: f.titel + (f.fehler.length ? ` – ${f.fehler.length} Fehler` : ' – fehlerfrei') }),
      f.fehler.length ? el('ul', { className: 'eh-fehler' }, ...f.fehler.map(x => el('li', {}, el('b', { textContent: '✗ ' + x.griff + ': ' }), x.text))) : null,
      el('p', { className: 'eh-richtig', textContent: 'Richtig: ' }, el('ol', {}, ...f.folge.map(s => el('li', { textContent: s })))),
      f.uebergabe ? el('p', { className: 'eh-richtig' }, el('b', { textContent: 'Übergabe: ' }), f.uebergabe) : null,
      el('p', { className: 'eh-merke' }, el('b', { textContent: 'Merke: ' }), f.merke, ' ', link(f))));
    const nochmal = el('button', { type: 'button', textContent: 'Zur Stufenwahl' }); nochmal.onclick = () => { this.senden('ehZu'); this.a = null; this.vorher = null; this.senden('ehMenue'); };
    const zu = el('button', { type: 'button', textContent: 'Schließen' }); zu.onclick = () => this.schliessen();
    this.inhalt.replaceChildren(
      el('p', { className: 'eh-ergebnis ' + (e.bestanden || e.lernen ? 'gut' : 'schlecht'), textContent: e.lernen ? (e.grund ? `Übung beendet – ${e.grund}` : 'Übung beendet') : e.bestanden ? `Bestanden – Stufe ${a.stufeName}` : `Nicht bestanden${e.grund ? ' – ' + e.grund : ''}` }),
      el('p', { textContent: e.lernen ? `Zeit ${uhr(e.zeit)} · Fehler ${e.fehler} – geübt wird ohne Wertung.` : `Zeit ${uhr(e.zeit)} (erlaubt ${uhr(a.limit)}) · Fehler ${e.fehler} (erlaubt ${a.fehlerMax})` + (e.bestanden && a.stufe < 4 ? ' · Die nächste Stufe ist frei.' : '') }),
      ...faelle, el('div', { className: 'eh-knoepfe' }, nochmal, zu));
    this.inhalt.scrollTop = 0;
  }

  // Tasten, solange das Fenster offen ist (vor der Spielsteuerung)
  taste(e) {
    if (!this.offen || e.repeat && e.code !== 'Space') return;
    if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
    const weg = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.code === 'Escape') { weg(); this.schliessen(); return; }
    const f = this.a?.fall;
    if (this.mini && !this.mini.fertig) {
      if (e.code === 'Space') { weg(); if (e.repeat) return; if (this.mini.art === 'takt') this.druck(); else this.mini.halten = true; return; }
      if (e.code === 'KeyB' && this.mini.art === 'takt') { weg(); this.beatmen(); return; }
      weg(); return;
    }
    if (this.ansicht === 'fall' && f) {
      if (e.code === 'Enter' && f.geloest) { weg(); this.senden('ehWeiter'); return; }
      if (e.code === 'KeyV') { weg(); this.vorlesen(); return; }
      if (e.code === 'KeyH' && this.a.lernen) { weg(); this.senden('ehTipp'); return; }
      if (e.code === 'KeyW' && this.a.lernen && !f.mini) { weg(); this.senden('ehNochmal'); return; }
      const i = TASTEN.indexOf(e.key);
      if (i >= 0 && f.uebergabe) { weg(); const w = f.uebergabe.wahl[i]; if (w && !w.falsch) this.senden('ehUebergabe', i); return; }
      if (i >= 0 && !f.geloest) { weg(); const k = f.knoepfe[i]; if (k && !k.erledigt && !k.falsch) this.senden('ehGriff', k.id); return; }
    }
    if (this.ansicht === 'menue') {
      if (/^[1-4]$/.test(e.key)) { weg(); this.inhalt.querySelectorAll('.eh-stufe')[Number(e.key) - 1]?.querySelector('.eh-start:not(.lernen):not(:disabled)')?.click(); return; }
      if (e.target?.tagName === 'SELECT') return;
      if (e.code === 'KeyL') { weg(); this.inhalt.querySelector('.eh-start.lernen')?.click(); return; }
    }
    if (['Enter', 'Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) return;   // Knöpfe im Fenster bedienen
    weg();   // sonst nichts ans Spiel durchreichen (Laufen, Schießen …)
  }
}
