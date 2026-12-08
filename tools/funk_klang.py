#!/usr/bin/env python3
"""0.84.3 Funkklang für Sprachaufnahmen (ohne ffmpeg): liefert eine Seite, die im Browser per WebAudio jede Datei aus <roh> schmalbandig macht,
leicht übersteuert, Rauschen, Knacken und Sprechtasten-Klick dazugibt und das Ergebnis als WAV (16 kHz, mono) zurückschickt.
Aufruf: python3 tools/funk_klang.py <roh-ordner> <ziel-ordner> [port]  → im Browser http://127.0.0.1:<port>/ öffnen (…/?rein: ohne Funkklang, 22 kHz) (fertig, wenn die Seite „fertig“ zeigt)."""
import http.server, json, os, re, sys, urllib.parse
ROH, ZIEL = sys.argv[1], sys.argv[2]; PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 8797
SEITE = r"""<!doctype html><meta charset=utf-8><title>Funkklang</title><pre id=log></pre><script>
const log = t => document.getElementById('log').textContent += t + '\n', REIN = location.search.includes('rein'), SR = REIN ? 22050 : 16000;   // ?rein: nur umwandeln (Menschenstimmen)
function zufall(s) { return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
async function funk(name, roh, saat) {
  const ctx0 = new OfflineAudioContext(1, 1, 44100), quelle = await ctx0.decodeAudioData(roh), vor = REIN ? 0.02 : 0.22, nach = REIN ? 0.08 : 0.42;
  const n = Math.ceil((quelle.duration + vor + nach) * SR), ctx = new OfflineAudioContext(1, n, SR), rnd = zufall(saat);
  const src = ctx.createBufferSource(); src.buffer = quelle;
  const hp1 = ctx.createBiquadFilter(), hp2 = ctx.createBiquadFilter(), lp1 = ctx.createBiquadFilter(), lp2 = ctx.createBiquadFilter(), mitte = ctx.createBiquadFilter();
  hp1.type = hp2.type = 'highpass'; hp1.frequency.value = hp2.frequency.value = 420; lp1.type = lp2.type = 'lowpass'; lp1.frequency.value = lp2.frequency.value = 2900;
  mitte.type = 'peaking'; mitte.frequency.value = 1600; mitte.gain.value = 5; mitte.Q.value = 0.9;
  const vorverst = ctx.createGain(); vorverst.gain.value = 3.2;
  const form = ctx.createWaveShaper(), k = new Float32Array(2048); for (let i = 0; i < k.length; i++) { const x = i / 1023.5 - 1; k[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); } form.curve = k;
  const sprache = ctx.createGain(); sprache.gain.value = 0.62;
  if (REIN) { const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; src.connect(hp).connect(ctx.destination); src.start(vor); }
  else {
  src.connect(hp1).connect(hp2).connect(mitte).connect(vorverst).connect(form).connect(lp1).connect(lp2).connect(sprache).connect(ctx.destination); src.start(vor);
  // Rauschen: leise unter der Sprache, kräftig vor dem Einsetzen und nach dem Loslassen (Squelch), mit Knacksern
  const rb = ctx.createBuffer(1, n, SR), r = rb.getChannelData(0), ende = (vor + quelle.duration) * SR;
  let tief = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; tief = tief * 0.6 + (rnd() * 2 - 1) * 0.4;
    let pegel = 0.035;
    if (t < vor) pegel = 0.05 + 0.18 * Math.max(0, 1 - t / 0.06);                                  // Aufrauschen beim Drücken
    if (i > ende) { const s = (i - ende) / SR; pegel = s < 0.05 ? 0.05 : 0.22 * Math.exp(-(s - 0.05) * 9); } // Squelch-Schwanz
    r[i] = tief * pegel + (rnd() < 0.0009 ? (rnd() * 2 - 1) * 0.5 : 0);                              // Knackser
  }
  for (const [p, a] of [[Math.round(vor * SR * 0.35), 0.9], [Math.round(ende + 0.03 * SR), 0.8]]) for (let j = 0; j < 90; j++) r[p + j] += a * Math.exp(-j / 14) * (j % 2 ? -1 : 1);   // Sprechtasten-Klick
  const rs = ctx.createBufferSource(); rs.buffer = rb; const rhp = ctx.createBiquadFilter(); rhp.type = 'bandpass'; rhp.frequency.value = 1800; rhp.Q.value = 0.5;
  rs.connect(rhp).connect(ctx.destination); rs.start(0);
  }
  const aus = await ctx.startRendering(), d = aus.getChannelData(0);
  let max = 0; for (const v of d) max = Math.max(max, Math.abs(v)); const f = 0.9 / (max || 1);
  const buf = new ArrayBuffer(44 + d.length * 2), dv = new DataView(buf), s = (o, t) => [...t].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); dv.setUint32(4, 36 + d.length * 2, true); s(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); s(36, 'data'); dv.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * f)) * 32767, true);
  const a = await fetch('/ergebnis?name=' + name + '.wav', { method: 'POST', body: buf }); log(await a.text());
}
(async () => { const l = await (await fetch('/liste')).json(); let i = 1; for (const n of l) await funk(n.replace(/\.\w+$/, ''), await (await fetch('/roh/' + n)).arrayBuffer(), 7919 * i++); log('fertig'); document.title = 'fertig'; })();
</script>"""
class H(http.server.BaseHTTPRequestHandler):
    def senden(self, code, daten, typ):
        self.send_response(code); self.send_header('Content-Type', typ); self.end_headers(); self.wfile.write(daten)
    def do_GET(self):
        p = urllib.parse.urlparse(self.path).path
        if p == '/': return self.senden(200, SEITE.encode(), 'text/html; charset=utf-8')
        if p == '/liste': return self.senden(200, json.dumps(sorted(f for f in os.listdir(ROH) if re.fullmatch(r'[a-z0-9_]+\.(mp3|wav|ogg)', f))).encode(), 'application/json')
        m = re.fullmatch(r'/roh/([a-z0-9_]+\.(mp3|wav|ogg))', p)
        if m: return self.senden(200, open(os.path.join(ROH, m.group(1)), 'rb').read(), 'application/octet-stream')
        self.senden(404, b'', 'text/plain')
    def do_POST(self):
        name = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get('name', [''])[0]
        if not re.fullmatch(r'[a-z0-9_]+\.wav', name): return self.senden(400, b'', 'text/plain')
        d = self.rfile.read(int(self.headers['Content-Length'])); open(os.path.join(ZIEL, name), 'wb').write(d)
        self.senden(200, f'{name} {len(d)}'.encode(), 'text/plain')
    def log_message(self, *a): pass
http.server.HTTPServer(('127.0.0.1', PORT), H).serve_forever()
