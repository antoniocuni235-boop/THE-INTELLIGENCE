# Nexus Aurelia — The Intelligence City

Piattaforma web full-stack con **30 agenti AI/NPC specializzati**, ambiente **3D WebGL (Three.js)** su 4 quadranti, memoria persistente con **RAG locale BM25**, dati di mercato reali, backtest fuori campione (OOS) con Walk-Forward e Monte Carlo, motore di rischio duro e pacchetto **MetaTrader 5 Demo Bridge** separato.

> **Repository GitHub**: `THE-INTELLIGENCE`  
> **App online (AI Studio)**: `https://ais-pre-ltdsphwbn26bclk4crnr47-651241572277.europe-west2.run.app`  
> **Vincolo permanente di sicurezza**: `realMoneyLocked = true` lato server. Nessun ordine con denaro reale viene mai inviato. Il bridge MT5 accetta esclusivamente conti **DEMO** (`ACCOUNT_TRADE_MODE_DEMO`).

---

## Architettura del progetto

```text
.
├── src/
│   ├── App.tsx                       # Shell principale (5 pagine + bottom chat bar)
│   ├── components/
│   │   ├── Office3DScene.tsx         # Scena 3D WebGL penthouse (4 quadranti, camera dock, audio)
│   │   ├── office3dBuilders.ts       # Materiali PBR procedurali, monitor, pareti MT5, Skyline
│   │   ├── Mt5AndRulesView.tsx       # Risk Center, Kill Switch, Lot Calculator, Report Verifica + Audit 30 Agenti
│   │   ├── NpcDossierModal.tsx       # Profilo agente, memoria individuale, postazione software reale
│   │   └── ...                       # Views: Mercati, Biblioteca, Operazioni, Chat
│   └── shared/
│       ├── rosterAndLibrary.ts       # 30 agenti AI (01–30) e catalogo fonti pubbliche reali
│       ├── initialKnowledge.ts       # Base di conoscenza precaricata (MT5, MQL5, SMC, Quant, Risk...)
│       ├── ragEngine.ts              # Motore BM25 locale + mappatura postazioni software
│       ├── indicators.ts             # Indicatori tecnici e backtest multi-strategia OOS
│       ├── riskEngine.ts             # Validazione limiti rischio, stop giornaliero e cooldown
│       ├── intelligenceCity.ts       # Calcolo lotti MT5 esatto, Profit Lounge, memoria a 6 strati
│       ├── ownerDirectives.ts        # Parser comandi proprietario (ALL / singolo agente)
│       └── *.test.ts                 # Suite test automatici (node:test)
├── server/
│   ├── db.ts                         # Persistenza atomica JSON + backup automatici rotanti (data/backups/)
│   ├── aiEngine.ts                   # Integrazione server-side Gemini con injection RAG BM25
│   ├── markets.ts                    # Feed reali Binance / Yahoo / Frankfurter + RSS news
│   └── tradingEngine.ts              # Motore scan 24/7, paper trading, collaborazione e bridge MT5
├── server.ts                         # Express API, rate limit, security headers, /api/health, /api/agents/verification
├── mt5/
│   ├── mt5_demo_bridge.py            # Bridge Python FastAPI separato per terminale MT5 Demo
│   ├── IntelligenceCity_DemoGuard.mq5# Expert Advisor di vigilanza solo DEMO
│   └── README.md                     # Guida avvio su Windows / VPS + Cloudflare Tunnel
├── .github/workflows/ci.yml          # CI: lint, test automatici, build produzione e audit dipendenze
├── Dockerfile                        # Immagine produzione multi-stage con healthcheck e volume /app/data
└── .env.example                      # Elenco variabili d'ambiente senza segreti
```

---

## Le 5 sezioni operative

1. **Ufficio**: Penthouse 3D interattiva con 30 agenti distribuiti tra Trading Floor, Research Academy, Profit Lounge e zona MT5/Executive.
2. **Mercati**: Quotazioni live multi-timeframe, stato feed (`APERTO` / `DATA UNAVAILABLE`) e news RSS reali.
3. **Biblioteca**: Fonti pubbliche verificabili, studi eseguiti via arXiv/Wikipedia/GitHub e memoria collettiva.
4. **Operazioni**: Ticket paper interni, analisi post-mortem e confronto multi-strategia OOS / Walk-Forward / Monte Carlo.
5. **MT5 & Regole**: Owner Risk Control Center, Kill Switch, calcolatore esatto lotti MT5, checklist 10 controlli, **Report Verifica Tecnica Reale** e **Verifica Individuale 30 Agenti**.

---

## Installazione e avvio locale

### Requisiti
- Node.js 22+
- npm

### Configurazione
```bash
cp .env.example .env
# Compila GEMINI_API_KEY (opzionale ma consigliato per risposte AI complete)
# e, solo se colleghi un terminale MT5 Demo esterno, MT5_BRIDGE_URL e MT5_BRIDGE_TOKEN.
```

### Sviluppo
```bash
npm install
npm run dev
```
L'app risponde su `http://localhost:3000`.

### Verifica e test
```bash
npm run lint
npx tsx --test src/shared/*.test.ts server/db.test.ts server/apiAccess.test.ts
npm run build
```

---

## Endpoint principali di monitoraggio e verifica

- `GET /api/health` — liveness/readiness per Docker, Cloud Run e monitoring.
- `GET /api/verification-report` — audit in tempo reale dei 9 sottosistemi principali.
- `GET /api/agents/verification` — verifica individuale di tutti i 30 agenti (identità, personalità, postazione software, memorie, hit RAG, dialoghi).

---

## Sicurezza e backup

- **Chiavi solo server-side**: `GEMINI_API_KEY`, `MT5_BRIDGE_TOKEN` e `OWNER_API_TOKEN` restano solo in variabili d'ambiente server (`process.env`).
- **Protezione Admin opzionale**: impostando `OWNER_API_TOKEN`, solo le POST Admin (config, azioni agente, rischio, kill switch, chiusura paper, test MT5) e le direttive Admin in chat (kill/resume/rischio/chiusura/licenziamento/...) richiedono `Authorization: Bearer <token>`. Chat, scan, studio, backtest, riunione, calcolatore lotti e confronto strategie restano pubblici senza token.
- **Rate limiting leggero**: massimo 60 richieste `POST` al minuto per IP su `/api/*`, con limite più stretto per la chat (20/min per IP).
- **Memoria permanente PostgreSQL**: impostando `DATABASE_URL` come secret server, lo stato completo (agenti, memorie, studi, decisioni, paper trade, chat, audit) vive in tabella `centramind_state`, colonna JSONB, con upsert transazionale e salvataggio debounced. Al primo avvio, se la tabella è vuota, migra automaticamente `DB_PATH`; se PostgreSQL è assente/non raggiungibile usa il file locale e `/api/health` dichiara `persistence.mode`. Il file resta mirror/fallback con backup rotanti.
- **MT5 Demo isolation**: `realMoneyLocked = true` lato server e controllo `ACCOUNT_TRADE_MODE_DEMO` sia nel bridge Python sia nell'EA MQL5.

---

## Deployment in produzione

### Opzione A — Docker (VPS / Render / Railway / Fly.io)
```bash
docker build -t centramind-intelligence-city .
docker run -d \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  --env-file .env \
  --name centramind \
  centramind-intelligence-city
```
Metti il container dietro HTTPS (Caddy, Nginx o Cloudflare Tunnel).

### Opzione B — AI Studio Publish / Cloud Run
Usa il pulsante **Publish** integrato per pubblicare l'app online con HTTPS automatico. Per memoria che sopravvive a riavvii/deploy su hosting stateless imposta `DATABASE_URL` PostgreSQL come secret (Render Postgres/Supabase/Cloud SQL). Senza `DATABASE_URL` serve volume persistente `/app/data`; `/tmp` non è permanente.

---

## Collegamento a MetaTrader 5 Demo

Consulta [`mt5/README.md`](mt5/README.md) per configurare `mt5_demo_bridge.py` e `IntelligenceCity_DemoGuard.mq5` su Windows o VPS con Cloudflare Tunnel HTTPS. Finché il bridge esterno non è raggiungibile, l'app segnala onestamente `NON COLLEGATO` e opera esclusivamente in modalità **PAPER** interna.

---

## Limiti attuali dichiarati onestamente

- **MT5 esterno**: richiede un computer Windows o VPS con terminale MetaTrader 5 Demo aperto e `mt5_demo_bridge.py` in esecuzione.
- **Grafica 3D**: basata su WebGL/Three.js nel browser; non raggiunge il fotorealismo nativo di Unreal Engine 5 / MetaHuman.
- **Ricerca YouTube / libri**: integrazione basata su metadati e fonti pubbliche aperte (arXiv, Wikipedia, GitHub API); nessuna trascrizione completa video o download di opere protette da copyright.
- **Database**: PostgreSQL JSONB supportato per singola istanza applicativa; senza `DATABASE_URL` fallback JSON su `DB_PATH`. Non usare più repliche che scrivono contemporaneamente sulla stessa riga senza locking/queue dedicato.


## Fase A — correzioni e persistenza (2026-12-30)

- Kill Switch API/chat chiama `POST ${MT5_BRIDGE_URL}/close-all` (timeout 10s, audit log, solo posizioni magic `240301` lato bridge, solo DEMO).
- Heartbeat MT5 aggiornato/azzerato ad ogni scan periodico: `/api/health` e verification-report riflettono bridge reale.
- `OWNER_API_TOKEN`: campo frontend nel pannello Admin (chiuso) in MT5 & Regole, token solo in memoria JS di sessione (mai localStorage), helper `src/api.ts` aggiunge `Authorization` alle POST `/api/*`.
- Lotti Python allineati al web: `lossPerLot = ticks*tickValue + MT5_COMMISSION_PER_LOT` (default 7).
- Snippet pagina MT5 importati `?raw` dai file completi `mt5/` (fonte unica).
- Persistenza: montare volume persistente su `/app/data` e `DB_PATH=/app/data/office-db.json`, oppure migrare a PostgreSQL/Cloud SQL/Supabase. Senza volume su hosting stateless dati si azzerano ad ogni riavvio/deploy.
- CI riproducibile: `package-lock.json` + `npm ci`; Office3D lazy-loaded.
- EA DemoGuard blocco attivo opzionale (`InpActiveClose=true`): chiude solo DEMO + magic `240301` su daily-loss o SL/TP mancanti; mai posizioni manuali/altri magic.
- Soldi reali sempre bloccati: `realMoneyLocked=true`, bridge/EA solo `ACCOUNT_TRADE_MODE_DEMO`.

## Memoria permanente e NPC AI (2026-12-30)

- `DATABASE_URL` attiva PostgreSQL JSONB: load all'avvio, migrazione file→PostgreSQL se tabella vuota, save debounced/transazionale, flush su SIGTERM/SIGINT, fallback/mirror file.
- `/api/health` espone `persistence: { mode: "postgres"|"file", databaseConfigured, healthy, lastSavedAt, lastLoadedAt, pendingSave }`, senza URL/segreti.
- Memoria a livelli (massimo reale, non infinito fisico): attiva 12.000 memorie strutturate + 1.000 note/NPC; eventi grezzi (memorie, audit, chat, dialoghi, decisioni, studi, review) archiviati compressi gzip in PostgreSQL `centramind_memory_archive`, dedupe SHA-256, importanza, indice full-text; riassunti estrattivi globali/per NPC in `centramind_memory_summaries`. Archivio senza cancellazione automatica finché storage disponibile; mirror su primario e `BACKUP_DATABASE_URL` (Neon). Chat RAG cerca memoria attiva BM25 + archivio PostgreSQL.
- `/api/health.persistence.memory`: memorie attive/cap, eventi archiviati, riassunti, byte storage, salute archivio primario/backup, ultimi salvataggi, policy cancellazione.
- Limite Neon Free verificato 2026-12-30 (docs ufficiali Neon): 1 GB storage/progetto, 20 GB account, 100 CU-hours/progetto/mese, 5 GB egress/progetto. Oltre storage scritture che crescono falliscono: serve upgrade/migrazione prima, mai cancellazione automatica silenziosa.
- NPC 3D più umani: proporzioni/volti variati, occhi con blink/gaze, guance/mascella/capelli laterali, avambracci/mani, respiro, postura seduta con typing, camminata con rollio e gesti. Restano chiaramente etichettati **NPC AI / persone simulate, non umani veri**; Three.js non è fotorealismo MetaHuman.
- Capital/MT5 non collegati da questa modifica; `realMoneyLocked=true` resta forzato anche dopo normalizzazione/migrazione.


## Protezione scadenza Render Free 28/01/2027 — mirror permanente

Il PostgreSQL gratuito Render scade il **28 gennaio 2027**: senza migrazione memoria/storico si perdono. Protezione implementata:

1. Crea PostgreSQL permanente (Neon, Supabase o piano pagato) e imposta **`BACKUP_DATABASE_URL` solo nei secret Render**, mai GitHub/chat/frontend. Se serve SSL fuori dall'URL: `BACKUP_DATABASE_SSL=true`.
2. Riavvia/deploy: ogni salvataggio stato viene **mirrorato automaticamente** su primario `DATABASE_URL` e backup, stessa tabella `centramind_state`. Verifica `/api/health`: `persistence.backupConfigured=true`, `backupHealthy=true`, `backupLastSavedAt` recente. Nessun URL/segreto è esposto.
3. All'avvio vince lo stato DB più recente (`updated_at`): se primario è vuoto, cade o è più vecchio, carica backup e lo rimigra nel primario; se backup è vuoto/più vecchio, viene riempito dal primario.
4. Prima della scadenza fai anche dump manuale da macchina sicura, usando variabili d'ambiente locali mai committate:
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --file=centramind-backup.dump
   pg_restore --clean --if-exists --no-owner --dbname="$BACKUP_DATABASE_URL" centramind-backup.dump
   ```
5. Switch definitivo prima del 28/01/2027: su Render imposta `DATABASE_URL` = URL PostgreSQL permanente (ex backup), riavvia, verifica health `mode:"postgres"`, `healthy:true`, memorie/agenti presenti; poi rimuovi o sostituisci `BACKUP_DATABASE_URL` con un secondo backup. Non aspettare cancellazione Render.

Capital/MT5 non sono toccati da questa protezione; `realMoneyLocked=true` resta forzato.

## Nexus Aurelia — Master Rebuild

- Mondo 3D Three.js navigabile: cupola vetro/mare 3D, balconi curvi, scale salibili/scale mobili, cascate/laghetti, piscina, globo, pod, Academy/Biblioteca/MT5/Quant/Directors/Server/Cinema/Bar-Lounge, 30 workstation multi-monitor con task/output reali, personaggio WASD/joystick/collisioni/quota scale.
- Agenti/API: 30 ruoli Nexus, modelli NVIDIA Kimi/MiniMax/GLM/Nemotron + Gemini e squadra opzionale Microsoft/OpenRouter/Groq/ecc. `GET /api/health` e `GET /api/master-audit` mostrano provider, endpoint, configurazione, agenti assegnati; `POST /api/ai/providers/test` (Admin) esegue test reali con latenza/errori. Chiavi solo env server.
- Memoria: livelli short/episodic/semantic/procedural/strategy/error/shared/individuale, BM25 + archivio PostgreSQL; vettoriale esterno dichiarato non attivo senza embedding provider.
- Ricerca: `POST /api/research/search` GitHub/arXiv/Wikipedia senza chiave; YouTube Data API e Web Brave/Tavily con chiavi server. Trascrizioni/libri solo accessibili legalmente.
- Task: ID, agente, date, %, log, dipendenze/collaboratori, prove/fonti, output e artefatto apribili in Operazioni; bloccati con motivo.
- Rischio: richiesto PAPER 0.5/1/2/5/10/50/100% con conferma; autorizzato MT5 DEMO max 2%; LIVE/soldi reali bloccati.
- Report: `GET /api/master-audit` e `GET /api/verification-report` tabella COMPONENTE | STATO | TEST | RISULTATO | PROBLEMA | SOLUZIONE. PDF agenti in `docs/Nexus-Aurelia-Master-Rebuild-Report.pdf`.
- Limiti onesti: Three.js web non è Unreal/MetaHuman/fotorealismo; MT5 non collegato senza Windows/VPS bridge heartbeat DEMO; provider senza chiave non lavorano.
