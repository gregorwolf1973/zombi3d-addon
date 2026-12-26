// 24.12. Gregor: „Mach das Superusermenü übersichtlicher“ – Reiter statt einer Wand aus Auswahllisten, ein Tipp = eine Aktion. Die Sprungpunkte schickt der Server passend zum Level
// (server/sprungorte.mjs, Nachricht 'sprungliste'). Befehle wie bisher über 'su' (server/superuser.mjs). Im Schießstand hat jeder das gekürzte Menü (body.stand, STAND_BEFEHLE).
// Ein Wert ist „befehl:art:ziel:groesse“ (leere Teile weglassen). Welche Knöpfe es wo gibt, regeln die Klassen nur-krieg, nur-zombie, nur-stand, nicht-stand (stil.css).
import { englisch } from './uebersetzung.mjs';
const NICHT_STAND = new Set(['bueffel', 'kolonne', 'grossangriff', 'einbruch', 'einbruchlkw', 'a400', 'gegenstoss', 'vorstoss', 'haeuserkampf', 'fahrzeugwache', 'streife', 'aufklaerung', 'auftrag', 'einschlag']);
const NUR_KRIEG = new Set([...NICHT_STAND, 'drohne', 'ziel', 'trupp', 'verstaerkung']), KRIEGSWAFFEN = new Set(['ak', 'pkm', 'mg3', 'mg5', 'scharf', 'g28', 'rpg7', 'panzerfaust', 'gl40', 'akgp']), NUR_ZOMBIE = new Set(['horde', 'boss', 'zombies_weg']);
const W = (art, name) => ['waffe:' + art, name], F = (art, name) => ['fahrzeug:' + art, name], Z = (nr, name) => ['ziel::' + nr, name];
// [Kennung, Name, Gruppen, Klasse]; ohne Gruppen: eigener Inhalt (Springen, Schießstand)
export const REITER = [
  ['stand', 'Gefechtsausbildung', null, 'nur-stand'],
  ['springen', 'Springen', null, 'nicht-stand'],
  ['waffen', 'Waffen', [
    ['Gewehre und MG', [W('gewehr', 'Sturmgewehr'), W('g28', 'G28'), W('scharf', 'Scharfschützengewehr'), W('ak', 'AK-74'), W('akgp', 'AK-74 mit GP-30'), W('mg3', 'MG3'), W('mg5', 'MG5'), W('pkm', 'PKM'), W('schrot', 'Schrotflinte'), W('pistole', 'Pistole'), W('armbrust', 'Armbrust')]],
    ['Panzerabwehr und Granaten', [W('panzerfaust', 'Panzerfaust 3'), W('rpg7', 'RPG-7'), W('gl40', 'Granatpistole 40 mm'), W('granate', 'Handgranaten'), W('molotow', 'Molotow')]],
    ['Nahkampf', [W('messer', 'Messer'), W('schlaeger', 'Baseballschläger')]],
    ['Ausrüstung', [['munition', 'Munition (alle)'], W('schalldaempfer', 'Schalldämpfer'), W('splitterweste', 'Splitterweste'), W('schutzweste', 'Schusssichere Weste'), ['schluessel', 'Autoschlüssel'], ['nv:gruen', 'Nachtsicht grün'], ['nv:weiss', 'Nachtsicht weiß']]],
    ['Drohnen', [['drohne:fpv', '2 FPV-Drohnen'], ['drohne:abfang', '2 Abfangdrohnen'], ['drohne:beob', 'Beobachtungsdrohne']]],
    ['Visier', 'augen'],
  ]],
  ['fahrzeuge', 'Fahrzeuge', [
    ['Eigene', [F('leopard', 'Leopard 2'), F('puma', 'Puma'), F('marder', 'Marder'), Z(12, 'Boxer'), Z(11, 'PzH 2000'), F('skyranger', 'Skyranger 30'), F('unimog', 'Unimog')]],
    ['Bergepanzer Büffel', [['bueffel:aufstellen', 'Büffel + liegengebliebener Leopard'], ['bueffel:anhaengen', 'Anhängen'], ['bueffel:loesen', 'Lösen'], ['bueffel:schild', 'Schild heben/senken'], ['bueffel:kran', 'Kran ausfahren/einfahren'], ['bueffel:liegen', 'Leopard liegenbleiben'], ['bueffel:instand', 'Leopard instand setzen']]],
    ['Feind', [Z(0, 'T-90'), Z(1, 'BTR-82'), Z(2, 'Buk'), Z(3, 'Grad'), Z(4, 'Smerch'), Z(5, 'Iskander'), Z(6, 'Panzir'), Z(7, 'KamAZ'), Z(8, 'P-15')]],
    ['Zivil', [F('opel', 'Opel'), F('limousine', 'BMW E46'), F('passat', 'Passat'), F('octavia', 'Octavia'), F('golf', 'Golf'), F('sprinter', 'Sprinter'), F('lada', 'Lada'), F('buchanka', 'Buchanka'), F('wolga', 'Wolga'), F('wolgabock', 'Wolga auf Böcken'), F('iveco', 'Iveco'), F('polizei', 'Polizei'), F('rtw', 'Rettungswagen'), F('feuerwehr', 'Feuerwehr'), F('bus', 'Bus')]],
  ]],
  ['truppen', 'Truppen', [
    ['Bundeswehr', [['verstaerkung', 'Eigener Trupp'], ['a400', 'A400M landen lassen'], ['gegenstoss', 'Gegenstoß Bundeswehr'], ['vorstoss', 'Vorstoß mit Infanterie'], ['streife', 'Streife hier (2 Mann, Rundweg)']]],
    ['Feind', [['trupp', 'Gegnerischer Trupp'], ['kolonne', 'Panzerkolonne'], ['grossangriff', 'Großangriff N'], ['haeuserkampf', 'Sturm auf besetztes Haus'], ['fahrzeugwache', 'Wache am nächsten Fahrzeug'], ['aufklaerung', 'Feindliche Aufklärungsdrohne']]],
    ['Einbruch', [['einbruch', 'Einbruch fern + NH90'], ['einbruchlkw', 'Einbruch fern + Lkw']]],
    ['Einschlag (in Blickrichtung)', [['einschlag:::1', 'Granate'], ['einschlag:::2', 'Panzergranate'], ['einschlag:::3', 'Fliegerbombe']]],
    ['Zombies und Bosse', [['horde:::10', 'Horde 10'], ['horde:::25', 'Horde 25'], ['zombies_weg', 'Zombies weg'], ['boss::0', 'Boss: Brocken'], ['boss::1', 'Boss: Höllendämon']]],
  ]],
  ['auftraege', 'Aufträge', [
    ['Auftrag starten', [['auftrag:zerstoeren', 'Zerstören (Feindfahrzeug)'], ['auftrag:halten', 'Punkt halten (Nachschub)'], ['auftrag:abholen', 'Abholpunkt erreichen'], ['auftrag:gefangene', 'Gefangene retten'], ['auftrag:halle', 'Halle einnehmen'], ['auftrag:beschuetzen', 'PzH beschützen'], ['auftrag:drohnen', 'Drohnenschwarm abwehren (PzH)'], ['auftrag:konvoi', 'Konvoi begleiten'], ['auftrag:bergen', 'Leopard bergen'], ['auftrag:raeumen', 'Stellungen räumen (Puma)'], ['auftrag:abschnitt', 'Abschnitt halten'], ['auftrag:verbandsplatz', 'Verbandsplatz Tiefgarage sichern']]],
    ['Laufender Auftrag', [['auftrag:erledigen', 'Auftrag erledigen']]],
  ], 'nur-krieg nicht-stand'],
  ['welt', 'Zeit und Wetter', [
    ['Uhrzeit', [['uhrzeit::2', '2:00 Uhr'], ['uhrzeit::7', '7:00 Uhr'], ['uhrzeit::12', '12:00 Uhr'], ['uhrzeit::17', '17:00 Uhr'], ['uhrzeit::20', '20:00 Uhr'], ['uhrzeit::23', '23:00 Uhr']]],
    ['Wetter', [['wetterlage:echt', 'echt (Verlauf)'], ['wetterlage:klar', 'klar'], ['wetterlage:bedeckt', 'bedeckt'], ['wetterlage:trueb', 'trüb'], ['wetterlage:schauer', 'Schauer jetzt']]],
  ]],
];
export function klasse(wert) {
  const [b, art] = wert.split(':'), k = [];
  if (NICHT_STAND.has(b)) k.push('nicht-stand'); if (NUR_ZOMBIE.has(b)) k.push('nur-zombie'); else if (NUR_KRIEG.has(b) || (b === 'waffe' && KRIEGSWAFFEN.has(art))) k.push('nur-krieg');
  return k.join(' ');
}
// Wert → Nachricht an den Server
export function alsBefehl(wert) { const [befehl, art, ziel, groesse] = wert.split(':'); return { befehl, art: art || undefined, ziel: ziel ? Number(ziel) : undefined, groesse: Number(groesse) || undefined }; }

const el = (t, a = {}, ...k) => { const e = document.createElement(t); Object.assign(e, a); e.append(...k); return e; };
const wahl = (id, name, liste, vor) => { const s = el('select', { id }); for (const [w, t] of liste) s.append(el('option', { value: w, textContent: t, selected: w === vor })); return el('label', { className: 'su-wahl' }, el('span', { textContent: name }), s); };
const METER = [['100', '100 m'], ['200', '200 m'], ['300', '300 m'], ['400', '400 m']];
const TITEL = { geretsried: 'Geretsried', koenigsdorf: 'Königsdorf-Wiesen', kertsch: 'Kertsch', wetrowsk: 'Wetrowsk' };

export class SuMenue {
  // k: { netz, beiBefehl(wert) → true: selbst erledigt (Nachtsicht, Einschlag), zu(), augen: { wert(), setzen(v) } }
  constructor(k) {
    this.k = k; this.menue = document.getElementById('menu'); this.el = document.getElementById('menu-su'); this.an = false; this.liste = null; this.reiter = null; this.stand = false;
    const schalter = (id, name, b, kl = '') => { const q = el('button', { type: 'button', id, className: kl }, el('span', { textContent: name }), el('i', { textContent: 'aus' })); q.onclick = () => (b === 'nv' ? k.nachtsicht() : this.senden({ befehl: b })); return q; };
    const auf = el('button', { type: 'button', textContent: 'Auffüllen' }); auf.dataset.su = 'auffuellen'; auf.onclick = () => this.senden({ befehl: 'auffuellen' });
    this.schalter = el('div', { className: 'su-schalter' }, schalter('su-unsterblich', 'Unverwundbar', 'unsterblich'), schalter('su-unsichtbar', 'Unsichtbar', 'unsichtbar'), schalter('su-nachtsicht', 'Nachtsicht', 'nv'), schalter('su-gedanken', 'Bot-Gedanken', 'gedanken', 'nur-krieg nicht-stand'), auf);
    this.leiste = el('div', { className: 'su-reiter' }); this.leiste.setAttribute('role', 'tablist'); this.inhalt = el('div', { id: 'su-inhalt', className: 'rollen' }); this.meldung = el('div', { className: 'su-meldung' }); this.meldung.setAttribute('role', 'status');
    for (const [id, name, , kl = ''] of REITER) { const b = el('button', { type: 'button', textContent: name, className: kl }); b.dataset.reiter = id; b.setAttribute('role', 'tab'); b.onclick = () => this.zeigen(id); this.leiste.append(b); }
    this.el.append(this.schalter, this.leiste, this.meldung, this.inhalt);
    for (const b of document.querySelectorAll('#su-wechsel button')) b.onclick = () => this.ansicht(b.dataset.ansicht === 'su');
  }
  senden(m) { this.k.netz.senden2('su', m); }
  setzeSchalter(id, an) { const b = document.getElementById(id); b.classList.toggle('an', !!an); b.lastChild.textContent = an ? (englisch ? 'on' : 'an') : 'aus'; b.setAttribute('aria-pressed', String(!!an)); }
  // Zustand vom Server ('su'): angemeldet, Schalter; im Schießstand ohne Anmeldung
  zustand(m) {
    const neu = !!m?.an && !this.an; this.an = !!m?.an; this.el.hidden = !this.an; document.getElementById('su-wechsel').hidden = !this.an;
    this.setzeSchalter('su-unsterblich', m?.unsterblich); this.setzeSchalter('su-unsichtbar', m?.unsichtbar); this.setzeSchalter('su-gedanken', m?.gedanken);
    if (neu) { this.zeigen(m.stand ? 'stand' : 'springen'); this.ansicht(true); this.holen(); } else if (!this.an) this.ansicht(false);
  }
  ansicht(su) { su = su && this.an; this.menue.classList.toggle('su-an', su); document.getElementById('menu-titel').textContent = !su ? 'Einstellungen' : this.stand ? 'Gefechtsausbildung' : 'Superuser-Menü'; for (const b of document.querySelectorAll('#su-wechsel button')) b.classList.toggle('an', (b.dataset.ansicht === 'su') === su); }
  geoeffnet() { this.antwort(''); if (this.an) this.holen(); }
  holen() { if (!this.stand) this.senden({ befehl: 'sprungliste' }); }
  antwort(t) { this.meldung.textContent = t; }
  sprungliste(m) { this.liste = m; document.getElementById('su-level').textContent = TITEL[m.level] ?? ''; if (this.reiter === 'springen') this.zeigen('springen'); else if (this.reiter === 'auftraege' || this.reiter === 'truppen') this.ohne(); }
  // Schießstand ('stand'-Nachricht): eigener Reiter, kein Springen
  imStand(m) { this.stand = true; this.standAn = m; if (this.reiter !== 'stand') this.zeigen('stand'); this.ansicht(this.menue.classList.contains('su-an')); this.feuer(m?.feuer); }
  feuer(an) { const b = document.getElementById('su-standfeuer'); if (b) b.textContent = 'Feinde schießen zurück: ' + (an ? 'an' : 'aus'); }
  gruppe(titel, inhalt, jetzt = false) {
    const kinder = inhalt === 'augen' ? [this.augen()] : inhalt, kl = [...new Set(kinder.map(b => b.className))], g = el('section', { className: 'su-gruppe' + (jetzt ? ' jetzt' : '') }, el('h3', { textContent: titel }), el('div', { className: 'su-knoepfe' }, ...kinder));
    for (const c of ['nur-krieg', 'nur-zombie', 'nicht-stand', 'nur-stand']) if (kl.every(x => x.split(' ').includes(c))) g.classList.add(c);   // ganze Gruppe weg, wenn kein Knopf übrig bleibt
    return g;
  }
  knopf(wert, name, neben) { const b = el('button', { type: 'button', textContent: name, className: klasse(wert) }); b.dataset.suWert = wert; if (neben) b.append(el('small', { textContent: neben })); b.onclick = () => this.los(wert); return b; }
  los(wert) { if (this.k.beiBefehl(wert)) return; const m = alsBefehl(wert); this.senden(m); if (m.befehl === 'springen' || m.befehl === 'punkt') this.k.zu(); }
  augen() { const a = this.k.augen, w = el('output', { id: 'su-augen-wert' }), r = el('input', { id: 'su-augen', type: 'range', min: 0.06, max: 0.2, step: 0.005 }), zeig = () => { w.textContent = Math.round(r.value * 100) + ' cm'; }; r.value = a.wert(); zeig(); r.oninput = () => { a.setzen(+r.value); zeig(); }; return el('label', { className: 'su-wahl' }, el('span', {}, 'Augenabstand: ', w), r); }
  ohne() { const weg = this.liste?.ohne ?? []; for (const b of this.inhalt.querySelectorAll('[data-su-wert]')) b.hidden = weg.includes(b.dataset.suWert); }   // gibt es in diesem Level nicht
  zeigen(id) {
    this.reiter = id; const r = REITER.find(q => q[0] === id), oben = this.inhalt.scrollTop, gleich = this.inhalt.dataset.reiter === id;
    for (const b of this.leiste.children) { b.classList.toggle('an', b.dataset.reiter === id); b.setAttribute('aria-selected', String(b.dataset.reiter === id)); }
    this.inhalt.dataset.reiter = id;
    this.inhalt.replaceChildren(...(id === 'stand' ? this.standInhalt() : id === 'springen' ? this.springen() : r[2].map(([t, k]) => this.gruppe(t, k === 'augen' ? k : k.map(([w, n]) => this.knopf(w, n))))));
    this.ohne(); this.inhalt.scrollTop = gleich ? oben : 0; if (id === 'stand') this.k.windZeigen?.(); this.feuer(this.standAn?.feuer);
  }
  springen() {
    const feld = el('input', { id: 'su-pkt', inputMode: 'numeric', maxLength: 4, placeholder: '1008', autocomplete: 'off' }), form = el('form', { className: 'su-pkt' }, el('label', {}, 'Direkt zu Pkt', feld), el('button', { textContent: 'Springen' }));
    form.onsubmit = e => { e.preventDefault(); const p = feld.value.replace(/\D/g, ''); if (p.length !== 4) return this.antwort('Bitte vier Ziffern eingeben, wie auf der Karte'); this.senden({ befehl: 'punkt', art: p }); this.k.zu(); };
    feld.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { feld.blur(); this.k.zu(); } };
    const g = (this.liste?.gruppen ?? []).map(([t, z], i) => this.gruppe(t, z.map(([b, w, n, p, m]) => this.knopf(b + ':' + w, n, `${p} · ${m} m`)), i === 0 && t === 'Gerade los'));
    return [form, ...g];
  }
  standInhalt() {
    const eigen = (t, was) => { const b = el('button', { type: 'button', textContent: t }); b.onclick = was; return b; }, w = id => document.getElementById(id).value;
    const ziel = [['t80', 'T-90'], ['btr82', 'BTR-82'], ['kamaz', 'KamAZ'], ['buk', 'Buk'], ['panzir', 'Panzir'], ['grad', 'Grad'], ['haubitze', 'Panzerhaubitze 2S19'], ['iskander', 'Iskander']];
    const zeile = (...k) => el('div', { className: 'su-wahlzeile' }, ...k), feuer = eigen('Feinde schießen zurück: an', () => this.senden({ befehl: 'standfeuer' })); feuer.id = 'su-standfeuer'; const spiel = eigen('Zum Spiel wechseln', () => location.reload()); spiel.id = 'su-zumspiel';
    const p = this.gruppe('Zielpanzer auf die Bahn', ziel.map(([a, n]) => eigen(n, () => this.senden({ befehl: 'standziel', art: a, abstand: Number(w('stand-abstand')), haltung: w('stand-haltung') }))));
    p.lastChild.before(zeile(wahl('stand-abstand', 'Entfernung', METER, '400'), wahl('stand-haltung', 'Haltung', [['frontal', 'steht frontal'], ['seitlich', 'steht seitlich'], ['quer', 'fährt quer'], ['anfahrt', 'rollt an']], 'frontal')));
    const s = this.gruppe('Feindliche Schützen auf die Bahn', [[1, '1 Schütze'], [3, '3 Schützen'], [6, '6 Schützen']].map(([n, t]) => eigen(t, () => this.senden({ befehl: 'standschuetzen', anzahl: n, abstand: w('stand-sabstand'), verhalten: w('stand-sverhalten') }))));
    s.lastChild.before(zeile(wahl('stand-sabstand', 'Entfernung', [...METER, ['gemischt', 'gemischt (100–400 m)']], 'gemischt'), wahl('stand-sverhalten', 'Verhalten', [['stehen', 'stehen'], ['gehen', 'gehen'], ['laufen', 'laufen'], ['liegen', 'liegen'], ['gemischt', 'gemischt']], 'gemischt')));
    p.classList.add('nur-krieg'); s.classList.add('nur-krieg'); feuer.classList.add('nur-krieg');
    const wind = wahl('stand-wind', 'Wind (Rauch zieht ab)', [['0', 'aus'], ['1', 'schwach (1 m/s)'], ['3', 'mittel (3 m/s)'], ['6', 'stark (6 m/s)'], ['10', 'sturm (10 m/s)']], '3'); wind.lastChild.onchange = e => this.senden({ befehl: 'standwind', wert: Number(e.target.value) });
    const b = this.gruppe('Bahn', [eigen('Alle Gegner weg', () => this.senden({ befehl: 'aufraeumen' })), eigen('Alle Wracks entfernen', () => this.senden({ befehl: 'wrackweg' })), feuer, spiel]); b.lastChild.before(zeile(wind));
    return [p, s, b];
  }
}
