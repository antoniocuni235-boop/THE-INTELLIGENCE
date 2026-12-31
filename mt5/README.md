# Integrazione MetaTrader 5 Demo Bridge

Questa cartella contiene il bridge esterno indipendente per collegare **Centramind — The Intelligence City** a un terminale **MetaTrader 5 DEMO** su Windows o VPS.

> **Vincolo di sicurezza**: il bridge e il server backend accettano **solo conti DEMO** (`ACCOUNT_TRADE_MODE_DEMO`). Eventuali conti reali vengono bloccati immediatamente lato codice. Non condividere mai password broker o token nel browser o su GitHub.

## File inclusi

- `mt5_demo_bridge.py`: server FastAPI locale con autenticazione Bearer HMAC, calcolo lotti sicuro in base a `tick_size`/`tick_value`, controllo anti-duplicato, limite rischio massimo `<= 2.0%`, SL/TP obbligatori, endpoint `/health`, `/status`, `/positions`, `/order`, `/close-all` e audit log JSONL.
- `IntelligenceCity_DemoGuard.mq5`: Expert Advisor di vigilanza da caricare su un grafico MT5 Demo per verificare costantemente SL/TP, numero posizioni e drawdown giornaliero.

## Avvio su Windows / VPS

1. Apri MetaTrader 5 ed effettua il login **esclusivamente** su un conto **DEMO** (es. `RoboForex-Demo`).
2. Abilita *Algo Trading* nel terminale MT5.
3. Installa i pacchetti Python:
   ```powershell
   pip install MetaTrader5 fastapi uvicorn pydantic
   ```
4. Genera un token casuale lungo e imposta le variabili d'ambiente:
   ```powershell
   $env:MT5_BRIDGE_TOKEN = "INSERISCI_UN_TOKEN_CASUALE_LUNGO_E_SEGRETO"
   $env:MT5_ALLOWED_SYMBOLS = "EURUSD,GBPUSD,USDJPY,XAUUSD,BTCUSD,ETHUSD"
   ```
5. Avvia il bridge in locale:
   ```powershell
   uvicorn mt5_demo_bridge:app --host 127.0.0.1 --port 8787
   ```
6. Esponi la porta locale tramite un tunnel HTTPS sicuro (es. **Cloudflare Tunnel**):
   ```powershell
   cloudflared tunnel --url http://127.0.0.1:8787
   ```
7. Imposta `MT5_BRIDGE_URL` (l'URL HTTPS del tunnel) e lo stesso `MT5_BRIDGE_TOKEN` nelle variabili d'ambiente / Secrets del backend Centramind.
8. Apri la scheda **MT5 & Regole** nell'app e premi **Test connessione MT5**.

## Heartbeat, separazione PAPER/DEMO/LIVE e verifica

- **PAPER**: simulazione interna Nexus, nessun broker, ticket paper separati.
- **DEMO**: solo terminale MT5 con `ACCOUNT_TRADE_MODE_DEMO`; bridge rifiuta conti reali.
- **LIVE**: bloccato lato server (`realMoneyLocked=true`), nessun ordine reale automatico.
- Il backend considera MT5 collegato solo con `MT5_BRIDGE_URL` impostato **e** heartbeat/test bridge riuscito recente; senza heartbeat mostra `NON COLLEGATO`.
- Verifica in ordine: `GET /health` bridge, `GET /status` con Bearer token (conto DEMO/server/balance/equity/margine), `GET /positions`, poi in app **MT5 & Regole → Test connessione MT5**.
- Prima operazione solo DEMO, lotto minimo, rischio autorizzato max 2%, SL/TP obbligatori, controllo spread/volume/margine/duplicati; ticket reale deve tornare da MT5.
- Windows/VPS deve restare acceso con MT5 loggato DEMO, Algo Trading attivo, bridge Python e tunnel HTTPS attivi. Se PC/VPS/tunnel cade, heartbeat scade e app torna `NON COLLEGATO`.
