// 0.99.150 Gregor 11.12.: Kurztasten zu Fuß je Spieler umbelegbar (gemerkt in localStorage `zombi3d.tasten`). Fest bleiben: WASD und Pfeile, Umschalt, Alt, Leertaste, Tab,
// CapsLock, Esc, Q (Befehle), F3 sowie alle Fahrzeugtasten (client/fahrklient.mjs). Touch-Bedienung ist nicht betroffen.
const SCHLUESSEL = 'zombi3d.tasten';
// Aktion → Standardtaste (e.code), Name deutsch/englisch (die englische Fassung kommt über client/uebersetzung.mjs; hier beides, damit die Liste ohne Wörterbuch stimmt)
export const AKTIONEN = [
  { id: 'aufheben', code: 'KeyE', de: 'Aufheben / durchsuchen / benutzen', en: 'Pick up / search / use' },
  { id: 'nachladen', code: 'KeyR', de: 'Nachladen', en: 'Reload' },
  { id: 'schlag', code: 'KeyF', de: 'Schlag', en: 'Melee' },
  { id: 'zweit', code: 'KeyX', de: 'Zweite Aktion (klettern, Brett)', en: 'Second action (climb, plank)' },
  { id: 'waffe1', code: 'Digit1', de: 'Waffe 1', en: 'Weapon 1' },
  { id: 'waffe2', code: 'Digit2', de: 'Waffe 2', en: 'Weapon 2' },
  { id: 'nahkampf', code: 'Digit3', de: 'Nahkampf', en: 'Melee weapon' },
  { id: 'granate', code: 'Digit4', de: 'Granate', en: 'Grenade' },
  { id: 'molotow', code: 'Digit5', de: 'Molotow', en: 'Molotov' },
  { id: 'nachschub', code: 'Digit6', de: 'Nachschub abwerfen', en: 'Supply drop' },   // 21.12.
  { id: 'granatwerfer', code: 'Digit7', de: 'Granatwerfer unter dem Lauf (GP-30)', en: 'Under-barrel launcher (GP-30)' },   // 25.12.
  { id: 'inventar', code: 'KeyI', de: 'Inventar (auch Tab)', en: 'Inventory (also Tab)' },
  { id: 'lampe', code: 'KeyL', de: 'Taschenlampe', en: 'Flashlight' },
  { id: 'nachtsicht', code: 'KeyN', de: 'Nachtsichtgerät', en: 'Night vision' },
  { id: 'fernglas', code: 'KeyY', de: 'Fernglas', en: 'Binoculars' },   // 12.12.: KeyY = auf der deutschen Tastatur das Z
  { id: 'heilen', code: 'KeyH', de: 'Verband', en: 'Bandage' },
  { id: 'trinken', code: 'KeyG', de: 'Trinken', en: 'Drink' },
  { id: 'essen', code: 'KeyB', de: 'Essen', en: 'Eat' },
  { id: 'autofeuer', code: 'KeyB', de: 'Automatisch feuern', en: 'Auto fire' },
  { id: 'botmodus', code: 'KeyK', de: 'Bot-Modus', en: 'Bot mode' },
  { id: 'abfang', code: 'KeyJ', de: 'Abfangdrohne', en: 'Interceptor drone' },
  { id: 'fpv', code: 'KeyC', de: 'FPV-Drohne', en: 'FPV drone' },
  { id: 'beob', code: 'KeyO', de: 'Beobachtungsdrohne', en: 'Observation drone' },
  { id: 'sprechen', code: 'KeyT', de: 'Sprechtaste (halten)', en: 'Push to talk (hold)' },
  { id: 'chat', code: 'Enter', de: 'Chat', en: 'Chat' },
  { id: 'kamera', code: 'KeyV', de: 'Kamera', en: 'Camera' },
  { id: 'hinlegen', code: 'KeyZ', de: 'Hinlegen / aufstehen', en: 'Prone / stand up' },
  { id: 'ducken', code: /^en-US/i.test(globalThis.navigator?.language ?? '') ? 'Backquote' : 'IntlBackslash', de: 'Ducken (knien) / aufstehen', en: 'Crouch (kneel) / stand up' },   // 24.12. „<“ links neben Y; US-Tastaturen haben sie nicht
  { id: 'karte', code: 'KeyM', de: 'Karte', en: 'Map' },
  { id: 'punkte', code: 'KeyP', de: 'Punkte und Fähigkeiten', en: 'Points and skills' },
  { id: 'lage', code: 'KeyU', de: 'Lage', en: 'Situation' },
];

const NACH_ID = new Map(AKTIONEN.map(a => [a.id, a]));
// Nicht belegbar (feste Tasten) – e.code
export const FEST = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight',
  'Space', 'Tab', 'CapsLock', 'Escape', 'F3', 'F5', 'F11', 'F12', 'NumpadAdd', 'NumpadSubtract', 'Backspace']);
let eigene = {};   // Aktion → code (nur Abweichungen vom Standard)
let nachCode = null;   // code → Aktion, aus Standard + eigener Wahl
const lies = () => { try { const o = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
function bauen() {
  nachCode = new Map();
  for (const a of AKTIONEN) { const c = eigene[a.id] ?? a.code; if (!nachCode.has(c)) nachCode.set(c, a.id); }
}
export function tastenLaden() { eigene = {}; for (const [k, v] of Object.entries(lies())) if (NACH_ID.has(k) && typeof v === 'string' && !FEST.has(v)) eigene[k] = v; bauen(); }
const speichern = () => { try { localStorage.setItem(SCHLUESSEL, JSON.stringify(eigene)); } catch { /* privater Modus */ } };
tastenLaden();
export const tasteVon = id => eigene[id] ?? NACH_ID.get(id)?.code ?? '';
// e.code → Aktion (oder null); bei doppelter Standardbelegung (B: Auto-Feuer und Essen) gewinnt die erste, die zweite fragt `aktionenVon`
export const aktionVon = code => nachCode.get(code) ?? null;
export const aktionenVon = code => AKTIONEN.filter(a => tasteVon(a.id) === code).map(a => a.id);
// 12.12. Gregor „in der Übersicht steht hinlegen Z, ich nutze aber Y“: e.code nennt die Lage der Taste auf einer US-Tastatur (KeyZ = deutsches Y).
// Angezeigt wird der Buchstabe, der auf der eigenen Tastatur steht: Belegung aus dem Browser (navigator.keyboard, nur Chrome/Edge über https),
// sonst bei QWERTZ-Sprachen Y/Z getauscht; jeder Tastendruck (tasteGelernt) berichtigt das. Bei Änderung ruft er die Beobachter (Hilfe, Tastenfenster).
const LAGE = new Map(), beobachter = new Set();
const QWERTZ = /^(de|cs|sk|hu|sl|hr|sq|bs|sr-latn)\b/i;
if (QWERTZ.test(globalThis.navigator?.language ?? '')) { LAGE.set('KeyY', 'Z'); LAGE.set('KeyZ', 'Y'); }
const geaendert = () => { for (const f of beobachter) try { f(); } catch { /* Anzeige */ } };
export const beiTastenNamen = f => beobachter.add(f);
export function tasteGelernt(e) {
  if (!/^Key[A-Z]$/.test(e?.code ?? '') || typeof e.key !== 'string' || e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) return;
  const b = e.key.toUpperCase(); if (!/^\p{L}$/u.test(b)) return;
  if ((LAGE.get(e.code) ?? e.code.slice(3)) !== b) { LAGE.set(e.code, b); geaendert(); }
}
try {
  globalThis.navigator?.keyboard?.getLayoutMap?.().then(m => {
    let neu = false;
    for (const [c, k] of m) if (/^Key[A-Z]$/.test(c) && typeof k === 'string' && k.length === 1) { const b = k.toUpperCase(); if ((LAGE.get(c) ?? c.slice(3)) !== b) { LAGE.set(c, b); neu = true; } }
    if (neu) geaendert();
  }).catch(() => {});
} catch { /* ohne Keyboard-API */ }
// Anzeige: 'KeyE' → 'E' (bzw. der Buchstabe der eigenen Tastatur), 'Digit4' → '4', 'Enter' → 'Enter'
export const tastenName = c => (/^Key[A-Z]$/.test(c) ? LAGE.get(c) ?? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^Numpad\d$/.test(c) ? 'Num' + c.slice(6) : c === 'Backquote' ? (/^en-US/i.test(globalThis.navigator?.language ?? '') ? '`' : '^') : c === 'IntlBackslash' ? '<' : c);
export const tasteName = id => tastenName(tasteVon(id));
// Zuweisen: '' = ok, sonst Grund (Text; die Oberfläche übersetzt)
export function zuweisen(id, code) {
  if (!NACH_ID.has(id)) return 'Unbekannte Aktion';
  if (FEST.has(code)) return 'Diese Taste ist fest belegt';
  const dop = AKTIONEN.find(a => a.id !== id && tasteVon(a.id) === code); if (dop) return 'Schon belegt: ' + dop.de;
  if (code === NACH_ID.get(id).code) delete eigene[id]; else eigene[id] = code;
  bauen(); speichern(); return '';
}
export function tastenStandard() { eigene = {}; bauen(); speichern(); }
export const tastenGeaendert = () => Object.keys(eigene).length > 0;
// Text mit „E: …“ bzw. „X: …“ auf die eigene Belegung umschreiben (Hinweise am Fadenkreuz, Hilfe)
export function hinweisUmschreiben(t) {
  if (!tastenGeaendert() || typeof t !== 'string') return t;
  const e = tasteName('aufheben'), x = tasteName('zweit');
  return t.replace(/(^|· )E: /g, `$1${e}: `).replace(/(^|· )X: /g, `$1${x}: `);
}
