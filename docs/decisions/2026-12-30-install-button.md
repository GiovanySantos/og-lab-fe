# 2026-12-30: One button to install the app, on phones only

Decided by: the owner (2026-12-30, «coloque uma instrução ou um facilitador para instalar apertando 1 botão só no celular, mas só no celular»), who approved the screens on 2026-12-30 (project files `instalar/`). It builds on [2026-12-29-installable-app.md](2026-12-29-installable-app.md).

- **Where.** On «Início», a tile above the greeting, «Instale o OGLAB no celular», with «Instalar» and «Agora não» (`InstallTile`); in the phone's «Mais» sheet, «Instalar o app» above «Perfil». Neither shows from `md`, on a device that is not an iPhone, iPod or Android (an iPad says it is a Mac, so it gets none), in the installed app (`display-mode: standalone` or Safari's `navigator.standalone`), or once the app is installed from the page (`appinstalled`).
- **One tap on Android.** `src/main.tsx` keeps Chrome's `beforeinstallprompt` as the page loads (`startInstallPrompt`), which also stops Chrome's own install bar, and «Instalar» opens it. A browser that hands no prompt gets the steps instead: the menu ⋮, «Instalar app» or «Adicionar à tela inicial», «Instalar».
- **Steps on the iPhone.** Safari gives a page no way to install it, so «Instalar» opens a dialog with the three taps: «Compartilhar» (with its icon; «•••» first when the bar is hidden), «Adicionar à Tela de Início», «Adicionar», and a note to open the link in Safari when it came through Instagram, WhatsApp or another app.
- **«Agora não»** hides the tile on this device for good (`localStorage`, `oglab.installTileDismissed`); «Mais» keeps the offer.
- No new request, dependency, CSP change or personal data: the offer reads only the browser's user agent and display mode, on the device.
