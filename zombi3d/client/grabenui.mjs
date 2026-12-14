// Grabenkampf bei Brandl (server/grabenkampf.mjs, gemeinsam/grabenkampf.mjs): Menü an der Grabentafel, Theorie im Fenster des Schießlehrers
// (client/schiesslehrerui.mjs, Brandls Stimme), während der Übung eine kleine Auftragstafel, Rufe als Banner. G2: anfliegende Drohne mit Summen
// (Quadrokopter wie client/drohneklient.mjs, Ton am Ort der Drohne). Texte: lektionen.json → graben.
import * as THREE from 'three';
import { englisch } from './uebersetzung.mjs';
import { quadrokopter } from './drohneklient.mjs';

const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };
const tx = o => (englisch ? o?.en ?? o?.text : o?.text) ?? '';
const zufall = l => l?.[Math.floor(Math.random() * (l?.length ?? 0))];
const T = englisch
  ? { titel: 'Trench fighting', stufe: 'Level', los: 'Start', nochmal: 'Try again', tafel: 'Back to the board', weiter: 'Next level', fertig: 'passed', zu: 'complete the previous level first',
    belegt: n => `The trench is in use (${n} is training). Wait until they are done.`, beitreten: 'Join 2 against 2', platz: { a1: 'Team A, left entrance', a2: 'Team A, left entrance (behind)', b1: 'Team B, right entrance', b2: 'Team B, communication trench (up the slope)' },
    feinde: 'Enemies hit', drohnen: 'Drones', zeit: 'Time', aufstellen: s => `Get to your entrance – starting in ${s} s`, kampf: 'Fight!', abbrechen: 'Stop: walk away from the board', aus: 'OUT', team: 'Team', bot: 'bot',
    deckung: 'Cover: under the net (middle section) or in a niche', treff: 'Hit!', ende: { bestanden: 'Passed', niederlage: 'Lost', unentschieden: 'Draw' } }
  : { titel: 'Grabenkampf', stufe: 'Stufe', los: 'Los', nochmal: 'Nochmal', tafel: 'Zurück zur Tafel', weiter: 'Nächste Stufe', fertig: 'bestanden', zu: 'erst die vorige Stufe',
    belegt: n => `Der Graben ist belegt (${n} übt). Warte, bis er fertig ist.`, beitreten: '2 gegen 2 mitmachen', platz: { a1: 'Team A, Eingang links', a2: 'Team A, Eingang links (hinten)', b1: 'Team B, Eingang rechts', b2: 'Team B, Verbindungsgraben (am Hang)' },
    feinde: 'Feinde getroffen', drohnen: 'Drohnen', zeit: 'Zeit', aufstellen: s => `An deinen Eingang – los in ${s} s`, kampf: 'Kampf!', abbrechen: 'Abbrechen: von der Tafel weggehen', aus: 'AUS', team: 'Team', bot: 'Bot',
    deckung: 'Deckung: unter dem Netz (mittlerer Abschnitt) oder in einer Nische', treff: 'Treffer!', ende: { bestanden: 'Bestanden', niederlage: 'Verloren', unentschieden: 'Unentschieden' } };

export class GkUi {
  // sl: SchiesslehrerUi (Fenster, Stimme, Texte); ton: () => Haupt-Ton (listener) oder null
  constructor({ sl, senden, scene, gelaende, ton }) {
    Object.assign(this, { sl, senden, scene, gelaende, ton });
    this.a = null; this.gesagtEinl = false; this.drohne = null;
    this.auftrag = el('div', { id: 'gk-auftrag', hidden: true });
    this.ruf = el('div', { id: 'gk-ruf', hidden: true }); this.rufT = 0;
    document.body.append(this.auftrag, this.ruf);
  }
  get texte() { return this.sl.texte?.graben ?? null; }
  stufeText(n) { return this.texte?.stufen.find(s => s.stufe === n) ?? null; }
  sagen(liste) { this.sl.stimme?.sagen(liste.filter(Boolean).map(tx)); }
  banner(t, gut, s = 3) { this.ruf.textContent = t; this.ruf.className = gut ? 'gut' : 'schlecht'; this.ruf.hidden = false; this.rufT = s; }
  aktualisieren(dt) {
    if (this.rufT > 0 && (this.rufT -= dt) <= 0) this.ruf.hidden = true;
    if (this.drohne) this.drohneSchritt(dt);
  }

  // Menü an der Grabentafel: { stufen [{ stufe, frei, fertig }], belegt (Name) | null, beitritt [Plätze] | null }
  menue(m) {
    const sl = this.sl, X = this.texte; if (!X) return;
    sl.menueDaten = null; sl.a = null; sl.gkAktiv = false; sl.titel.textContent = '🪖 ' + T.titel; sl.inhalt.replaceChildren();
    if (m.beitritt?.length) {
      const k = el('div', { className: 'sl-lektionen sl-abc sl-gk' }, el('b', { textContent: T.beitreten }));
      for (const p of m.beitritt) { const b = el('button', { type: 'button', className: 'sl-lektion' }, el('span', { textContent: T.platz[p] ?? p })); b.onclick = () => this.senden('gkBeitritt', p); k.append(b); }
      sl.inhalt.append(k);
    } else if (m.belegt) sl.inhalt.append(el('p', { className: 'sl-hinweis schlecht', textContent: T.belegt(m.belegt) }));
    const liste = el('div', { className: 'sl-lektionen sl-abc sl-gk' }, el('b', { textContent: '🪖 ' + T.titel }), ...m.stufen.map(st => {
      const S = this.stufeText(st.stufe), b = el('button', { type: 'button', className: 'sl-lektion' + (st.fertig ? ' fertig' : ''), disabled: !st.frei || !!m.belegt },
        el('kbd', { textContent: 'G' + st.stufe }), el('span', { textContent: (englisch ? S?.titel_en ?? S?.titel : S?.titel) ?? '' }), el('small', { textContent: st.fertig ? '✓ ' + T.fertig : st.frei ? '' : T.zu }));
      b.onclick = () => this.senden('gkStart', st.stufe); return b;
    }));
    sl.inhalt.append(liste); sl.auf();
  }

  // a = gkAusgabe des Servers (+ platz, besitzer) oder null
  zeigen(a) {
    const vorher = this.a; this.a = a; this.sl.gkAktiv = !!a;
    if (!a) { this.auftrag.hidden = true; this.drohneWeg(); if (vorher && !['drill', 'kampf', 'aufstellen'].includes(vorher.phase)) this.sl.zu(); return; }
    const X = this.texte, S = this.stufeText(a.stufe); if (!X || !S) return;
    const neu = !vorher || vorher.stufe !== a.stufe || vorher.phase !== a.phase, sl = this.sl;
    sl.titel.textContent = `🪖 ${T.titel} · ${T.stufe} ${a.stufe}: ${englisch ? S.titel_en ?? S.titel : S.titel}`;
    if (a.phase === 'drill' || a.phase === 'kampf' || a.phase === 'aufstellen') {
      if (neu) { sl.fenster.hidden = true; sl.beiZu(); if (a.phase === 'aufstellen') this.sagen(X.rufe?.aufstellen ?? []); else if (a.phase === 'drill') this.sagen(S.auftrag ?? []); }
      this.auftragZeigen(a, S); return;
    }
    this.auftrag.hidden = true; if (!neu) return;
    sl.inhalt.replaceChildren();
    const knoepfe = el('div', { className: 'sl-knoepfe' }), knopf = (t, f, haupt = false) => { const b = el('button', { type: 'button', className: haupt ? 'sl-haupt' : '', textContent: t }); b.onclick = f; knoepfe.append(b); };
    const zurTafel = () => this.senden('gkMenue');
    if (a.phase === 'erklaerung') {
      const einl = !this.gesagtEinl ? X.einleitung : []; this.gesagtEinl = true;
      const teile = [...einl, ...S.erklaerung];
      sl.inhalt.append(el('ol', { className: 'sl-saetze pza-saetze' }, ...teile.map(o => el('li', { textContent: tx(o) }))));
      if (a.stufe === 2) sl.inhalt.append(el('p', { className: 'sl-hinweis', textContent: T.deckung }));
      if (a.besitzer) knopf(T.los, () => this.senden('gkLos'), true);
      knopf(T.tafel, zurTafel); sl.inhalt.append(knoepfe); this.sagen(teile);
    } else if (a.phase === 'nochmal') {
      const f = zufall(X.fehler?.[a.fehler]) ?? null, n = zufall(S.nochmal), wo = a.fehler === 'feind' && a.ort != null ? X.orte?.[a.ort] ?? null : null;   // 13.12. wo der Feind noch steht
      sl.inhalt.append(...[f, wo, n].filter(Boolean).map(t => el('p', { className: 'sl-hinweis schlecht', textContent: tx(t) })));
      sl.inhalt.append(el('p', { className: 'sl-hinweis', textContent: this.standText(a) }));
      if (a.besitzer) knopf(T.nochmal, () => this.senden('gkLos'), true);
      knopf(T.tafel, zurTafel); sl.inhalt.append(knoepfe); this.sagen([f, wo, n].filter(Boolean));
    } else if (a.phase === 'bestanden') {
      sl.inhalt.append(el('p', { className: 'sl-ergebnis gut', textContent: S.bestanden.map(tx).join(' ') }));
      sl.inhalt.append(el('p', { className: 'sl-hinweis', textContent: this.standText(a) }));
      if (a.besitzer && a.stufe < 3) knopf(T.weiter, () => this.senden('gkStart', a.stufe + 1), true);
      if (a.besitzer && a.stufe === 3) knopf(T.nochmal, () => this.senden('gkLos'), true);
      knopf(T.tafel, zurTafel); sl.inhalt.append(knoepfe); this.sagen(S.bestanden);
    }
    sl.auf();
  }
  standText(a) {
    if (a.stufe === 1) return `${T.feinde} ${a.treffer}/${a.feinde} · ${T.zeit} ${a.t}/${a.zeit} s`;
    if (a.stufe === 2) return `${T.drohnen} ${a.gedeckt}/${a.drohnen} (${a.noetig}) · ${T.zeit} ${a.t}/${a.zeit} s`;
    const P = a.plaetze ?? {}, team = t => ['a1', 'a2', 'b1', 'b2'].filter(p => p[0] === t && P[p]).map(p => `${P[p].name}${P[p].aus ? ' ✖' : ''}`).join(', ');
    return `${T.team} A: ${team('a')} · ${T.team} B: ${team('b')}`;
  }
  auftragZeigen(a, S) {
    const zeilen = [el('b', { textContent: this.sl.titel.textContent })];
    if (a.phase === 'aufstellen') zeilen.push(el('p', { className: 'stand', textContent: T.aufstellen(a.rest ?? 0) }), el('p', { textContent: T.platz[a.platz] ?? '' }));
    else zeilen.push(el('p', { textContent: (S.auftrag ?? []).map(tx).join(' ') }));
    zeilen.push(el('p', { className: 'stand', textContent: this.standText(a) }));
    if (a.stufe === 2) zeilen.push(el('small', { textContent: T.deckung }));
    zeilen.push(el('small', { textContent: T.abbrechen }));
    this.auftrag.replaceChildren(...zeilen); this.auftrag.hidden = false;
  }

  // Ereignis vom Server: { art: 'feind' | 'zivil' | 'drohne' | 'drohneEnde' | 'aus' | 'los' | 'ende', … }
  ereignis(e) {
    const X = this.texte, S = this.stufeText(this.a?.stufe); if (!X) return;
    if (e.art === 'feind') { const g = zufall(S?.gut); this.sagen([g]); this.banner(`${T.treff} ${tx(g)}`, true); }
    else if (e.art === 'zivil') { const f = zufall(X.fehler.zivil); this.sagen([f]); this.banner(tx(f), false); }
    else if (e.art === 'drohne') { this.drohneStart(e); if (e.ruf) { const r = zufall(X.rufe.drohne); this.sagen([r]); this.banner(`Brandl: „${tx(r)}“`, false, 2.5); } }
    else if (e.art === 'drohneEnde') { this.drohneAbflug(); if (e.ok) { const g = zufall(S?.gut); this.sagen([g]); this.banner(tx(g), true); } else { const f = zufall(X.fehler.drohne); this.sagen([f]); this.banner(tx(f), false); } }
    else if (e.art === 'aus') {
      if (e.platz === this.a?.platz) { const r = zufall(X.rufe.aus); this.sagen([r]); this.banner(tx(r), false, 4); }
      else this.banner(`${T.aus}: ${e.name}${e.von ? ` (${e.von})` : ''}`, e.platz?.[0] !== this.a?.team, 2.5);
    } else if (e.art === 'los') { const r = zufall(X.rufe.los); this.sagen([r]); this.banner(T.kampf, true, 2); }
    else if (e.art === 'ende') { this.drohneWeg(); const t = T.ende[e.ergebnis]; if (t) this.banner(t, e.ergebnis === 'bestanden', 3); }
  }

  // ---------- Drohne (G2) ----------
  drohneStart(e) {
    this.drohneWeg();
    const h = (x, z) => this.gelaende.hoeheAn(x, z, 0), o = quadrokopter(); o.scale.setScalar(1.6);
    const von = new THREE.Vector3(e.x0, h(e.x0, e.z0) + 40, e.z0), nach = new THREE.Vector3(e.x, this.gelaende.terrainAn?.(e.x, e.z) ?? h(e.x, e.z), e.z); nach.y += 9;
    o.position.copy(von); this.scene.add(o);
    this.drohne = { o, von, nach, t: 0, flug: e.flug ?? 8, weg: false, ton: this.summen(o) };
  }
  drohneSchritt(dt) {
    const d = this.drohne; d.t += dt;
    for (const r of d.o.userData.rotoren ?? []) r.rotation.y += dt * 60;
    if (d.weg) { d.o.position.y += dt * 9; d.o.position.x += (d.o.position.x - d.nach.x) * dt * 0.6; if (d.t > 5) this.drohneWeg(); return; }
    const f = Math.min(1, d.t / d.flug), s = f * f * (3 - 2 * f);
    d.o.position.lerpVectors(d.von, d.nach, s); d.o.position.y -= Math.max(0, f - 0.85) * 12;   // zuletzt tiefer über den Graben
    const dx = d.nach.x - d.von.x, dz = d.nach.z - d.von.z; d.o.rotation.y = Math.atan2(dx, dz); d.o.rotation.x = f < 0.9 ? 0.25 : 0.05;
  }
  drohneAbflug() { if (this.drohne) { this.drohne.weg = true; this.drohne.t = 0; } }
  drohneWeg() { const d = this.drohne; if (!d) return; this.drohne = null; d.o.removeFromParent(); try { for (const x of d.ton?.osc ?? []) x.stop(); d.ton?.pa.disconnect(); d.ton?.pa.removeFromParent(); } catch { /* schon aus */ } }
  // Summen am Ort der Drohne: zwei leicht verstimmte Sägezähne durch einen Tiefpass (wie client/drohneklient.mjs tonAn), räumlich
  summen(o) {
    try {
      const t = this.ton?.(); if (!t?.bereit || !t.listener) return null;
      const k = t.listener.context, f = k.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100;
      const osc = [178, 186].map(hz => { const x = k.createOscillator(); x.type = 'sawtooth'; x.frequency.value = hz; x.connect(f); x.start(); return x; });
      const pa = new THREE.PositionalAudio(t.listener); pa.setNodeSource(f); pa.setRefDistance(6); pa.setRolloffFactor(1.3); pa.setVolume(0.35); o.add(pa);
      return { osc, pa };
    } catch { return null; }
  }
}
