// Permanent owner brief (photo 1000037640): every agent builds this together.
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
  'Foto a tutti: questo brief va in memoria di ogni agente e a ogni API configurata a ogni comando costruzione. PDF completo: Centramind-Photo-Build-Brief.pdf (foto inclusa, italiano+inglese).',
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
  if (/(centramind|intelligence city|cupola|cascat|balcon|pod vetro|globo)/.test(m)) return true;
  if (/(foto|struttura|sala|ufficio)/.test(m) && /(costru|fai|fare|crea|metti|sistema|uguale|come|tutto|loro|agenti|api)/.test(m)) return true;
  if (/(tutte le api|api insieme|squadra api|microsoft|nvidia|kimi|nemotron)/.test(m) && /(lavora|insieme|crea|costru|foto|tutto|metti|collega)/.test(m)) return true;
  // Owner follow-ups about the photo brief already given to the agents.
  if (/(mandal[oa] a loro|devono (farlo|sistemare)|fate tutto|fai tutto|sistemate tutto|uguale alla foto|come la foto)/.test(m)) return true;
  return false;
}
