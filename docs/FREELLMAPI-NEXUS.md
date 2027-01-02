# FreeLLMAPI per Nexus — pacchetto per Claude

Data: 2027-01-02. Origine: reel Instagram di Francesco Ferretti su
FreeLLMAPI (repo GitHub `tashfeenahmed/freellmapi`).

## Verità del reel, senza hype

- Non è Claude gratis illimitato e non sono 10 miliardi di token/mese:
  nel reel stesso il conto delle quote free tier esce circa 0,59 miliardi
  di token/mese, e il verdetto è "figata per compiti semplici"
  (12/12 richieste semplici OK nel suo test).
- È un router self-hosted OpenAI-compatible: mette dietro un unico
  endpoint i free tier di molti provider, usando le chiavi gratuite del
  proprietario (alcuni provider possono funzionare senza chiave).
- Alcune richieste possono finire su provider che addestrano i modelli
  sui prompt: mai dati personali, documenti, chiavi, dati MT5/broker o
  lavoro clienti nei prompt verso questo router.
- È pensato per uso personale/sperimentale, single-user: dashboard ed
  endpoint NON vanno esposti su internet pubblico.

## Stato in Nexus (già fatto lato nostro)

- Provider `freellmapi` aggiunto alla squadra API in `server/apiTeam.ts`
  (registro totale: 27 provider con NVIDIA/Gemini).
- Fail-closed: lavora solo se sul server sono impostate tutte e tre:
  `FREELLMAPI_BASE_URL` (endpoint privato), `FREELLMAPI_API_KEY`
  (chiave unificata, solo secret server), `FREELLMAPI_MODEL`
  (modello scelto dalla lista del router).
- Senza env: stato `CONFIGURAZIONE NECESSARIA`, nessuna chiamata,
  nessuna chiave/URL privata in health, frontend, GitHub o log.
- Ruolo in orchestrazione: fallback gratis per compiti semplici, insieme
  agli altri provider configurati; non sostituisce i provider principali.

## Blocco sicurezza — serve il sì del proprietario

Il clone locale del repo di terzi ha fallito il controllo di sicurezza
esecuzione del sistema: quel codice NON è stato installato, eseguito,
buildato o copiato in Nexus. Prima di installarlo davvero (locale,
Docker o servizio privato) serve l'approvazione esplicita di Berish a
eseguire codice di terzi, dopo aver letto la documentazione ufficiale
del repo. Nessun comando di installazione va lanciato alla cieca
(es. script remoti in pipe) senza averlo prima letto.

## Compito per Claude dopo l'approvazione

1. Leggi README/SECURITY/install docs ufficiali del repo e riassumi
   rischi, permessi e dove finiscono le chiavi provider.
2. Installa solo in ambiente privato (localhost o servizio non
   pubblico), mai dashboard aperta su internet; account/password del
   router solo del proprietario, mai in chat/GitHub.
3. Inserisci solo chiavi free tier del proprietario, mai carta di
   credito; escludi i provider che addestrano sui prompt se il router
   permette di scegliere la catena di fallback.
4. Prendi chiave unificata e nome modello dalla dashboard e mettili
   SOLO nelle env server di Nexus (`FREELLMAPI_*` sopra), mai in chat.
5. Verifica vera, con numeri: endpoint modelli risponde, una chat
   "Rispondi solo: OK" risponde, poi test provider Nexus
   (`POST /api/ai/providers/test` Admin) mostra `freellmapi: OK`
   con latenza; health non contiene chiavi.
6. Se un passo fallisce, dichiara errore esatto e lascia il provider
   non configurato: mai inventare OK, token o modelli.

## Rollback

Togli le tre env `FREELLMAPI_*` dal server e riavvia: Nexus torna
esattamente come prima, provider di nuovo non configurato.
