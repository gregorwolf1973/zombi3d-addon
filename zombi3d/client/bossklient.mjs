// 0.65.0 Boss-Zombies im Bild: Name und Lebensbalken oben, sobald einer nahe ist; Gebrüll beim Auftauchen und beim Näherkommen; der Boden bebt nicht, aber man hört ihn.
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { BOSSE } from '../gemeinsam/boss.mjs';

const SICHT = 90, BRUELL_PAUSE = 9;   // m; s zwischen zwei Brüllern
export class BossKlient {
  constructor(ton) {
    this.ton = ton; this.t = 0; this.id = null;
    const el = this.el = document.createElement('div'); el.id = 'bossleiste'; el.hidden = true;
    el.innerHTML = '<b></b><div><i></i></div>'; document.body.appendChild(el);
  }
  // liste = Zombies im Bild; ort = eigener Ort { x, z }
  schritt(dt, liste, ort) {
    let boss = null, bd = SICHT;
    for (const z of liste) { if (!BOSSE[ZOMBIE_TYPEN[z.typ]] || z.anim === ZA.sterben) continue; const d = Math.hypot(z.x - ort.x, z.z - ort.z); if (d < bd) { boss = z; bd = d; } }
    this.el.hidden = !boss; this.t -= dt; if (!boss) return;
    this.el.firstChild.textContent = BOSSE[ZOMBIE_TYPEN[boss.typ]].name; this.el.lastChild.firstChild.style.width = Math.max(2, boss.lp * 5) + '%';
    if (boss.id !== this.id || this.t <= 0) { this.id = boss.id; this.t = BRUELL_PAUSE + Math.random() * 4; this.ton?.spiele('entdeckt', [boss.x, 2, boss.z], 2.2, 0.48 + Math.random() * 0.08, { prio: true }); }
  }
}
