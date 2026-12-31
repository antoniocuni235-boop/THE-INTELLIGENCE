# Deploy Vercel frontend + Render backend permanente

Vercel serve solo frontend statico immediato. `vercel.json` riscrive `/api/*` verso Render `https://the-intelligence-centramind.onrender.com/api/*`: stessa memoria PostgreSQL/Neon, stessa coda agenti continua 6 task/10s, niente stato `/tmp` Vercel perso. Env segrete restano su Render. Se Render dorme, prima API può svegliarlo; keepalive GitHub ogni 10 minuti.

# Deploy Vercel (gratis, senza Render loading) + Render fallback

Frontend statico `dist/` servito da CDN Vercel (apertura immediata, niente
"Application Loading" da spin-down). API Express come funzione serverless
`api/index.ts` (stesso `server.ts`, `getApp()` cachato per istanza calda).
Render resta fallback invariato: `npm start` avvia server + timer 24/7.

## Env su Vercel (Project Settings → Environment Variables, mai in Git)
- `DATABASE_URL` = Neon **pooled** connection string (primario permanente)
- `DATABASE_SSL=true` se l'URL non contiene `sslmode=require`
- `BACKUP_DATABASE_URL` = secondo Postgres mirror (es. Render wayfi-db o altro Neon)
- `BACKUP_DATABASE_SSL=true` se serve
- `GEMINI_API_KEY`, `OWNER_API_TOKEN` (Admin), `CRON_SECRET` (lungo, casuale)
- `NVIDIA_API_KEY` (gratis da build.nvidia.com, secret server-side): se presente
  gli agenti usano NVIDIA Build per primo (default `moonshotai/kimi-k3.1-pro`,
  fallback MiniMax/GLM via `NVIDIA_MODEL`/`NVIDIA_FALLBACK_MODELS`), Gemini
  resta fallback. Stessa variabile va anche su Render. Mai in chat/GitHub.
  Verifica: `/api/health` → `nvidiaConfigured:true`, `aiProvider:"nvidia"`.
- `DB_PATH=/tmp/office-db.json` (solo fallback effimero)
- Opzionali MT5: `MT5_BRIDGE_URL`, `MT5_BRIDGE_TOKEN` (solo DEMO)

## Limiti onesti Hobby gratis
- Cron Vercel Hobby: **1 volta/giorno** (`0 6 * * *` UTC in vercel.json).
  La coda lavoro avanza anche **on-request** su `GET /api/state`
  (throttle 25s/istanza, max 8s) e a ogni chat/task. Non è 24/7 come Render.
- SSE live-feed: su serverless la connessione può chiudersi a fine
  invocazione; il client riprova (retry 3s) e lo stato resta via /api/state.
- Prima chiamata API a freddo: qualche secondo (cold start funzione),
  ma la pagina/città si apre subito da CDN, senza schermata Render.
- Funzione max 60s; scan/study lunghi possono troncare: usare Render
  fallback per cicli pesanti finché non c'è un worker dedicato.
