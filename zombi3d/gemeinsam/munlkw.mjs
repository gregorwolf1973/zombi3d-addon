// 25.12. Gregor: „Nachschub für Panzermunition oder Puma, woher bekomme ich die? Muss ich da immer ganz zurückfahren?“ – Taste 6 im Leopard, Marder, Puma oder Skyranger ruft einen
// Munitions-Lkw (server/munlkw.mjs): er kommt von hinten über die Straßen, hält neben dem Fahrzeug und ist dort eine Ladestelle (server/fahrzeugmun.mjs ladestellen).
export const MUNLKW = Object.freeze({
  art: 'unimog',
  hinten: [170, 420],   // m Fahrstrecke bis zum Start hinter der eigenen Linie
  frei: 110,            // m: so weit weg vom nächsten Spieler taucht er auf und verschwindet er
  knoten: 260,          // m: so nah muss eine Straße sein
  neben: [8.5, 11],     // m Abstand zum Fahrzeug beim Halten (Ladestelle: MUN_RADIUS)
  steht: 180,           // s bleibt er höchstens stehen
  fertig: 12,           // s nachdem ein Fahrzeug voll ist, fährt er ab
  sperre: 300,          // s bis zum nächsten Ruf
  knapp: 0.25,          // ab diesem Rest der Kanonenmunition zeigt das Spiel den Weg zur nächsten Ladestelle
  hinweis: 75,          // s zwischen zwei Hinweisen
});
export const MUNLKW_NR = 951;   // Netzkennung im Fahrzeugvorrat (gemeinsam/postenpanzer.mjs autosMitPosten)
// Pfeil zur Stelle (dx, dz) aus Sicht der Kamera (yaw wie client/steuerung.mjs: 0 = Blick nach −z)
export const PFEILE = '↑↗→↘↓↙←↖';
export function pfeilZu(dx, dz, yaw) { const v = -Math.sin(yaw) * dx - Math.cos(yaw) * dz, r = Math.cos(yaw) * dx - Math.sin(yaw) * dz; return PFEILE[(Math.round(Math.atan2(r, v) / (Math.PI / 4)) + 8) % 8]; }
