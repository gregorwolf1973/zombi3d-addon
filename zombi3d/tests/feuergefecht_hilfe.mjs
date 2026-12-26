// 26.12. Feuergefecht KI gegen KI ohne Client und ohne Karte (tests/feuergefecht.test.mjs): zwei Trupps zu je 6 Mann stehen sich auf freiem Feld gegenüber,
// wahlweise mit Wagen als Deckung vor jedem Trupp. Ein Treffer läuft wie im Raum über ZombieSystem.treffer. Direkt aufgerufen (node tests/feuergefecht_hilfe.mjs) gibt es die Messtabelle aus.
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { Wegfeld } from '../server/wegfeld.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';

const ARTEN = { n: ['g_s3', 'g_s1', 'g_s2', 'g_s4', 'g_s5', 'g_s1'], bw: ['b_s3', 'b_s1', 'b_s2', 'b_s4', 'b_s1', 'b_s2'] };   // je ein MG, ohne Panzerabwehr und Scharfschützen
const rahmen = { xw: -400, xe: 400, zn: -400, zs: 400 };

export function gefecht({ abstand, deckung = false, seed = 1, sek = 60 }) {
  const kollision = new Kollision([], 500, []);
  if (deckung) { const autos = []; for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) autos.push({ x: i * 6, z: s * (abstand / 2 - 2), w: Math.PI / 2, art: 'opel' }); kollision.setzeAutos(autos); }
  const welt = { kollision, wegfeld: new Wegfeld(kollision, rahmen), innen: null, gelaende: null, boden: null };
  const sys = new ZombieSystem({ welt, einst: ausOptionen({ spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 }), rnd: mulberry32(seed) });
  sys.nachschubAn = false;
  const soldaten = [];
  for (const [seite, sg] of [['n', 1], ['bw', -1]]) {
    const trupp = { art: 'angriff', seit: 0, seite, start: 6, staerke: 6, ziel: null };
    ARTEN[seite].forEach((art, i) => {
      const o = sys.spawn((i - 2.5) * 4, sg * abstand / 2, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0);
      o.trupp = trupp; o.seite = seite; o.blick = sg > 0 ? Math.PI : 0; soldaten.push(o);
    });
  }
  const schaden = (id, menge, art, von) => { const z = id.startsWith('~s') && sys.liste.get(id.slice(2)); if (z) sys.treffer(z, menge, z.x, z.z, null, { rueck: 0.2, taumel: 0.3, schuss: true, von }); };
  const gefallen = new Set(); let schuesse = 0; const je2 = { n: [0, 0], bw: [0, 0] };   // [Schüsse, Treffer] je Seite
  for (let t = 0; t < sek * 20; t++) {
    const ziele = new Map(); for (const z of soldaten) if (!z.tot && !z.verwundet) ziele.set('~s' + z.id, z);
    sys.schritt(0.05, ziele, schaden); for (const [nr, , , treffer] of sys.schuesse.splice(0)) { const q = je2[sys.liste.get(String(nr))?.seite]; schuesse++; if (q) { q[0]++; q[1] += treffer; } }
    for (const z of soldaten) if (z.tot || z.verwundet) gefallen.add(z);   // Ausfall: gefallen oder verwundet am Boden
  }
  const je = s => [...gefallen].filter(z => z.seite === s).length;
  return { n: je('n'), bw: je('bw'), schuesse, nS: je2.n[0], nT: je2.n[1], bwS: je2.bw[0], bwT: je2.bw[1] };
}

export function mittel(o, laeufe = 20) {
  const s = { n: 0, bw: 0, schuesse: 0, nS: 0, nT: 0, bwS: 0, bwT: 0 };
  for (let i = 1; i <= laeufe; i++) { const r = gefecht({ ...o, seed: i }); for (const k in s) s[k] += r[k] / laeufe; }
  return s;
}

if (process.argv[1]?.endsWith('feuergefecht_hilfe.mjs')) {
  for (const abstand of [60, 120, 200]) for (const deckung of [false, true]) {
    const r = mittel({ abstand, deckung }, +(process.env.N || 12));
    console.log(`${abstand} m ${deckung ? 'mit Deckung' : 'offen      '}  Ausfälle N ${r.n.toFixed(2)}  Bw ${r.bw.toFixed(2)}  Schüsse/Treffer N ${r.nS.toFixed(0)}/${r.nT.toFixed(1)}  Bw ${r.bwS.toFixed(0)}/${r.bwT.toFixed(1)}`);
  }
}
