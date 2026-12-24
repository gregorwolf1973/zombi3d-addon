// 22.12. Gregor: „Laden soll es möglichst viel schon vorab im Hintergrund, aber die Auswahl von Soldat/Zivilist und Ausrüstung sollte davon nicht unterbrochen werden.“
// luft() steht zwischen den schweren Schritten des Aufbaus: Nach SCHEIBE_MS Arbeit kommt die Seite zum Zug (Klicks, Vorschau), und solange jemand etwas auswählt
// (Klick, Ziehen an der Figur, Tasten, Rad) oder seine neue Figur noch lädt, wartet der Aufbau – höchstens WARTE_MAX_MS am Stück, damit das Laden nie stehen bleibt.
// Nach „Weiter“ (eilen) schaut niemand mehr auf die Auswahl: große Scheiben, kein Warten.
const SCHEIBE_MS = 12, EILIG_MS = 150, RUHE_MS = 350, WARTE_MAX_MS = 1500, SPERRE_MAX_MS = 6000;
let seit = 0, eilig = false, gedrueckt = false, letzte = -1e9, bewegt = -1e9, sperren = 0;
const uhr = () => performance.now();

if (typeof addEventListener === 'function' && typeof document !== 'undefined') {
  const merken = () => { letzte = uhr(); };
  addEventListener('pointermove', () => { bewegt = uhr(); }, { capture: true, passive: true });
  addEventListener('pointerdown', () => { gedrueckt = true; merken(); }, true);
  for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => { if (gedrueckt) merken(); gedrueckt = false; }, true);
  for (const e of ['keydown', 'wheel', 'input', 'change', 'touchmove']) addEventListener(e, merken, { capture: true, passive: true });
}

// eine Aufgabe später weiter (setTimeout(0) hätte ab der fünften Schachtelung 4 ms Leerlauf und steht in verdeckten Fenstern fast still)
const kanal = typeof MessageChannel === 'function' ? new MessageChannel() : null, reihe = [];
if (kanal) { kanal.port1.onmessage = () => reihe.shift()?.(); kanal.port1.unref?.(); kanal.port2.unref?.(); }
export const abgeben = () => new Promise(ok => { if (kanal && typeof document !== 'undefined') { reihe.push(ok); kanal.port2.postMessage(0); } else setTimeout(ok, 0); });
const kurz = ms => new Promise(ok => setTimeout(ok, ms));

export const bedient = () => !eilig && (gedrueckt || sperren > 0 || uhr() - letzte < RUHE_MS);
// seit einigen Sekunden rührt sich nichts (auch keine Maus): der Aufbau darf größere Stücke nehmen
export const ruht = () => !gedrueckt && sperren === 0 && uhr() - Math.max(letzte, bewegt) > 3000;
export const eilen = (an = true) => { eilig = an; };   // false: zurück zur Auswahl (z. B. falscher Zugangscode)
export const istEilig = () => eilig;
// solange p läuft (neu gewählte Figur lädt), hält der Aufbau an
export function vorrang(p) { sperren++; let aus = false; const los = () => { if (!aus) { aus = true; sperren--; } }; const t = setTimeout(los, SPERRE_MAX_MS); t.unref?.(); Promise.resolve(p).then(los, los); return p; }

export async function luft(sofort = false) {
  if (!sofort && uhr() - seit < (eilig ? EILIG_MS : SCHEIBE_MS)) return;
  await abgeben();
  const bis = uhr() + (sperren > 0 ? SPERRE_MAX_MS : WARTE_MAX_MS);
  while (bedient() && uhr() < bis && !document.hidden) await kurz(25);
  seit = uhr();
}
luft.eilig = istEilig; luft.ruht = ruht;
// so viele Shader darf die Grafikkarte gleichzeitig bekommen: während jemand auswählt wenige (dazwischen zeichnet die Vorschau), nach „Weiter“ alle
export const shaderZugleich = () => (eilig || (typeof document !== 'undefined' && document.hidden) ? Infinity : ruht() ? 6 : 2);
