// 16.12.2026 Bilder der Autos mit Türen aus der Spielansicht (Ego): Straße, offen stehende Türen, Kofferraum beim Durchsuchen, Tür beim Einsteigen. Aufruf: BILD=<Vorsilbe> node tools/tuerautos_bilder.mjs [stufe]
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs')), { lokalZuWelt } = await import(path.join(WURZEL, 'zombi3d/gemeinsam/fahrzeuge.mjs'));
const PORT = +(process.env.PORT || 2891), st = process.argv[2] || 'hoch', B = process.env.BILD || '/tmp/tuerautos';
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, spielart: 'zombies' } }), chrome = await chromeStarten({ port: PORT + 1000, groesse: '1600,900' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=aus`, { breite: 1600, hoehe: 900 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 1e6; la.su = true; la.suUnsterblich = true;
  await A.ev('__z3d.tagNacht.festsetzen(11)'); await A.ev(`__z3d.szene.qualitaetSetzen('${st}')`); await A.ev('__z3d.steuerung.egoModus = true');
  const autos = r.welt.autos, n0 = autos.findIndex(a => a.art === 'stufenheck'), frei = (x, z) => !r.welt.kollision.blockiert(x, z, 0.45);
  const hin = async (a, lang, quer, blickLang = 0, blickQuer = 0, neig = 0.12, warte = 5000) => { const [x, z] = lokalZuWelt(a, lang, quer), [bx, bz] = lokalZuWelt(a, blickLang, blickQuer); la.x = x; la.z = z; la.queue.length = 0; await sleep(400); await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${Math.atan2(x - bx, z - bz)}; s.pitch = ${neig}; })()`); await sleep(warte); };
  const wahl = (p, l, q) => autos.map((a, k) => ({ ...a, k })).filter(a => a.k >= n0 && p(a) && frei(...lokalZuWelt(a, l, q)) && Math.hypot(a.x, a.z) < 600);
  const shot = n => A.shot(`${B}_${n}.png`);
  const zu = wahl(a => a.art === 'stufenheck' && !a.offen, -4.2, 1.2)[+(process.env.NR || 3)], of = wahl(a => a.art === 'stufenheck' && a.offen & 5, 1.6, 3.6)[+(process.env.NR2 || 2)], ro = wahl(a => a.art === 'rostlaube', 4.2, 2.5)[+(process.env.NR3 || 1)];
  console.log('Autos', zu, of, ro);
  await hin(zu, 5.2, 3.4, 0, 0, 0.12, 14000); await shot('1_steht');
  await hin(of, 2.6, 3.8, 0, 0); await shot('2_offen');
  await hin(ro, 4.4, 2.8, 0, 0); await shot('3_rostlaube');
  await hin(zu, -3.45, 0.5, 0, 0, 0.3); await shot('4_heck_zu');
  console.log('oeffnen', r.behaelter.oeffnen(id, 'a' + zu.k)); await sleep(900); await shot('5_heck_auf'); await sleep(500); await A.ev("document.activeElement?.blur()"); await sleep(5000);
  await A.ev("[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Schließen' && b.offsetParent)?.click()");
  const f = r.fahr.liste[zu.k], seite = `(() => { const s = __z3d.steuerung; s.egoModus = false; s.yaw = ${zu.w + 0.95}; s.pitch = 0.25; })()`;
  await hin(zu, 1.2, 2.6, 0.3, 0, 0.2, 1500); r.einst.fahr.schluessel = false; await A.ev(seite); console.log('einsteigen', r.fahr.einsteigen(id, zu.k)); await sleep(250); await A.ev(seite); await sleep(650); await shot('6_tuer_auf'); await sleep(2500); await shot('7_drin');
  r.fahr.aussteigen(id); await A.ev(seite); await sleep(800); await shot('8_raus'); await sleep(2500); await shot('9_zu');
  for (const q of [...new Set(A.fehler ?? [])].slice(0, 6)) console.log('SEITE', String(q).slice(0, 400));
  console.log('objekte', await A.ev('JSON.stringify([...(__z3d.fahrK?.dar?.objekte?.keys?.() ?? [])])'));
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }
