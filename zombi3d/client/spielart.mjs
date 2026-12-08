// 0.69.0 Spielart im Client: „Zombieapokalypse“ oder „Krieg“ (Verwaltung → Kopfzeile, /info.spielart). Eine Stelle für alles, was sich danach richtet:
// <body class="krieg"> blendet .nur-zombie aus und .nur-krieg ein, data-krieg="…" ersetzt Beschriftungen, Titel und Logo wechseln zu Gefecht3D.
import { infoLaden } from './info.mjs';

let art = 'zombies';
export const krieg = () => art === 'gefecht';
// doppelt genutzte Texte (Fähigkeiten): im Krieg ohne Zombies
export const wort = t => !krieg() ? t : String(t).replace('Bisse und Treffer', 'Treffer').replace(/Zombies/g, 'Gegner');
export async function spielartLaden() {
  art = (await infoLaden()).spielart === 'gefecht' ? 'gefecht' : 'zombies';
  if (!krieg()) return art;
  document.body.classList.add('krieg'); document.title = 'Gefecht3D';
  for (const e of document.querySelectorAll('[data-krieg]')) e.textContent = e.dataset.krieg;
  const logo = document.querySelector('.start-kopf img'); if (logo) { logo.src = 'logo_krieg.svg'; logo.alt = 'Gefecht3D'; }
  return art;
}
export const spielartAnders = neu => (neu === 'gefecht') !== krieg();
export function wechselZeigen(neu) {
  const d = document.createElement('div'); d.id = 'wechsel';
  d.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:#0a0e14;color:#fff;font:600 22px system-ui,sans-serif;text-align:center;padding:20px';
  d.textContent = `Jetzt wird ${neu === 'gefecht' ? 'Krieg' : 'Zombieapokalypse'} gespielt – die Seite lädt neu …`;
  document.body.appendChild(d); document.exitPointerLock?.();
  setTimeout(() => { window.__z3dNeuladen = true; location.reload(); }, 2500);
}
