// 0.92.1 Knalltrauma (Gregor: „Handgranate, Granateinschlag, Panzerschuss im Umkreis von 15 m, dann sollen alle Töne gedämpft sein auf 30 % und ein lautes
// Piepen soll darüberliegen, das nach 30 s abnimmt, im gleichen Zuge werden die Geräusche wieder lauter“). Ohne three/WebAudio: nur der Verlauf über die Zeit.
export const TRAUMA = Object.freeze({
  radius: 15,        // m: so nah muss der Knall sein (Artillerie Stufe 2–3, explodierendes Fahrzeug)
  // 0.99.91 Gregor: Radius je Knall – kleiner Einschlag (RPG, Panzerfaust, Stufe 1) und Handgranate 8 m, Panzerkanone und PzH-Abschuss 10 m (spiele-Option trauma)
  klein: 8, kanone: 10,
  dauer: 8,          // s bis alles wieder normal klingt (0.99.91 Gregor: Pfeifen und gedämpftes Hören 8 s, vorher 30)
  piepDauer: 8,      // s: so lange piept es (0.96.1–0.99.90: 30 % kürzer als die Dämpfung)
  leise: 0.3,        // Lautstärke direkt nach dem Knall (Anteil)
  dumpfHz: 500,      // Tiefpass direkt nach dem Knall (dumpf wie unter Wasser)
  offenHz: 20000,    // Tiefpass ganz offen
  piepHz: 3700,      // Tinnitus-Ton
  verzug: 0.2,       // 0.95.0 s: der auslösende Knall spielt erst voll, danach setzen Dämpfung und Piepen ein
  piepLaut: 0.22,    // Gain des Piepens direkt nach dem Knall (vor der Gesamtlautstärke)
});
// 0.99.92 Gregor: Kampf-Headset mit Gehörschutz (Vorbild: pegelabhängiger Gehörschutz mit Funk) – kein Knalltrauma; Knalle (Einschlag, Kanone) und Schüsse
// werden gedämpft, leise Töne (Schritte, Umgebung, Zombies) etwas angehoben; Funksprüche klar (unverändert). Faktoren auf die Lautstärke eines Tons.
export const HEADSET = Object.freeze({ id: 'kampfheadset', knall: 0.45, schuss: 0.6, leise: 1.35 });
export function headsetFaktor(gruppe, o = {}, name = '') {
  if (name === 'funk' || name === 'funkPiep') return 1;
  if (o.knall) return HEADSET.knall;
  if (o.schuss || gruppe === 'waffen') return HEADSET.schuss;
  return gruppe === 'umgebung' || gruppe === 'zombies' ? HEADSET.leise : 1;
}
const glatt = x => x * x * (3 - 2 * x);
// t: Sekunden seit dem Knall (null/negativ = kein Trauma) → { laut: Anteil 0..1, hz: Tiefpass, piep: Gain }
export function traumaStand(t) {
  if (t == null || !(t >= 0) || t >= TRAUMA.dauer) return { laut: 1, hz: TRAUMA.offenHz, piep: 0 };
  const a = t / TRAUMA.dauer, g = glatt(a);
  return {
    laut: TRAUMA.leise + (1 - TRAUMA.leise) * g,
    hz: TRAUMA.dumpfHz * Math.pow(TRAUMA.offenHz / TRAUMA.dumpfHz, g),   // logarithmisch: das Ohr hört Frequenzen so
    piep: TRAUMA.piepLaut * (1 - Math.min(1, t / TRAUMA.piepDauer)) ** 2,
  };
}
// Löst dieser Knall ein Trauma aus? (eigene Kanone im eigenen Panzer: nein – die Besatzung hört sie gedämpft durch die Panzerung)
export const traumaKnall = (name, o, abstand) => !!o?.knall && !o.eigen && (name === 'einschlag' || name === 'kanone') && abstand <= (o.trauma ?? (name === 'kanone' ? TRAUMA.kanone : TRAUMA.radius));
// 0.95.0 Gregor: Tunnelblick nach dem Knall. t: s seit dem Knall (null = aus) → { an, mitte: Öffnung (Anteil bis zur Bildecke; Rand schwarz ab hier),
// weich: Anteil davor, in dem der Verlauf beginnt, deckkraft } – Anfangs Sichtfeld ~40 % der Mitte, klingt in TRAUMA.dauer s ab.
export function traumaSicht(t) {
  if (t == null || !(t >= 0) || t >= TRAUMA.dauer) return { an: false, mitte: 1.2, weich: 0.6, deckkraft: 0 };
  const a = t / TRAUMA.dauer, g = glatt(a), ende = a > 0.85 ? glatt((a - 0.85) / 0.15) : 0;
  return { an: true, mitte: 0.4 + 0.8 * g, weich: 0.55, deckkraft: 1 - ende };
}
// DOM-Überlagerung (schwarzer Rand mit radialem Verlauf); liefert die Funktion für Ton.beiTraumaSicht
export function traumaOverlay(dok = document) {
  const d = dok.createElement('div'); d.id = 'trauma-sicht'; d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:30;display:none';
  dok.body.append(d);
  return st => {
    if (!st.an) { d.style.display = 'none'; return; }
    d.style.display = 'block'; d.style.opacity = st.deckkraft.toFixed(3);
    d.style.background = `radial-gradient(circle farthest-corner at 50% 50%, transparent ${(st.mitte * st.weich * 100).toFixed(1)}%, rgba(0,0,0,0.97) ${(st.mitte * 100).toFixed(1)}%)`;
  };
}
