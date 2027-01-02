# Consigli Unreal 5 / Unity applicati a Nexus (web Three.js)

Data: 2027-01-02. Stessi trucchi dei professionisti mobile, portati nella
versione web che gira già sul telefono. Il pacchetto Unreal/Unity completo
sta in `centramind-unreal5/` (ZIP separato).

## Cosa è stato applicato davvero nel codice web

| Consiglio | Unreal/Unity | Nexus web (fatto) |
|---|---|---|
| Luci cotte (baked) | Lightmapping, 0 costo | Hemisphere = rimbalzo ambiente "cotto"; niente luci extra per frame |
| 1 luce dinamica | Sole/torcia con ombre | Solo il sole ha ombre; rimossa la seconda DirectionalLight |
| Reflection Probes | Cubemap 360° sul vetro | Probe PMREM cotta 1 volta all'avvio (cielo/mare/legno/sole), `scene.environment`, costo 0 per frame |
| Vetro PBR | Roughness basso, specular alto | Vetro roughness 0.04, metalness 0.1, envMapIntensity 1.4–1.7 |
| Acqua shader | 2 normal map + Fresnel + depth fade | `waterShader.ts`: 2 onde normal opposte, Fresnel, schiuma ai bordi, piscina + laghi koi + ruscello |
| Foot IK | Suola perfetta su scale | Solver 2 ossa (`renderQuality.ts`), altezza suolo davanti al padrone, ginocchio piega sulla pedata |
| Impronte + suoni | Footstep decals, suono per materiale | Pool 36 impronte che svaniscono; suono marmo/legno/scale (bottone **Passi**) |
| Behavior Tree NPC | Decisioni umane | Selettore priorità testato: task reale > parla > legge > cammina > pausa |
| LLM NPC | Cloud, non nel telefono | Chat/agenti già sul server Nexus; nessun modello pesante nel telefono |
| Texture 4K → 1K/2K | Budget telefono | Marmo 512 telefono / 1024 PC; profilo qualità: telefono texture max 1024, PC 2048 |
| Test FPS telefono | 30/60 FPS stabili | Qualità adattiva: target 30 FPS telefono, 60 PC; scende pixel/ombre sotto target, risale con margine; bottone **FPS** mostra numeri veri |

## Scelta motore, onesta

- **Ora, gratis sul telefono:** web Three.js (questa versione) — gira subito,
  niente installazione, agenti/PC/chat veri dal server.
- **Telefono fluido fascia media:** Unity URP (starter nel pacchetto) —
  baked lighting + probe + acqua shader, APK Android.
- **Grafica da film:** Unreal Engine 5 su PC Windows con GPU (Lumen/Nanite/
  MetaHuman) oppure Pixel Streaming dal PC al telefono. File pesanti,
  telefoni recenti. Non compilabile senza PC Windows + account Epic.

## Continuazione: stanza test, asset, FPS

Regola del consiglio applicata alla lettera: **partire piccolo**. Nel Nexus
web c'è ora il pulsante **Stanza test** (oppure `?stanza-test=1`): una sola
stanza 8×6×3,2 m con finestra vetro PBR, pozzanghera con shader acqua
(Fresnel + schiuma), lampada come unica luce dinamica con ombre, reflection
probe cotta una volta, scrivania/PC, pianta, tappeto e **3 gradini veri**
(alzata 0,175 m, pedata 0,30 m) per provare Foot IK e impronte. Il padrone
cammina con WASD/joystick, camera con trascinamento e pinch zoom. Entrando
nella stanza test la città intera viene smontata: niente doppia scena in
memoria sul telefono.

Budget asset imposti e mostrati sullo schermo (`src/shared/testRoom.ts`):

| Budget | Telefono | PC |
|---|---:|---:|
| Draw call max | 130 | 170 |
| Triangoli max | 180k | 420k |
| Texture max | 1024 px | 2048 px |
| Luci dinamiche | 1 | 1 |
| Shadow map | 1024 | 2048 |

Le sorgenti possono essere 4K (Fab/Quixel/Unity Asset Store), ma la build
telefono deve spedire 1K e quella PC 2K. Asset senza licenza chiara non
entrano: niente modelli/testure copiate a caso.

FPS veri, non media fortunata: la stanza mostra FPS medio, **1% low**,
p95 frame ms, draw call, triangoli, qualità adattiva e verdetto.
PASS telefono = media ≥30 FPS e 1% low ≥21,6 FPS su almeno 120 frame;
PASS PC = media ≥60 FPS e 1% low ≥43,2 FPS. Sotto: MARGINAL o FAIL.
Procedura telefono: aprire stanza test, camminare 2 minuti (finestra,
pozzanghera, lampada, salire/scendere i 3 gradini), leggere verdetto,
ripetere dopo 10 minuti per calore/throttling. Se la stanza test non passa,
non si aggiunge città: prima si tagliano asset, texture, ombre o pixel ratio.

Nel pacchetto Unreal/Unity la stessa stanza è riprodotta come starter:
builder Unity Editor + script Unreal Python, manifest budget asset e
protocollo FPS con CSV. Non compilati qui: servono Unity/Unreal Editor,
per Unreal fotorealistico PC Windows con GPU e account Epic/MetaHuman.

## Limiti onesti

- Web resta Three.js stilizzato: non foto, non Unreal/MetaHuman compilato.
- Probe e baked sono approssimazioni: riflessi veri dell'ambiente, ma non
  ray tracing in tempo reale.
- FPS vero va letto sul telefono col bottone FPS; il test locale è software
  rendering e non prova il telefono.
- MT5 resta NON COLLEGATO finché il bridge DEMO non prova heartbeat vero.
