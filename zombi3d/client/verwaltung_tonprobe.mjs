// Hörprobe in der Verwaltung (E16): ▶/■ bei jeder Tondatei, immer nur ein Ton gleichzeitig, mit der eingestellten Lautstärke.
// Läuft unter dem HA-Ingress-Pfad: nur relative Adressen. (Name beginnt mit „verwaltung“: zählt nicht zur Ladeliste des Spiels.)
import { ERSATZ, wav } from './ersatztoene.mjs';
import { SCHRITT_ID, SCHUSS_MAX_SEK, SCHUSS_AUSKLANG, HALL_EINSATZ, NACHHALL_NACH, QUELLE_MAX, EINSATZ_KNALL, EINZELSCHUSS_STREUUNG, einsatzVersatz, tonhoeheZufall } from './tonlogik.mjs';
import { dateiPfad } from '../gemeinsam/toene.mjs';
const GRUPPE = { ...Object.fromEntries(Object.values(SCHRITT_ID).map(id => [id, 'umgebung'])), entdeckt: 'zombies', angriff: 'zombies', stoehnen: 'zombies', kriecher: 'zombies', zombieTod: 'zombies', horde: 'zombies', stadt: 'umgebung', hilferuf: 'umgebung', menschSchrei: 'umgebung', stimmeMensch: 'umgebung', funk: 'umgebung', stimmeSoldat: 'umgebung', soldatRuf: 'umgebung', soldatTreffer: 'umgebung', soldatTod: 'umgebung', verletzt: 'umgebung', truheLeer: 'umgebung', tuerSchlag: 'umgebung', brettSchlag: 'umgebung', holzBruch: 'umgebung', fensterBruch: 'umgebung', annageln: 'umgebung', startmusik: 'musik' };   // wie client/ton.mjs, sonst Waffen

export const dateiAdresse = dateiPfad;
// Adresse des erzeugten Ersatztons einer Ton-Id (WAV im Speicher, einmal erzeugt); null = für diesen Ton gibt es keinen
const erzeugt = new Map();
export function ersatzAdresse(id, sr = 32000) {
  if (!ERSATZ[id]) return null;
  if (!erzeugt.has(id)) erzeugt.set(id, URL.createObjectURL(new Blob([wav(ERSATZ[id](sr), sr)], { type: 'audio/wav' })));
  return erzeugt.get(id);
}
// 23.12. Schüsse als kurze Salve mit Nachhall, gerechnet wie im Spiel (client/ton.mjs): je Schuss eine andere Aufnahme, gekürzt, höchstens QUELLE_MAX zugleich.
const salven = new Map();
export async function salvenAdresse(dateien, hall, { pause = 0.1, hoehe = 1, zahl = 7 } = {}) {
  const key = JSON.stringify([dateien, hall, pause, hoehe]); if (salven.has(key)) return salven.get(key);
  const sr = 44100, n = pause > 0.35 ? 2 : zahl, nach = Math.max(HALL_EINSATZ, pause <= 0.35 ? pause * 1.35 : 0), ctx = new OfflineAudioContext(1, Math.ceil(sr * ((n - 1) * Math.min(pause, 2) + 2.6)), sr);
  const laden = async d => { try { const r = await fetch(dateiAdresse(d)); return r.ok ? await ctx.decodeAudioData(await r.arrayBuffer()) : null; } catch { return null; } };
  const koepfe = (await Promise.all(dateien.slice(0, n).map(laden))).filter(Boolean), halle = (await Promise.all(hall.slice(0, 1).map(laden))).filter(Boolean); if (!koepfe.length) return null;
  const spiele = (buf, t, ab, rate) => { const q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = buf; q.playbackRate.value = rate; q.connect(g); g.connect(ctx.destination); q.start(t, ab); return g.gain; };
  let t = 0.03;
  for (let i = 0; i < n; i++, t += Math.min(pause, 2)) {
    const buf = koepfe[i % koepfe.length], g = spiele(buf, t, einsatzVersatz([buf.getChannelData(0)], buf.sampleRate, EINSATZ_KNALL), hoehe * tonhoeheZufall(Math.random(), EINZELSCHUSS_STREUUNG)), weg = QUELLE_MAX * pause;
    g.setValueAtTime(1, t);
    if (weg < SCHUSS_MAX_SEK) { g.setValueAtTime(1, t + Math.min(weg, SCHUSS_MAX_SEK - SCHUSS_AUSKLANG)); g.setTargetAtTime(0, t + weg, 0.02); }   // vom übernächsten Schuss verdrängt
    else { g.setValueAtTime(1, t + SCHUSS_MAX_SEK - SCHUSS_AUSKLANG); g.linearRampToValueAtTime(0, t + SCHUSS_MAX_SEK); }
  }
  t -= Math.min(pause, 2);
  if (halle[0]) { const g = spiele(halle[0], t + nach, nach - NACHHALL_NACH, 1); g.setValueAtTime(0, t + nach); g.linearRampToValueAtTime(0.88, t + nach + SCHUSS_AUSKLANG); }
  const d = (await ctx.startRendering()).getChannelData(0), spitze = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); if (spitze > 0.98) for (let i = 0; i < d.length; i++) d[i] *= 0.98 / spitze;   // Überlagerte Schüsse nicht übersteuern (im Spiel macht das der Begrenzer)
  const url = URL.createObjectURL(new Blob([wav(d, sr)], { type: 'audio/wav' }));
  salven.set(key, url); return url;
}
// Lautstärke 0..1, wie das Spiel sie nimmt: Zuordnung (%) × Gruppe aus „Allgemein → Ton“; Eilmeldung ohne Gruppe, Musik nur Gruppe Musik
export function probeLaut(id, laut, gruppen = {}) {
  const g = id === 'durchsage' ? 100 : gruppen[GRUPPE[id] ?? 'waffen'] ?? 100;
  return Math.max(0, Math.min(1, (id === 'startmusik' ? 100 : laut ?? 60) / 100 * g / 100));
}

// beiStand(aktiv): Knöpfe neu beschriften; beiFehler(text); neuesAudio/Kontext nur für Tests austauschbar
export function tonProbe({ beiStand = () => {}, beiFehler = () => {}, neuesAudio = () => new Audio(), Kontext = globalThis.AudioContext ?? globalThis.webkitAudioContext } = {}) {
  let aktiv = null, el = null, regler = null, lautFn = null, ctx = null;
  function stopp() {
    if (!aktiv) return;
    const a = el; aktiv = el = regler = lautFn = null;
    try { a.onended = a.onerror = null; a.pause(); a.removeAttribute('src'); a.load(); } catch { /* egal */ }
    beiStand(null);
  }
  function nachstellen() { if (!aktiv) return; const v = lautFn(); if (regler) regler.gain.value = v; else el.volume = v; }
  // Knopf gedrückt: derselbe Ton → Stopp, sonst den laufenden beenden und diesen spielen. eigen: Datei dieses Servers (nicht der Radiosender)
  function umschalten(key, adresse, laut, eigen = true) {
    const war = aktiv; stopp(); if (war === key) return;
    const a = el = neuesAudio(); aktiv = key; lautFn = laut;
    const fehler = () => { if (el !== a) return; stopp(); beiFehler('Ton kann nicht abgespielt werden (Datei fehlt oder Format wird von diesem Browser nicht unterstützt).'); };
    a.onended = () => { if (el === a) stopp(); }; a.onerror = fehler;
    a.src = adresse;
    const v = laut(); a.volume = v;
    if (eigen && Math.abs(a.volume - v) > 0.01 && Kontext) {   // iOS kennt keine Element-Lautstärke: über WebAudio regeln
      try { ctx ??= new Kontext(); regler = ctx.createGain(); regler.gain.value = v; ctx.createMediaElementSource(a).connect(regler); regler.connect(ctx.destination); ctx.resume()?.catch?.(() => {}); } catch { regler = null; }
    }
    beiStand(aktiv);
    Promise.resolve(a.play()).catch(fehler);
  }
  return { umschalten, stopp, nachstellen, get aktiv() { return aktiv; } };
}
