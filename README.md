# Zombi3D

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/gregorwolf1973) [![Liberapay](https://img.shields.io/badge/Liberapay-donate-F6C915?logo=liberapay&logoColor=black)](https://liberapay.com/Gregor_Wolf/donate)

A cooperative 3D survival and combat game that runs in the browser. The game server is a **Home Assistant add-on**: install it, open the page on your PC or tablet and play together with up to 10 people in your home network (or from outside through your own reverse proxy).

The world is a real Bavarian town (Geretsried, 1.5 × 1.5 km) built from open geodata: terrain, aerial images, 3D buildings, single trees and streets. Every house can be entered and searched.

> The game is available in **English and German**: choose your language on the start page (default: your browser language). Radio messages and calls are also spoken in English; only the optional quiz questions are German only.

![Start screen](screenshots/start.jpg)

## Game modes

**Zombies** (default): survive a zombie outbreak together.

- Three-day story: barricade the church (your safehouse), rescue civilians, survive the hordes at night.
- Search houses, garages, cars and bins for weapons, ammunition, food and medicine.
- Melee, pistols, rifles, shotguns, crossbow, grenades and Molotov cocktails; head, body and leg hit zones.
- Drive cars, fire trucks and armoured vehicles; Bundeswehr posts at the edge of town help you until they fall.
- Day and night, flashlight, downed state and reviving, bots that join you when you play alone.

![Zombies](screenshots/zombies.jpg)

**Gefecht** (combat, "Gefecht3D"): a campaign between the Bundeswehr and a fictional enemy army.

- Four regions: the retreat in Geretsried, the trench line at Königsdorf, the counterattack on Kerch, and the winter storm in the fictional port of Vetrovsk.
- Buildings can be breached and brought down; what is destroyed stays destroyed.
- Infantry squads that use cover, machine guns, anti-tank weapons and drones.
- Tanks, infantry fighting vehicles, self-propelled howitzers, air defence and rocket artillery.
- House-to-house fighting, objectives, supply drops, radio messages, night vision.

Switch the game mode on the admin page (see below); switching disconnects all players and starts a new game.

![Gefecht](screenshots/gefecht.jpg)

## Installation (Home Assistant)

[![Add repository to my Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fgregorwolf1973%2Fzombi3d-addon)

1. Click the button above – or in Home Assistant open **Settings → Apps → Install app**, menu **⋮ → Repositories**, and add
   `https://github.com/gregorwolf1973/zombi3d-addon` (Home Assistant now calls add-ons “apps”)
2. Install **Zombi3D** and start it. Home Assistant downloads a prebuilt image.
3. Play at `http://<your-home-assistant>:8776` in a desktop browser (Chrome, Edge or Firefox with WebGL 2). Tablets work; phones are experimental.

Supported architectures: `amd64`, `aarch64`. The add-on needs about 550 MB of disk space (most of it is the 3D world and the models); the server uses roughly 250 MB of RAM with one player.

### Admin page

The **Zombi3D** entry in the Home Assistant sidebar (administrators only) is the admin page, not the game. There you choose the game mode, the zombie types, difficulty, bots, tasks, voice chat and more. Changes are saved to the add-on's `/data` folder and apply immediately. You can also set an **access code** there before you open the game port to the internet.

### Ports and options

| Port / option | Purpose |
| --- | --- |
| Port `2567/tcp` → host `8776` | Game page and WebSocket connection. Put it behind a reverse proxy or tunnel (with WebSocket support) if friends join from outside. |
| `stun_server`, `turn_server`, `turn_username`, `turn_password` | Optional relay servers for the in-game voice chat. Leave them empty in your home network. For players outside, e.g. `stun:stun.l.google.com:19302`, plus a TURN server for strict NAT. Without a direct connection, voice is relayed through the game server. |

### Optional files in `/share/zombi3d`

The add-on contains everything needed to play. If you own suitable files, you can add them (the add-on reads `/share` read-only):

- `toene/<name>.mp3` – your own sound effects (mp3, ogg or wav; pick them in the admin page under “Your own files”, otherwise the game uses its built-in sounds),
- `anim/<hero>.glb` and `zombieanim/<type>.glb` – extra animation clips (e.g. from Mixamo, which may not be redistributed and is therefore not included; without them the game uses the free Quaternius and CMU animations).

## Controls (PC)

WASD move, Shift run, left mouse button attack/fire, right mouse button (hold) aim, R reload, 1/2/3 or mouse wheel switch weapon, E search / pick up / enter vehicle, I or Tab inventory, L flashlight, V camera (third person / first person), M map, Enter chat, Esc menu. Hold E next to a downed teammate to revive.

## Run without Home Assistant

```sh
cd zombi3d && npm ci && npm start      # http://127.0.0.1:2567  (env: PORT, ASSET_DIR)
npm test                               # Node.js 22
```

The client consists of plain JavaScript modules with a vendored copy of three.js (no build step); the server uses Colyseus. [ARCHITEKTUR.md](ARCHITEKTUR.md) (German) describes the code and the network protocol; the scripts in `tools/` rebuild models and world data from the original sources.

## Credits and licenses

- **Code:** all rights reserved, see [LICENSE](LICENSE): you may install and play the add-on, but not modify, reuse or redistribute it without permission. Versions published earlier under MIT stay MIT. The license covers the code and original content only.
- **Assets** (3D models, textures, images, sounds, map data) keep their own licenses: CC0, CC BY 3.0/4.0, MIT (Microsoft Rocketbox), GPL (PzH 2000 model). Every author, source and change is listed in [zombi3d/CREDITS.md](zombi3d/CREDITS.md); in the game the "Credits" link at the bottom left opens the same list.
- **Map data:** © Bayerische Vermessungsverwaltung, CC BY 4.0 (geodaten.bayern.de); streets © OpenStreetMap contributors, ODbL; Alps silhouette contains modified Copernicus DEM data.
- Many thanks to the Sketchfab, Thingiverse and poly.pizza artists, Quaternius, Kenney, Poly Haven, ambientCG, Microsoft Rocketbox, the CMU Motion Capture Database, Unity Labs, Freesound and OpenGameArt contributors, three.js and Colyseus.

Story, characters and events are fictional. Real places, streets and vehicle types only serve as a backdrop; there is no connection to any company, authority or organisation. The game shows violence against zombies and soldiers and is not meant for children.

## Support

Zombi3D is free. If you enjoy it, you can [buy me a coffee](https://www.buymeacoffee.com/gregorwolf1973) ☕ or donate via [Liberapay](https://liberapay.com/Gregor_Wolf/donate). Bug reports and ideas are welcome as GitHub issues.

---

## Deutsch

Zombi3D ist ein kooperatives 3D-Spiel im Browser für bis zu 10 Spieler, als **Home-Assistant-Add-on** zum Selbsthosten. Gespielt wird in Geretsried (Oberbayern), nachgebaut aus offenen Geodaten.

- **Spielarten:** „Zombies“ (gemeinsam überleben, Safehouse verbarrikadieren, Menschen retten, Horden in der Nacht) und „Gefecht“ (Bundeswehr gegen eine erfundene Armee mit Panzern, Artillerie und Drohnen). Umschalten in der Verwaltung.
- **Installation:** Einstellungen → Apps → App-Store → ⋮ → Repositories (oder der Knopf oben) → `https://github.com/gregorwolf1973/zombi3d-addon` hinzufügen, „Zombi3D“ installieren und starten (der erste Bau dauert einige Minuten). Spielen unter `http://<Home-Assistant>:8776`.
- **Sprache:** Deutsch oder Englisch, Umschalter auf der Startseite (Vorgabe: Sprache des Browsers).
- **Verwaltung:** Eintrag „Zombi3D“ in der Seitenleiste (nur Administratoren): Spielart, Zombie-Arten, Schwierigkeit, Bots, Zugangscode und mehr. Ausführlich in [zombi3d/DOCS.md](zombi3d/DOCS.md).
- **Lizenzen:** Code: alle Rechte vorbehalten (installieren und spielen erlaubt, verändern und weitergeben nur mit Erlaubnis, siehe [LICENSE](LICENSE); frühere MIT-Versionen bleiben MIT); Modelle, Bilder, Töne und Kartendaten unter ihren eigenen Lizenzen, vollständig in [zombi3d/CREDITS.md](zombi3d/CREDITS.md).
- **Unterstützen:** Das Spiel ist kostenlos. Wer mag: [Buy me a coffee](https://www.buymeacoffee.com/gregorwolf1973) oder [Liberapay](https://liberapay.com/Gregor_Wolf/donate).
