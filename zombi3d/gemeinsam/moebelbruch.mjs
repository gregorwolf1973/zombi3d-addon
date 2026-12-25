// 9.12. Gregor: „Briefkästen, Schilder etc. muss ich alles umfahren können mit dem Panzer, LKW etc.“ – Straßenmöbel (gemeinsam/strassenmoebel.mjs) fallen, wenn ein
// Panzer oder Lkw darüberfährt: kein Hindernis mehr (Server UND Client-Vorhersage), der Client blendet die Instanz aus. Id = Index in der Möbelliste (moebelRechnen,
// auf beiden Seiten gleich). Vorbild: Zäune (gemeinsam/zaeune.mjs brechen/fallen/stellen). Reine Rechnung ohne three.js.
const ZELLE = 8, RAND = 1.5;
const schluessel = (i, j) => (i + 4096) * 8192 + (j + 4096);

export class MoebelBruch {
  // liste: [{ x, z, w, l, b }] (strassenmoebel.mjs umfahrListe: w wie bei hindernisse(), l längs (sin w, cos w), b quer)
  constructor(liste, klein = []) {
    this.neu = []; this.version = 0; this.hoerer = []; this.eintrag = new Map(); this.liste = liste; this.weg = new Uint8Array(0); this.kleinSetzen(klein);
  }
  // 9.12. Verkehrszeichen und Ampelmasten (gemeinsam/strassenausstattung.mjs kleinListe: [{ x, z, r }], kein Hindernis, nur Bruchprüfung): Ids nM + Index.
  // Server und Client rechnen die Liste getrennt (die Frei-Prüfung kann abweichen), darum meldet der Server sie mit Lage (fallenBei), nicht mit Id.
  kleinSetzen(klein) {
    const alt = this.weg; this.nM = this.liste.length; this.klein = klein; this.n = this.nM + klein.length; this.seite = new Int8Array(this.n); this.weg = new Uint8Array(this.n); this.weg.set(alt.subarray(0, Math.min(alt.length, this.n))); this.gitter = new Map();
    this.teile = [...this.liste.map(m => ({ x: m.x, z: m.z, ux: Math.sin(m.w), uz: Math.cos(m.w), hl: m.l / 2, hb: m.b / 2, r: Math.hypot(m.l, m.b) / 2 })), ...klein.map(k => ({ x: k.x, z: k.z, ux: 0, uz: 1, hl: k.r, hb: k.r, r: k.r * Math.SQRT2 }))];
    this.teile.forEach((t, id) => {
      for (let i = Math.floor((t.x - t.r - RAND) / ZELLE); i <= Math.floor((t.x + t.r + RAND) / ZELLE); i++)
        for (let j = Math.floor((t.z - t.r - RAND) / ZELLE); j <= Math.floor((t.z + t.r + RAND) / ZELLE); j++) { const c = schluessel(i, j); (this.gitter.get(c) ?? this.gitter.set(c, []).get(c)).push(id); }
    });
  }
  // die Hindernis-Einträge (gemeinsam/hindernisse.mjs, mid = Id) nach jedem setzeAutos neu verknüpfen; schon Gefallene bleiben weg
  // feld: 'mid' Straßenmöbel, 'gid' Gartendinge (dort auch mehrere Hindernisse je Stück)
  binden(hind, feld = 'mid') {
    this.eintrag.clear();
    for (const a of hind?.liste ?? []) { const id = a[feld]; if (id === null || id === undefined) continue; (this.eintrag.get(id) ?? this.eintrag.set(id, []).get(id)).push(a); if (this.weg[id]) a.weg = true; }
  }
  // Kreis (x, z, r) auf dem Umriss eines Fahrzeugs: alles darunter fällt. → Anzahl neu gefallener Stücke
  brechen(x, z, r) {
    const l = this.gitter.get(schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); let n = 0; if (!l) return 0;
    for (let q = 0; q < l.length; q++) {
      const id = l[q]; if (this.weg[id]) continue;
      const t = this.teile[id], dx = x - t.x, dz = z - t.z; if (dx * dx + dz * dz > (t.r + r) ** 2) continue;
      const lang = dx * t.ux + dz * t.uz, quer = dx * t.uz - dz * t.ux, ex = Math.max(Math.abs(lang) - t.hl, 0), ez = Math.max(Math.abs(quer) - t.hb, 0);
      if (ex * ex + ez * ez < r * r && this.fallen(id, true, quer < 0 ? -1 : 1)) { this.neu.push(id); n++; }
    }
    return n;
  }
  // Server-Meldung mit Lage (Verkehrszeichen/Ampel): das nächste Kleinteil im Umkreis fällt. ab: kleinste Id (0.99.150 Gartendinge: 0, alle Stücke)
  fallenBei(x, z, wirklich = true, ab = this.nM) {
    const l = this.gitter.get(schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); let best = -1, bd = 0.4;
    for (const id of l ?? []) if (id >= ab && !this.weg[id]) { const d = Math.hypot(this.teile[id].x - x, this.teile[id].z - z); if (d < bd) { bd = d; best = id; } }
    return best >= 0 && this.fallen(best, wirklich);
  }
  // ein Stück fällt (auch aus der Server-Meldung); wirklich = false: Stand beim Beitritt (ohne Staub). → true, wenn es neu war
  // seite: −1 | 1, auf welcher Seite (quer) das Fahrzeug stand – Plakatwände kippen von ihm weg (client/plakatwand.mjs)
  fallen(id, wirklich = true, seite = 1) {
    if (!this.teile[id] || this.weg[id]) return false;
    this.weg[id] = 1; this.seite[id] = seite; this.version++; for (const a of this.eintrag.get(id) ?? []) a.weg = true;
    for (const h of this.hoerer) h(id, wirklich);
    return true;
  }
  stellen() {
    if (this.weg.some(v => v)) { this.weg.fill(0); this.version++; for (const l of this.eintrag.values()) for (const a of l) a.weg = false; for (const h of this.hoerer) h(-1, false); }
    this.neu.length = 0;
  }
  // Netz und Speicherstand mit Seite: ±(Id + 1)
  seitenListe(l = this.wegListe()) { return l.map(id => (id + 1) * (this.seite[id] || 1)); }
  ausSeiten(l, wirklich = true) { for (const v of l ?? []) this.fallen(Math.abs(v) - 1, wirklich, v < 0 ? -1 : 1); }
  wegListe() { const aus = []; for (let k = 0; k < this.n; k++) if (this.weg[k]) aus.push(k); return aus; }
}
