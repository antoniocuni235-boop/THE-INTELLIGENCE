# Private Trading Suite (ex Stanza test)

Stessa stanza 8x6x3.2 m, budget mobile: draw <=150, tri <=60k,
texture max 1024px (PC 2048), anisotropy <=4, 1 luce dinamica.

- Architettura: pareti antracite/ardesia, doghe acustiche ai lati della
  finestra (dietro la scrivania) e parete lounge, controsoffitto scuro
  con gola LED calda perimetrale + fascia ciano sopra la finestra.
- Finestra sul mare: telaio metallico sottile, davanzale profondo in
  noce, vetro PBR con PMREM leggero (una volta sola), gradiente
  cielo-mare, lama di luce calda finta sul pavimento.
- Pavimento parquet scuro satinato; pozzanghera con bordo bagnato
  scuro, shader acqua Fresnel/ripple e anelli di ripple animati.
- Lampada ad arco nera con paralume e luce calda concentrata sul
  tappeto lounge: unica luce dinamica con ombre.
- Postazione: scrivania noce 2.7 m, gambe a portale, canalina cavi,
  tastiera/mouse/tappetino, mini-tower vetro+LED sotto il piano.
  Monitor centrale ultrawide curvo (grafico vero), 2 laterali inclinati
  (watchlist vera / metriche PAPER vere), redraw ogni 2 s.
- Sedia ergonomica: seduta, schienale curvo, poggiatesta, braccioli,
  base 5 razze con rotelle. Geometria statica fusa per materiale
  (mergeGeometries): dettagli senza esplodere i draw call.
- Seduta: vicino alla sedia compare "Siediti" (anche pulsante
  "Siediti alla postazione"); camera prima persona dietro i monitor
  (distanza >=0.9 m, mai attraverso gli schermi), trascina per
  guardare, overlay HTML nitido con mercati veri, PAPER NON PROVATO,
  MT5 NON COLLEGATO se non collegato, operazioni aperte SL/TP, nota
  rapida. "Alzati" chiude pulito e rimette il padrone in piedi.
- Pulsanti Reset FPS e Nexus grande invariati; badge FPS/draw/tri vero.

Verifica telefono: contrasto scuro + luce calda, Siediti/Alzati puliti,
contatore in zona verde (FPS stabile, draw <=150).
