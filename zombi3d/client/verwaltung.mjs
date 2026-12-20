// Verwaltungsseite (verwaltung.html): baut alle Felder aus der Beschreibung des Servers (GET verwaltung/api: gruppen, levelFelder, levelKatalog, zombieArten)
// und speichert jede Änderung sofort (POST verwaltung/api mit Teilwerten; der Server bereinigt und wendet sie ohne Neustart an).
// Läuft unter dem HA-Ingress-Pfad: nur relative Adressen, keine Importe aus ../gemeinsam (das läge außerhalb des Ingress-Pfads).
import { sprache, spracheMerken } from './sprachstart.mjs';   // 0.99.39: zuerst – Wörterbuch laden, Übersetzung einhaken
import { tonProbe, probeLaut, dateiAdresse, ersatzAdresse } from './verwaltung_tonprobe.mjs';
import { MITGELIEFERT, istMitgeliefert } from '../gemeinsam/toene.mjs';
const $ = id => document.getElementById(id);
const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };
let lage = null, levelId = null, standT = 0;

function stand(text, art = '') { const s = $('stand'); s.textContent = text; s.className = art; clearTimeout(standT); if (art === 'ok') standT = setTimeout(() => { s.textContent = ''; }, 2500); }

async function holen() {
  const r = await fetch('verwaltung/api', { cache: 'no-store' });
  if (r.status === 403) { $('gesperrt').hidden = false; for (const s of document.querySelectorAll('main section')) s.hidden = true; document.querySelector('nav').hidden = true; throw new Error('gesperrt'); }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
async function senden(teil) {
  stand('Speichere …');
  try {
    const r = await fetch('verwaltung/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(teil) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    lage = await r.json(); zeigen(); stand('Gespeichert ✓', 'ok');
  } catch (e) { stand('Nicht gespeichert: ' + e.message, 'fehler'); }
}

const zahlText = v => String(Math.round(v * 100) / 100).replace('.', ',');
// Ein Feld (Zahl oder Schalter): lesen = () => aktueller Wert, vorgabe = () => Vorgabewert, schreiben(wert) sendet die Änderung
// 0.60.0 Helden an- und abwählen: Karten mit Häkchen, Bild und Name (wie bei den Zombie-Arten)
function heldenKarten(karte, felder) {
  const raster = el('div', { className: 'arten' }), zaehler = el('small'), an = f => lage.einstellungen.helden[f.k] !== false;
  const setzeAlle = w => senden({ helden: Object.fromEntries(felder.map(f => [f.k, w])) });
  const alle = el('button', { type: 'button', textContent: 'Alle' }), keine = el('button', { type: 'button', textContent: 'Keine' });
  alle.onclick = () => setzeAlle(true); keine.onclick = () => setzeAlle(false);
  for (const f of felder) {
    const haken = el('input', { type: 'checkbox', id: 'held-' + f.held });
    const bild = el('img', { src: `modelle/vorschau/held_${f.held}.webp`, alt: '', width: 88, height: 110, loading: 'lazy' }); bild.onerror = () => { bild.style.visibility = 'hidden'; };
    const k = el('label', { className: 'art', htmlFor: haken.id }, haken, bild, el('span', { className: 'name', textContent: f.name }));
    haken.onchange = () => senden({ helden: { [f.k]: haken.checked } });
    k.zeigen = () => { haken.checked = an(f); k.classList.toggle('an', an(f)); };
    raster.append(k); bauteile.push(k);
  }
  zaehler.zeigen = () => { const n = felder.filter(an).length; zaehler.textContent = n ? `${n} von ${felder.length}` : 'keiner gewählt – dann werden alle angeboten'; }; bauteile.push(zaehler);
  karte.append(el('h3', {}, 'In der Heldenwahl angeboten ', zaehler, alle, keine), raster);
}
function feldBauen(f, id, lesen, vorgabe, schreiben) {
  const kiste = el('div', { className: 'feld' }), marke = el('label', { htmlFor: id, textContent: f.name });
  const zurueck = el('button', { type: 'button', className: 'vorgabe', textContent: '↺', title: 'Vorgabe' });
  let eingabe;
  if (f.bool) {
    eingabe = el('input', { type: 'checkbox', id });
    eingabe.onchange = () => schreiben(eingabe.checked);
  } else if (f.wahl) {   // Auswahl (Schussgeräusch): Ton-Ids aus der Beschreibung des Servers
    eingabe = el('select', { id }, ...[...(f.optionen ?? lage.schussTonAuswahl)].sort((x, y) => x.name.localeCompare(y.name, 'de')).map(t => el('option', { value: t.id, textContent: t.name })));
    eingabe.onchange = () => schreiben(eingabe.value);
  } else if (f.text) {   // Webadresse (der Server nimmt nur http/https an, sonst leer)
    eingabe = el('input', { type: 'url', id, maxLength: 200, placeholder: 'https://…', autocomplete: 'off', spellcheck: false });
    eingabe.onchange = () => schreiben(eingabe.value.trim());
    kiste.classList.add('breit');
  } else if (f.regler) {   // Schieber (Schrittweite f.regler); der Wert steht daneben, gesendet wird beim Loslassen
    eingabe = el('input', { type: 'range', id, min: f.min, max: f.max, step: f.regler });
    eingabe.oninput = () => { eingabe.nextElementSibling.textContent = `${zahlText(Number(eingabe.value))} ${f.einheit ?? ''}`; };
    eingabe.onchange = () => schreiben(Number(eingabe.value));
  } else {
    eingabe = el('input', { type: 'number', id, min: f.min, max: f.max, step: 'any', inputMode: 'decimal' });
    eingabe.onchange = () => { const n = Number(eingabe.value); if (eingabe.value.trim() === '' || !Number.isFinite(n)) { eingabe.value = lesen(); return; } schreiben(Math.min(f.max, Math.max(f.min, n))); };
  }
  zurueck.onclick = () => schreiben(vorgabe());
  // 0.99.40 Hilfetext und Bereich als eigene Teile: zusammen in einem Text zerlegte die englische Fassung ihn an „oder“ oder „2–4“ falsch (client/uebersetzung.mjs)
  const teile = [f.hilfe, f.bool || f.text || f.wahl ? null : `${zahlText(f.min)}–${zahlText(f.max)}${f.einheit ? ' ' + f.einheit : ''}, Vorgabe ${zahlText(f.vor)}`].filter(Boolean);
  const hilfe = teile.flatMap((t, i) => (i ? [el('span', { textContent: ' · ' }), el('span', { textContent: t })] : [el('span', { textContent: t })]));
  kiste.append(marke, el('span', { className: 'eingabe' }, eingabe, el('span', { className: 'einheit', textContent: f.bool || f.text || f.wahl ? '' : f.einheit ?? '' })), zurueck, el('small', {}, ...hilfe));
  kiste.zeigen = () => {
    const w = lesen(), v = vorgabe();
    if (f.bool) eingabe.checked = !!w; else if (f.wahl) eingabe.value = w; else if (document.activeElement !== eingabe) eingabe.value = typeof w === 'number' ? Math.round(w * 1000) / 1000 : w;
    if (f.regler) eingabe.nextElementSibling.textContent = `${zahlText(Number(eingabe.value))} ${f.einheit ?? ''}`;
    zurueck.setAttribute('aria-label', `${f.name}: Vorgabe ${f.bool ? (v ? 'an' : 'aus') : f.text || f.wahl ? (v || 'leer') : zahlText(v)} wiederherstellen`);
    kiste.classList.toggle('geaendert', w !== v); zurueck.disabled = w === v;
  };
  return kiste;
}

// ---- Hörprobe (E16): Knopf ▶/■ je Ton ----
const probe = tonProbe({ beiStand: () => { for (const k of document.querySelectorAll('button.hoer')) k.zeigeStand(); }, beiFehler: t => stand(t, 'fehler') });
function hoerKnopf(key, name, adresse, laut, { fehlt = false, eigen = true } = {}) {
  const k = el('button', { type: 'button', className: 'hoer', disabled: fehlt }); k.dataset.key = key;
  k.zeigeStand = () => { const an = probe.aktiv === key; k.textContent = an ? '■' : '▶'; k.title = an ? 'Stopp' : 'Anhören'; k.setAttribute('aria-label', `${name} ${an ? 'stoppen' : 'anhören'}`); k.setAttribute('aria-pressed', String(an)); };
  k.onclick = () => { const a = typeof adresse === 'function' ? adresse() : adresse; if (!a) { stand('Keine Adresse eingetragen', 'fehler'); return; } probe.umschalten(key, a, laut, eigen); };
  k.zeigeStand(); return k;
}
const gruppenLaut = (id, laut) => probeLaut(id, laut, lage.einstellungen.ton);
// Anzeigename einer Tondatei (der Dateiname selbst wird nirgends gezeigt); Listen sortiert nach diesem Namen
const anzeige = d => lage.tonNamen?.[d] ?? 'Unbenannter Ton';
const nachName = (a, b) => anzeige(a).localeCompare(anzeige(b), 'de');
// Der Anzeigename ist zugleich das Feld zum Umbenennen (neben ▶ und Häkchen): leer abschicken = Vorgabe zurück; wirkt überall, wo die Datei vorkommt
const ankreuz = (d, an) => { const h = el('input', { type: 'checkbox', checked: an }); h.setAttribute('aria-label', anzeige(d)); return h; };
function namensFeld(d, fehlt = false) {
  const feld = el('input', { type: 'text', className: 'tonname', maxLength: 60, value: anzeige(d), autocomplete: 'off', spellcheck: false, title: fehlt ? 'Datei fehlt im Asset-Ordner (Anzeigenamen trotzdem ändern)' : 'Anzeigenamen ändern (leer = Vorgabe)' });
  feld.setAttribute('aria-label', `Anzeigenamen von „${anzeige(d)}“ ändern`);
  feld.onchange = () => senden({ tonNamen: { [d]: feld.value.trim() || null } });
  const zurueck = el('button', { type: 'button', className: 'vorgabe', textContent: '↺', title: 'Namen auf Vorgabe zurücksetzen' });
  zurueck.setAttribute('aria-label', `Namen von „${anzeige(d)}“ auf Vorgabe zurücksetzen`);
  zurueck.disabled = !lage.einstellungen.tonNamen?.[d];
  zurueck.onclick = () => senden({ tonNamen: { [d]: null } });
  return el('span', { className: 'umben' }, feld, ...(fehlt ? [el('small', { className: 'fehlt', textContent: 'fehlt' })] : []), zurueck);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) probe.stopp(); });
addEventListener('pagehide', () => probe.stopp());

const bauteile = [];   // alles mit .zeigen()
// 0.69.0 Spielart: zentraler Schalter in der Kopfzeile. Der Server liefert nur die Felder der gewählten Art; nach dem Wechsel lädt die Seite neu
let gebaut = null;
const imKrieg = () => gebaut === 'gefecht';
const zombieDatei = d => imKrieg() && /zombie/i.test(anzeige(d));   // Dateien mit Zombie-Geräuschen gibt es im Krieg nicht zur Auswahl (eine getroffene Wahl bleibt gespeichert)
function spielartBauen() {
  gebaut = lage.spielart ?? 'zombies';
  document.body.classList.toggle('krieg', imKrieg());
  const sa = document.getElementById('spielart'); if (sa) sa.hidden = !!lage.pc;   // 18.12. PC-Fassung: nur Gefecht
  if (lage.pc) {   // 18.12. PC-Fassung: was am eigenen PC nichts bringt (Zugangscode, Konten, Superuser, STUN/TURN, Live-Radio, Musik aus /share, Add-on-Hinweise)
    const weg = [document.querySelector('[data-seite="zugang"]'), document.getElementById('seite-zugang'), ...['ice-text', 'radio-felder', 'musikwahl'].map(i => document.getElementById(i)?.closest('.karte'))];
    for (const e of weg) if (e) e.style.display = 'none';
    for (const p of document.querySelectorAll('#seite-spiel p')) if (/Port 8776|\/data\//.test(p.textContent) && !p.querySelector('button, a')) p.style.display = 'none';
  }
  if (imKrieg()) { document.title = 'Gefecht3D – Verwaltung'; for (const e of document.querySelectorAll('[data-krieg]')) e.textContent = e.dataset.krieg; }
  for (const k of document.querySelectorAll('#spielart button')) {
    k.setAttribute('aria-pressed', String(k.dataset.art === gebaut));
    k.onclick = () => { if (k.dataset.art !== gebaut) senden({ spielart: { art: k.dataset.art } }); };   // alle Spieler fliegen raus, ein neues Spiel beginnt
  }
}
function bauen() {
  spielartBauen();
  // 0.62.0 Schnellschalter in der Kopfzeile: bleiben die Zombies tagsüber im Haus (Tagruhe im aktiven Level)? Wirkt sofort, Dösende wachen beim Ausschalten auf
  const haus = $('haus-schalter'), drin = () => !!lage.einstellungen.zombies.level[lage.einstellungen.level].tagruhe;
  haus.onclick = () => senden({ zombies: { level: { [lage.einstellungen.level]: { tagruhe: !drin() } } } });
  bauteile.push({ zeigen() { haus.setAttribute('aria-pressed', drin()); haus.textContent = `🏠 Zombies tagsüber im Haus: ${drin() ? 'AN' : 'AUS'}`; } });
  // Level-Auswahl
  const wahl = $('levelwahl');
  for (const k of lage.levelKatalog) wahl.append(el('option', { value: k.id, textContent: `${k.nr} · ${k.name}` }));
  levelId = lage.einstellungen.level; wahl.value = levelId;
  wahl.onchange = () => { levelId = wahl.value; zeigen(); };
  // 19.12. Gregor: „ich kann nicht auf Königsdorf umschalten, es springt immer wieder zurück“ – die Liste wählt nur, welches Level bearbeitet wird; aktiv wird es hier (gilt nach dem Neustart des Add-ons, server/index.mjs)
  $('level-aktivieren').onclick = () => { const k = lage.levelKatalog.find(q => q.id === levelId); if (k && confirm(`„${k.name}“ als aktives Level setzen?\n\nEs gilt nach einem Neustart des Add-ons (Home Assistant → Einstellungen → Add-ons → Gefecht3D → Neu starten). Bis dahin läuft das bisherige Level weiter.`)) senden({ level: levelId }); };
  const lv = () => lage.einstellungen.zombies.level[levelId], lvVor = () => lage.vorgaben.zombies.level[levelId];
  const levelTeil = teil => ({ zombies: { level: { [levelId]: teil } } });
  for (const f of lage.levelFelder) { if (f.titel) $('level-felder').append(el('h3', { className: 'voll', textContent: f.titel }));   // Zwischenüberschrift (Aufgaben, Quiz)
    const b = feldBauen(f, 'lv-' + f.k, () => lv()[f.k], () => lvVor()[f.k], w => senden(levelTeil({ [f.k]: w }))); $('level-felder').append(b); bauteile.push(b); }
  // Zombie-Arten: Karten mit Häkchen, Vorschaubild und Name, getrennt nach realistisch (Rocketbox, Standard), Comic und älteren realistischen
  const arten = $('arten');
  // Schalter „realistische Zombies / Comic“: stellt für dieses Level alle Arten der gewählten Familie an und die übrigen aus
  const familie = el('div', { className: 'familie' }, el('strong', { textContent: 'Darstellung: ' }));
  for (const [gruppe, titel] of [['zivil', 'Realistische Zombies'], ['comic', 'Comic-Zombies']]) {
    const knopf = el('button', { type: 'button', textContent: titel, id: 'familie-' + gruppe });
    knopf.onclick = () => senden(levelTeil({ arten: Object.fromEntries(lage.zombieArten.map(a => [a.id, a.gruppe === gruppe])) }));
    knopf.zeigen = () => { const an = lage.zombieArten.filter(a => lv().arten[a.id]), nur = an.length > 0 && an.every(a => a.gruppe === gruppe); knopf.classList.toggle('an', nur); knopf.setAttribute('aria-pressed', nur); };
    familie.append(knopf); bauteile.push(knopf);
  }
  arten.append(familie);
  for (const [gruppe, titel] of lage.zombieGruppen ?? [['zivil', 'Realistische Zombies'], ['comic', 'Comic-Zombies'], ['alt', 'Ältere realistische Zombies']]) {
    const liste = lage.zombieArten.filter(a => a.gruppe === gruppe), zaehler = el('small');
    const setzeAlle = an => senden(levelTeil({ arten: Object.fromEntries(liste.map(a => [a.id, an])) }));
    const alle = el('button', { type: 'button', textContent: 'Alle' }), keine = el('button', { type: 'button', textContent: 'Keine' });
    alle.onclick = () => setzeAlle(true); keine.onclick = () => setzeAlle(false);
    const raster = el('div', { className: 'arten' });
    for (const a of liste) {
      const haken = el('input', { type: 'checkbox', id: 'art-' + a.id });
      const bild = el('img', { src: `modelle/vorschau/${a.id}.webp`, alt: '', width: 88, height: 110, loading: 'lazy' }); bild.onerror = () => { bild.style.visibility = 'hidden'; };
      const karte = el('label', { className: 'art', htmlFor: haken.id }, haken, bild, el('span', { className: 'name', textContent: a.name }));
      if (a.kriecher) karte.append(el('span', { className: 'marke', textContent: 'kriecht' }));
      haken.onchange = () => senden(levelTeil({ arten: { [a.id]: haken.checked } }));
      karte.zeigen = () => { const an = !!lv().arten[a.id]; haken.checked = an; karte.classList.toggle('an', an); };
      raster.append(karte); bauteile.push(karte);
    }
    zaehler.zeigen = () => { zaehler.textContent = `${liste.filter(a => lv().arten[a.id]).length} von ${liste.length}`; }; bauteile.push(zaehler);
    arten.append(el('h3', {}, titel, zaehler, alle, keine), raster);
  }
  // Werfer: je Art (alle Arten) Schalter + Werte; werfende Arten halten Abstand und werfen Steine/Dosen (server/wurf.mjs)
  const werfer = $('werfer');
  for (const a of lage.zombieArten) {
    const wl = () => lv().werfer[a.id], wv = () => lage.werferVorgabe[a.id];
    const kopf = el('summary'), felder = el('div', { className: 'felder' });
    kopf.zeigen = () => { kopf.textContent = `${a.name}${a.gruppe === 'comic' ? '' : a.gruppe === 'alt' ? ' (älteres Modell)' : ' (realistisch)'} – ${wl().an ? 'wirft aus ' + zahlText(wl().abstand) + ' m' : 'kein Werfer'}`; kopf.classList.toggle('an', wl().an); };
    const box = el('details', { className: 'werfer' }, kopf, felder);
    for (const f of lage.werferFelder) { const b = feldBauen(f, `w-${a.id}-${f.k}`, () => wl()[f.k], () => wv()[f.k], w => senden(levelTeil({ werfer: { [a.id]: { [f.k]: w } } }))); felder.append(b); bauteile.push(b); }
    werfer.append(box); bauteile.push(kopf);
  }
  // Gruppen für alle Level
  for (const g of lage.gruppen) {
    const raster = el('div', { className: 'felder' });
    for (const f of g.felder) { if (f.held) continue; if (f.titel) raster.append(el('h3', { className: 'voll', textContent: f.titel }));   // 0.99.40 Zwischenüberschrift (Angriffe, Aufträge …)
      const b = feldBauen(f, `g-${g.id}-${f.k}`, () => lage.einstellungen[g.id][f.k], () => lage.vorgaben[g.id][f.k], w => senden({ [g.id]: { [f.k]: w } })); raster.append(b); bauteile.push(b); }
    const karte = el('div', { className: 'karte' }, el('h2', { textContent: g.titel }), raster);
    if (g.id === 'helden') heldenKarten(karte, g.felder.filter(f => f.held));
    if (g.id === 'quiz') karte.append(el('p', { id: 'quiz-text' }));   // Stand der Fragenliste
    if (g.id === 'anfangsmusik') $('seite-ton').prepend(karte);   // 14.12. Gregor: gehört in den Reiter Ton (oben, vor dem Live-Radio)
    else $('gruppen').append(karte);
  }
  tonBauen(); waffenBauen();
  // Reiter
  for (const k of document.querySelectorAll('nav button')) k.onclick = () => {
    probe.stopp();
    for (const j of document.querySelectorAll('nav button')) j.setAttribute('aria-selected', String(j === k));
    for (const s of document.querySelectorAll('main section')) s.hidden = s.id !== 'seite-' + k.dataset.seite;
  };
  // Zugangscode
  $('zug-form').onsubmit = async e => {
    e.preventDefault(); const c = $('zug-code').value.trim();
    if (!c) { stand('Zugangscode: bitte etwas eingeben (oder „Code entfernen“)', 'fehler'); return; }
    await senden({ zugangscode: c }); $('zug-code').value = '';
  };
  $('zug-loeschen').onclick = () => { if (confirm('Zugangscode entfernen? Danach kann jeder beitreten, der die Adresse kennt.')) senden({ zugangLoeschen: true }); };
  $('zug-heimnetz').onchange = () => senden({ heimnetzFrei: $('zug-heimnetz').checked });
  // 15.12. Benutzerkonten: Passwort setzen (die übrigen Knöpfe baut kontenZeigen)
  $('konten-pw').onsubmit = async e => { e.preventDefault(); if (await kontoSenden('passwort', { id: $('konten-pw').dataset.id, passwort: $('konten-neu').value })) $('konten-abbruch').onclick(); };
  $('konten-abbruch').onclick = () => { $('konten-pw').hidden = true; $('konten-neu').value = ''; };
  // Superuser
  $('su-form').onsubmit = async e => {
    e.preventDefault(); const pw = $('su-passwort').value;
    if (pw.length < 8) { stand('Passwort: mindestens 8 Zeichen', 'fehler'); return; }
    await senden({ superuserPasswort: pw }); $('su-passwort').value = '';
  };
  $('su-loeschen').onclick = () => { if (confirm('Superuser-Passwort löschen? Danach gibt es keinen Testzugang mehr.')) senden({ superuserLoeschen: true }); };
  $('alles-vorgabe').onclick = () => { if (confirm('Alle Werte aller Level auf die Vorgabe zurücksetzen? Superuser-Passwort und Zugangscode bleiben.')) { const { superuserGesetzt, zugangGesetzt, ...v } = lage.vorgaben; void superuserGesetzt; void zugangGesetzt; senden({ ...v, spielart: lage.einstellungen.spielart }); } };
  for (const [id, was, frage] of [['besten-leeren', 'bestenliste', 'Die Bestenliste wirklich löschen?'], ['erfahrung-leeren', 'erfahrung', 'Die Stufen aller Spieler wirklich zurücksetzen?']]) $(id).onclick = async () => {
    if (!confirm(frage + ' Das lässt sich nicht rückgängig machen.')) return;
    try { const r = await fetch(`verwaltung/${was}/leeren`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); if (!r.ok) throw new Error('HTTP ' + r.status); lage = await r.json(); zeigen(); stand('Zurückgesetzt ✓', 'ok'); }
    catch (e) { stand('Nicht zurückgesetzt: ' + e.message, 'fehler'); }
  };
}

// ---- Reiter Waffen: Werte je Waffe (Fernwaffen, Nahkampf), Knopf „Auf Vorgabe“ je Waffe, darunter ihre Geräusche (0.47.0) ----
const EINZEL = id => [id, id + 'Ego', id + 'Hall'];   // 0.99.297 echte Einzelschüsse je Waffe
const WAFFEN_TOENE = { pistole: ['schussPistole'], gewehr: ['schussGewehr', ...EINZEL('schussG95')], mg3: EINZEL('schussMg3'), ak: EINZEL('schussAk'), pkm: EINZEL('schussPkm'), scharf: EINZEL('schussG22'), schrot: ['schussSchrot'], armbrust: ['schussArmbrust'], faust: ['hiebFaust', 'trefferFaust'], messer: ['hiebMesser', 'trefferMesser'], schlaeger: ['hiebSchlaeger', 'trefferSchlaeger'] };
const ALLE_WAFFEN_TOENE = ['nachladen', 'huelse', 'leer', 'treffer'];   // gelten für alle Waffen: eigene Karte
const geraeusche = ids => ids.map(id => lage.tonKatalog.find(t => t.id === id)).filter(Boolean).map(tonZuordnung);
function waffenBauen() {
  const hier = $('waffen-liste');
  for (const w of lage.waffenListe) {
    const raster = el('div', { className: 'felder' }), zurueck = el('button', { type: 'button', className: 'waffe-vorgabe', textContent: 'Auf Vorgabe zurücksetzen', id: 'wf-vorgabe-' + w.id });
    zurueck.onclick = () => senden({ waffen: { [w.id]: lage.vorgaben.waffen[w.id] } });
    for (const f of w.felder) { const b = feldBauen(f, `wf-${w.id}-${f.k}`, () => lage.einstellungen.waffen[w.id][f.k], () => lage.vorgaben.waffen[w.id][f.k], x => senden({ waffen: { [w.id]: { [f.k]: x } } })); raster.append(b); bauteile.push(b); }
    const karte = el('div', { className: 'karte', id: 'wf-' + w.id }, el('div', { className: 'zeile' }, el('h2', { textContent: w.name + (w.nah ? ' (Nahkampf)' : ''), style: 'margin:0;flex:1' }), zurueck), raster);
    bauteile.push({ zeigen() { zurueck.disabled = JSON.stringify(lage.einstellungen.waffen[w.id]) === JSON.stringify(lage.vorgaben.waffen[w.id]); karte.classList.toggle('geaendert', zurueck.disabled === false); } });
    const toene = geraeusche(WAFFEN_TOENE[w.id] ?? []); if (toene.length) karte.append(el('h3', { textContent: 'Geräusche' }), ...toene);
    hier.append(karte);
  }
  hier.append(el('div', { className: 'karte', id: 'wf-alle' }, el('h2', { textContent: 'Geräusche für alle Waffen' }), ...geraeusche(ALLE_WAFFEN_TOENE)));
}

// ---- Reiter Ton (0.15.0): Radio, Musik je Level, Zuordnung der Tondateien ----
const RADIO_FELDER = [
  { k: 'autoradioAn', name: 'Autoradio an', bool: true, vor: true, hilfe: 'Aus = kein Autoradio für alle (weder Sender noch Datei)' },
  { k: 'ansagenAn', name: 'Ansagen an', bool: true, vor: true, hilfe: 'Aus = keine Eilmeldungen für alle' },
  { k: 'an', name: 'Live-Radio statt Autoradio-Datei', bool: true, vor: false },
  { k: 'laut', name: 'Lautstärke des Senders', vor: 60, min: 0, max: 100, einheit: '%' },
  { k: 'vorlauf', name: 'Stumm ab Spielbeginn', vor: 30, min: 0, max: 120, einheit: 's', hilfe: 'Senderwerbung am Anfang überspielen' },
  { k: 'durchsage', name: 'Eilmeldung alle', vor: 4, min: 0, max: 30, einheit: 'min', hilfe: '0 = keine Eilmeldungen (gilt auch ohne Live-Radio)' },
];
function tonBauen() {
  const radio = () => lage.einstellungen.radio, radioVor = () => lage.vorgaben.radio;
  const hier = $('radio-felder');
  const url = el('input', { type: 'url', id: 'radio-url', className: 'url', placeholder: 'https://… Stream-Adresse des Senders', maxLength: 500, autocomplete: 'off' });
  const name = el('input', { type: 'text', id: 'radio-name', placeholder: 'Sendername (Anzeige)', maxLength: 60, autocomplete: 'off' });
  url.onchange = () => senden({ radio: { url: url.value.trim() } }); name.onchange = () => senden({ radio: { name: name.value.trim() } });
  hier.append(el('div', { className: 'zeile', style: 'grid-column:1/-1;margin:0' }, el('label', { htmlFor: 'radio-url', textContent: 'Sender' }), url, name,
    hoerKnopf('radio', 'Sender', () => url.value.trim(), () => probeLaut('durchsage', radio().laut), { eigen: false })));
  const warnung = el('small', { id: 'radio-warnung', className: 'hinweis', style: 'grid-column:1/-1', hidden: true, textContent: 'Nur https-Adressen werden angenommen.' }); hier.append(warnung);
  for (const f of RADIO_FELDER.filter(f => !imKrieg() || !['ansagenAn', 'durchsage'].includes(f.k))) { const b = feldBauen(f, 'rd-' + f.k, () => radio()[f.k], () => radioVor()[f.k], w => senden({ radio: { [f.k]: w } })); hier.append(b); bauteile.push(b); }
  bauteile.push({ zeigen() { if (document.activeElement !== url) url.value = radio().url; if (document.activeElement !== name) name.value = radio().name; } });
  // Musik je Level
  const wahl = $('musikwahl'), liste = $('musik-dateien');
  for (const k of lage.levelKatalog) wahl.append(el('option', { value: k.id, textContent: `${k.nr} · ${k.name}` }));
  const musikDateien = () => lage.toeneDateien.filter(d => (lage.tonVorgabe.startmusik.dateien.includes(d)) || Object.values(lage.musikVorgabe).some(l => l.includes(d)) || /music|musik|soundtrack|overdrive|dominion|apocalypse|infestation/i.test(d));
  const aktuelleMusik = () => lage.einstellungen.musikLevel[wahl.value] ?? lage.musikVorgabe[wahl.value] ?? lage.tonVorgabe.startmusik.dateien;
  const setzeMusik = l => senden({ musikLevel: { [wahl.value]: l } });
  wahl.onchange = () => zeigen();
  $('musik-vorgabe').onclick = () => senden({ musikLevel: { [wahl.value]: null } });
  bauteile.push({ zeigen() {
    const an = new Set(aktuelleMusik()), alle = lage.toeneDateien;   // jede Datei darf Musik sein, die wahrscheinlichen stehen vorn
    const vorn = new Set(musikDateien()), sortiert = [...alle.filter(d => vorn.has(d)).sort(nachName), ...alle.filter(d => !vorn.has(d)).sort(nachName)];
    liste.replaceChildren(...sortiert.filter(d => !zombieDatei(d)).map(d => { const h = ankreuz(d, an.has(d)); h.onchange = () => setzeMusik(sortiert.filter(x => x === d ? h.checked : an.has(x))); return el('div', { className: 'datei' }, hoerKnopf('musik|' + d, anzeige(d), dateiAdresse(d), () => gruppenLaut('startmusik')), h, namensFeld(d)); }));
    if (!alle.length) liste.textContent = 'Keine Tondateien im Asset-Ordner toene/ gefunden.';
  } });
  // Zuordnung (Waffen- und Nahkampfgeräusche stehen im Reiter Waffen)
  const ton = $('ton-liste'), beiWaffen = new Set([...Object.values(WAFFEN_TOENE).flat(), ...ALLE_WAFFEN_TOENE]);
  const rest = lage.tonKatalog.filter(t => t.id !== 'startmusik' && !beiWaffen.has(t.id));
  for (const grp of [...new Set(rest.map(t => t.gruppe))]) ton.append(el('h3', { textContent: grp }), ...rest.filter(t => t.gruppe === grp).map(tonZuordnung));
}

// Zuordnung eines Geräuschs (aufklappbar): Dateien, Lautstärke, Hörprobe – im Reiter Ton und (Waffen, Nahkampf) bei den Waffen
function tonZuordnung(t) {
  const vor = lage.tonVorgabe[t.id] ?? { dateien: [], laut: 60 }, kopf = el('summary', {}, el('b', { textContent: t.name }), el('small', { className: 'z' }));
  const laut = el('input', { type: 'number', min: 0, max: 100, step: 1, style: 'width:5.5em' });
  const dat = el('div', { className: 'dateiliste' }), zurueck = el('button', { type: 'button', textContent: '↺ Vorgabe' });
  const q = () => lage.einstellungen.toene[t.id] ?? vor;
  const adresse = ersatzAdresse(t.id);   // erzeugter Ersatzton (erklingt im Spiel, wenn keine Datei gewählt ist)
  const ersatz = adresse && el('div', { className: 'datei ersatz' }, hoerKnopf(`${t.id}|ersatz`, 'Erzeugter Ersatzton', adresse, () => gruppenLaut(t.id, q().laut)), el('label', { textContent: 'Erzeugter Ersatzton (wenn keine Datei gewählt ist)' }));
  laut.onchange = () => { const n = Number(laut.value); if (Number.isFinite(n)) senden({ toene: { [t.id]: { dateien: q().dateien, laut: Math.min(100, Math.max(0, n)) } } }); };
  zurueck.onclick = () => senden({ toene: { [t.id]: null } });
  const d = el('details', { className: 'ton' }, kopf, el('div', { className: 'zeile' }, el('label', {}, 'Lautstärke ', laut, ' %'), zurueck), ...(ersatz ? [ersatz] : []), dat);
  d.zeigen = () => {
    const a = q(), an = new Set(a.dateien), schritt = t.gruppe === 'Schritte', gibt = x => lage.toeneDateien.includes(x) || istMitgeliefert(x);
    const alle = [...new Set([...(schritt ? MITGELIEFERT : []), ...lage.toeneDateien, ...a.dateien])].sort(nachName);
    kopf.querySelector('.z').textContent = `${a.dateien.filter(gibt).length} Datei(en), ${a.laut} %${lage.einstellungen.toene[t.id] ? ' · geändert' : ''}`;
    kopf.classList.toggle('geaendert', !!lage.einstellungen.toene[t.id]);
    if (document.activeElement !== laut) laut.value = a.laut; zurueck.disabled = !lage.einstellungen.toene[t.id];
    if (d.open || !dat.childElementCount) dat.replaceChildren(...alle.filter(f => !zombieDatei(f)).map(f => { const h = ankreuz(f, an.has(f)); h.onchange = () => senden({ toene: { [t.id]: { dateien: alle.filter(x => x === f ? h.checked : an.has(x)), laut: a.laut } } }); const da = gibt(f); return el('div', { className: 'datei' }, hoerKnopf(`${t.id}|${f}`, anzeige(f), dateiAdresse(f), () => gruppenLaut(t.id, q().laut), { fehlt: !da }), h, namensFeld(f, !da)); }));
  };
  d.ontoggle = () => { if (d.open) d.zeigen(); else if (probe.aktiv?.startsWith(t.id + '|')) probe.stopp(); };
  bauteile.push(d); return d;
}

async function kontoSenden(art, daten) {
  stand('Speichere …');
  try { const r = await fetch('verwaltung/konto/' + art, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten) }), a = await r.json(); if (!r.ok) throw new Error(a.fehler ?? 'HTTP ' + r.status); lage = a; zeigen(); stand('Gespeichert ✓', 'ok'); return true; }
  catch (e) { stand('Nicht gespeichert: ' + e.message, 'fehler'); return false; }
}
function kontenZeigen() {
  const liste = lage.konten ?? [], tag = d => (d ? d.split('-').reverse().join('.') : '–'); $('konten-leer').hidden = !!liste.length; $('konten-tabelle').hidden = !liste.length;
  const roh = text => { const z = el('td', { textContent: text }); z.setAttribute('data-roh', ''); return z; };
  $('konten-tabelle').querySelector('tbody').replaceChildren(...liste.map(k => el('tr', {}, roh(k.name), roh(k.mail), el('td', { textContent: tag(k.am) }), el('td', { textContent: k.gesperrt ? 'gesperrt' : tag(k.zuletzt) }), el('td', {}, el('div', { className: 'zeile', style: 'margin:0' },
    el('button', { type: 'button', textContent: 'Neues Passwort', onclick: () => { $('konten-pw').hidden = false; $('konten-pw').dataset.id = k.id; $('konten-wer').textContent = k.name; $('konten-neu').value = ''; $('konten-neu').focus(); } }),
    el('button', { type: 'button', textContent: k.gesperrt ? 'Entsperren' : 'Sperren', onclick: () => kontoSenden(k.gesperrt ? 'entsperren' : 'sperren', { id: k.id }) }),
    el('button', { type: 'button', textContent: 'Löschen', onclick: () => { if (confirm(`Konto „${k.name}“ mit allen Fortschritten löschen? Das lässt sich nicht rückgängig machen.`)) kontoSenden('loeschen', { id: k.id }); } }))))));
}
function zeigen() {
  if (gebaut && (lage.spielart ?? 'zombies') !== gebaut) { location.reload(); return; }
  $('version').textContent = 'Version ' + lage.version;
  const geladen = lage.geladenesLevel ?? lage.laufend?.level ?? lage.einstellungen.level, gewaehlt = levelId === lage.einstellungen.level;
  $('level-aktiv').textContent = gewaehlt ? (geladen !== levelId ? 'aktiv nach Neustart des Add-ons' : 'aktives Level') : levelId === geladen ? 'läuft noch bis zum Neustart' : 'nicht aktiv';
  $('level-aktivieren').hidden = gewaehlt;
  for (const b of bauteile) b.zeigen();
  probe.nachstellen();   // geänderte Lautstärke gilt auch für die laufende Hörprobe
  $('arten-hinweis').hidden = Object.values(lage.einstellungen.zombies.level[levelId].arten).some(Boolean);
  $('su-stand').textContent = lage.einstellungen.superuserGesetzt ? 'Ein Superuser-Passwort ist gesetzt.' : 'Es ist kein Superuser-Passwort gesetzt – der Testzugang ist abgeschaltet.';
  $('su-loeschen').disabled = !lage.einstellungen.superuserGesetzt;
  $('zug-stand').textContent = lage.einstellungen.zugangGesetzt ? 'Ein Zugangscode ist gesetzt.' : 'Es ist kein Zugangscode gesetzt – jeder darf beitreten.';
  $('zug-loeschen').disabled = !lage.einstellungen.zugangGesetzt;
  $('zug-heimnetz').checked = lage.einstellungen.heimnetzFrei !== false;
  $('ice-text').textContent = (lage.ice ? `${lage.ice} Vermittlungsserver eingetragen. ` : 'Keine Vermittlungsserver eingetragen (im Heimnetz genügt das). ')
    + 'STUN und TURN stehen wegen des TURN-Passworts in den Add-on-Optionen (Einstellungen → Add-ons → Zombi3D → Konfiguration) und gelten nach einem Neustart des Add-ons.';
  $('ohne-datei').hidden = lage.gespeichert;
  const qz = lage.quiz; if (qz && $('quiz-text')) $('quiz-text').textContent = (qz.quelle === 'wiki' ? `${qz.anzahl} Fragen von der Wiki-Seite „${qz.seite}“.` : qz.quelle === 'mitgeliefert' ? `${qz.anzahl} Fragen aus der mitgelieferten Liste – die Wiki-Seite „${qz.seite}“ ist nicht erreichbar (erwartet unter /share/dokuwiki/data/pages/…).` : 'Keine Fragen gefunden – es kommt kein Quiz.')
    + ' Wie oft eine Frage kommt und wie viele Zusatzfunde es gibt, steht je Level im Reiter „Level“.';
  kontenZeigen();
  const bl = lage.bestenliste ?? []; $('besten-leer').hidden = !!bl.length; $('besten-tabelle').hidden = !bl.length; $('besten-leeren').disabled = !bl.length;
  $('besten-tabelle').querySelector('tbody').replaceChildren(...bl.map((e, i) => el('tr', {}, el('td', { textContent: i + 1 }), el('td', { textContent: e.name }), el('td', { textContent: e.punkte }))));
  $('erfahrung-text').textContent = lage.erfahrung ? `${lage.erfahrung} Spieler gespeichert.` : 'Noch nichts gespeichert.'; $('erfahrung-leeren').disabled = !lage.erfahrung;
  const l = lage.laufend, tab = $('spiel-tabelle'), rumpf = tab.querySelector('tbody');
  $('spiel-text').textContent = l ? (imKrieg() ? `${l.spieler.length} Spieler.` : `${l.spieler.length} Spieler, ${l.zombies} Zombies (Soll draußen: ${l.soll}).`) : 'Gerade spielt niemand.';
  $('spiel-aufgaben').replaceChildren(...(l?.aufgaben ?? []).map(a => el('li', { textContent: `${a.sym} ${a.text} – ${a.ok ? 'erledigt' : `${a.f}/${a.z}`}` })));
  tab.hidden = !l?.spieler.length; rumpf.replaceChildren(...(l?.spieler ?? []).map(p => el('tr', {}, el('td', { textContent: p.name }), el('td', { textContent: p.unten ? 'am Boden' : p.lp + ' LP' }), el('td', { textContent: p.su ? 'Superuser' : '' }))));
}

try {
  lage = await holen(); bauen(); zeigen();
  setInterval(async () => { if (document.hidden || document.activeElement?.matches?.('input[type=number], input[type=password], input[type=url], input.tonname')) return; try { lage = await holen(); zeigen(); } catch { /* nächster Versuch */ } }, 5000);
} catch (e) { if (e.message !== 'gesperrt') stand('Server nicht erreichbar: ' + e.message, 'fehler'); }

// 0.99.39 Sprachwahl (wie auf der Startseite des Spiels; gemerkt je Browser)
{ const w = document.getElementById('sprachwahl'); if (w) { w.value = sprache; w.onchange = () => { spracheMerken(w.value); location.reload(); }; } }
