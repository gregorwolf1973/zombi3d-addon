// „Wo bin ich?“: aktuelle Straße, Standorte der Straßenschilder, markante Gebäude und Namen für die große Karte – ohne three.js, in Node prüfbar.
// Straßennamen und die Lage markanter Gebäude stehen in welt/strassen.json (Felder `n` und `orte`, tools/boden_vorbereiten.py, © OpenStreetMap-Mitwirkende).
// Betriebe tragen ausschließlich die hier ERFUNDENEN Namen (keine echten Marken oder Geschäfte, keine Personennamen, keine Hausnummern).

export const ORT_ARTEN = {
  kirche: { schild: 'Kirche · Safehouse', karte: 'Kirche', farbe: '#2e7d46', schrift: '#fff' },
  hangar: { schild: 'Hangar · Safehouse', karte: 'Hangar', farbe: '#2e7d46', schrift: '#fff' },   // LVL2 Königsdorf: Safehouse im Hangar des Segelflugplatzes
  markt: { schild: 'Korbwunder Markt', karte: 'Korbwunder Markt', farbe: '#b3261e', schrift: '#fff' },
  getraenke: { schild: 'Durstquell Getränke', karte: 'Durstquell', farbe: '#136f8a', schrift: '#fff' },
  baustoffe: { schild: 'Mörtelmeister Baustoffe', karte: 'Mörtelmeister', farbe: '#e08a12', schrift: '#1c1206' },
  reifen: { schild: 'Rundlauf Reifen', karte: 'Rundlauf Reifen', farbe: '#f2c522', schrift: '#141414' },
  sanitaet: { schild: 'Gutschritt Sanitätshaus', karte: 'Sanitätshaus', farbe: '#f4f4f0', schrift: '#7a1020' },
  lager: { schild: 'Hochregal Nord', karte: 'Hochregal Nord', farbe: '#4a5560', schrift: '#fff' },
  halle: { schild: 'Lagerhalle', karte: 'Lagerhalle', farbe: '#5b6168', schrift: '#fff' },
  kinderhaus: { schild: 'Kinderhaus Wirbelwind', karte: 'Kinderhaus', farbe: '#7b4fb0', schrift: '#fff' },
  heim: { schild: 'Seniorenheim', karte: 'Seniorenheim', farbe: '#e9dfc4', schrift: '#33260f' },
  tierarzt: { schild: 'Tierarztpraxis', karte: 'Tierarzt', farbe: '#3f8f6a', schrift: '#fff' },
  spielhalle: { schild: 'Spielhalle Glücksrad', karte: 'Spielhalle', farbe: '#2b2150', schrift: '#ffd34d' },
  // 0.37.0 (Karte 1,5 × 1,5 km): weitere Orte, alle Namen erfunden
  tankstelle: { schild: 'TANKSTELLE', karte: 'Tankstelle', farbe: '#d9381e', schrift: '#fff' },
  schule: { schild: 'Lernwerk Schule', karte: 'Schule', farbe: '#2f5fa8', schrift: '#fff' },
  apotheke: { schild: 'Pillendreher Apotheke', karte: 'Apotheke', farbe: '#1f8a4c', schrift: '#fff' },
  arzt: { schild: 'Praxis Heilfroh', karte: 'Arztpraxis', farbe: '#f4f4f0', schrift: '#1f6fb0' },
  feuerwehr: { schild: 'Feuerwache', karte: 'Feuerwache', farbe: '#b3261e', schrift: '#ffe9a8' },
  rathaus: { schild: 'Rathaus', karte: 'Rathaus', farbe: '#6d5a3c', schrift: '#fff' },
  laden: { schild: 'Kramladen Krümel', karte: 'Krümelladen', farbe: '#c46a1a', schrift: '#fff' },
};

export const imRing = (ring, x, z) => { let d = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > z) !== (ring[j][1] > z) && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) d = !d; return d; };
// nächster Punkt eines Linienzugs (flach [x, z, …]): { d, x, z, ux, uz } (u = Richtung des Abschnitts)
export function naechsterAufLinie(p, x, z) {
  let best = null;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l2 = dx * dx + dz * dz; if (!l2) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz);
    if (!best || d < best.d) { const l = Math.sqrt(l2); best = { d, x: qx, z: qz, ux: dx / l, uz: dz / l }; }
  }
  return best;
}
const FUSS = new Set(['footway', 'path', 'pedestrian']);
export const STRASSE_NAH = 11, STRASSE_HALTEN = 3;   // m neben Fahrbahn und Gehweg; so viel Vorsprung braucht eine andere Straße, damit die Anzeige wechselt

// Name der Straße, auf bzw. neben der man steht (null = keine in der Nähe). vorher: bisher angezeigter Name (gegen Flackern an Kreuzungen)
export function strasseBei(strassen, x, z, vorher = null) {
  const werte = new Map();
  for (const s of strassen ?? []) {
    if (!s.n) continue;
    const q = naechsterAufLinie(s.p, x, z); if (!q) continue;
    const w = Math.max(0, q.d - s.b / 2 - Math.max(s.gl || 0, s.gr || 0)) + (FUSS.has(s.t) ? 1.5 : 0) + q.d * 0.05;
    if (!werte.has(s.n) || w < werte.get(s.n)) werte.set(s.n, w);
  }
  let best = null, bw = STRASSE_NAH;
  for (const [n, w] of werte) if (w < bw) { best = n; bw = w; }
  const alt = werte.get(vorher);
  return alt !== undefined && alt <= Math.min(STRASSE_NAH + STRASSE_HALTEN, bw + STRASSE_HALTEN) ? vorher : best;
}

function schnittpunkt(ax, az, bx, bz, cx, cz, dx, dz) {
  const n = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(n) < 1e-9) return null;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / n, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / n;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + (bx - ax) * t, az + (bz - az) * t] : null;
}
// Kreuzungen und Einmündungen benannter Straßen: [{ x, z, strassen: [{ n, ux, uz }] }] (Richtung je Straße an dieser Stelle). Fußwege zählen nicht.
export function kreuzungen(strassen) {
  const liste = (strassen ?? []).filter(s => s.n && !FUSS.has(s.t)), funde = [];
  for (const a of liste) for (const b of liste) {
    if (a.n >= b.n) continue;
    for (const [s, t] of [[a, b], [b, a]]) for (const i of [0, s.p.length - 2]) { const q = naechsterAufLinie(t.p, s.p[i], s.p[i + 1]); if (q && q.d < 2.5) funde.push([q.x, q.z, a.n, b.n]); }
    for (let i = 0; i + 3 < a.p.length; i += 2) for (let j = 0; j + 3 < b.p.length; j += 2) { const p = schnittpunkt(...a.p.slice(i, i + 4), ...b.p.slice(j, j + 4)); if (p) funde.push([...p, a.n, b.n]); }
  }
  const orte = [];
  for (const [x, z, a, b] of funde) {
    if (orte.some(o => o.namen.has(a) && o.namen.has(b) && Math.hypot(o.x - x, o.z - z) < 40)) continue;   // dasselbe Paar nur einmal je Umkreis
    let o = orte.find(o => Math.hypot(o.x - x, o.z - z) < 14);
    if (!o) orte.push(o = { x, z, namen: new Set() });
    o.namen.add(a); o.namen.add(b);
  }
  return orte.map(o => ({ x: o.x, z: o.z, strassen: [...o.namen].slice(0, 3).map(n => {
    let best = null;
    for (const s of liste) if (s.n === n) { const q = naechsterAufLinie(s.p, o.x, o.z); if (q && (!best || q.d < best.d)) best = q; }
    return { n, ux: best.ux, uz: best.uz };
  }) }));
}
// Platz für den Schilderpfosten an jeder Kreuzung: so nah wie möglich, aber neben allen Fahrbahnen, und frei(x, z) (Häuser, Bäume, Fahrzeuge)
export function schildPlaetze(strassen, frei = () => true) {
  const aus = [];
  for (const k of kreuzungen(strassen)) {
    const nah = strassen.filter(s => { const q = naechsterAufLinie(s.p, k.x, k.z); return q && q.d < 25; });
    suche: for (let r = 3; r <= 16; r += 0.5) for (let w = 0; w < 24; w++) {
      const x = k.x + Math.cos(w * Math.PI / 12 + Math.PI / 4) * r, z = k.z + Math.sin(w * Math.PI / 12 + Math.PI / 4) * r;
      if (nah.some(s => naechsterAufLinie(s.p, x, z).d < s.b / 2 + (FUSS.has(s.t) ? 0.3 : 0.65)) || !frei(x, z)) continue;
      aus.push({ x, z, strassen: k.strassen }); break suche;
    }
  }
  return aus;
}
// markante Gebäude: [{ art, x, z, ring }] – aus welt/strassen.json (orte), ergänzt um die begehbaren Lagerhallen und das Safehouse (innen)
export function markanteOrte(daten) {
  const ringe = daten.grund ?? [], mitte = r => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
  const ringBei = (x, z) => { let best = ringe.find(r => imRing(r, x, z)) ?? null; if (best) return best; let bd = 20; for (const r of ringe) { const [mx, mz] = mitte(r), d = Math.hypot(mx - x, mz - z); if (d < bd) { bd = d; best = r; } } return best; };
  const aus = [], dazu = (art, x, z, ring = ringBei(x, z), name) => { if (ORT_ARTEN[art] && ring && !aus.some(o => o.ring === ring || Math.hypot(o.x - x, o.z - z) < 15)) aus.push(name ? { art, x, z, ring, name } : { art, x, z, ring }); };
  const lager = daten.innen?.haeuser.find(h => h.plan.lager);
  if (lager) dazu(lager.plan?.hangar ? 'hangar' : 'kirche', ...mitte(lager.ring), ringBei(...mitte(lager.ring)) ?? lager.ring);
  for (const o of daten.strassen?.orte ?? []) if (!(lager && (o.art === 'kirche' || o.art === 'hangar'))) dazu(o.art, o.x, o.z, undefined, o.name);
  for (const h of daten.innen?.haeuser ?? []) if (h.plan.halle === 'gewerbe' && !h.plan.thema) dazu('halle', ...mitte(h.ring));
  for (const h of daten.innenKacheln?.index.haeuser ?? []) if (h[6] === 'halle' && ringe[h[0]]) dazu('halle', ...mitte(ringe[h[0]]));   // 0.37.0: Lagerhallen, deren Plan noch nicht geladen ist
  return aus;
}
// Namen für die große Karte: je Straße Messpunkte alle `schritt` m: Map name → [{ x, z, ux, uz }] (längste Straße zuerst)
export function namensPunkte(strassen, schritt = 6) {
  const m = new Map();
  for (const s of strassen ?? []) {
    if (!s.n) continue;
    let l = m.get(s.n); if (!l) m.set(s.n, l = []);
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const dx = s.p[i + 2] - s.p[i], dz = s.p[i + 3] - s.p[i + 1], lang = Math.hypot(dx, dz); if (!lang) continue;
      const n = Math.max(1, Math.round(lang / schritt));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; l.push({ x: s.p[i] + dx * t, z: s.p[i + 1] + dz * t, ux: dx / lang, uz: dz / lang }); }
    }
  }
  return new Map([...m].sort((a, b) => b[1].length - a[1].length));
}
