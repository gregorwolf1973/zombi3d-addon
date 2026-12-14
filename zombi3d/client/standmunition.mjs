// 14.12. Gregor: „auf dem Schießstand soll die Munition nie ausgehen. Wenn alle, Fenster ‚Munition aus, Nachladen‘, klick OK → voll“.
// Abzug bei leerem Magazin ohne Vorrat (client/waffenklient.mjs beiLeer) öffnet das Fenster; OK (Klick oder Enter) schickt 'standMunition',
// server/schiessstand.mjs standMunition füllt Magazine und Vorrat aller getragenen Waffen. Nicht während der Panzerabwehr-Übung (Schuss abgezählt).
export class StandMunition {
  constructor({ senden, fangen }) { this.senden = senden; this.fangen = fangen; this.d = null; }
  get offen() { return !!this.d; }
  zeigen() {
    if (this.d) return;
    const d = document.createElement('div'); d.id = 'stand-munition';
    d.style.cssText = 'position:fixed;left:50%;top:42%;transform:translate(-50%,-50%);z-index:60;background:rgba(18,24,30,.93);color:#fff;border:1px solid #6b7c8c;border-radius:8px;padding:18px 28px;text-align:center;font:600 19px system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)';
    const t = document.createElement('div'); t.textContent = 'Munition aus – Nachladen'; t.style.marginBottom = '14px';
    const k = document.createElement('button'); k.textContent = 'OK';
    k.style.cssText = 'font:600 18px system-ui,sans-serif;padding:8px 38px;border-radius:6px;border:0;background:#3d8b4f;color:#fff;cursor:pointer';
    k.addEventListener('click', e => { e.stopPropagation(); this.ok(); });
    d.addEventListener('pointerdown', e => e.stopPropagation()); d.addEventListener('mousedown', e => e.stopPropagation());
    d.append(t, k); document.body.appendChild(d); this.d = d;
    document.exitPointerLock?.(); k.focus();
  }
  ok() { this.senden('standMunition'); this.zu(); this.fangen?.(); }
  zu() { this.d?.remove(); this.d = null; }
}
