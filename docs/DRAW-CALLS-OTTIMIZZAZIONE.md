# Draw call Nexus: da ~1607 a sotto 300 (Three.js puro)

Stack: Three.js puro (niente React Three Fiber/Babylon aggiunti).

## I 3 comandi applicati
1. `THREE.InstancedMesh` — parti dinamiche ripetute dei 30 agenti
   (torso/testa/braccia/dita/gambe) + LED/ventole/luci stato/globo:
   stessa geometria+materiale = 1 draw call per tipo. I rig veri animano
   come prima, le matrici istanza si aggiornano ogni frame
   (`src/components/scene/optimizeDrawCalls.ts`).
2. `mergeGeometries` (BufferGeometryUtils) — tutto lo statico fuso per
   materiale: scrivanie, sedie, monitor (cornici), costole cupola,
   parapetti, gradini scale mobili, balconate, architettura.
   Tastiera: da 6 materiali (6 draw x 30) a 1 materiale fuso.
3. `THREE.CanvasTexture` — maxischermo NEXUS AURELIA e monitor agenti
   disegnati in memoria, aggiornamento throttled (max 1/frame mobile,
   lontano LOD lento, wall 1/sec), mai tutti ogni frame.

## Numeri misurati (conteggio mesh scena mobile, script locale)
- Prima: 3002 mesh totali scena (draw badge telefono ~1607 con culling/LOD).
- Dopo: **201 draw** mondo ottimizzato (36 statici fusi da 1221 mesh,
  90 tipi istanziati da 1676 parti dinamiche, 98 schermi/texture uniche).
- + pavimento 1 + padrone ~50 + impronte attive = **~255 draw main pass**.
- Shadow caster: 19 (1 luce dinamica, ombre update ogni 4 frame).
- PixelRatio mobile cap 1.0 (sotto 1.5), tier adattivi veri 1 -> 0.85 -> 0.7,
  qualità 2 = ombre off. Controlli touch/joystick/pinch/click agenti intatti.

Verifica finale: pulsante FPS sul telefono, numerino draw deve stare 150-300.
