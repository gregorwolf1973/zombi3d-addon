// Geheimnisse im Client (P7): zeichnet Zettel, Andenken, Schlüssel, lose Dielen, Spuren am Regal, Vorratskisten und abgeschlossene Zimmertüren, sperrt diese
// Türen für die Vorhersage, legt die Vorratsbehälter an, zeigt den Zähler und das Notizheft. Stand kommt vom Server ('geheim'), Texte liegen in
// gemeinsam/geschichte.mjs. Wenige Zeichenaufrufe: geteilte Formen und Materialien, nur im Umkreis sichtbar.
import * as THREE from 'three';
import { GEHEIM_REICH, GEHEIM_HINWEIS } from '../gemeinsam/geheimverteilung.mjs';
import { ZETTEL } from '../gemeinsam/geschichte.mjs';
import { SPUR } from '../gemeinsam/innendeko.mjs';
import { spurGeometrie } from './innendeko.mjs';
import { tuerBlattGeometrie } from './innengeometrie.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';
import { tasteVon } from './tastenbelegung.mjs';

const SICHT = 30;   // m
const $ = id => document.getElementById(id);

export class GeheimKlient {
  constructor({ netz, scene, innen, innenH, behaelter, kollision, beiAuf = () => {}, beiZu = () => {} }) {
    Object.assign(this, { netz, scene, innen, behaelter, kollision, beiAuf, beiZu });
    this.liste = []; this.dinge = new Map(); this.zeit = 0; this.seite = null;
    const mat = o => schnittAnwenden(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, ...o }), false, null, true);
    const papier = document.createElement('canvas'); papier.width = 64; papier.height = 88; const g = papier.getContext('2d'); g.fillStyle = '#f1e9d2'; g.fillRect(0, 0, 64, 88); g.fillStyle = '#4a4436'; for (let y = 14; y < 78; y += 8) g.fillRect(7, y, 30 + (y * 7) % 22, 2);
    const bild = new THREE.CanvasTexture(papier); bild.colorSpace = THREE.SRGBColorSpace;
    this.form = { papier: new THREE.PlaneGeometry(0.24, 0.33).rotateX(-Math.PI / 2), stueck: new THREE.OctahedronGeometry(0.09), ring: new THREE.TorusGeometry(0.05, 0.015, 6, 14), bart: new THREE.BoxGeometry(0.13, 0.022, 0.022).translate(0.11, 0, 0), kiste: new THREE.BoxGeometry(0.55, 0.32, 0.4).translate(0, 0.16, 0), band: new THREE.BoxGeometry(0.57, 0.05, 0.42).translate(0, 0.23, 0), tuer: tuerBlattGeometrie(1.12, 2.1, 0.07), schloss: new THREE.BoxGeometry(0.14, 0.18, 0.2) };
    this.mat = { papier: mat({ map: bild, emissive: 0x4a4430 }), gold: mat({ color: 0xffc83d, emissive: 0x6a4a00, metalness: 0.4, roughness: 0.35 }), kiste: mat({ color: 0x6b4a2a }), band: mat({ color: 0x2c2c2e, metalness: 0.5 }), tuer: mat({ color: 0x5a2f22 }), spur: innenH.mat.spur };
    netz.ereignis.geheim = m => this.stand(m);
    netz.ereignis.zettel = nr => this.zeigen(nr);
    $('zettel-zu').onclick = () => this.schliessen(); $('geheimstand').onclick = () => this.zeigen(null);
    $('zettel-vor').onclick = () => this.blaettern(-1); $('zettel-weiter').onclick = () => this.blaettern(1);
    addEventListener('keydown', e => { if (this.offen && !e.repeat && (e.code === 'Escape' || e.code === tasteVon('aufheben'))) { e.preventDefault(); e.stopImmediatePropagation(); this.schliessen(); } }, true);
  }
  stand(m) {
    this.liste = m.liste;
    const gesperrt = new Set(this.liste.filter(e => e.art === 'tuer' && !e.da).map(e => e.tuer));
    for (const t of this.innen.tueren.values()) if (t.gesperrt && !gesperrt.has(t.id)) this.innen.sperren(t.id, false);
    for (const e of this.liste) if (e.art === 'tuer' && !e.da) this.innen.sperren(e.tuer, true, e.raum);
    this.innen.sperrMerk = new Map(this.liste.filter(e => e.art === 'tuer' && !e.da).map(e => [e.tuer, e.raum]));   // Häuser, die erst später nachgeladen werden
    // Vorratsbehälter (abgeschlossene Zimmer: von Anfang an; Diele/Regal: nach dem Aufdecken)
    const soll = new Map(this.liste.filter(e => e.art === 'tuer' || ((e.art === 'diele' || e.art === 'regal') && e.da)).map(e => [e.id + 'v', { id: e.id + 'v', art: 'geheimvorrat', x: e.kiste?.[0] ?? e.x, z: e.kiste?.[1] ?? e.z, b: 0, ebene: e.ebene }]));
    const bk = this.behaelter(); if (bk) { for (let i = bk.liste.length - 1; i >= 0; i--) if (bk.liste[i].art === 'geheimvorrat' && !soll.has(bk.liste[i].id)) bk.liste.splice(i, 1); for (const [id, o] of soll) if (!bk.liste.some(b => b.id === id)) bk.liste.push(o); }
    this.bauen(soll);
    const { zettel, andenken } = m.zahlen, k = $('geheimstand'); k.hidden = !(zettel[0] || andenken[0]);
    k.textContent = [zettel[1] ? `Zettel ${zettel[0]}/${zettel[1]}` : '', andenken[1] ? `Andenken ${andenken[0]}/${andenken[1]}` : ''].filter(Boolean).join(' · ');
    if (this.offen) this.zeichneSeite();
  }
  bauen(vorraete) {
    for (const o of this.dinge.values()) { o.traverse(q => { if (q.userData.eigen) q.geometry.dispose(); }); this.scene.remove(o); }
    this.dinge.clear();
    const F = this.form, M = this.mat, netz = (f, m) => new THREE.Mesh(f, m);
    const neu = (id, e, y, ...teile) => { const g = new THREE.Group(); g.add(...teile); g.position.set(e.x, y, e.z); g.userData = { innen: true, y, art: e.art }; this.scene.add(g); this.dinge.set(id, g); return g; };
    const flach = s => { const q = netz(spurGeometrie([s]), M.spur); q.userData.eigen = true; q.renderOrder = 2; return q; };
    for (const e of this.liste) {
      const boden = e.y + 0.02;
      if (e.art === 'tuer') {
        if (!e.da) {   // Türblatt quer in der Öffnung, Schloss in Griffhöhe
          const t = netz(F.tuer, M.tuer); t.position.x = -0.56; const s = netz(F.schloss, M.gold); s.position.set(0.36, 1.05, 0);
          neu(e.id, e, e.y, t, s).rotation.y = Math.atan2(-e.nx, -e.nz);
        }
      } else if (e.art === 'diele' || e.art === 'regal') {
        if (!e.da) neu(e.id, { ...e, x: 0, z: 0 }, 0, flach({ t: SPUR[e.art === 'diele' ? 'diele' : 'bogen'], x: e.x, y: boden, z: e.z, dreh: e.art === 'regal' ? (e.w ?? 0) : (e.x * 7) % 6.28, b: e.art === 'diele' ? 0.75 : 0.9, h: e.art === 'diele' ? 0.75 : 0.9 })).userData.mitte = [e.x, e.z];
      } else if (!e.da) {
        if (e.art === 'zettel') neu(e.id, e, e.y + 0.008, netz(F.papier, M.papier)).rotation.y = (e.x * 13) % 6.28;
        else if (e.art === 'stueck') neu(e.id, e, e.y + 0.12, netz(F.stueck, M.gold));
        else neu(e.id, e, e.y + 0.05, netz(F.ring, M.gold), netz(F.bart, M.gold));
      }
    }
    for (const v of vorraete.values()) { const e = this.liste.find(q => q.id + 'v' === v.id); neu(v.id, { ...v, art: 'kiste' }, e.y, netz(F.kiste, M.kiste), netz(F.band, M.band)); }
  }
  // v = eigene Lage: nur Nahes zeigen, Andenken drehen
  aktualisieren(dt, v) {
    this.zeit += dt;
    for (const o of this.dinge.values()) {
      const [x, z] = o.userData.mitte ?? [o.position.x, o.position.z];
      o.visible = Math.abs(x - v.x) < SICHT && Math.abs(z - v.z) < SICHT;
      if (o.visible && o.userData.art === 'stueck') { o.rotation.y = this.zeit * 1.6; o.position.y = o.userData.y + Math.sin(this.zeit * 2.4) * 0.03; }
    }
  }
  naechstes(v) {
    let best = null, bd = 1e9;
    for (const e of this.liste) {
      if (e.da || e.ebene !== (v.ebene ?? 0)) continue;
      const d = Math.hypot(e.x - v.x, e.z - v.z); if (d > GEHEIM_REICH[e.art] || d >= bd) continue;
      if (e.art !== 'tuer' && !this.kollision.sichtfrei(v.x, v.z, e.x, e.z, e.ebene, e.ebene)) continue;
      best = e; bd = d;
    }
    return best;
  }
  hinweis(e) { return e.art === 'tuer' && e.schluessel ? 'E: Tür aufschließen' : GEHEIM_HINWEIS[e.art]; }
  nimm(e) { this.netz.senden2('geheim', e.id); }
  // ---- Notizheft
  get offen() { return !$('zettel').hidden; }
  gefunden() { return this.liste.filter(e => e.art === 'zettel' && e.da).map(e => e.nr).sort((a, b) => a - b); }
  zeigen(nr) { const g = this.gefunden(); this.seite = nr ?? g[0] ?? null; $('zettel').hidden = false; this.zeichneSeite(); this.beiAuf(); }
  blaettern(s) { const g = this.gefunden(); if (!g.length) return; this.seite = g[(g.indexOf(this.seite) + s + g.length) % g.length]; this.zeichneSeite(); }
  zeichneSeite() {
    const z = ZETTEL[this.seite], g = this.gefunden(), von = this.liste.filter(e => e.art === 'zettel').length;
    $('zettel-titel').textContent = z ? z.titel : 'Notizheft';
    $('zettel-text').textContent = z ? z.text : 'Noch kein Zettel gefunden. Sie liegen in den Häusern.';
    $('zettel-nr').textContent = z ? `Seite ${this.seite + 1} von ${von} · ${g.length} gefunden` : '';
    $('zettel-vor').hidden = $('zettel-weiter').hidden = g.length < 2;
  }
  schliessen() { if (!this.offen) return; $('zettel').hidden = true; this.beiZu(); }
}
