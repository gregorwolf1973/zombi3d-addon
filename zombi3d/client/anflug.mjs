// 14.12. Gregor: Vorteil der Ausbildung Sprengplatz – wer sie hat, hört Artillerie anfliegen (server/einschlag.mjs 'anflug' [x, z in cm, Start in ms, Dauer in ms]).
// Fallender Pfeifton wie bei Brandls Vorführung (client/stationui.mjs pfeifen), leiser mit der Entfernung; ohne Ausbildung kommt die Nachricht gar nicht.
let ac = null;
export function anflugTon([x, z, nach, dauer], wo, lautstaerke = 1) {
  const d = wo ? Math.hypot(x / 100 - wo.x, z / 100 - wo.z) : 0, laut = 0.22 * lautstaerke * Math.max(0.15, 1 - d / 400), s = Math.max(0.3, dauer / 1000);
  setTimeout(() => {
    try {
      const C = ac ??= new (window.AudioContext || window.webkitAudioContext)(), t = C.currentTime, o = C.createOscillator(), g = C.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(380, t + s);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + s * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + s);
      o.connect(g).connect(C.destination); o.start(t); o.stop(t + s + 0.05);
    } catch { /* ohne Ton */ }
  }, Math.max(0, nach));
}
