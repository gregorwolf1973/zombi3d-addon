// 19.12. Gregor (Windows, Grafik Ultra): Nach „Verbinden“ hing das Spiel über 4 Minuten ohne jede Anzeige, ein Prozessorkern voll (20 %). Vermutung: Chrome übersetzt die
// Shader unter Windows über Direct3D (ANGLE → HLSL → FXC), und das ist bei den gestaffelten Schatten von Ultra sehr langsam. Unter Linux auf demselben PC lief es.
// GrafikStand zeigt während der Vorbereitung, wie viele Shader-Programme fertig sind (renderer.info.programs, isReady = KHR_parallel_shader_compile),
// bietet nach AUSWEG_S Sekunden den Start mit der nächstkleineren Stufe an und meldet Zwischenstände ins Server-Protokoll ([grafik], server/raum.mjs).
const AUSWEG_S = 60, MELDEN_S = 10, DETAIL_S = 25, DETAIL_MAX = 3;
// 19.12. Windows-Log: auf „auto“ brauchten genau 2 unbenannte MeshStandardMaterial je ~2 min (alle anderen ≤ 12 s, Vulkan alles in 3–8 s).
// Wer sie sind, verrät der Name nicht – darum ab DETAIL_S für die noch offenen Programme eine Zeile „detail“ mit Länge, Schleifen, Texturzugriffen,
// den wichtigen #defines (Lichter, Schatten, USE_…) und den Netzen, die das Programm benutzen.
const DEFINE_WICHTIG = /^(NUM_\w+ [1-9]\d*|USE_\w+|\w*(SHADOW|DOUBLE_SIDED|FLAT_SHADED|ALPHA|FOG|TRANSMISSION|INSTANC|SKINNING|MORPH|CLEARCOAT|SHEEN|IRIDESCENCE|ANISOTROPY)\w*)$/;
// 19.12. Programme mit diesem Zeichen im Schlüssel (customProgramCacheKey) werden im Hintergrund übersetzt, bis dahin steht ein schlichter Ersatz (Fensterglas,
// client/haeuser.mjs glasVorbereiten): auf sie wartet der Start nicht, sie zählen nicht mit und stehen im Protokoll als „spaet“
export const SPAET = '#spaet';
export const KLEINER = { ultra: 'hoch', eigene: 'hoch', hoch: 'mittel' };   // Ausweg: von Ultra auf Hoch, von Hoch auf Mittel; sonst kein Knopf

export class GrafikStand {
  // stufe: gewählte Stufe (einst.qualitaet bzw. ?qualitaet), melden(text): an den Server, kleiner(stufe): Stufe setzen und neu laden
  constructor(renderer, { stufe, melden, kleiner, scene }) {
    this.renderer = renderer; this.scene = scene; this.detailGemeldet = false; this.stufe = stufe; this.melden = melden; this.kleiner = kleiner;
    this.t0 = performance.now(); this.gesehen = new Map(); this.dauer = []; this.phase = ''; this.uhr = null; this.gemeldet = 0; this.knopf = null;
    const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).slice(0, 100) : '?';
    this.parallel = !!gl.getExtension('KHR_parallel_shader_compile');
  }
  // 21.12. Messung: Programme, die beim Laden im Bild statt vorab (renderer.compile: Vorwärmer) entstehen, mit dem abweichenden Schalter gegenüber dem ähnlichsten
  // schon vorhandenen Programm (Stelle im three-Programmschlüssel: alt→neu); steht in der Zeile „fertig“
  beobachten() {
    const R = this.renderer, arr = R.info.programs; if (!arr || this._push) return;
    this.vorab = 0; this.imBild = 0; this.abw = new Map(); let tief = 0;
    this._comp = R.compile; R.compile = (...a) => { tief++; try { return this._comp.apply(R, a); } finally { tief--; } };
    this._push = arr.push;
    arr.push = (...ps) => {
      for (const p of ps) try {
        if (tief) { this.vorab++; continue; }
        this.imBild++;
        const k = (p.cacheKey ?? '').split(','); let best = null, bd = 1e9;
        for (const q of arr) { const v = (q.cacheKey ?? '').split(','); if (v[0] !== k[0]) continue; const d = []; for (let i = 0; i < Math.max(k.length, v.length) && d.length < 4; i++) if (k[i] !== v[i]) d.push(`${i}:${String(v[i]).slice(0, 18)}→${String(k[i]).slice(0, 18)}`); if (d.length < bd) { bd = d.length; best = d; } }
        const sch = best ? best.join(' ').replace(/\s+/g, ' ') : 'neu:' + String(k[0]).slice(0, 20), e = this.abw.get(sch) ?? { n: 0, namen: new Set() };
        e.n++; if (e.namen.size < 3) e.namen.add(p.name || '-'); this.abw.set(sch, e);
      } catch { /* nur Messung */ }
      return this._push.apply(arr, ps);
    };
  }
  beobachtung() {
    if (!this._push) return '';
    const top = [...this.abw].sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([k, e]) => `${e.n}× ${k} (${[...e.namen].join('/')})`).join(' ; ');
    return ` | vorab ${this.vorab} im Bild ${this.imBild}: ${top || '-'}`;
  }
  beobachtungEnde() { const R = this.renderer; if (this._push) { R.info.programs.push = this._push; R.compile = this._comp; this._push = null; } }
  start() { if (!this.uhr) { this.uhr = setInterval(() => this.schritt(), 250); this.schritt(); this.beobachten(); } return this; }
  // Programme zählen; neu entdeckte bekommen ihre Startzeit, fertige ihre Dauer (für die langsamsten im Protokoll)
  zaehlen() {
    const jetzt = performance.now(); let fertig = 0;
    const progs = this.renderer.info.programs ?? [];
    let spaet = 0, spaetFertig = 0;
    for (const p of progs) {
      if (p.cacheKey?.includes(SPAET)) { spaet++; let ok = true; try { ok = p.isReady(); } catch { /* entsorgt */ } if (ok) spaetFertig++; continue; }
      let e = this.gesehen.get(p); if (!e) this.gesehen.set(p, e = { t: jetzt, fertig: false });
      if (!e.fertig) { let ok = true; try { ok = p.isReady(); } catch { /* entsorgt */ } if (ok) { e.fertig = true; this.dauer.push([jetzt - e.t, p.name || p.type || 'eigen']); } }
      if (e.fertig) fertig++;
    }
    this.spaet = `${spaetFertig}/${spaet}`;
    return { fertig, gesamt: progs.length - spaet };
  }
  schritt() {
    const { fertig, gesamt } = this.zaehlen(), s = (performance.now() - this.t0) / 1000;
    this.stand = { fertig, gesamt, s };
    const Z = window.__z3dOffline; if (Z) Z.grafik = { fertig, gesamt, s, phase: this.phase };
    if (s >= AUSWEG_S && KLEINER[this.stufe] && !this.knopf) this.auswegZeigen();
    if (s - this.gemeldet >= MELDEN_S) { this.gemeldet = s; this.melden?.(this.text('laeuft')); }
    if (s >= DETAIL_S && !this.detailGemeldet && fertig < gesamt) { this.detailGemeldet = true; try { this.details(s); } catch (e) { this.melden?.(`detail Fehler ${e?.message}`); } }
  }
  text(was) {
    const st = this.stand ?? { fertig: 0, gesamt: 0, s: 0 };
    const lang = [...this.dauer].sort((a, b) => b[0] - a[0]).slice(0, 5).map(([ms, n]) => `${n} ${(ms / 1000).toFixed(1)}s`).join(', ');
    const offen = [...this.gesehen].filter(([, e]) => !e.fertig).length;
    return `${was} ${this.stufe} ${st.fertig}/${st.gesamt} Programme ${st.s.toFixed(0)}s phase=${this.phase || '-'} offen=${offen} spaet=${this.spaet ?? '-'} parallel=${this.parallel} | langsam: ${lang || '-'} | ${this.gpu}`;
  }
  // je noch offenem Programm (höchstens DETAIL_MAX) eine Zeile „detail …“ ans Server-Protokoll
  details(s) {
    const gl = this.renderer.getContext(), props = this.renderer.properties;
    const offen = [...this.gesehen].filter(([, e]) => !e.fertig).map(([p]) => p).slice(0, DETAIL_MAX);
    const netze = new Map(offen.map(p => [p, []]));
    this.scene?.traverse(o => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        const p = props?.get(m)?.currentProgram, l = p && netze.get(p);
        let n = o; while (n && !n.name && n.parent) n = n.parent;   // unbenannte Netze: nächster benannter Elternknoten
        if (l && l.length < 4) l.push(`${n?.name ? n.name + (n !== o ? '>' : '') : ''}${n?.name && n === o ? '' : o.type}:${o.geometry?.attributes?.position?.count ?? '?'}/${m.name || m.type}${m.customProgramCacheKey && m.customProgramCacheKey !== m.constructor.prototype.customProgramCacheKey ? '#' + String(m.customProgramCacheKey()).replace(/\s+/g, ' ').slice(0, 30) : ''}`);
      }
    });
    for (const p of offen) {
      let fs = ''; try { fs = gl.getShaderSource(p.fragmentShader) ?? ''; } catch { /* entsorgt */ }
      const defs = [...fs.matchAll(/^#define (.+)$/gm)].map(m => m[1].trim()).filter(d => DEFINE_WICHTIG.test(d));
      const zaehle = re => (fs.match(re) ?? []).length;
      this.melden?.(`detail ${p.name || p.type} ${s.toFixed(0)}s fs=${fs.length} for=${zaehle(/\bfor\s*\(/g)} if=${zaehle(/\bif\s*\(/g)} tex=${zaehle(/\btexture(2D|Cube)?\s*\(/g)}`
        + ` | ${defs.join(' ')} | ${netze.get(p).join(', ') || 'kein Netz in der Szene'}`);
    }
  }
  auswegZeigen() {
    const ziel = document.getElementById('start-knopf'); if (!ziel) return;
    const k = this.knopf = document.createElement('button'); k.type = 'button'; k.className = 'bestenknopf'; k.id = 'grafik-ausweg';
    k.textContent = `Dauert zu lange? Mit Grafik „${KLEINER[this.stufe] === 'hoch' ? 'Hoch' : 'Mittel'}“ starten`;
    k.onclick = () => { this.melden?.(this.text('ausweg')); this.kleiner(KLEINER[this.stufe]); };
    ziel.after(k);
  }
  // bis alle bekannten Programme fertig sind (höchstens maxS): Das erste Spielbild wartete sonst am Stück auf die Grafikkarte – ohne Anzeige, ohne Ausweg
  async fertigAbwarten(maxS = 900) {
    const bis = performance.now() + maxS * 1000;
    for (;;) { const { fertig, gesamt } = this.zaehlen(); if (fertig >= gesamt || performance.now() > bis) return; await new Promise(r => setTimeout(r, 100)); }
  }
  ende() {
    clearInterval(this.uhr); this.uhr = null; this.schritt(); this.melden?.(this.text('fertig') + this.beobachtung()); this.beobachtungEnde();
    this.knopf?.remove(); this.knopf = null; const Z = window.__z3dOffline; if (Z) Z.grafik = null;
  }
}
