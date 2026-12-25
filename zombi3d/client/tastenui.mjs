// 0.99.150 Gregor 11.12.: Knopf „Tasten“ (Einstellungen und Heldenwahl) → Liste Aktion | Taste; anklicken, dann die neue Taste drücken. Doppelbelegung wird abgewiesen
// (Meldung mit Namen der Aktion), „Standard“ setzt alles zurück. Die Texte sind zweisprachig eingebaut. Regeln und Speicher: client/tastenbelegung.mjs.
import { englisch } from './uebersetzung.mjs';
import { AKTIONEN, tasteVon, tastenName, tasteName, zuweisen, tastenStandard, tastenGeaendert, tasteGelernt, beiTastenNamen } from './tastenbelegung.mjs';

const TEXT = englisch
  ? { knopf: 'Keys', titel: 'Keys on foot', hilfe: 'Click an action, then press the new key. Fixed: W A S D / arrows, Shift, Alt, Space, Tab, CapsLock, Esc, Q, vehicle keys.', standard: 'Standard', zu: 'Close', druecken: 'press a key …', fest: 'This key is fixed', belegt: 'Already used by: ' }
  : { knopf: 'Tasten', titel: 'Tasten zu Fuß', hilfe: 'Aktion anklicken, dann die neue Taste drücken. Fest: W A S D / Pfeile, Umschalt, Alt, Leertaste, Tab, CapsLock, Esc, Q, Fahrzeugtasten.', standard: 'Standard', zu: 'Schließen', druecken: 'Taste drücken …', fest: 'Diese Taste ist fest belegt', belegt: 'Schon belegt: ' };
const el = (art, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(art), eig); e.append(...kinder); return e; };
const name = a => (englisch ? a.en : a.de);
let fenster = null, hilfeStandard = null;
// F3-Tastenhilfe (#hilfe): bei eigener Belegung neu geschrieben, sonst bleibt der Text aus index.html (samt Übersetzung); im Fahrzeug unberührt
export function hilfeAktualisieren() {
  const h = document.getElementById('hilfe'); if (!h || /^W\/S/.test(h.textContent.trim())) return;
  hilfeStandard ??= h.innerHTML;
  if (!tastenGeaendert() && tasteName('hinlegen') === 'Y') { h.innerHTML = hilfeStandard; return; }   // 12.12. Standardtext nennt Y (deutsche Tastatur); andere Tastatur → neu schreiben
  const k = tasteName, de = !englisch, h2 = id => k(id).replace('<', '&lt;');
  h.innerHTML = de
    ? `WASD gehen · Shift halten = rennen · Alt halten = schleichen · CapsLock = Dauerrennen · ${k('hinlegen')} = hinlegen/aufstehen · ${h2('ducken')} = ducken (knien) · Leertaste = springen, aus dem Graben klettern<br>Linke Maustaste = Schlag/Feuer · Rechte Maustaste halten = Zielen (Shift = Atem anhalten) · ${k('nachladen')} = Nachladen · ${k('schlag')} = Schlag · ${k('granate')}/${k('molotow')} = Granate/Molotow<br>${k('waffe1')}/${k('waffe2')}/${k('nahkampf')} oder Mausrad = Waffe 1/Waffe 2/Nahkampf · ${k('aufheben')} = durchsuchen/aufheben/verbauen · ${k('zweit')} = klettern · ${k('aufheben')} halten = Mitspieler wiederbeleben<br>${k('inventar')} oder Tab = Inventar · ${k('trinken')} = trinken · ${k('essen')} = essen · ${k('lampe')} = Taschenlampe · ${k('nachtsicht')} = Nachtsicht · ${k('fpv')}/${k('abfang')}/${k('beob')} = Drohnen · ${k('heilen')} = Verband · ${k('karte')} = Karte · ${k('chat')} = Chat · ${k('sprechen')} = Sprechtaste<br>Klick = Maus fangen · Strg + Mausrad = Zoom · ${k('kamera')} = Kamera · ${k('punkte')} = Punkte · ${k('lage')} = Lage · Q = Befehle an die Bots · Esc = Menü`
    : `WASD walk · hold Shift = run · hold Alt = sneak · CapsLock = auto-run · ${k('hinlegen')} = prone/stand up · ${h2('ducken')} = crouch (kneel) · Space = jump, climb out of trenches<br>Left mouse = melee/fire · hold right mouse = aim (Shift = hold breath) · ${k('nachladen')} = reload · ${k('schlag')} = melee · ${k('granate')}/${k('molotow')} = grenade/molotov<br>${k('waffe1')}/${k('waffe2')}/${k('nahkampf')} or mouse wheel = weapon 1/weapon 2/melee · ${k('aufheben')} = search/pick up/build · ${k('zweit')} = climb · hold ${k('aufheben')} = revive a teammate<br>${k('inventar')} or Tab = inventory · ${k('trinken')} = drink · ${k('essen')} = eat · ${k('lampe')} = flashlight · ${k('nachtsicht')} = night vision · ${k('fpv')}/${k('abfang')}/${k('beob')} = drones · ${k('heilen')} = bandage · ${k('karte')} = map · ${k('chat')} = chat · ${k('sprechen')} = push to talk<br>Click = capture mouse · Ctrl + wheel = zoom · ${k('kamera')} = camera · ${k('punkte')} = points · ${k('lage')} = situation · Q = bot commands · Esc = menu`;
}

export function tastenFensterOeffnen() {
  if (fenster) return;
  let wartet = null, meldung = el('div', { className: 'tasten-meldung' });
  const liste = el('div', { className: 'tasten-liste' }), knoepfe = new Map();
  const zeichnen = () => {
    hilfeAktualisieren();
    liste.replaceChildren(...AKTIONEN.map(a => {
      const b = el('button', { type: 'button', className: 'tasten-taste', textContent: wartet === a.id ? TEXT.druecken : tastenName(tasteVon(a.id)) }); b.dataset.aktion = a.id;
      b.onclick = () => { wartet = a.id; meldung.textContent = ''; zeichnen(); };
      return el('div', { className: 'tasten-zeile' }, el('span', { textContent: name(a) }), b);
    }));
  };
  const zu = () => { removeEventListener('keydown', taste, true); fenster.remove(); fenster = null; neuZeichnen = null; };
  function taste(e) {
    if (e.code === 'F5' || e.code === 'F12') return;
    tasteGelernt(e);
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (!wartet) { if (e.code === 'Escape') zu(); return; }
    if (e.code === 'Escape') { wartet = null; zeichnen(); return; }
    const g = zuweisen(wartet, e.code);
    if (g) meldung.textContent = g.startsWith('Schon belegt: ') ? TEXT.belegt + (englisch ? AKTIONEN.find(a => a.de === g.slice(14))?.en : g.slice(14)) : TEXT.fest; else { meldung.textContent = ''; wartet = null; }
    zeichnen();
  }
  const std = el('button', { type: 'button', textContent: TEXT.standard }); std.onclick = () => { tastenStandard(); wartet = null; meldung.textContent = ''; zeichnen(); };
  const schliessen = el('button', { type: 'button', textContent: TEXT.zu }); schliessen.onclick = zu;
  fenster = el('div', { id: 'tastenfenster', role: 'dialog' }, el('div', { className: 'tasten-karte' }, el('h3', { textContent: TEXT.titel }), el('small', { textContent: TEXT.hilfe }), meldung, liste, el('div', { className: 'tasten-fuss' }, std, schliessen)));
  Object.assign(fenster.style, { position: 'fixed', inset: '0', zIndex: '99999', background: 'rgba(0,0,0,.7)', display: 'flex', alignItems: 'center', justifyContent: 'center' });
  Object.assign(fenster.firstChild.style, { background: '#1b2733', color: '#e8eef4', padding: '14px 18px', borderRadius: '10px', maxWidth: '560px', width: '92vw', maxHeight: '88vh', overflow: 'auto', font: '14px system-ui, sans-serif' });
  const stil = el('style', { textContent: '#tastenfenster .tasten-liste{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;margin:8px 0}#tastenfenster .tasten-zeile{display:flex;justify-content:space-between;align-items:center;gap:8px}#tastenfenster .tasten-taste{min-width:64px;font:bold 13px system-ui;padding:3px 8px;border-radius:5px;border:1px solid #4a6a88;background:#2c4054;color:#fff;cursor:pointer}#tastenfenster .tasten-meldung{color:#ffb347;min-height:1.3em;margin-top:6px}#tastenfenster .tasten-fuss{display:flex;gap:10px;justify-content:flex-end}#tastenfenster .tasten-fuss button{padding:5px 14px}@media(max-width:560px){#tastenfenster .tasten-liste{grid-template-columns:1fr}}' });
  fenster.append(stil); document.body.append(fenster); addEventListener('keydown', taste, true); neuZeichnen = zeichnen; zeichnen();
}
let neuZeichnen = null;
beiTastenNamen(() => { hilfeAktualisieren(); neuZeichnen?.(); });   // 12.12. Buchstaben der eigenen Tastatur erst später bekannt

// Knopf in die Einstellungen (#menu .rollen) und in den Kopf der Heldenwahl (.start-kopf-rechts) setzen
function einbauen() {
  hilfeAktualisieren();
  for (const ort of [document.querySelector('#menu .rollen'), document.querySelector('.start-kopf-rechts')]) {
    if (!ort || ort.querySelector('.tasten-knopf')) continue;
    const b = el('button', { type: 'button', className: 'tasten-knopf', textContent: '⌨ ' + TEXT.knopf, title: TEXT.titel }); b.dataset.roh = '';
    b.onclick = e => { e.preventDefault(); tastenFensterOeffnen(); };
    ort.append(b);
  }
}
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', einbauen); else einbauen(); }
