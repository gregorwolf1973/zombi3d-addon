GEFECHT3D – PC version {VERSION}
================================

Start
-----
Windows:  double-click "Gefecht3D starten.bat"
Linux:    double-click "gefecht3d-starten.sh" (or in a terminal: ./gefecht3d-starten.sh)

A window with messages opens, then the browser with the game (http://localhost:2567).
Keep the window open: closing it ends the game. On first start Windows asks whether
Node.js may use the network – choose "Allow" if others in your home network should join.

On first start the game asks for your licence key (starts with "G3D-"). You will find it
with your purchase on itch.io. It is saved; players joining from your home network do not need one.
Settings (weapons, sounds, troops): "🛠 Settings" button on the start screen.

Requirements: Windows 10/11 or Linux (64 bit), a current browser (Chrome, Edge or Firefox),
a graphics card with WebGL 2, 8 GB RAM recommended. Language: German and English (in the game menu).

Playing together in your home network: the window shows the address for other players
(e.g. http://192.168.1.20:2567); open it in a browser on another PC, tablet or laptop.

Graphics on Windows: the starter opens the game in its own Edge or Chrome window using Vulkan.
Otherwise the browser prepares the graphics via Direct3D, which can take several minutes on
first start. If that window does not work, create the file "ohne-vulkan.txt" in
%APPDATA%\Gefecht3D; the normal browser opens instead. Windows players joining from your
network whose start takes long can launch Edge like this:
  msedge --use-angle=vulkan --user-data-dir=%TEMP%\g3d http://<address>:2567

Settings: http://localhost:2567/verwaltung.html (only on the PC running the game).

Saves are kept in %APPDATA%\Gefecht3D (Windows) or ~/.local/share/gefecht3d (Linux) and
survive updates. To update, unpack the new version anywhere and start it from there.

Licence and credits: LIZENZ.txt, spiel/CREDITS.md, spiel/LIZENZEN/ – Node.js (MIT): node/LICENSE
