# OpenCode gratis con NVIDIA Build (Kimi + Nemotron)

Nessuna chiave in questo file/repo: la chiave sta solo nella variabile
`NVIDIA_API_KEY` sul tuo dispositivo/server. Mai incollarla in chat o GitHub.
Free tier NVIDIA = test/valutazione, circa 40 richieste/minuto, modelli
gratuiti possono essere ritirati (per questo 4 modelli in config).

Modelli: Kimi K3.1 Pro (principale, codice/agenti), Nemotron 3 Ultra 550B
(small_model, pianificazione/codice veloce, contesto 1M), MiniMax M3.1 Flash,
GLM 5.3 Flash.

## Termux (telefono Android)
```sh
pkg update && pkg install nodejs git
npm install -g opencode-ai
export NVIDIA_API_KEY='LA_TUA_CHIAVE_NVIDIA'   # solo sul telefono, mai in chat
mkdir -p ~/.config/opencode
cp docs/opencode-nvidia/opencode.json ~/.config/opencode/opencode.json
opencode
```
Per non riscriverla ogni volta: aggiungi la riga `export NVIDIA_API_KEY=...`
in `~/.bashrc` sul telefono (file privato tuo, non condividerlo).

## PC (Windows/Mac/Linux)
1. Installa Node.js 20+ da nodejs.org, poi: `npm install -g opencode-ai`
2. Imposta la variabile: Mac/Linux `export NVIDIA_API_KEY='...'`;
   Windows PowerShell `$env:NVIDIA_API_KEY='...'`
3. Copia `opencode.json` in `~/.config/opencode/` (Windows:
   `%USERPROFILE%\.config\opencode\`) oppure nella cartella del progetto.
4. Avvia `opencode` nella cartella del progetto. Cambia modello con `/models`.

## Centramind (server)
Stessa chiave solo nelle Environment Variables di Render/Vercel come
`NVIDIA_API_KEY`. Catena agenti: Kimi → MiniMax → GLM → Nemotron → Gemini.
Health `/api/health` mostra `aiProviders` con ruolo/modello, mai la chiave.
