// 24.12. Feldzug im Client: Karte auf der Startseite (Gebiet, Lage, Fortschritt) und das Bild beim Gebietswechsel. Der Server (server/feldzug.mjs) schließt die Räume, lädt die
// Welt des nächsten Gebiets und meldet sie dann in /info; erst danach lädt die Seite neu – vorher antwortet er nicht oder nennt noch das alte Gebiet.
import { infoLaden } from './info.mjs';

const el = (art, klasse, text) => { const e = document.createElement(art); if (klasse) e.className = klasse; if (text !== undefined) e.textContent = text; return e; };

export async function feldzugKarte(ziel) {
  const f = (await infoLaden()).feldzug; if (!f || !ziel) return;
  const stand = f.endkampf ? 'Endkampf steht bevor' : `Runde ${f.runde} von ${f.runden} · ${f.erfuellt} von ${f.ziel} Aufträgen erfüllt`;
  const balken = el('span', 'fz-balken'), fuell = el('i'); fuell.style.width = `${Math.round(100 * f.erfuellt / Math.max(1, f.ziel))}%`; balken.append(fuell);
  ziel.replaceChildren(el('b', '', `Feldzug ${f.nr}/${f.von}`), el('strong', '', f.titel), el('span', 'fz-lage', f.lage), balken, el('small', '', f.gewonnen ? `${stand} · 🎖️ schon ${f.gewonnen}-mal gewonnen` : stand)); ziel.hidden = false;
}

// 25.12. Schluss des Feldzugs (server/feldzug.mjs rueckblick): je Gebiet eine Karte mit Bild, Satz und Zahlen, darunter die Summe. r = { text, gewonnen, gebiete: [{ id, name, text, zahlen }] }
const dauer = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`; };
const NAMEN = ['Spielzeit', 'Aufträge', 'Gegner', 'Fahrzeuge', 'Am Boden', 'Niederlagen'];
const werte = (z, klasse) => { const d = el('dl', klasse); z.forEach((v, i) => { const e = el('div'); e.append(el('dt', '', NAMEN[i]), el('dd', '', i ? v.toLocaleString() : dauer(v))); d.append(e); }); return d; };
export function schlussBauen(r) {
  const w = el('div', 'fs'), karten = el('div', 'fs-karten'), da = r.gebiete.filter(g => g.zahlen);
  r.gebiete.forEach((g, i) => {
    const k = el('section', 'fs-karte'), b = el('img'); b.src = `feldzug/${g.id}.webp`; b.alt = ''; b.width = 640; b.height = 360; b.onerror = () => b.remove();
    k.append(b, el('h3', '', `${i + 1}. ${g.name}`), el('p', '', g.text), g.zahlen ? werte(g.zahlen, 'fs-zahlen') : el('small', '', 'Hier wurde noch nicht mitgezählt.')); karten.append(k);
  });
  w.append(el('p', 'fs-text', r.text ?? ''), karten);
  if (da.length > 1) w.append(el('h3', 'fs-summe', 'Der ganze Feldzug'), werte(NAMEN.map((_, i) => da.reduce((s, g) => s + g.zahlen[i], 0)), 'fs-zahlen fs-gesamt'));
  if (r.gewonnen > 1) w.append(el('p', 'fs-mal', `Ihr habt den Feldzug zum ${r.gewonnen}. Mal gewonnen.`));
  return w;
}

export function gebietWechselZeigen(m, basis = '') {
  document.exitPointerLock?.();
  const d = el('div'); d.id = 'gebietswechsel'; d.setAttribute('role', 'status');
  const warten = el('small', '', 'Das neue Gebiet wird vorbereitet …');
  d.append(el('span', 'gw-oben', 'Verlegung'), ...(m.titel ? [el('h2', '', m.titel), el('p', '', m.lage)] : []), warten); document.body.appendChild(d);
  const ab = performance.now();
  const pruefe = async () => {
    let da = false; try { const r = await fetch(basis + 'info', { cache: 'no-store' }), id = r.ok ? (await r.json()).level?.id : null; da = m.level ? id === m.level : !!id && id !== m.alt; } catch { /* Server lädt gerade */ }
    if (da) { window.__z3dNeuladen = true; location.reload(); return; }
    if (performance.now() - ab > 90000) warten.textContent = 'Das dauert länger als sonst – bitte noch etwas Geduld.';
    setTimeout(pruefe, 1500);
  };
  setTimeout(pruefe, m.titel ? 3000 : 300);   // so lange ist der Text mindestens zu lesen
}
// Beitritt abgelehnt, weil das Gebiet gewechselt hat oder gerade wechselt (wer auf der Startseite stand, hat noch die alte Welt geladen): warten und neu laden
export async function gebietVeraltet(fehler) {
  if (!/Das Gebiet (wechselt|hat gewechselt)/.test(String(fehler?.message ?? fehler))) return false;
  gebietWechselZeigen({ alt: (await infoLaden()).level?.id }); return true;
}
