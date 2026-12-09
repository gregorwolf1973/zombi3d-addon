// Hörprobe in der Verwaltung (E16): ▶/■ bei jeder Tondatei, immer nur ein Ton gleichzeitig, mit der eingestellten Lautstärke.
// Läuft unter dem HA-Ingress-Pfad: nur relative Adressen. (Name beginnt mit „verwaltung“: zählt nicht zur Ladeliste des Spiels.)
import { ERSATZ, wav } from './ersatztoene.mjs';
import { SCHRITT_ID } from './tonlogik.mjs';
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
