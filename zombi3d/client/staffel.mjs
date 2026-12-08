// Gestaffeltes Einfügen in die Szene (0.37.0): Neue Weltkacheln bringen mehrere große Netze auf einmal mit; das erste Zeichnen lädt jedes Netz auf die Grafikkarte
// (bei 4-fach gebremstem Prozessor je 3–4 MB mehrere Millisekunden). Die Bauer (haeuser, bodenkacheln, weltobjekte, laternen, schilder, gezeichnetboden) fügen darum in
// diese Staffel ein statt in die Szene: `schritt()` reicht pro Bild höchstens `budget` Byte weiter (mindestens ein Objekt), `alles()` sofort alles (Start, Sprung).
// remove() nimmt auch noch Wartende zurück. Dieselbe Oberfläche wie Object3D (add, remove), mehr brauchen die Bauer nicht.

const byteGroesse = o => {
  let n = 0; const g = o.geometry;
  if (g) { for (const a of Object.values(g.attributes)) n += a.array?.byteLength ?? 0; n += g.index?.array?.byteLength ?? 0; }
  if (o.instanceMatrix) n += o.instanceMatrix.array.byteLength;
  if (o.instanceColor) n += o.instanceColor.array.byteLength;
  return n || 2000;
};

export class Staffel {
  static beschriften = false;
  constructor(scene, budget = 1.6e6) { this.scene = scene; this.budget = budget; this.warte = []; this.letzte = 0; }
  add(...objekte) { if (Staffel.beschriften) for (const o of objekte) o.userData.quelle ??= (new Error().stack.split('\n').slice(2, 6).map(z => z.match(/\/(\w+)\.mjs/)?.[1]).find(n => n && n !== 'staffel') ?? '?');   // Prüfung: woher stammt das Netz (?beschriften=1)
    for (const o of objekte) if (o?.parent === null || o?.parent === undefined) this.warte.push({ o, n: byteGroesse(o) }); else this.scene.add(o); return this; }
  remove(...objekte) {
    for (const o of objekte) { const i = this.warte.findIndex(w => w.o === o); if (i >= 0) this.warte.splice(i, 1); else this.scene.remove(o); }
    return this;
  }
  get wartend() { return this.warte.length; }
  // je Bild: so viele Objekte, bis `budget` Byte erreicht sind (das erste immer)
  schritt(budget = this.budget) {
    let n = 0;
    while (this.warte.length && (n === 0 || n < budget)) { const w = this.warte.shift(); this.scene.add(w.o); n += w.n; }
    this.letzte = n; return n;
  }
  alles() { return this.schritt(Infinity); }
}
