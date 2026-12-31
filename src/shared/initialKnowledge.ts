import type { MemoryCategory, StructuredMemoryEntry } from './types.js';

export interface KnowledgeSeedItem {
  agentId: string | 'SHARED';
  category: MemoryCategory;
  source: string;
  context: StructuredMemoryEntry['context'];
  text: string;
}

/**
 * Curated initial professional knowledge seeded at boot into persistent DB memory.
 * Contains verified public-domain concepts, official documentation principles, and classic
 * quantitative/trading methodology summaries (never claims copyrighted full books are downloaded).
 */
export const INITIAL_KNOWLEDGE_BASE: KnowledgeSeedItem[] = [
  // Shared foundation (available to all 30 agents immediately)
  {
    agentId: 'SHARED',
    category: 'PROCEDURAL',
    source: 'MetaQuotes MQL5 Official Docs (https://www.mql5.com/en/docs)',
    context: 'MT5_DEMO',
    text: 'Standard MT5: verificare sempre ACCOUNT_TRADE_MODE_DEMO, SymbolInfoTick (Bid/Ask/spread), TickSize/TickValue, StopsLevel e retcode TRADE_RETCODE_DONE dopo ogni order_send.',
  },
  {
    agentId: 'SHARED',
    category: 'PROCEDURAL',
    source: 'Regole Rischio Centramind Intelligence City',
    context: 'SISTEMA',
    text: 'Separazione netta PAPER vs MT5 DEMO vs LIVE: nessuna operazione senza Stop Loss e Take Profit, rischio MT5 Demo max 2.0%, stop giornaliero -6%, zero martingala/grid.',
  },
  {
    agentId: 'SHARED',
    category: 'SEMANTIC',
    source: 'CFA Institute & Van Tharp R-Multiple Framework',
    context: 'RICERCA',
    text: 'Expectancy = (WinRate × AvgWin) − (LossRate × AvgLoss). Nessuna strategia è considerata valida senza Profit Factor > 1.0 e campione fuori campione (OOS) dopo costi reali.',
  },
  {
    agentId: 'SHARED',
    category: 'SEMANTIC',
    source: 'BIS & ESMA Market Disclosures',
    context: 'RICERCA',
    text: 'La liquidità varia drasticamente tra sessioni Londra/New York e fasi asiatiche o rollover: controllare sempre spread e notizie macro ad alto impatto prima dell’ingresso.',
  },

  // 01-08 Core Quant, Markets, Technical, Order Flow, On-Chain, Whale, News, Macro
  {
    agentId: 'quant_researcher',
    category: 'SEMANTIC',
    source: 'Marcos López de Prado — AFML (Scheda Pubblica)',
    context: 'RICERCA',
    text: 'Prevenzione backtest overfitting: usare split Out-Of-Sample (60/40), walk-forward multi-segmento, purged CV e penalty per numero di test provati (Deflated Sharpe / PBO).',
  },
  {
    agentId: 'scan_indices',
    category: 'SEMANTIC',
    source: 'CME Group Equity Index Guides',
    context: 'RICERCA',
    text: 'Correlazione indici globali (SPX, NDX, DAX, FTSE MIB): monitorare rotazione risk-on/risk-off, gap di apertura e reazione ai rendimenti obbligazionari USA.',
  },
  {
    agentId: 'tech_analyst',
    category: 'STRATEGY',
    source: 'John J. Murphy — Technical Analysis (Riferimento)',
    context: 'RICERCA',
    text: 'Confluenza indicatori: allineamento EMA 20/50 multi-timeframe (15m/1h/4h/1d), divergenze RSI 14, MACD istogramma, VWAP di sessione, ritracciamenti Fibonacci e stop adattati ad ATR 14.',
  },
  {
    agentId: 'data_engineer',
    category: 'SEMANTIC',
    source: 'Larry Harris — Trading and Exchanges (Scheda OUP)',
    context: 'RICERCA',
    text: 'Order Flow & Microstruttura: analizzare squilibrio bid-ask, profondità del book, selezione avversa, impatto prezzo (Kyle’s lambda) e costi impliciti di slippage.',
  },
  {
    agentId: 'api_engineer',
    category: 'PROCEDURAL',
    source: 'Ethereum & Bitcoin Public Protocol Docs',
    context: 'RICERCA',
    text: 'On-Chain & Integrità Feed: validare timestamp UTC, rilevare candele mancanti o stale data, distinguere flussi verificabili su chain da stime terze non provate.',
  },
  {
    agentId: 'scan_equities',
    category: 'SEMANTIC',
    source: 'Market Microstructure Institutional Flows',
    context: 'RICERCA',
    text: 'Whale & Volume Tracking: confrontare volumi intraday rispetto alla media mobile 20 periodi su AAPL, MSFT, NVDA, SPY e QQQ per distinguere accumulazione da falsi breakout.',
  },
  {
    agentId: 'scan_macro',
    category: 'PROCEDURAL',
    source: 'Federal Reserve FOMC & ECB Calendars',
    context: 'RICERCA',
    text: 'News Intelligence: classificare CPI, NFP, decisioni tassi Fed/BCE/BoE/BoJ e conferenze stampa come eventi ALTO rischio; bloccare ingressi ciechi negli spike di volatilità.',
  },
  {
    agentId: 'scan_commodities',
    category: 'SEMANTIC',
    source: 'Ray Dalio Economic Principles & CME Energy Guides',
    context: 'RICERCA',
    text: 'Macro Econometrics: relazioni tra tassi reali, indice USD (DXY), inflazione attesa, curva rendimenti e materie prime cicliche (WTI, Brent, Gas Naturale).',
  },

  // 09-16 ML, DL, RL, Pattern, Volatility, Regime, Risk, Execution
  {
    agentId: 'study_coach',
    category: 'SEMANTIC',
    source: 'OpenStax Statistics & Financial ML Literature',
    context: 'RICERCA',
    text: 'Machine Learning applicato al trading: feature engineering causale (zero look-ahead bias), regolarizzazione L1/L2, validazione rolling e test contro benchmark buy-and-hold dopo costi.',
  },
  {
    agentId: 'librarian',
    category: 'SEMANTIC',
    source: 'arXiv Quantitative Finance (q-fin)',
    context: 'RICERCA',
    text: 'Deep Learning per serie temporali: architetture sequenziali (LSTM/TCN/Transformer) richiedono enormi campioni stazionari e rischiano overfitting grave su rumore finanziario ad alta frequenza.',
  },
  {
    agentId: 'coach',
    category: 'STRATEGY',
    source: 'Financial Reinforcement Learning Principles',
    context: 'BACKTEST',
    text: 'RL Agent: la reward function deve penalizzare drawdown, turnover eccessivo e costi di transazione; mai ottimizzare solo il rendimento lordo cumulato.',
  },
  {
    agentId: 'memory_keeper',
    category: 'SEMANTIC',
    source: 'Nassim N. Taleb — Statistical Robustness',
    context: 'RICERCA',
    text: 'Pattern Recognition & Code Grasse: distinguere pattern ricorrenti statisticamente significativi da rumore casuale (survivorship bias) e salvare gli errori ricorrenti nella memoria ERROR.',
  },
  {
    agentId: 'mt5_engineer',
    category: 'SEMANTIC',
    source: 'Volatility Modeling (ATR / GARCH)',
    context: 'RICERCA',
    text: 'Volatilità e Regime: espansione ATR segnala breakout/eventi macro; compressione anticipa espansione direzionale. Il position sizing deve scalare inversamente alla volatilità realizzata.',
  },
  {
    agentId: 'compliance',
    category: 'PROCEDURAL',
    source: 'Regime Classification Framework',
    context: 'SISTEMA',
    text: 'Market Regime Detector: etichettare ogni mercato in RIALZISTA, RIBASSISTA, LATERALE o INSTABILE; disabilitare strategie trend-following in laterale stretto e mean-reversion nei breakout.',
  },
  {
    agentId: 'risk_manager',
    category: 'PROCEDURAL',
    source: 'Robert Carver — Systematic Trading & Kelly Criterion',
    context: 'SISTEMA',
    text: 'Risk Management: separare rischio per singola operazione da rischio aggregato di portafoglio (correlazione tra asset). Usare Kelly frazionale (0.25x) e cooldown automatico dopo 2 loss consecutive.',
  },
  {
    agentId: 'exec_demo',
    category: 'PROCEDURAL',
    source: 'MetaQuotes Execution & Fill Policies (FOK/IOC)',
    context: 'MT5_DEMO',
    text: 'Esecuzione MT5: calcolo volume = (Equity × Risk%) / ((SL / TickSize) × TickValue + Commissioni). Controllare deviation/slippage massimo, freeze level e trailing/break-even solo dopo R >= 1.',
  },

  // 17-24 Backtester, Portfolio, Crypto, Forex, Gold, Watchdog, Auditor, Director
  {
    agentId: 'backtest_eng',
    category: 'STRATEGY',
    source: 'Ernest P. Chan — Quantitative Trading',
    context: 'BACKTEST',
    text: 'Backtesting Rigoroso: includere sempre spread reale, slippage, commissioni, rollover e test Monte Carlo (200+ permutazioni) + Walk-Forward 3 segmenti prima di promuovere una strategia in PAPER.',
  },
  {
    agentId: 'portfolio_mgr',
    category: 'SEMANTIC',
    source: 'Modern Portfolio Theory (CFA Institute)',
    context: 'RICERCA',
    text: 'Portfolio Management: misurare correlazioni incrociate (es. BTC/ETH > 0.8, XAUUSD/EURUSD vs USD) per evitare di moltiplicare inconsapevolmente lo stesso rischio direzionale.',
  },
  {
    agentId: 'scan_crypto',
    category: 'STRATEGY',
    source: 'Bitcoin Whitepaper & Ethereum Docs',
    context: 'RICERCA',
    text: 'Strategie Bitcoin & Crypto 24/7: gestione volatilità elevata, funding rate/spike di weekend, allineamento BTC dominance e stop calibrati su ATR 1h/4h senza leva eccessiva.',
  },
  {
    agentId: 'scan_forex',
    category: 'STRATEGY',
    source: 'BIS Triennial FX Survey & BabyPips',
    context: 'RICERCA',
    text: 'Strategie Forex (EURUSD, GBPUSD, USDJPY, USDCHF, AUDUSD): privilegiare sessioni Londra/New York, differenziali tassi centrali e evitare ingressi al rollover bancario (23:00–00:30 CET).',
  },
  {
    agentId: 'scan_gold',
    category: 'STRATEGY',
    source: 'CME Gold Futures & Macro Correlations',
    context: 'RICERCA',
    text: 'Strategie Oro XAUUSD: verificare sempre rendimenti reali USA, forza del dollaro, news geopolitiche/FOMC e liquidità sopra/sotto massimi e minimi di sessione Londra/NY.',
  },
  {
    agentId: 'watchdog',
    category: 'PROCEDURAL',
    source: 'ESMA & Investor.gov Risk Controls',
    context: 'SISTEMA',
    text: 'Fraud & Anomaly Detector: veto immediato su outlier di prezzo, spread anormalmente larghi, timestamp vecchi, richieste di rimozione stop loss o disattivazione protezioni conto reale.',
  },
  {
    agentId: 'auditor',
    category: 'PROCEDURAL',
    source: 'Behavioral Finance (Kahneman) & Audit Protocol',
    context: 'SISTEMA',
    text: 'Audit Indipendente: contrastare bias di conferma, overconfidence e data snooping. Richiedere sempre evidenze nei log DB prima di approvare conclusioni ottimistiche o cambi strategia.',
  },
  {
    agentId: 'chief',
    category: 'PROCEDURAL',
    source: 'Intelligence City War Room Governance',
    context: 'SISTEMA',
    text: 'Master Strategy Director: sintetizzare conferme tecniche, macro, news, quant, rischio, esecuzione e audit. Sospendere immediatamente l’operazione in caso di disaccordo critico.',
  },

  // 25-30 New Specialized Intelligence City Agents
  {
    agentId: 'smc_ict_strategist',
    category: 'STRATEGY',
    source: 'Smart Money Concepts & ICT Public Literature',
    context: 'RICERCA',
    text: 'SMC & ICT: identificare Market Structure Shift (MSS/BOS), Fair Value Gap (FVG), Order Block (OB), sweep di liquidità (BSL/SSL), premium/discount zone e killzone Londra/NY con invalidazione chiara.',
  },
  {
    agentId: 'volume_profile_spec',
    category: 'STRATEGY',
    source: 'Auction Market Theory & Market/Volume Profile',
    context: 'RICERCA',
    text: 'Volume Profile & TPO: leggere Point of Control (POC), Value Area High/Low (VAH/VAL 70%), nodi ad alto/basso volume (HVN/LVN) per distinguere accettazione da rifiuto del prezzo.',
  },
  {
    agentId: 'mql5_ea_dev',
    category: 'PROCEDURAL',
    source: 'MetaQuotes MQL5 Reference & Standard Library',
    context: 'MT5_DEMO',
    text: 'Sviluppo MQL5 Expert Advisors: gestire OnInit/OnDeinit/OnTick/OnTradeTransaction, classe CTrade, normalizzazione prezzi (_Digits/_Point), trailing stop, break-even e fail-safe su disconnessione.',
  },
  {
    agentId: 'scalping_intraday',
    category: 'STRATEGY',
    source: 'Intraday Execution & Spread-Efficiency Guides',
    context: 'RICERCA',
    text: 'Scalping & Intraday (1m/5m/15m): operare solo quando ATR copre almeno 4–5x lo spread+commissioni; preferire aperture Londra/NY, breakout di range asiatico e tagli rapidi sulle perdite.',
  },
  {
    agentId: 'media_research_scout',
    category: 'PROCEDURAL',
    source: 'GitHub Public API, arXiv q-fin & Public Transcripts',
    context: 'RICERCA',
    text: 'Ricerca Web/YouTube/GitHub: estrarre ipotesi verificabili da paper pubblici, repository open source e trascrizioni accessibili; non dichiarare mai di aver studiato un video senza trascrizione/fonte reale.',
  },
  {
    agentId: 'swing_econometrics',
    category: 'SEMANTIC',
    source: 'Financial Econometrics (Cointegration / GARCH)',
    context: 'RICERCA',
    text: 'Swing Trading & Econometria: strutturare posizioni multi-day su trend 4h/1d, verificare stazionarietà/cointegrazione (pair trading), stagionalità e volatilità condizionata GARCH prima dei test OOS.',
  },
];

export function getKnowledgeMapByAgent(): Map<string, KnowledgeSeedItem[]> {
  const map = new Map<string, KnowledgeSeedItem[]>();
  for (const item of INITIAL_KNOWLEDGE_BASE) {
    const list = map.get(item.agentId) ?? [];
    list.push(item);
    map.set(item.agentId, list);
  }
  return map;
}
