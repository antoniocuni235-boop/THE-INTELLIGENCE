# Maxischermo e PC nitidi (Three.js puro)

## Maxischermo `src/components/scene/tradingWall.ts`
- CanvasTexture unica 2048x512, anisotropy clamp 4, mipmaps attivi.
- Livello statico cachato su canvas offscreen: sfondo, griglia, pannelli,
  quadranti/tacche orologi, titolo. Mai ridisegnato.
- Livello dinamico: 5 orologi analogici veri (NEW YORK America/New_York,
  LONDRA Europe/London, ATENE Europe/Athens, TOKYO Asia/Tokyo,
  SYDNEY Australia/Sydney) con lancette ore/minuti/secondi fluidi via
  Intl.DateTimeFormat + millisecondi reali; KPI veri; tabella prezzi veri
  con spread dichiarato dal server; grafico candele vere o linea+media
  mobile sulla serie vera, griglia, asse prezzi, ultimo prezzo; ticker
  scorrevole mercati veri. Dato mancante = DATA UNAVAILABLE.
- Update controllato: 100 ms camera vicina (<55 m dal pannello),
  250 ms lontano. Mai ogni frame.
- Pulsante **Schermo** in scena: overlay HTML razor-sharp con 5 orologi
  digitali veri (tick 250 ms solo da aperto) e tabella mercati vera.

## PC 3 schermi `src/components/photoScene.ts`
- Cornice sottile #111827, braccio unico + colonna, laterali +-0.22 rad,
  tappetino scuro, tastiera/mouse, mini-PC sotto il piano.
- Sinistra BOOK/WATCHLIST vero: 3 varianti condivise tra 30 postazioni
  (materiale condiviso, fusione statica optimizer), bid/ask da spread
  dichiarato, niente ordini inventati.
- Centro codice/task live vero dell'agente con scansione viva, typing,
  cursore; redraw LOD solo vicino alla camera, max 1 canvas/frame mobile.
- Destra METRICHE/LOG veri: PnL misurato, trade misurati, score
  (NON PROVATO se null), studi, progresso task, log/output reali.
- Tutte le CanvasTexture PC: anisotropy 4, mipmaps attivi.
- Budget: nessuna mesh/materiale nuovo per postazione oltre a braccio e
  tappetino statici fusi; draw attesi ~290-350 come prima, da leggere
  sul telefono col pulsante FPS.
