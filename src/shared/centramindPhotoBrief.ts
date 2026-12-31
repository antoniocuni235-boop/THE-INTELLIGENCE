// Permanent owner brief (photo 1000037640): every agent builds this together.
export const NEXUS_AURELIA_BRIEF = [
  'NEXUS AURELIA — THE AUTONOMOUS AI FINANCIAL CITY (comando proprietario, dettaglio completo nel PDF docs/Nexus-Aurelia-Build-Brief.pdf):',
  'Foto/sfondo veri: cupola vetro curva, fuori mare vero con acqua/onde/spiaggia/palme/cielo della foto proprietario (animazione leggera acqua/palme/cielo), dentro balconi curvi livelli, cascate/laghetti koi, pod vetro, piscina, globo Terra centro, scrivanie curve PC, lounge/biblioteca, bianco/legno/vetro/oro, luce naturale cinematografica.',
  'SCALE VERE SALIBILI: rampe dritte allineate ai balconi, alzata 0,175 m pedata 0,30 m, pianerottoli a filo piano, parapetti vetro/corrimento, scale mobili collegate da passerelle; personaggio proprietario sale ai livelli e cammina sui balconi, parapetto blocca bordi senza scala. Niente scale a caso/decorative.',
  'PERSONAGGIO: proporzioni umane ~1,78 m, camminata naturale sincronizzata alla distanza (ginocchia in oscillazione, braccia opposte, bacino, testa stabile), corsa Shift con inclinazione e fase volo, joystick mobile, camera dietro segue quota scale/balconi.',
  'PC VERI: monitor centrale di ogni agente mostra nome, ruolo Nexus, modello NVIDIA assegnato, task/stato/output reali dal server, mercato reale con fonte/timestamp (DATA UNAVAILABLE se manca, mai inventato), PnL solo misurato. Clic su PC/agente apre dettaglio. Lavoro visibile: digitazione, testa sugli schermi, luce stato verde/gialla/rossa.',
  '30 AGENTI NEXUS con ruoli distinti (CEO, Trading Director, Risk, Quant, Gold, BTC, ETH, Forex, Technical, Price Action, Market Structure, Order Flow, Macro, News, ML, Deep Learning, RL, MQL5, MT5, Algo, Backtesting, Portfolio, Statistica, Market Data, Strategy Discovery, Cybersecurity, Software, Database/Memoria, Auditor, Research Director) e modelli NVIDIA assegnati a rotazione: Kimi K3.1 Pro, MiniMax M3.1 Flash, GLM 5.3 Flash, Nemotron 3 Ultra 550B; orchestrazione parallela tutte API configurate, sintesi unica, falliti dichiarati.',
  'Grafica migliori strumenti: web ora Three.js/WebGL PBR/HDRI/bloom desktop/AO/riflessi/LOD mobile fluido; Unreal Engine 5 + Blender + MetaHuman + Substance 3D + Houdini pacchetto separato PC Windows GPU (luce vera Lumen/Nanite, persone MetaHuman, materiali Substance, acqua/effetti Houdini), mai fingere Unreal nel browser telefono.',
  'Verita: agenti AI etichettati, memoria persistente, ricerca/fonti reali, backtest OOS costi, MT5 solo DEMO verificato con bridge, soldi reali bloccati, niente profitti/connessioni inventate, prove screenshot/test/numeri prima di dire pronto.',
].join('\n');

export const CENTRAMIND_PHOTO_BRIEF = [
  'COMANDO PERMANENTE PROPRIETARIO — COSTRUIRE CENTRAMIND COME FOTO:',
  'Base resta struttura enorme 100 m, personaggio proprietario cammina ovunque (WASD/joystick), chat sotto, agenti/memoria/intelligenza mai cancellati.',
  'Architettura: cupola vetro curva enorme con vista mare, spiaggia, palme e colline verdi; luce naturale calda, bianco/legno chiaro/vetro/oro pulito, niente fake/cartoon, niente pannelli sporchi.',
  'Livelli: balconi curvi bianchi su più piani con parapetti vetro, scale curve, due scale mobili, ponti vetro tra livelli, sale riunioni e uffici ai piani alti.',
  'Natura interna: cascate su roccia, laghetti con koi e pietre, piante tropicali, ponte legno sopra acqua.',
  'Centro: globo Terra olografico grande rotante su plaza circolare, scrivanie curve intorno con PC veri multi-monitor (grafici/dati reali), insegna CENTRAMIND THE INTELLIGENCE CITY.',
  'Zone: pod vetro sferici riunioni, piscina lounge con bar/sofa, Profit Lounge, Research Academy/biblioteca, file curve di scrivanie PC agenti che lavorano, lounge relax.',
  'Regole: ogni agente lavora col suo ruolo, prove reali (screenshot/test/numeri), mobile fluido senza lag, testi puliti leggibili, MT5 solo DEMO verificato, soldi reali bloccati, niente profitti inventati.',
  'Tool gratis/web migliori: Three.js/WebGL con instancing (PC/colonne/piante ripetuti), LOD mobile, materiali PBR, HDRI/environment luce naturale, bloom leggero solo desktop, AO/contatto, planar reflection pavimento/acqua, ombre morbide, asset procedurali propri (niente asset pirata), texture generate/licenza libera verificate.',
  'Unreal/MetaHuman: pacchetto separato per PC Windows GPU del proprietario, non fingere che giri gratis nel browser telefono; web resta Three.js fluido.',
  'Foto a tutti: questo brief va in memoria di ogni agente e a ogni API configurata a ogni comando costruzione. PDF completi: docs/Centramind-Photo-Build-Brief.pdf e docs/Nexus-Aurelia-Build-Brief.pdf (foto inclusa, italiano+inglese).',
  'Squadra API insieme in parallelo, solo chiavi configurate sul server (mai inventate): NVIDIA Kimi/MiniMax/GLM/Nemotron, Gemini, Microsoft GitHub Models + Azure OpenAI, OpenRouter free, Groq, Cerebras, Mistral, Cohere, Hugging Face, Together, DeepSeek, xAI Grok, OpenAI, Anthropic Claude. Ognuna col suo ruolo, sintesi unica, fallback, limiti gratuiti rispettati, chiavi mancanti dichiarate in health.',
].join('\n');

export const PROVIDER_ROLES = [
  { id: 'kimi', label: 'Kimi K3.1 Pro (NVIDIA)', role: 'architettura e codice: struttura, componenti, piano tecnico' },
  { id: 'minimax', label: 'MiniMax M3.1 Flash (NVIDIA)', role: 'visuale e multimodale: luce, materiali, composizione come foto' },
  { id: 'glm', label: 'GLM 5.3 Flash (NVIDIA)', role: 'ragionamento e tool: rischi, ordine lavori, controlli' },
  { id: 'nemotron', label: 'Nemotron 3 Ultra 550B (NVIDIA)', role: 'pianificazione e codice veloce: piano lavori, passi rapidi, bozze codice' },
  { id: 'gemini', label: 'Gemini', role: 'verifica web e fonti: tecniche reali, limiti, alternative gratuite' },
] as const;

export function isCentramindBuildCommand(message: string): boolean {
  const m = message.toLowerCase();
  if (/(centramind|intelligence city|nexus|aurelia|cupola|cascat|balcon|pod vetro|globo|scale salibili|personaggio cammina)/.test(m)) return true;
  if (/(foto|struttura|sala|ufficio)/.test(m) && /(costru|fai|fare|crea|metti|sistema|uguale|come|tutto|loro|agenti|api)/.test(m)) return true;
  if (/(tutte le api|api insieme|squadra api|microsoft|nvidia|kimi|nemotron)/.test(m) && /(lavora|insieme|crea|costru|foto|tutto|metti|collega)/.test(m)) return true;
  // Owner follow-ups about the photo brief already given to the agents.
  if (/(mandal[oa] a loro|devono (farlo|sistemare)|fate tutto|fai tutto|sistemate tutto|uguale alla foto|come la foto)/.test(m)) return true;
  return false;
}
