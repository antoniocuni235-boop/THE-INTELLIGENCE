# Jarvis 2 — telefono (PWA + APK)

Ispirato al reel Jarvis 2.0 (starloom.in): assistente vocale con sala controllo.
Questo è il nostro Jarvis collegato ai dati veri Nexus, non il codice del reel
(il reel dà il codice solo a chi commenta "send").

## Sul telefono — 2 modi

1. **APK** `Jarvis2-Nexus.apk`: installa, accetta microfono, tocca il cerchio e parla.
   Voce nativa Android italiana (riconoscimento + sintesi).
2. **PWA**: apri `https://the-intelligence-xi.vercel.app/jarvis/` in Chrome →
   menu ⋮ → "Installa app" / "Aggiungi a schermata Home".
   In Chrome funziona anche "Hey Jarvis" continuo con app aperta.

## Comandi voce (italiano)

- "Aggiornamento" — riepilogo mattina: server, agenti, lavori, mercati, paper, MT5, API
- "Stato server" · "Mercati" · "Agenti" · "Paper / guadagno" · "MT5" · "Che ore sono"
- "Apri Nexus" — apre l'ufficio 3D
- Qualsiasi altra frase → chat vera ai 30 agenti Nexus (`POST /api/chat`)

## Dati veri

`GET /api/jarvis/status`: agenti attivi, mercati con prezzo, coda lavori,
PAPER PnL + verdetto, provider AI OK/configurate, memorie/studi, MT5.
PAPER non è guadagno vero; MT5 NON COLLEGATO finché non c'è heartbeat DEMO;
soldi veri bloccati. CORS aperto solo su `/api/jarvis/status`, `/api/health`,
`/api/chat` (direttive admin in chat restano bloccate senza token proprietario).

## Limiti onesti

- "Hey Jarvis" in background a telefono bloccato: non possibile in PWA/APK WebView.
  Funziona con app aperta (Chrome) oppure tocco sul cerchio (APK).
- L'APK chiama `https://the-intelligence-xi.vercel.app/api/...`: serve il deploy
  Nexus con endpoint Jarvis; Render gratis può svegliarsi lento.
- Voce femminile se il telefono ha una voce italiana femminile installata.
