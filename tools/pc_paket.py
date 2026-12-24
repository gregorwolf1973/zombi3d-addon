#!/usr/bin/env python3
"""18.12.2026 (Gregor: Verkauf als PC-Download, „nur Gefecht und es soll Gefecht heißen“): baut die PC-Fassung Gefecht3D für Windows und Linux.

Aus dem eingecheckten Stand (git HEAD, Ordner zombi3d) entsteht je System ein ZIP mit
  Gefecht3D/  Gefecht3D starten.bat | gefecht3d-starten.sh, start.mjs, LIESMICH.txt, README.txt, LIZENZ.txt,
              node/ (Node.js 22 von nodejs.org, Prüfsumme aus SHASUMS256.txt), spiel/ (Server, Client, gemeinsam, node_modules, CREDITS, LIZENZEN)
Der Starter (tools/pc_paket/start.mjs) setzt ZOMBI3D_PC=1 (server/index.mjs: nur Gefecht, keine Konten, Verwaltung am eigenen PC).
Nicht im Paket: Tests, Docker-/HA-Dateien, client/patches (nur auf HA), Assets außerhalb des Repos.

Vorgabe-Einstellungen (Gregor 18.12.: „übernimm meine einstellungen aus homeassistant als standard“): --ha-einstellungen holt /data/einstellungen.json
aus dem laufenden Add-on (ssh ha), entfernt Hashes, Zugangsdaten, Radio-/Stream-Adressen und Töne, die nicht im Paket liegen, und legt sie als
~/code/zombi3d-quellen/pc-paket/vorgabe-einstellungen.json ab (nicht im Repo). Liegt die Datei vor, kommt sie ins Paket; start.mjs kopiert sie beim
ersten Start in den Spielstand-Ordner (spätere Änderungen des Käufers bleiben).

Aufruf: python3 tools/pc_paket.py [--nur linux|windows] [--ohne-zip] [--ha-einstellungen]
Ausgabe: ~/code/zombi3d-quellen/pc-paket/<version>/Gefecht3D-<version>-<system>.zip (Node-Downloads im Cache ~/.cache/gefecht3d-node/)
"""
import argparse, hashlib, io, json, os, re, shutil, stat, subprocess, sys, tarfile, tempfile, urllib.request, zipfile

NODE = 'v22.24.0'
HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
SPIEL = os.path.join(REPO, 'zombi3d')
VORLAGE = os.path.join(HIER, 'pc_paket')
CACHE = os.path.expanduser('~/.cache/gefecht3d-node')
AUS = os.path.expanduser('~/code/zombi3d-quellen/pc-paket')
TEILE = ['server', 'client', 'gemeinsam', 'package.json', 'package-lock.json', 'config.yaml', 'CREDITS.md', 'CHANGELOG.md', 'LIZENZEN']   # config.yaml: Versionsnummer (server/index.mjs)
VORGABE = os.path.join(AUS, 'vorgabe-einstellungen.json')
TOENE_LISTE = os.path.join(VORLAGE, 'toene_pixabay.txt')   # Pixabay-Töne von HA (/share/zombi3d/toene) → Gefecht3D/assets/toene.paket
TOENE_CACHE = os.path.join(AUS, 'toene-cache')
ESBUILD = os.path.expanduser('~/.cache/gefecht3d-bau/node_modules/.bin/esbuild')   # npm i esbuild@0.25 in ~/.cache/gefecht3d-bau


def server_buendeln(ziel):
    """18.12. Schutz: Server samt gemeinsam/ zu einer verkleinerten Datei server/index.mjs bündeln, die lesbaren Quelltexte entfernen
    (Pfade über import.meta.url bleiben gültig, weil das Bündel im selben Ordner liegt; Pakete aus node_modules bleiben außen vor)"""
    if not os.path.exists(ESBUILD): sys.exit('esbuild fehlt: cd ~/.cache/gefecht3d-bau && npm i esbuild@0.25')
    srv = os.path.join(ziel, 'spiel', 'server'); aus = os.path.join(ziel, 'spiel', 'gefecht-server.tmp.mjs')
    subprocess.run([ESBUILD, os.path.join(srv, 'index.mjs'), '--bundle', '--platform=node', '--format=esm', '--target=node22', '--packages=external',
                    '--minify', '--legal-comments=none', '--log-level=warning', f'--outfile={aus}'], check=True)
    for n in os.listdir(srv):
        if n.endswith('.mjs'): os.remove(os.path.join(srv, n))
    shutil.move(aus, os.path.join(srv, 'index.mjs'))


def toene_namen():
    return [z.strip() for z in open(TOENE_LISTE, encoding='utf-8') if z.strip() and not z.startswith('#')]


SONNISS = os.path.join(REPO, 'assets', 'toene')   # sz_*.ogg (nicht im Repo)


def sonniss_namen():
    n = sorted(f for f in os.listdir(SONNISS) if f.startswith('sz_') and f.endswith('.ogg'))
    if not n: sys.exit('Sonniss-Töne (assets/toene/sz_*.ogg) fehlen')
    return n


def toene_holen(ziel):
    """Pixabay-Töne aus dem Cache (fehlende einmal von HA holen) und Sonniss-Schüsse als eine Sammeldatei assets/toene.paket, dazu TOENE-QUELLEN.txt
    (24.12. Gregor: keine einzelnen Tondateien im Paket – beide Lizenzen verbieten die Weitergabe einzelner Dateien; gelesen von server/tonpaket.mjs)"""
    os.makedirs(TOENE_CACHE, exist_ok=True); assets = os.path.join(ziel, 'assets'); os.makedirs(assets, exist_ok=True)
    aus = tempfile.mkdtemp(prefix='gefecht3d-toene-')
    for n in toene_namen():
        c = os.path.join(TOENE_CACHE, n)
        if not os.path.exists(c):
            daten = subprocess.run(['ssh', 'ha', f'cat "/share/zombi3d/toene/{n}"'], capture_output=True, check=True).stdout
            if len(daten) < 1000: sys.exit(f'Ton fehlt auf HA: {n}')
            open(c, 'wb').write(daten)
        shutil.copy(c, aus)
    for n in sonniss_namen(): shutil.copy(os.path.join(SONNISS, n), aus)   # 0.99.297 Einzelschüsse (Sonniss GDC: in Spielen erlaubt, keine Einzelweitergabe)
    subprocess.run(['node', os.path.join(HIER, 'ton_packen.mjs'), aus, os.path.join(assets, 'toene.paket')], check=True); shutil.rmtree(aus)
    urheber = lambda n: n.split('-')[0]
    zeilen = [f'{n}  –  {urheber(n)} (pixabay.com)' for n in toene_namen()]
    open(os.path.join(assets, 'TOENE-QUELLEN.txt'), 'w', encoding='utf-8').write(
        'Töne und Musik von Pixabay (https://pixabay.com), Pixabay Content License. Dateiname = Urheber-Kennung, Titel, Pixabay-Nummer.\n'
        'Sounds and music from Pixabay (https://pixabay.com), Pixabay Content License.\n\n' + '\n'.join(zeilen) + '\n\n'
        'sz_*.ogg: Schussaufnahmen aus dem Sonniss GameAudioGDC Bundle (https://gdc.sonniss.com), lizenzfrei für Spiele, nicht einzeln weitergeben.\n'
        'sz_*.ogg: gunshot recordings from the Sonniss GameAudioGDC bundle (https://gdc.sonniss.com), royalty-free for games, do not redistribute separately.\n')
SYSTEME = {'windows': f'node-{NODE}-win-x64.zip', 'linux': f'node-{NODE}-linux-x64.tar.xz'}


def laden(name):
    os.makedirs(CACHE, exist_ok=True)
    ziel = os.path.join(CACHE, name)
    summen = os.path.join(CACHE, f'SHASUMS256-{NODE}.txt')
    if not os.path.exists(summen):
        urllib.request.urlretrieve(f'https://nodejs.org/dist/{NODE}/SHASUMS256.txt', summen)
    soll = next(z.split()[0] for z in open(summen) if z.strip().endswith(' ' + name))
    if not os.path.exists(ziel):
        print('lade', name); urllib.request.urlretrieve(f'https://nodejs.org/dist/{NODE}/{name}', ziel)
    ist = hashlib.sha256(open(ziel, 'rb').read()).hexdigest()
    if ist != soll:
        os.remove(ziel); sys.exit(f'Prüfsumme falsch: {name}')
    return ziel


def node_holen(system, ziel):
    """node.exe bzw. bin/node samt LICENSE nach ziel/node/"""
    datei = laden(SYSTEME[system]); os.makedirs(os.path.join(ziel, 'node'), exist_ok=True)
    if system == 'windows':
        with zipfile.ZipFile(datei) as z:
            for n in z.namelist():
                rest = n.split('/', 1)[1] if '/' in n else ''
                if rest in ('node.exe', 'LICENSE'):
                    open(os.path.join(ziel, 'node', rest), 'wb').write(z.read(n))
    else:
        with tarfile.open(datei) as t:
            for m in t.getmembers():
                rest = m.name.split('/', 1)[1] if '/' in m.name else ''
                if rest in ('bin/node', 'LICENSE'):
                    p = os.path.join(ziel, 'node', rest); os.makedirs(os.path.dirname(p), exist_ok=True)
                    open(p, 'wb').write(t.extractfile(m).read())
                    if rest == 'bin/node': os.chmod(p, 0o755)


def spiel_holen(ziel):
    """eingecheckter Stand von zombi3d (git archive HEAD) plus node_modules"""
    roh = subprocess.run(['git', 'archive', 'HEAD:zombi3d', *TEILE], cwd=REPO, capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(roh)) as t:
        ms = [m for m in t.getmembers() if not (m.name.startswith('/') or '..' in m.name.split('/') or m.issym() or m.islnk())]   # nur gewöhnliche Dateien (Python 3.11: ohne filter=)
        t.extractall(os.path.join(ziel, 'spiel'), members=ms)
    shutil.rmtree(os.path.join(ziel, 'spiel', 'client', 'patches'), ignore_errors=True)
    shutil.copytree(os.path.join(SPIEL, 'node_modules'), os.path.join(ziel, 'spiel', 'node_modules'), symlinks=False)


def node_modules_fuer(system, ziel):
    """msgpackr-extract: nur die Linux-Beschleunigung liegt vor; Windows nimmt den eingebauten JavaScript-Weg von msgpackr"""
    nm = os.path.join(ziel, 'spiel', 'node_modules', '@msgpackr-extract')
    if os.path.isdir(nm):
        for d in os.listdir(nm):
            if system != 'linux' or 'linux-x64' not in d:
                shutil.rmtree(os.path.join(nm, d))


def texte(ziel, version, system):
    for n in ('LIESMICH.txt', 'README.txt', 'LIZENZ.txt'):
        t = open(os.path.join(VORLAGE, n), encoding='utf-8').read().replace('{VERSION}', version)
        if system == 'windows': t = t.replace('\r\n', '\n').replace('\n', '\r\n')
        open(os.path.join(ziel, n), 'w', encoding='utf-8', newline='').write(t)
    shutil.copy(os.path.join(VORLAGE, 'start.mjs'), ziel)
    if system == 'windows':
        bat = ('@echo off\r\nchcp 65001 >nul\r\ntitle Gefecht3D\r\ncd /d "%~dp0"\r\n'
               '"%~dp0node\\node.exe" --disable-warning=ExperimentalWarning "%~dp0start.mjs"\r\n'
               'echo.\r\necho Gefecht3D wurde beendet.\r\npause\r\n')
        open(os.path.join(ziel, 'Gefecht3D starten.bat'), 'w', encoding='utf-8', newline='').write(bat)
    else:
        sh = os.path.join(ziel, 'gefecht3d-starten.sh')
        open(sh, 'w').write('#!/bin/sh\n# Gefecht3D starten (Fenster offen lassen; Strg+C beendet)\ncd "$(dirname "$0")" || exit 1\n'
                            'exec ./node/bin/node --disable-warning=ExperimentalWarning start.mjs "$@"\n')
        os.chmod(sh, 0o755)


def ha_einstellungen():
    """Einstellungen vom HA-Add-on holen und für den Verkauf bereinigen"""
    roh = subprocess.run(['ssh', 'ha', 'sudo docker exec app_local_zombi3d cat /data/einstellungen.json'], capture_output=True, check=True).stdout
    e = json.loads(roh)
    for k in ('superuserHash', 'zugangHash', 'superuserPasswort', 'zugangscode', 'anfangsmusik'): e.pop(k, None)   # Anfangsmusik: Werkswert (eigenes Lied), HA hat einen fremden Stream
    for k in [k for k in e if re.search(r'stun|turn|ice|konto|konten', k, re.I)]: e.pop(k)
    if isinstance(e.get('radio'), dict):
        for k in [k for k in e['radio'] if re.search(r'url|adresse|sender|stream', k, re.I)]: e['radio'].pop(k)
        e['radio'].pop('an', None)   # Live-Radio aus (Werkswert): kein fremder Sender im verkauften Spiel
    da = set(os.listdir(os.path.join(SPIEL, 'client', 'toene'))) | set(toene_namen()) | set(sonniss_namen())   # mitgeliefert + Pixabay-Töne des Pakets
    weg = []
    for k, v in list((e.get('toene') or {}).items()):
        fehlt = [d for d in (v.get('dateien') or []) if d not in da]
        if fehlt: e['toene'].pop(k); weg.append(k)   # sonst stumm: Werkszuordnung nehmen
    for k, l in list((e.get('musikLevel') or {}).items()):
        l = [d for d in l if d in da]
        if l: e['musikLevel'][k] = l
        else: e['musikLevel'].pop(k)
    if 'tonNamen' in e: e['tonNamen'] = {d: n for d, n in e['tonNamen'].items() if d in da}
    text = json.dumps(e, ensure_ascii=False, indent=2)
    if re.search(r'scrypt\$|https?://[^"]*(token|key=)', text): sys.exit('Vorgabe enthält noch Hash oder Schlüssel – abgebrochen')
    os.makedirs(AUS, exist_ok=True); open(VORGABE, 'w', encoding='utf-8').write(text + '\n')
    print(f'Vorgabe-Einstellungen: {VORGABE} (Töne auf Werkswert, Dateien fehlen im Paket: {", ".join(weg) or "–"})')


def zippen(ordner, datei):
    wurzel = os.path.dirname(ordner)
    with zipfile.ZipFile(datei, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for d, _, dateien in os.walk(ordner):
            for n in sorted(dateien):
                p = os.path.join(d, n); info = zipfile.ZipInfo.from_file(p, os.path.relpath(p, wurzel))
                info.compress_type = zipfile.ZIP_STORED if n.endswith(('.glb', '.webp', '.jpg', '.png', '.ogg', '.mp3', '.ktx2')) else zipfile.ZIP_DEFLATED
                info.external_attr = (stat.S_IMODE(os.stat(p).st_mode) | stat.S_IFREG) << 16   # Ausführrechte bleiben (Linux)
                with open(p, 'rb') as f: z.writestr(info, f.read())


def main():
    a = argparse.ArgumentParser(); a.add_argument('--nur', choices=list(SYSTEME)); a.add_argument('--ohne-zip', action='store_true'); a.add_argument('--ha-einstellungen', action='store_true'); arg = a.parse_args()
    if arg.ha_einstellungen: ha_einstellungen()
    if not os.path.exists(VORGABE): print('Hinweis: keine Vorgabe-Einstellungen – das Paket startet mit den Werkswerten.')
    if subprocess.run(['git', 'status', '--porcelain', '--', 'zombi3d/server', 'zombi3d/client', 'zombi3d/gemeinsam'], cwd=REPO, capture_output=True, text=True).stdout.strip():
        print('Hinweis: nicht eingecheckte Änderungen in zombi3d/ – das Paket enthält den Stand von HEAD.')
    version = re.search(r'^version:\s*"([^"]+)"', open(os.path.join(SPIEL, 'config.yaml')).read(), re.M).group(1)
    for system in ([arg.nur] if arg.nur else SYSTEME):
        basis = os.path.join(AUS, version, system); ziel = os.path.join(basis, 'Gefecht3D')
        shutil.rmtree(basis, ignore_errors=True); os.makedirs(ziel)
        spiel_holen(ziel); server_buendeln(ziel); node_modules_fuer(system, ziel); node_holen(system, ziel); texte(ziel, version, system); toene_holen(ziel)
        if os.path.exists(VORGABE): shutil.copy(VORGABE, os.path.join(ziel, 'vorgabe-einstellungen.json'))
        groesse = sum(os.path.getsize(os.path.join(d, n)) for d, _, f in os.walk(ziel) for n in f)
        print(f'{system}: {ziel} ({groesse / 1e6:.0f} MB)')
        if not arg.ohne_zip:
            zd = os.path.join(AUS, version, f'Gefecht3D-{version}-{system}.zip'); zippen(ziel, zd)
            print(f'  → {zd} ({os.path.getsize(zd) / 1e6:.0f} MB)')


if __name__ == '__main__':
    main()
