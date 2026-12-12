// Regeln der Sprachübertragung: wie laut hört A den Mitspieler B? (reine Funktion, ohne Browser testbar; Server UND Client)
// Aus dem 2D-Vorbild (zombies-addon client/sprache_regeln.mjs), auf Meter und die 3D-Welt umgestellt: Häuser und Geschosse kommen aus `Innen`,
// statt der Türkachel zählt die freie Sichtlinie (offene Tür, gleicher Raum).
export const SPRACHE_VORGABE = { hoerweite: 40, stockwerk: 0.35, drinnenDraussen: 0.10, funk: 0.7 };
export const FUNK_ITEM = 'funkgeraet';
// 0.99.92 das Kampf-Headset funkt ebenso (Sprachfunk, Funkruf der Evakuierung)
export const FUNK_DINGE = Object.freeze([FUNK_ITEM, 'kampfheadset']);
// 0.99.147 Gregor: zwei Funkgeräte (Handfunkgerät, Kampf-Headset), „man kann immer nur eines davon gleichzeitig nutzen“. l.funk merkt das angelegte; fehlt es
// (abgelegt, nie gewählt), gilt das Headset vor dem Handfunkgerät. Nur das angelegte wirkt (Gehörschutz des Headsets: client/knalltrauma.mjs).
export function funkAktiv(l) {
  const hat = id => (l?.inv?.zaehle?.(id) ?? 0) > 0; if (!l) return null;
  if (!l.funk || !hat(l.funk)) l.funk = ['kampfheadset', FUNK_ITEM].find(hat) ?? null;
  return l.funk;
}
export const hatFunkDing = inv => FUNK_DINGE.some(id => (inv?.zaehle?.(id) ?? 0) > 0);

const klemme = (v, a, b) => Math.max(a, Math.min(b, v));

// Kurve: volle Lautstärke bis zur Hörweite, danach weich (Kosinus) über weitere 50 % der Hörweite auf 0
export const ABKLINGEN = 0.5;
export function kurve(meter, hoerweite) {
  if (meter <= hoerweite) return 1;
  const ende = hoerweite * (1 + ABKLINGEN);
  if (meter >= ende) return 0;
  return 0.5 * (1 + Math.cos(Math.PI * (meter - hoerweite) / (ende - hoerweite)));
}

// Ort eines Spielers in der Form, die lautstaerke() erwartet: haus = Index des begehbaren Hauses (−1 = draußen), funk = trägt ein Funkgerät
export function sprachOrt(x, z, ebene, innen, funk) { return { x, z, ebene: ebene ?? 0, haus: innen ? innen.hausAn(x, z) : -1, funk: !!funk }; }

// ich hört er → { nah: 0..1, funk: 0..1, pan: -1..1 }
// frei(ich, er): liegt keine Wand dazwischen? (nur gefragt, wenn es darauf ankommt); ich.rx/ich.rz = Rechts-Vektor des Hörers (Kamera) für links/rechts
export function lautstaerke(ich, er, e = {}, frei = () => false) {
  const c = { ...SPRACHE_VORGABE, ...e };
  const aus = { nah: 0, funk: 0, pan: 0 };
  if (!ich || !er) return aus;
  const funk = ich.funk && er.funk ? c.funk : 0;
  const d = Math.hypot(er.x - ich.x, er.z - ich.z), k = kurve(d, c.hoerweite);
  const hi = ich.haus ?? -1, he = er.haus ?? -1;
  let nah = 0;
  if (hi < 0 && he < 0) nah = k;                                               // beide draußen
  else if (hi === he) nah = (ich.ebene ?? 0) === (er.ebene ?? 0) ? Math.max(0.6, k) : c.stockwerk;   // selbes Haus: gleiches Geschoss gut, sonst gedämpft durch die Decke
  else if (k > 0 && frei(ich, er)) nah = k;                                    // offene Tür: wie im Freien
  else if (hi < 0 || he < 0) nah = c.drinnenDraussen * k;                      // einer drinnen, einer draußen: durch die Wand
  const pan = d > 0.3 && Number.isFinite(ich.rx) ? klemme(((er.x - ich.x) * ich.rx + (er.z - ich.z) * ich.rz) / 15, -0.8, 0.8) : 0;
  return { nah: klemme(nah, 0, 1), funk: klemme(funk, 0, 1), pan };
}
