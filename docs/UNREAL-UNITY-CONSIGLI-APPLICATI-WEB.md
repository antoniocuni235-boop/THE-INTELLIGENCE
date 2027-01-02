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

## Limiti onesti

- Web resta Three.js stilizzato: non foto, non Unreal/MetaHuman compilato.
- Probe e baked sono approssimazioni: riflessi veri dell'ambiente, ma non
  ray tracing in tempo reale.
- FPS vero va letto sul telefono col bottone FPS; il test locale è software
  rendering e non prova il telefono.
- MT5 resta NON COLLEGATO finché il bridge DEMO non prova heartbeat vero.
