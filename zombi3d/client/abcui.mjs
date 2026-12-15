// Ausbildung 4a „ABC-Abwehr“ bei Brandl (server/abc.mjs, gemeinsam/abc.mjs): Erklärung und Ergebnis im Fenster des Schießlehrers (client/schiesslehrerui.mjs),
// während des Drills eine kleine Auftragstafel mit Windpfeil, Rufe (Brandls Stimme bzw. Sirene/Hupe), Maskenrand im Bild, gelbliche Kampfstoffwolke
// und ein Windsack an der Tafel. Taste E setzt im Drill die Maske auf/ab (statt der üblichen Aktion), auf dem Tablet der Knopf „Maske“.
// Texte: client/schiesslehrer/lektionen.json → abc (Sonnet-Entwurf aus öffentlichen Quellen, von Opus gegengelesen).
import * as THREE from 'three';
import { englisch } from './uebersetzung.mjs';

const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };
const tx = o => (englisch ? o?.en ?? o?.text : o?.text) ?? '';
const zufall = l => l?.[Math.floor(Math.random() * (l?.length ?? 0))];
const T = englisch
  ? { titel: 'NBC defence', stufe: 'Level', los: 'Start', nochmal: 'Try again', tafel: 'Back to the board', weiter: 'Next level', maske: 'Mask', maskeTaste: 'E = mask on/off', runde: 'Round', zeit: 'Time since alarm', wind: 'Wind', sitzt: 'Mask on', setzt: 'Putting on mask …', ab: 'Mask off', nimmt: 'Taking off …', zeiten: 'Mask on after', abz: ['', '', 'Badge: NBC bronze', 'Badge: NBC silver', 'Badge: NBC gold'], sirene: '🔊 Siren', hupe: '🔊 Car horn', drin: 'In the cloud', liegen: 'Lie down (Z)', abbrechen: 'Stop: walk away from the board' }
  : { titel: 'ABC-Abwehr', stufe: 'Stufe', los: 'Los', nochmal: 'Nochmal', tafel: 'Zurück zur Tafel', weiter: 'Nächste Stufe', maske: 'Maske', maskeTaste: 'E = Maske auf/ab', runde: 'Durchgang', zeit: 'Zeit seit Alarm', wind: 'Wind', sitzt: 'Maske sitzt', setzt: 'Maske wird aufgesetzt …', ab: 'Maske ab', nimmt: 'Maske wird abgenommen …', zeiten: 'Maske saß nach', abz: ['', '', 'Abzeichen: ABC Bronze', 'Abzeichen: ABC Silber', 'Abzeichen: ABC Gold'], sirene: '🔊 Sirene', hupe: '🔊 Autohupe', drin: 'In der Wolke', liegen: 'Hinlegen (Y)', abbrechen: 'Abbrechen: von der Tafel weggehen' };
const komma = v => String(v).replace('.', englisch ? '.' : ',');

// weiche, runde Fleckentextur für die Wolke (einmal erzeugt)
let fleck = null;
function fleckTextur() {
  if (fleck) return fleck;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), v = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.5, 'rgba(255,255,255,0.45)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  fleck = new THREE.CanvasTexture(c); return fleck;
}

export class AbcUi {
  // sl: SchiesslehrerUi (Fenster, Stimme); scene, gelaende; wind(): [x, z] m/s des Schießstands
  constructor({ sl, senden, scene, gelaende, wind = () => [3, 0], eFrei = () => false }) {
    this.eFrei = eFrei;   // 14.12. an der Kiste oder einer anderen Tafel gehört E dorthin
    Object.assign(this, { sl, senden, scene, gelaende, windFn: wind });
    this.a = null; this.gesagtEinl = false;
    this.auftrag = el('div', { id: 'abc-auftrag', hidden: true });
    this.ruf = el('div', { id: 'abc-ruf', hidden: true });
    this.knopf = el('button', { type: 'button', id: 'abc-knopf', hidden: true, textContent: '😷 ' + T.maske }); this.knopf.onclick = () => this.senden('abcMaske');
    this.maske = el('div', { id: 'abc-maske' }); this.maske.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><mask id="abc-loch"><rect width="100" height="100" fill="white"/><ellipse cx="31" cy="46" rx="21" ry="27" fill="black"/><ellipse cx="69" cy="46" rx="21" ry="27" fill="black"/></mask></defs><rect width="100" height="100" fill="#0c0e0b" mask="url(#abc-loch)"/><ellipse cx="31" cy="46" rx="21" ry="27" fill="#3a5040" fill-opacity="0.13"/><ellipse cx="69" cy="46" rx="21" ry="27" fill="#3a5040" fill-opacity="0.13"/></svg>';
    this.gelb = el('div', { id: 'abc-gelb' });
    document.body.append(this.maske, this.gelb, this.auftrag, this.ruf, this.knopf);
    this.wolke = null; this.windsack = null; this.rufT = 0;
    addEventListener('keydown', e => { if (e.code === 'KeyE' && this.a?.phase === 'drill' && !e.repeat && !this.eFrei()) { e.preventDefault(); e.stopPropagation(); this.senden('abcMaske'); } }, true);
  }
  get texte() { return this.sl.texte?.abc ?? null; }
  stufeText(n) { return this.texte?.stufen.find(s => s.stufe === n) ?? null; }
  sagen(liste) { this.sl.stimme?.sagen(liste.filter(Boolean).map(tx)); }

  // Windsack neben Brandls Tafel (platz = Aufstellung des Schießlehrers)
  windsackSetzen(platz) {
    if (this.windsack || !platz?.tafel) return;
    const t = platz.tafel, fx = Math.sin(t.w), fz = Math.cos(t.w), x = t.x - fz * 3.2 - fx * 1.5, z = t.z + fx * 3.2 - fz * 1.5, y = this.gelaende.hoeheAn(x, z, 0);
    const g = new THREE.Group(); g.position.set(x, y, z);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.2, 8), new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.6, metalness: 0.5 })); mast.position.y = 2.1; g.add(mast);
    const sack = new THREE.Group(); sack.position.y = 4.1; g.add(sack);
    for (let i = 0; i < 5; i++) {   // fünf Ringe rot/weiß, nach hinten enger
      const r0 = 0.28 - i * 0.035, r1 = r0 - 0.035, m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 0.3, 14, 1, true), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf2f2f2 : 0xe2541c, roughness: 0.9, side: THREE.DoubleSide }));
      m.rotation.z = -Math.PI / 2; m.position.x = 0.15 + i * 0.3; sack.add(m);
    }
    this.sack = sack; this.windsack = g; this.scene.add(g);
  }
  aktualisieren(dt, kamera) {
    const w = this.windFn() ?? [0, 0], v = Math.hypot(w[0], w[1]);
    if (this.sack) { this.sack.rotation.y = Math.atan2(-w[1], w[0]); this.sack.rotation.z = -(1 - Math.min(1, v / 6)) * 0.9; }   // zeigt mit dem Wind; hängt bei Flaute
    // Windpfeil in der Auftragstafel: relativ zur Blickrichtung (oben = geradeaus)
    if (this.pfeil && kamera) {
      const f = new THREE.Vector3(); kamera.getWorldDirection(f); f.y = 0; f.normalize(); const r = new THREE.Vector3(-f.z, 0, f.x);
      const W = this.a?.wind ?? { x: v > 0.1 ? w[0] / v : 1, z: v > 0.1 ? w[1] / v : 0 };
      this.pfeil.style.transform = `rotate(${Math.atan2(W.x * r.x + W.z * r.z, W.x * f.x + W.z * f.z)}rad)`;
    }
    // Wolke: Flecken folgen der Mitte vom Server, drehen sich langsam
    if (this.wolke) {
      const o = this.wolke, a = this.a?.wolke;
      if (a) { o.ziel.set(a.x, 0, a.z); o.g.position.lerp(o.ziel, Math.min(1, dt * 3)); }
      o.t += dt; o.g.children.forEach((s, i) => { s.material.rotation = o.t * 0.05 * (i % 2 ? 1 : -1) + i; s.position.y = this.gelaende.hoeheAn(o.g.position.x + s.userData.x, o.g.position.z + s.userData.z, 0) + s.userData.h; });
      const kp = kamera?.position, drin = kp && Math.hypot(kp.x - o.g.position.x, kp.z - o.g.position.z) < (a?.r ?? 13);
      this.gelb.style.opacity = drin ? '0.35' : '0';
    }
    if (this.rufT > 0 && (this.rufT -= dt) <= 0) this.ruf.hidden = true;
  }
  wolkeZeigen(a) {
    if (a && !this.wolke) {
      const g = new THREE.Group(), n = 34, R = a.r;
      for (let i = 0; i < n; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fleckTextur(), color: 0xd9cf5a, transparent: true, opacity: 0.32, depthWrite: false }));
        const r = Math.sqrt(Math.random()) * R * 0.9, w = Math.random() * Math.PI * 2, gr = 5 + Math.random() * 6;
        s.userData = { x: Math.sin(w) * r, z: Math.cos(w) * r, h: 0.6 + Math.random() * 2.4 }; s.position.set(s.userData.x, 0, s.userData.z); s.scale.set(gr, gr * 0.7, 1); g.add(s);
      }
      g.position.set(a.x, 0, a.z); this.scene.add(g); this.wolke = { g, ziel: new THREE.Vector3(a.x, 0, a.z), t: 0 };
    } else if (!a && this.wolke) { this.wolke.g.removeFromParent(); this.wolke.g.children.forEach(s => s.material.dispose()); this.wolke = null; this.gelb.style.opacity = '0'; }
  }

  // Ereignis vom Server: 'ruf:<id>' oder 'gut'
  rufen(e) {
    const X = this.texte; if (!X) return;
    if (e === 'gut') { this.sagen([zufall(this.stufeText(this.a?.stufe)?.gut)]); return; }
    const id = String(e).slice(4), r = X.rufe[id];
    if (id === 'sirene' || id === 'hupe') { this.sl.stimme?.stopp(); this.ton(id); this.banner(T[id]); return; }
    if (r) { this.sagen([r]); this.banner(tx(r)); }
  }
  ton(id) { if (document.hidden) return; try { const a = new Audio(`toene/abc_${id}.ogg`); a.volume = 0.8; a.play().catch(() => {}); } catch { /* ohne Ton */ } }
  banner(t) { this.ruf.textContent = t; this.ruf.hidden = false; this.rufT = 2.5; }

  // a = abcAusgabe des Servers oder null
  zeigen(a) {
    const vorher = this.a; this.a = a; this.sl.abcAktiv = !!a;
    const maske = a?.maske ?? 0; this.maske.className = maske === 2 ? 'auf' : maske ? 'halb' : '';
    this.wolkeZeigen(a?.phase === 'drill' ? a.wolke : null);
    this.knopf.hidden = a?.phase !== 'drill';
    if (!a) { this.auftrag.hidden = true; this.ruf.hidden = true; if (vorher && vorher.phase !== 'drill') this.sl.zu(); return; }
    const X = this.texte, S = this.stufeText(a.stufe); if (!X || !S) return;
    const neu = !vorher || vorher.stufe !== a.stufe || vorher.phase !== a.phase, sl = this.sl;
    sl.titel.textContent = `☣ ${T.titel} · ${T.stufe} ${a.stufe}: ${englisch ? S.titel_en ?? S.titel : S.titel}`;
    if (a.phase === 'drill') { if (neu) { sl.fenster.hidden = true; sl.beiZu(); this.sagen(S.auftrag); } this.auftragZeigen(a, S); return; }
    this.auftrag.hidden = true; if (!neu) return;
    sl.inhalt.replaceChildren();
    const knoepfe = el('div', { className: 'sl-knoepfe' }), knopf = (t, f, haupt = false) => { const b = el('button', { type: 'button', className: haupt ? 'sl-haupt' : '', textContent: t }); b.onclick = f; knoepfe.append(b); };
    if (a.phase === 'erklaerung') {
      const einl = !this.gesagtEinl ? X.einleitung : []; this.gesagtEinl = true;
      sl.inhalt.append(el('ol', { className: 'sl-saetze' }, ...S.erklaerung.map(s => el('li', { textContent: tx(s) }))));
      knopf(T.los, () => this.senden('abcLos'), true); knopf(T.tafel, () => this.senden('slMenue'));
      sl.inhalt.append(knoepfe); this.sagen([...einl, ...S.erklaerung]);
    } else if (a.phase === 'nochmal') {
      const f = zufall(S[a.fehler]) ?? null, n = zufall(S.nochmal);
      sl.inhalt.append(...[f, n].filter(Boolean).map(t => el('p', { className: 'sl-hinweis schlecht', textContent: tx(t) })));
      knopf(T.nochmal, () => this.senden('abcLos'), true); knopf(T.tafel, () => this.senden('slMenue'));
      sl.inhalt.append(knoepfe); this.sagen([f, n]);
    } else if (a.phase === 'bestanden') {
      sl.inhalt.append(el('p', { className: 'sl-ergebnis gut', textContent: S.bestanden.map(tx).join(' ') }));
      if (a.zeiten?.length) sl.inhalt.append(el('p', { className: 'sl-hinweis', textContent: `${T.zeiten}: ${a.zeiten.map(z => komma(z) + ' s').join(' · ')}` }));
      if (T.abz[a.stufe]) sl.inhalt.append(el('p', { className: 'sl-hinweis gut', textContent: '☣ ' + T.abz[a.stufe] }));
      if (a.stufe < 4) knopf(T.weiter, () => this.senden('abcStart', a.stufe + 1), true);
      knopf(T.tafel, () => this.senden('slMenue'));
      sl.inhalt.append(knoepfe); this.sagen(S.bestanden);
    }
    sl.auf();
  }
  auftragZeigen(a, S) {
    const teile = [];
    if (a.runden > 1) teile.push(`${T.runde} ${Math.min(a.runde + 1, a.runden)}/${a.runden}`);
    if (a.ruf) teile.push(`${T.zeit} ${komma(a.rufT)} s`);
    const m = [T.ab, T.setzt, T.sitzt, T.nimmt][a.maske] ?? '';
    this.pfeil = el('span', { className: 'abc-pfeil', textContent: '⬆' });
    this.auftrag.replaceChildren(el('b', { textContent: '☣ ' + this.sl.titel.textContent.replace(/^☣ /, '') }), el('p', { textContent: (S.auftrag ?? []).map(tx).join(' ') }),
      el('p', { className: 'stand', textContent: [m, ...teile].join(' · ') }),
      el('p', { className: 'wind' }, `${T.wind} `, this.pfeil),
      ...(a.wolke && a.drin ? [el('p', { className: 'warn', textContent: `${T.drin}: ${a.drin} s` })] : []),
      el('small', { textContent: `${T.maskeTaste} · ${T.abbrechen}` }));
    this.auftrag.hidden = false;
  }
}
