# Nexus Aurelia — Global Trading Hub (foto padrone 2027-01-02)

Scena web Three.js ricostruita dalla foto: cupola vetro sul mare con palme,
maxischermo NEXUS AURELIA - GLOBAL TRADING HUB, 2 livelli balconate, 2 scale
mobili laterali, globo olografico centrale, 2 anelli oro/ciano sul legno,
scrivanie curve con monitor, 30 agenti seduti ai PC, cascata primo piano.

## Moduli (`src/components/scene/`)
- `domeAndOcean.ts` — cupola a costole istanziate, vetro leggero, panorama
  mare/palme (texture foto), spiaggia. 1 luce dinamica resta in Office3DScene.
- `floorAndRings.ts` — legno scuro texture foto mirrored-repeat (niente
  cuciture), pedana gradini, anelli ciano/oro senza z-fighting.
- `holoGlobe.ts` — anelli orbitali + nodi dati intorno al globo Terra.
- `architectureAndEscalators.ts` — 2 balconate curve, parapetti vetro,
  colonne istanziate, porte/vetrate, targhe nitide (MANAGEMENT SUITES,
  CAFETERIA / CO-WORKING, RESEARCH & TECH ACADEMY, VECTOR CENTER),
  divani/piante, portale centrale, 2 scale mobili simmetriche SALIBILI:
  corsia centrale libera, collisori solo balaustre laterali, quota da
  `getWalkableHeight` (shared/nexusAurelia, stessa geometria: rampa
  lineare y=0,14 -> 6,5, sbarco a filo balconata 1, parapetto chiuso
  con battipiede/montanti/LED bordo, anti-teletrasporto +0,6 m).
- `tradingWall.ts` — maxischermo UN solo arco CylinderGeometry aperto +
  UNA CanvasTexture 2048x512 (header/KPI/orologi veri/mercati VERI
  server/grafico in un blocco continuo, niente bande vuote ne' pallini
  verdi), MT5 NON COLLEGATO onesto, redraw 1/sec.
- `desksAndAgents.ts` — 30 postazioni in 3 archi concentrici regolari
  (8+10+12, angoli equidistanti, faccia al globo), scrivania bianca bordo
  scuro, sedia, SEMPRE 3 monitor (mercato|codice live|log, laterali
  inclinati, anche telefono),
  agenti seduti digitano, monitor live task/mercato/log veri, click focus,
  LOD lontano (dettagli nascosti oltre 26-30 m).
- `waterfallForeground.ts` — rocce istanziate, palme, cascata UV-scroll,
  schiuma/laghetto primo piano.
- `globalTradingHub.ts` — aggregatore; `common.ts` — materiali/helper/texture.

## Texture (`public/textures/`, ritagli veri della foto 756x1344)
- `ocean_sky_panorama.jpg` (0,0)-(756,300) — usato fuori cupola.
- `floor_wood_albedo.jpg` (260,880)-(520,1140) + `floor_wood_roughness.jpg`
  — pavimento, mirrored-repeat.
- `floor_rings_emissive.png` — maschera anelli generata (geometria in scena).
- `trading_wall_screen.png` (185,190)-(575,335) — riferimento; in scena
  canvas live con dati veri (niente numeri finti della foto AI).
- `balcony_signs.png` (40,330)-(716,580) — riferimento; targhe rifatte nitide.
- `desk_monitors_ui.png` (215,1010)-(545,1160) — riferimento; monitor veri
  con task/mercati reali.
Fallback procedurale CanvasTexture se un file manca: build non si rompe.
Sostituire un file in `public/textures/` basta, stesso nome. KTX2/WebP
opzionali in futuro; ora JPG/PNG leggeri (totale ~0,55 MB).

## Controlli
Joystick, pinch-zoom, rotazione, WASD/Shift, pulsanti Vista panoramica Hub
(apertura come foto), Vista foto, FPS, Stanza test, Passi, selettore
"Tutti i 30 Agenti", chat sotto. Qualità adattiva esistente: telefono
target 30 FPS, texture 1K, 1 luce; PC 60 FPS, 2K.

## Limiti onesti
Three.js web stilizzato: non foto, non Unreal/MetaHuman compilato. FPS vero
da leggere sul telefono col pulsante FPS. MT5 NON COLLEGATO finché manca
heartbeat DEMO. PAPER NON PROVATO.
