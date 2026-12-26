// HUD (Waffenleiste, Fadenkreuz, Treffermarker, Nachladebalken, FPS, Ping, Spielerzahl, Zombies, Rennen, Quellenangabe), Lebensbalken, roter Rand bei Treffern, Am-Boden-/Wiederbeleben-Anzeige, Meldungen
// und Menü (Kamera, Grafik) als DOM-Elemente.
import { WAFFEN, UNTERLAUF, FOV_NORMAL } from '../gemeinsam/waffen.mjs';
import { iconHtml } from './ding_icons.mjs';
import { krieg } from './spielart.mjs';
import { KAMERAS } from './kamera.mjs';
import { QUALITAET } from './einstellungen.mjs';
import { MIKRO_ARTEN } from './sprache.mjs';
import { restText } from '../gemeinsam/ansteckung.mjs';
import { hinweisUmschreiben } from './tastenbelegung.mjs';

const $ = id => document.getElementById(id);

export class Hud {
  constructor(einst, { beiAenderung, beiWeiter }) {
    this.einst = einst; this.fps = 0; this.n = 0; this.t = 0;
    const kam = $('menu-kamera'), qual = $('menu-qualitaet');
    kam.innerHTML = Object.entries(KAMERAS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
    qual.innerHTML = '<option value="auto">Automatisch</option>' + Object.keys(QUALITAET).filter(k => (k !== 'ultra' && k !== 'eigene') || !matchMedia('(pointer: coarse)').matches).map(k => `<option value="${k}">${k === 'eigene' ? 'Eigene Einstellung' : k[0].toUpperCase() + k.slice(1)}</option>`).join('');
    kam.value = einst.kamera; qual.value = einst.qualitaet;
    kam.onchange = () => beiAenderung('kamera', kam.value);
    qual.onchange = () => beiAenderung('qualitaet', qual.value);
    const rate = $('menu-bildrate'); if (rate) { rate.value = String(einst.bildrate ?? 0); rate.onchange = () => beiAenderung('bildrate', Number(rate.value)); }   // 0.99.35
    const abst = $('menu-abstand'), laut = $('menu-laut');
    abst.value = einst.abstand; laut.value = einst.lautstaerke;
    abst.oninput = () => beiAenderung('abstand', Number(abst.value)); laut.oninput = () => beiAenderung('lautstaerke', Number(laut.value));
    const maus = $('menu-maus'), mausY = $('menu-mausy');
    maus.value = einst.maus; mausY.checked = !!einst.mausYInvert;
    maus.oninput = () => beiAenderung('maus', Number(maus.value)); mausY.onchange = () => beiAenderung('mausYInvert', mausY.checked);
    // 0.13.0: Mikrofon, Stimmen, Touch (Auswahl oder Schieber → beiAenderung(schlüssel, wert))
    $('menu-mikro').innerHTML = Object.entries(MIKRO_ARTEN).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
    for (const [id, k, zahl] of [['menu-mikro', 'mikro'], ['menu-stimmen', 'stimmen', 1], ['menu-laut-musik', 'lautMusik', 1], ['menu-laut-regen', 'lautRegen', 1], ['menu-laut-rede', 'lautRede', 1], ['menu-laut-radio', 'lautRadio', 1], ['menu-laut-ansagen', 'lautAnsagen', 1], ['menu-touch', 'touch'], ['menu-touchgroesse', 'touchGroesse', 1], ['menu-touchdeck', 'touchDeckkraft', 1], ['menu-touchhilfe', 'touchZielhilfe'], ['menu-kartenbild', 'kartenbild'], ['menu-kartendeck', 'kartenDeck', 1], ['menu-funk', 'funk'], ['menu-tonmodus', 'tonModus']]) {
      const el = $(id); el.value = einst[k]; el[zahl && el.tagName !== 'SELECT' ? 'oninput' : 'onchange'] = () => beiAenderung(k, zahl ? Number(el.value) : el.value);
    }
    for (const [id, k] of [['menu-radioan', 'radioAn'], ['menu-ansagenan', 'ansagenAn'], ['menu-tipps', 'tipps'], ['menu-fundauto', 'fundAuto'], ['menu-autonehmen', 'autoNehmen'], ['menu-autozugang', 'autoZugang'], ['menu-vollbild', 'vollbild'], ['menu-touchfeuer2', 'touchFeuerLinks'], ['menu-touchauto', 'touchAutoFeuer'], ['menu-kanten', 'kantenTouch']]) { const el = $(id); el.checked = !!einst[k]; el.onchange = () => beiAenderung(k, el.checked); }
    this.sprachText = '';
    $('menu-weiter').onclick = beiWeiter; this.abst = abst;
    this.kam = kam; this.qual = qual; this.meldungT = null;
  }
  // Lebensbalken + Am-Boden-Anzeige. i: { lp, unten, rest, frage, hilfe (0–100) }
  leben(i) {
    $('lp').hidden = false; $('lp-fuell').style.width = i.lp + '%'; $('lp-text').textContent = Math.round(i.lp);
    $('unten').hidden = !i.unten;
    // Ansteckung (Paket D): grünlicher Bildrand, der mit der Zeit stärker wird, und Anzeige mit Restzeit
    const inf = i.infekt > 0 && !i.unten; $('gruenrand').style.opacity = inf ? String(Math.min(0.9, 0.35 + 0.55 * Math.max(0, 1 - i.infekt / 1800))) : '0';
    $('infekt').hidden = !inf; if (inf) $('infekt-zeit').textContent = restText(i.infekt);
    if (i.unten) { $('unten-text').textContent = (this.todesUrsache ? `Todesursache: ${this.todesUrsache} · ` : '') + (i.hilfe > 0 ? 'Wird wiederbelebt …' : `Ein Mitspieler mit großem Medikit kann dich wiederbeleben (E halten)${i.frage ? '' : ` · Neustart am Safehouse wählbar in ${i.rest} s`}`); $('unten-fuell').style.width = i.hilfe + '%'; }
  }
  // Hinweis „E halten: <Name> wiederbeleben“ mit Fortschritt (null = ausblenden); medikit = man trägt ein großes Medikit
  helfenHinweis(h, medikit) {
    $('helfen').hidden = !h;
    if (h) { $('helfen-text').textContent = medikit ? `E halten: ${h.name} wiederbeleben (kostet 1 großes Medikit)` : `${h.name} liegt am Boden – du brauchst ein großes Medikit`; $('helfen-fuell').style.width = h.hilfe + '%'; }
  }
  // Waffenleiste: inv = { a (aktiv: 0 Nahkampf/Faust, 1/2 Schusswaffe), p: [[art, mag] | null, null], nk (Nahkampfwaffe | null), m: { art: Vorrat } } (Nachricht 'waffen').
  // Tasten: 1 = Platz 1, 2 = Platz 2, 3 = Nahkampf.
  waffen(inv, namen) {
    $('waffenhud').hidden = false;
    const nameVon = p => (p ? namen[p[2] ? UNTERLAUF[p[0]] : p[0]] : '–');   // 25.12. p[2]: Granatwerfer unter dem Lauf an
    const t = [['1', nameVon(inv.p[0]), !!inv.p[0], inv.a === 1], ['2', nameVon(inv.p[1]), !!inv.p[1], inv.a === 2], ['3', inv.nk ? namen[inv.nk] : 'Faust', true, inv.a === 0]];
    $('plaetze').innerHTML = t.map(([k, n, da, an]) => `<span class="platz${an ? ' aktiv' : ''}${da ? '' : ' leer'}" data-n="${k === '3' ? 0 : k}">${k} ${n}</span>`).join('');   // data-n: Waffenplatz zum Antippen (Touch)
    if (inv.he) $('plaetze').innerHTML += `<span class="platz weste${inv.he[1] <= 0 ? ' leer' : ''}" title="Helm: Haltbarkeit">🪖 ${inv.he[1]}</span>`;   // 0.93.0
    if (inv.fk) $('plaetze').innerHTML += `<span class="platz funkplatz" title="${inv.fk === 'kampfheadset' ? 'Kampf-Headset angelegt (Funk + Gehörschutz)' : 'Funkgerät angelegt (nur Funk)'}">${iconHtml(inv.fk, 20)}</span>`;   // 0.99.147 welches Funkgerät wirkt
    if (inv.we) $('plaetze').innerHTML += `<span class="platz weste${inv.we[1] <= 0 ? ' leer' : ''}" title="${inv.we[1] <= 0 ? 'Weste kaputt' : 'Weste: Haltbarkeit'}">🦺 ${inv.we[1]}</span>`;   // 0.75: getragene Weste mit Haltbarkeit
    const roh = inv.a ? inv.p[inv.a - 1] : null, uw = UNTERLAUF[roh?.[0]], a = roh && uw && roh[2] ? [uw, roh[3]] : roh, neben = !uw ? '' : roh[2] ? ` <small class="neben">${roh[1]} / ${inv.m[WAFFEN[roh[0]].munition] ?? 0}</small>` : ` <small class="neben">GP ${(roh[3] ?? 0) + (inv.m[WAFFEN[uw].munition] ?? 0)}</small>`, m = $('munition');   // 25.12. neben: der andere Teil der AK mit GP-30
    m.hidden = !a; if (a) { m.className = (this.laedt ? 'laedt' : a[1] === 0 ? 'leer' : '') + (m.classList.contains('geladen') ? ' geladen' : ''); m.innerHTML = `${a[1]} <small>/ ${inv.m[WAFFEN[a[0]]?.munition] ?? 0}</small>${neben}`; }
  }
  fadenkreuz(sichtbar, streuPx, striche = true, ab = null) {   // ab: { x, y } rad, 26.12. wandert ohne Zielen (client/schwanken.mjs)
     const f = $('fadenkreuz'); f.hidden = !sichtbar; f.classList.toggle('ohne', !striche); f.classList.toggle('fein', striche === 'fein'); if (!sichtbar) return; f.style.setProperty('--streu', Math.round(Math.max(4, streuPx)) + 'px');
    const p = ab && striche ? innerHeight / 2 / Math.tan(FOV_NORMAL * Math.PI / 360) : 0; f.style.transform = p ? `translate(${(Math.tan(ab.x) * p).toFixed(1)}px, ${(-Math.tan(ab.y) * p).toFixed(1)}px)` : '';
  }
  // Treffermarker: kopf = rot, tot = gelb und länger sichtbar
  marker(kopf, tot) {
    this.markerZahl = (this.markerZahl ?? 0) + 1; const m = $('marker'); m.className = 'an' + (tot ? ' tot' : kopf ? ' kopf' : '');
    clearTimeout(this.markerT); this.markerT = setTimeout(() => { m.classList.add('aus'); m.classList.remove('an'); }, tot ? 350 : 180);
  }
  // 9.12. Gregor: kein Balken mehr – während des Nachladens pulsiert die Munitionsanzeige (Klasse laedt), am Ende blitzt sie kurz auf (geladen); anteil null = nicht mehr am Laden
  nachladen(anteil) {
    const m = $('munition'), war = !!this.laedt; this.laedt = anteil !== null;
    if (this.laedt) { m.classList.remove('geladen', 'leer'); m.classList.add('laedt'); return; }
    m.classList.remove('laedt');
    if (war) { m.classList.add('geladen'); clearTimeout(this.geladenT); this.geladenT = setTimeout(() => m.classList.remove('geladen'), 350); }
  }
  kistenHinweis(text) { const k = $('kistenhinweis'); k.hidden = !text; if (text) k.textContent = hinweisUmschreiben(text); }
  treffer() { const r = $('rand'); r.classList.add('an'); requestAnimationFrame(() => requestAnimationFrame(() => r.classList.remove('an'))); }
  meldung(text) { const m = $('meldung'); m.textContent = text; m.hidden = false; clearTimeout(this.meldungT); this.meldungT = setTimeout(() => { m.hidden = true; }, 4000); }
  menue(an) { $('menu').hidden = !an; }
  menueOffen() { return !$('menu').hidden; }
  kameraAnzeigen(k) { this.kam.value = k; }
  // Sprach-Anzeige: Mikrofonknopf (sendet/spricht/stumm/Funk) und Liste der hörbaren Sprecher. s: Stand aus client/sprache.mjs (beiStand)
  sprache(s) {
    const text = JSON.stringify(s); if (text === this.sprachText) return; this.sprachText = text;
    const k = $('sprachknopf'); k.hidden = !s.an;
    k.className = (s.sendet ? 'sendet' : s.mikroArt === 'taste' && !s.mikroFehler ? 'bereit' : 'stumm') + (s.spricht ? ' spricht' : '') + (s.funk ? ' funk' : '');
    k.textContent = s.mikroArt === 'taste' ? 'Sprechen' : 'Mikro';
    k.title = (s.mikroFehler ? 'Kein Mikrofon' : s.mikroArt === 'taste' ? 'Halten zum Sprechen (T)' : s.mikroArt === 'aus' ? 'Mikrofon aus – antippen schaltet ein' : 'Mikrofon an – antippen schaltet stumm')
      + (s.funk ? ' · Funkgerät: mit anderen Funkgeräten über jede Entfernung' : '') + (s.serverWeg.length ? ' · über den Server: ' + s.serverWeg.join(', ') : '');
    $('sprecher').replaceChildren(...s.sprecher.map(p => { const e = document.createElement('span'); e.textContent = (p.funk ? 'Funk · ' : '') + p.name + ' spricht'; if (p.funk) e.className = 'funk'; return e; }));
  }
  mikroAnzeigen(art) { $('menu-mikro').value = art; }
  // dt in s; daten: { ping, spieler, zombies, rennen, kamera }
  aktualisieren(dt, d) {
    this.n++; this.t += dt;
    if (this.t < 0.5) return;
    this.fps = this.n / this.t; this.n = 0; this.t = 0;
    // Handy: nur das Nötigste in zwei kurzen Zeilen, damit der Kasten nicht in die Karte und die Knöpfe ragt
    if (d.touch && matchMedia('(max-height: 520px), (max-width: 640px)').matches) $('hud').textContent = `FPS ${this.fps.toFixed(0)} · ${d.ping} ms\nSpieler ${d.spieler}${krieg() ? '' : ` · Zombies ${d.zombies}`}`;
    else $('hud').textContent = `FPS ${this.fps.toFixed(0)}${d.grafik ? ' (' + d.grafik + ')' : ''}  ·  Ping ${d.ping} ms  ·  Spieler ${d.spieler}${krieg() ? '' : `  ·  Zombies ${d.zombies}`}\nRennen: ${d.rennen}  ·  Kamera: ${d.kamera}${d.touch ? '' : '  ·  V = Kamera, Esc = Menü'}`;
  }
}
