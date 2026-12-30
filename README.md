# Centramind — The Intelligence City

30 agenti AI/NPC, 5 sezioni (Ufficio, Mercati, Biblioteca, Operazioni, MT5 & Regole) + chat.
Stack React + TypeScript + Vite + Tailwind + Three.js/WebGL + Express/Node 22.

## Verita e limiti
- **Soldi reali bloccati**: `realMoneyLocked=true` forzato lato server.
- **MT5 solo DEMO**: bridge Python rifiuta conti non DEMO (403). Senza Windows/VPS + MT5 Demo + tunnel HTTPS, stato onesto = NON COLLEGATO, nessun ticket inventato.
- Mercati reali Binance/Yahoo/Frankfurter + RSS; fonte giu = `DATA_UNAVAILABLE`.
- RAG BM25 locale; Gemini solo server-side se `GEMINI_API_KEY` impostata.
- Ricerca libri/YouTube: solo API/metadati pubblici, nessun download protetto, nessuna trascrizione completa.
- Grafica Three.js/WebGL browser, non Unreal Engine 5/MetaHuman.

## Avvio
```bash
npm ci
npm run lint
npm test
npm run build
npm start
```
Dev: `npm run dev` (API + sorgenti via tsx; frontend build in dist se presente).

## Endpoint
- `GET /api/health`
- `GET /api/verification-report`
- `GET /api/agents/verification` (30/30)
- `GET /api/markets`, `GET /api/state`, `GET /api/library`
- `POST /api/chat`, `POST /api/scan`, `POST /api/mt5/test`, `POST /api/kill-switch`

Kill switch: blocca trading e chiama `POST ${MT5_BRIDGE_URL}/close-all` con timeout + audit log.
Heartbeat MT5: scan periodico aggiorna `mt5HeartbeatAt` se connesso, lo azzera se cade.
`OWNER_API_TOKEN`: se impostato protegge POST `/api/*`; frontend lo tiene solo in memoria, mai localStorage.

## Persistenza produzione
`DB_PATH` deve puntare a volume persistente (Docker: `/app/data`, volume dichiarato) oppure migrare a PostgreSQL/Supabase.
Su hosting stateless senza volume memoria/log/ticket si azzerano a ogni riavvio: non dichiarare persistenza senza prova riavvio.

## Env server
Vedi `.env.example`: `GEMINI_API_KEY`, `MT5_BRIDGE_URL`, `MT5_BRIDGE_TOKEN`, `OWNER_API_TOKEN`, `DB_PATH`.
Mai segreti nel browser, nei log o in Git.

## MT5
Vedi `mt5/README.md`. Bridge FastAPI + EA DemoGuard, magic 240301, SL/TP obbligatori, cap rischio 2%, commissione per lotto allineata web/Python.
