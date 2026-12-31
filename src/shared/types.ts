export type Department =
  | 'Direzione'
  | 'Rischio'
  | 'Sviluppo'
  | 'Governance'
  | 'Ingegneria'
  | 'Mercati'
  | 'Analisi'
  | 'Ricerca'
  | 'Biblioteca'
  | 'Memoria'
  | 'Esecuzione'
  | 'Portafoglio';

export type OfficeZone = 'scrivanie' | 'biblioteca' | 'riunioni' | 'mercati' | 'profit_lounge';

export type AgentDirectiveAction =
  | 'SIT'
  | 'STAND'
  | 'STUDY'
  | 'MEETING'
  | 'MARKET_WALL'
  | 'COFFEE'
  | 'LOUNGE'
  | 'WAVE';

export interface AgentDirective {
  action: AgentDirectiveAction;
  lockedUntilOwnerRelease: boolean;
  instruction: string;
  issuedAt: string;
}

export type AgentStatus =
  | 'attivo'
  | 'studia'
  | 'analizza'
  | 'riunione'
  | 'pausa'
  | 'spento'
  | 'licenziato';

export type MarketAssetClass =
  | 'Crypto'
  | 'Forex'
  | 'Metalli'
  | 'Indici'
  | 'Azioni/ETF'
  | 'Materie Prime';

export type MarketStatus = 'APERTO' | 'CHIUSO' | 'DATA UNAVAILABLE';

export interface AgentVisualTraits {
  skin: string;
  hair: string;
  hairStyle: 'short' | 'parted' | 'curly' | 'bun' | 'bob' | 'buzz';
  suit: string;
  shirt: string;
  tie?: string;
  glasses?: boolean;
  presentation?: 'female' | 'male';
  deskIndex: number;
}

export type AgentCareerLevel =
  | 'Junior Researcher'
  | 'Research Analyst'
  | 'Senior Analyst'
  | 'Principal Quant'
  | 'Director';

export type MemoryCategory =
  | 'EPISODIC'
  | 'SEMANTIC'
  | 'PROCEDURAL'
  | 'STRATEGY'
  | 'ERROR'
  | 'SHARED';

export interface StructuredMemoryEntry {
  id: string;
  timestamp: string;
  agentId: string | 'SHARED';
  category: MemoryCategory;
  source: string;
  reliability: 'ALTA' | 'MEDIA' | 'IN_VERIFICA';
  context: 'PAPER' | 'BACKTEST' | 'MT5_DEMO' | 'RICERCA' | 'SISTEMA';
  text: string;
}

export interface AgentPersonality {
  archetype: string;
  tone: string;
  speakingStyle: string;
  focusBias: string;
}

export interface AgentEvaluation {
  careerLevel: AgentCareerLevel;
  careerPoints: number;
  analysisQualityPct: number;
  riskDisciplinePct: number;
  collaborationCount: number;
  errorsCaught: number;
  errorsCommitted: number;
  strategiesImproved: number;
}

export type LoungeActivity =
  | 'divano'
  | 'biliardo'
  | 'acquario'
  | 'caffe'
  | 'cinema'
  | 'conversazione';

export type AgentChosenActivity =
  | LoungeActivity
  | 'scrivania'
  | 'studio'
  | 'riunione'
  | 'mercati'
  | 'attesa';

export interface AgentMotivationState {
  /** Tutti i valori numerici sono normalizzati nell'intervallo 0-100. */
  energia: number;
  concentrazione: number;
  stress: number;
  soddisfazione: number;
  /** Punteggio derivato solo dai segnali reali forniti, senza bonus inventati. */
  punteggioReale: number;
  desiderioLounge: number;
  attivitaScelta: AgentChosenActivity;
  loungeActivity: LoungeActivity | null;
  reason: string;
  nextZone: OfficeZone;
  drivers: string[];
  updatedAt: string;
  // Alias inglesi opzionali, popolati da liveRealism per comodità di integrazione.
  energy?: number;
  concentration?: number;
  satisfaction?: number;
  realScore?: number;
  loungeDesire?: number;
  chosenActivity?: AgentChosenActivity;
}

export interface Agent {
  id: string;
  codeNumber?: string;
  name: string;
  role: string;
  department: Department;
  label: 'AI Trading Agent';
  originGroup: 'Claude' | 'CentraMind';
  specialties: string[];
  personality?: AgentPersonality;
  preferredZone: OfficeZone;
  currentZone: OfficeZone;
  status: AgentStatus;
  fired: boolean;
  poweredOff: boolean;
  currentTask: string;
  lastStudy: string | null;
  lastDecision: string | null;
  studyCount: number;
  booksCompletedIds: string[];
  score: number | null; // null = NON PROVATO
  measuredTrades: number;
  measuredPnl: number;
  memoryNotes: string[];
  visual: AgentVisualTraits;
  directive?: AgentDirective | null;
  evaluation?: AgentEvaluation;
  motivation?: AgentMotivationState;
  updatedAt: string;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  category:
    | 'Trading'
    | 'Rischio'
    | 'Statistica'
    | 'Market Microstructure'
    | 'Psicologia'
    | 'Macro'
    | 'Opzioni'
    | 'Forex'
    | 'Crypto'
    | 'Azioni'
    | 'Quant & Backtest';
  sourceType: 'Libro classico (scheda pubblica)' | 'Paper / Fonte pubblica verificabile';
  url: string;
  verificationNote: string;
  keyConcept: string;
  difficulty: 'Base' | 'Intermedio' | 'Avanzato';
}

export interface WalkForwardSegment {
  segment: number;
  tradesCount: number;
  netReturnPct: number;
  winRatePct: number;
}

export interface MonteCarloSummary {
  iterations: number;
  medianReturnPct: number;
  p05ReturnPct: number;
  p95ReturnPct: number;
  p95MaxDrawdownPct: number;
  probPositivePct: number;
}

export interface BacktestMetrics {
  symbol: string;
  timeframe: string;
  strategyName: string;
  candlesCount: number;
  inSampleCount: number;
  outOfSampleCount: number;
  tradesCount: number;
  winRatePct: number;
  profitFactor: number | null;
  maxDrawdownPct: number;
  netReturnPct: number;
  avgSpreadPct: number;
  slippagePct: number;
  commissionPct: number;
  sharpeApprox: number | null;
  sortinoApprox?: number | null;
  recoveryFactor?: number | null;
  expectancyPct?: number | null;
  avgWinPct?: number | null;
  avgLossPct?: number | null;
  walkForward?: WalkForwardSegment[];
  monteCarlo?: MonteCarloSummary | null;
  verdict: 'NON PROVATO' | 'SCARTATO' | 'CANDIDATO PAPER';
  verdictReason: string;
  source: string;
  testedAt: string;
}

export interface StudyRecord {
  id: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  title: string;
  authorOrSource: string;
  url: string | null;
  urlVerifiedType: 'web_grounded' | 'curated_library';
  category: string;
  conceptLearned: string;
  hypothesis: string;
  backtestSummary: BacktestMetrics | null;
  outcome: 'MEMORIZZATO' | 'TESTATO_NON_PROVATO' | 'CANDIDATO_PAPER' | 'SCARTATO';
  cycleStage: 'Studio' | 'Ipotesi' | 'Backtest' | 'Paper Test' | 'Revisione' | 'Memoria';
  isNovelStrategy: boolean;
  collaborators: string[];
}

export interface Candle {
  time: number; // unix ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TimeframeSummary {
  timeframe: '15m' | '1h' | '4h' | '1d';
  trend: 'RIALZISTA' | 'RIBASSISTA' | 'LATERALE';
  ema20: number | null;
  ema50: number | null;
  rsi14: number | null;
  atr14: number | null;
  changePct: number | null;
  candleCount: number;
  source: string;
}

export interface MarketSnapshot {
  symbol: string;
  displayName: string;
  assetClass: MarketAssetClass;
  price: number | null;
  change24hPct: number | null;
  high24h: number | null;
  low24h: number | null;
  spreadPctDeclared: number;
  status: MarketStatus;
  source: string;
  timestamp: string;
  errorReason?: string;
  mtf: TimeframeSummary[];
  mt5Eligible: boolean;
  recentPrices?: number[];
  candles?: Candle[];
}

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  category: string;
  riskImpact: 'NORMALE' | 'ALTO';
}

export interface TradeProposal {
  symbol: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  reason: string;
  strategyName: string;
  timeframe: string;
  source: string;
  marketStatus: MarketStatus;
  dataTimestamp: string;
  spreadPct: number;
  highRiskNewsActive: boolean;
  proposingAgentId: string;
}

export interface ApprovalVote {
  agentId: string;
  role: 'Chief' | 'Risk Manager' | 'Watchdog';
  approved: boolean;
  reason: string;
}

export interface DecisionRecord {
  id: string;
  timestamp: string;
  symbol: string;
  direction: 'LONG' | 'SHORT' | 'NESSUNA';
  action: 'APPROVATO_PAPER' | 'VETO_BLOCCATO' | 'STUDIO_RIUNIONE';
  reason: string;
  votes: ApprovalVote[];
  proposedBy: string;
  paperTradeId?: string;
}

export interface PaperTrade {
  ticketId: string; // PAPER-0001
  label: 'PAPER' | 'MT5_DEMO';
  mt5Ticket?: string | number | null;
  symbol: string;
  assetClass: MarketAssetClass;
  direction: 'LONG' | 'SHORT';
  status: 'APERTO' | 'CHIUSO';
  openedAt: string;
  closedAt: string | null;
  entryPrice: number;
  currentPrice: number;
  exitPrice: number | null;
  stopLoss: number;
  takeProfit: number;
  quantity: number;
  notionalEur: number;
  riskPct: number;
  riskEur: number;
  spreadCostEur: number;
  slippageCostEur: number;
  reason: string;
  strategyName: string;
  source: string;
  approvingAgents: string[];
  outcome: 'APERTO' | 'TAKE_PROFIT' | 'STOP_LOSS' | 'CHIUSO_MANUALE';
  pnlEur: number;
  pnlPct: number;
}

export interface PerformanceStats {
  totalClosedTrades: number;
  openTrades: number;
  wins: number;
  losses: number;
  winRatePct: number | null;
  profitFactor: number | null;
  maxDrawdownEur: number;
  maxDrawdownPct: number;
  netPnlEur: number;
  realizedGrossPnlEur: number;
  unrealizedGrossPnlEur: number;
  realizedNetPnlEur: number;
  unrealizedNetPnlEur: number;
  totalNetPnlEur: number;
  totalCostsEur: number;
  expectancyEur: number | null;
  verdict: 'NON PROVATO' | 'NEGATIVO' | 'IN OSSERVAZIONE';
  verdictNote: string;
}

export interface TradeReviewRecord {
  id: string;
  timestamp: string;
  ticketId: string;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  strategyName: string;
  outcome: 'WIN' | 'LOSS';
  pnlEur: number;
  costsEur: number;
  diagnosis: string;
  lesson: string;
  rotatedToStrategy: string | null;
}

export interface StrategyStatusRow {
  key: 'ema_cross_trend' | 'rsi_mean_reversion' | 'volatility_breakout' | 'regime_adaptive_combo';
  label: string;
  closedTrades: number;
  wins: number;
  losses: number;
  consecutiveLosses: number;
  netPnlEur: number;
  winRatePct: number | null;
  lastBacktestPf: number | null;
  lastBacktestVerdict: string;
  status: 'ATTIVA' | 'SOSPESA_PER_PERDITE' | 'DISPONIBILE' | 'NON PROVATA';
}

export interface ChatMessage {
  id: string;
  timestamp: string;
  senderType: 'PROPRIETARIO' | 'NPC' | 'SISTEMA';
  senderId: string;
  senderName: string;
  targetAgentId: string | 'ALL';
  text: string;
  sources?: Array<{ title: string; url: string }>;
  agentResponses?: Array<{
    agentId: string;
    agentName: string;
    role: string;
    reply: string;
  }>;
  groundedInDb: boolean;
}

export interface AgentDialogue {
  id: string;
  timestamp: string;
  fromAgentId: string;
  fromAgentName: string;
  fromRole: string;
  toAgentId: string;
  toAgentName: string;
  toRole: string;
  topic: string;
  symbol?: string | null;
  message: string;
  reply: string;
  memorySaved: string;
}

export interface LiveFeedEvent<T = unknown> {
  id?: string;
  /** Nome evento SSE; `event` è accettato come alias. */
  type?: string;
  event?: string;
  timestamp?: string;
  agentId?: string;
  message?: string;
  data?: T;
  payload?: T;
  retry?: number;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  category:
    | 'SCAN'
    | 'STUDIO'
    | 'RIUNIONE'
    | 'DECISIONE'
    | 'TRADE_PAPER'
    | 'COMANDO'
    | 'PERSONALE'
    | 'SISTEMA'
    | 'MT5'
    | 'ERRORE';
  agentId: string | null;
  agentName: string;
  message: string;
  details?: string;
}

export interface OwnerActionLog {
  id: string;
  timestamp: string;
  action: 'LICENZIA' | 'RIASSUMI' | 'SPEGNI' | 'RIATTIVA' | 'PAUSA' | 'RIPRENDI' | 'CONFIG';
  targetAgentId?: string;
  targetAgentName?: string;
  note: string;
}

export interface OfficeConfig {
  paperCapitalEur: number;
  maxRiskPerTradePct: number; // hard capped 0.25 - 2.0 for MT5/live safety
  paperSimulationRiskPct?: number; // owner requested PAPER simulation 0.25%-100%; MT5 DEMO authorized hard cap 2%
  maxOpenPositions: number;
  maxDailyStopPct: number; // -6%
  lossCooldownMinutes: number;
  consecutiveLossesForCooldown: number;
  maxSpreadPct: number;
  maxDataAgeMinutes: number;
  autoScanPaused: boolean;
  scanIntervalSeconds: number;
  autoStudyIntervalSeconds: number;
  autoMeetingIntervalSeconds: number;
  realMoneyLocked: true; // always true
}

export interface PendingRiskConfirmation {
  id: string;
  requestedAt: string;
  requestedRiskPct: number;
  targetScope: 'PAPER_SIMULATION' | 'MT5_DEMO_CAPPED';
  effectiveMt5RiskPct: number;
  severity: 'NORMALE' | 'ALTO' | 'ESTREMO';
  warningMessage: string;
  sourceCommand: string;
}

export interface ProfitLoungeStatus {
  unlocked: boolean;
  stateLabel: 'ACCESSO DISPONIBILE' | 'BLOCCATO' | 'SOSPESO';
  reason: string;
  dailyPnlEur: number;
  netClosedPnlEur: number;
  closedTradesCount: number;
  riskViolationsCount: number;
  rewardRuleSummary: string;
}

export interface Mt5LotCalcInput {
  equity: number;
  riskPct: number;
  slDistancePrice: number;
  tickSize: number;
  tickValue: number;
  contractSize: number;
  commissionPerLot?: number;
}

export interface Mt5LotCalcResult {
  lots: number;
  riskAmount: number;
  valuePerUnitPrice: number;
  estimatedCommission: number;
  effectiveRiskWithCosts: number;
  warning: string | null;
}

export interface Mt5TestCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  critical?: boolean;
}

export interface Mt5LivePosition {
  ticket: string | number;
  symbol: string;
  direction: 'BUY' | 'SELL';
  volume: number;
  openPrice: number;
  currentPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  profit: number;
  comment: string;
  openedAt: string | null;
}

export interface Mt5AccountSummary {
  server: string;
  currency: string;
  balance: number;
  equity: number;
  marginFree: number | null;
  leverage: number | null;
  accountMasked: string | null;
}

export interface Mt5BridgeStatus {
  connected: boolean;
  statusLabel: 'NON COLLEGATO' | 'ERRORE_CONFIGURAZIONE' | 'VERIFICATO_DEMO' | 'BLOCCATO_CONTO_REALE';
  broker: 'RoboForex MT5 Demo';
  accountMode: 'SCONOSCIUTO' | 'DEMO' | 'REAL_BLOCCATO';
  realMoneyLocked: true;
  configuredUrlPresent: boolean;
  lastCheckedAt: string | null;
  heartbeatOk?: boolean;
  message: string;
  requirements: string[];
  accountSummary: Mt5AccountSummary | null;
  livePositions: Mt5LivePosition[];
  verificationChecklist?: Mt5TestCheckItem[];
}

export type AgentWorkKind='CODICE'|'REPORT'|'YOUTUBE'|'WEB'|'BACKTEST'|'MERCATI'|'MEMORIA'|'COLLABORAZIONE'|'MT5_DEMO'|'ESTERNO';
export interface AgentWorkTask {
  id:string; agentId:string; agentName:string; collaboratorIds:string[]; kind:AgentWorkKind;
  title:string; input:string; status:'IN_CODA'|'IN_CORSO'|'COMPLETATO'|'FALLITO'|'BLOCCATO_APPROVAZIONE';
  priority:number; createdAt:string; startedAt:string|null; completedAt:string|null;
  output:string|null; proof:string[]; sources:Array<{title:string;url:string}>; error:string|null;
  approvalRequired:boolean; approvalReason:string|null;
  progressPct?:number; phase?:string; updatedAt?:string; attempts?:number;
  blockedReason?:string|null;
  dependencies?:string[]; log?:Array<{timestamp:string;event:string;detail:string}>;
  artifact?:{kind:'CODICE'|'REPORT'|'BACKTEST'|'RICERCA'|'MEMORIA'|'COLLABORAZIONE'|'MERCATI'|'MT5';title:string;content:string;url?:string|null}|null;
}
export interface OfficeStateResponse {
  serverTime: string;
  lastScanAt: string | null;
  lastScanStatus: 'MAI_ESEGUITO' | 'OK' | 'PARZIALE' | 'ERRORE';
  nextScanAt: string | null;
  aiAvailable: boolean;
  counters: {
    totalAgents: number;
    activeAgents: number;
    firedAgents: number;
    poweredOffAgents: number;
    studiesCount: number;
    decisionsCount: number;
    vetoesCount: number;
    paperTradesOpen: number;
    paperTradesClosed: number;
    signalsCount: number;
    marketOpenCount: number;
    marketClosedCount: number;
    marketUnavailableCount: number;
    newsCount: number;
    auditLogsCount: number;
    commandsCount: number;
    structuredMemoriesCount?: number;
  };
  config: OfficeConfig;
  performance: PerformanceStats;
  mt5: Mt5BridgeStatus;
  agents: Agent[];
  markets: MarketSnapshot[];
  news: NewsItem[];
  studies: StudyRecord[];
  decisions: DecisionRecord[];
  paperTrades: PaperTrade[];
  messages: ChatMessage[];
  agentDialogues: AgentDialogue[];
  structuredMemories: StructuredMemoryEntry[];
  auditLogs: AuditLog[];
  ownerActions: OwnerActionLog[];
  library: LibraryBook[];
  activeMeetingSummary: string | null;
  lastError: string | null;
  killSwitchActive: boolean;
  tradingHoldActive: boolean;
  researchModeActive: boolean;
  pendingRiskConfirmation: PendingRiskConfirmation | null;
  profitLounge: ProfitLoungeStatus;
  autonomousMode: {
    enabled: boolean;
    activeStrategyKey: 'ema_cross_trend' | 'rsi_mean_reversion' | 'volatility_breakout' | 'regime_adaptive_combo';
    activeStrategyLabel: string;
    lastStudyAutoAt: string | null;
    nextStudyAutoAt: string | null;
    lastMeetingAutoAt: string | null;
    nextMeetingAutoAt: string | null;
    strategySwitchesCount: number;
  };
  strategyStats: StrategyStatusRow[];
  tradeReviews: TradeReviewRecord[];
  workTasks: AgentWorkTask[];
}
