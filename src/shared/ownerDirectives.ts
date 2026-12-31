import type { Agent, AgentDirectiveAction } from './types.js';

export type OwnerBackendJob =
  | 'NONE'
  | 'STUDY'
  | 'MEETING'
  | 'SCAN_AND_TRADE'
  | 'BACKTEST'
  | 'CLOSE_TRADES'
  | 'CHECK_MT5'
  | 'COLLABORATE'
  | 'SET_RISK'
  | 'KILL_SWITCH'
  | 'RESUME_TRADING'
  | 'HOLD_NO_TRADES'
  | 'RESEARCH_MODE'
  | 'TOP_OPPORTUNITIES'
  | 'COMPARE_STRATEGIES'
  | 'ERROR_AUDIT_30D'
  | 'FULL_REPORT'
  | 'LOUNGE_CHECK'
  | 'PAUSE_SCAN';

export interface ParsedOwnerDirective {
  action: AgentDirectiveAction | null;
  lockedUntilOwnerRelease: boolean;
  triggerBackendJob: OwnerBackendJob;
  focusSymbol: string | null;
  closeTicketId: string | null;
  studyQuery: string | null;
  requestedRiskPct: number | null;
  unsafeRefusalReason: string | null;
  summaryLabel: string;
}

const SYMBOL_ALIASES: Array<[RegExp, string]> = [
  [/\b(btcusd|btc\/?usd|btc|bitcoin)\b/i, 'BTCUSD'],
  [/\b(ethusd|eth\/?usd|eth|ethereum)\b/i, 'ETHUSD'],
  [/\b(solusd|sol\/?usd|sol|solana)\b/i, 'SOLUSD'],
  [/\b(bnbusd|bnb\/?usd|bnb)\b/i, 'BNBUSD'],
  [/\b(xrpusd|xrp\/?usd|xrp|ripple)\b/i, 'XRPUSD'],
  [/\b(adausd|ada\/?usd|ada|cardano)\b/i, 'ADAUSD'],
  [/\b(eurusd|eur\/?usd|euro)\b/i, 'EURUSD'],
  [/\b(gbpusd|gbp\/?usd|sterlina)\b/i, 'GBPUSD'],
  [/\b(usdjpy|usd\/?jpy|yen)\b/i, 'USDJPY'],
  [/\b(usdchf|usd\/?chf|franco)\b/i, 'USDCHF'],
  [/\b(audusd|aud\/?usd)\b/i, 'AUDUSD'],
  [/\b(xauusd|xau\/?usd|oro|gold)\b/i, 'XAUUSD'],
  [/\b(xagusd|xag\/?usd|argento|silver)\b/i, 'XAGUSD'],
  [/\b(spx|s&p ?500|sp500)\b/i, 'SPX'],
  [/\b(ndx|nasdaq ?100|nasdaq)\b/i, 'NDX'],
  [/\b(dax)\b/i, 'DAX'],
  [/\b(ftsemib|ftse ?mib|mib)\b/i, 'FTSEMIB'],
  [/\b(aapl|apple)\b/i, 'AAPL'],
  [/\b(msft|microsoft)\b/i, 'MSFT'],
  [/\b(nvda|nvidia)\b/i, 'NVDA'],
  [/\b(spy)\b/i, 'SPY'],
  [/\b(qqq)\b/i, 'QQQ'],
  [/\b(wti|petrolio|oil)\b/i, 'WTI'],
  [/\b(brent)\b/i, 'BRENT'],
  [/\b(natgas|gas naturale)\b/i, 'NATGAS'],
];

export function extractFocusSymbol(message: string): string | null {
  for (const [rx, sym] of SYMBOL_ALIASES) {
    if (rx.test(message)) return sym;
  }
  return null;
}

const UNSAFE_PC_REGEX =
  /\b(scarica|download|esegui sul (mio )?pc|installa sul (mio )?computer|apri (chrome|google|file|terminale)|cmd|powershell|crea (una )?(email|mail|account)|registrati su)\b/i;

const UNSAFE_HARD_RISK_REGEX =
  /\b(togli(ere)? (lo )?stop ?loss|senza stop ?loss|no sl\b|soldi reali|conto reale)\b/i;

function extractRequestedRiskPct(message: string): number | null {
  const m = message.replace(',', '.');
  const riskMatch = m.match(
    /(?:rischio|risk|simula(?:re)?\s+rischio|imposta(?:re)?(?:\s+il)?\s+rischio)\s*(?:al|a|di|=|:)?\s*(\d+(?:\.\d+)?)\s*%?/i,
  );
  if (riskMatch) {
    const num = Number(riskMatch[1]);
    if (Number.isFinite(num) && num >= 0.1 && num <= 1000) return num;
  }
  const pctMatch = m.match(/\b(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch && /\b(rischio|risk|simula|simulazione|imposta)\b/i.test(m)) {
    const num = Number(pctMatch[1]);
    if (Number.isFinite(num) && num >= 0.1 && num <= 1000) return num;
  }
  if (/\b(all[- ]?in|rischi(a|are|ate) tutto)\b/i.test(m)) {
    return 1000;
  }
  return null;
}

function emptyDirective(overrides: Partial<ParsedOwnerDirective>): ParsedOwnerDirective {
  return {
    action: null,
    lockedUntilOwnerRelease: false,
    triggerBackendJob: 'NONE',
    focusSymbol: null,
    closeTicketId: null,
    studyQuery: null,
    requestedRiskPct: null,
    unsafeRefusalReason: null,
    summaryLabel: 'Esecuzione comando proprietario',
    ...overrides,
  };
}

export function parseOwnerDirective(message: string): ParsedOwnerDirective {
  const m = message.trim().toLowerCase();
  const focusSymbol = extractFocusSymbol(message);

  if (UNSAFE_PC_REGEX.test(m)) {
    return emptyDirective({
      unsafeRefusalReason:
        'Non posso scaricare o eseguire programmi sul tuo PC, né creare account o email su siti esterni: gli agenti lavorano solo dentro questa piattaforma.',
      summaryLabel: 'Rifiuto sicurezza PC/esterni',
    });
  }

  if (UNSAFE_HARD_RISK_REGEX.test(m)) {
    return emptyDirective({
      unsafeRefusalReason:
        'Non posso togliere Stop Loss/Take Profit né attivare conti con soldi reali: il blocco soldi reali resta permanente e MT5 Demo resta limitato al massimo 2% per trade.',
      summaryLabel: 'Rifiuto sicurezza soldi reali / no SL',
    });
  }

  // Risk setting hard-capped at 2%; larger requests are reduced and explained.
  const rawReqRisk = extractRequestedRiskPct(message);
  if (rawReqRisk !== null) {
    const reqRisk = Math.min(2, rawReqRisk);
    return emptyDirective({
      action: 'MARKET_WALL',
      triggerBackendJob: 'SET_RISK',
      requestedRiskPct: reqRisk,
      focusSymbol,
      summaryLabel: rawReqRisk > 2
        ? `Rischio richiesto ${rawReqRisk}% bloccato dalla guardia: massimo 2%`
        : `Impostazione rischio PAPER/MT5 Demo al ${reqRisk}%`,
    });
  }

  // Kill Switch emergency stop
  if (/\b(kill ?switch|stop emergenza|blocco emergenza|ferma tutto subito|blocca tutto)\b/i.test(m)) {
    return emptyDirective({
      action: 'SIT',
      lockedUntilOwnerRelease: true,
      triggerBackendJob: 'KILL_SWITCH',
      summaryLabel: 'Attivazione Kill Switch — blocco nuovi ordini',
    });
  }

  if (/\b(pausa|metti in pausa|ferma|stop)\b[^.]{0,25}\b(scan|scansione|automatico|ufficio|agenti)\b/i.test(m)) {
    return emptyDirective({
      action: 'SIT',
      lockedUntilOwnerRelease: true,
      triggerBackendJob: 'PAUSE_SCAN',
      summaryLabel: 'Pausa scansione automatica (Admin)',
    });
  }

  // Resume trading / release kill switch / release hold
  if (/\b(riattiva trading|sblocca trading|riprendete trading|togli kill ?switch|disattiva kill ?switch|via libera trading)\b/i.test(m)) {
    return emptyDirective({
      action: 'STAND',
      lockedUntilOwnerRelease: false,
      triggerBackendJob: 'RESUME_TRADING',
      summaryLabel: 'Disattivazione blocchi e ripresa autonomia',
    });
  }

  // Hold / no new positions
  if (/\b(non aprite posizioni|nessuna posizione|fermi con i trade|stop operazioni|pausa trading|non operate)\b/i.test(m)) {
    return emptyDirective({
      action: 'SIT',
      lockedUntilOwnerRelease: true,
      triggerBackendJob: 'HOLD_NO_TRADES',
      summaryLabel: 'Hold operativo: nessuna nuova posizione',
    });
  }

  // Research mode
  if (/\b(modalit[aà] ricerca|solo ricerca|entrate in ricerca|research mode)\b/i.test(m)) {
    return emptyDirective({
      action: 'STUDY',
      lockedUntilOwnerRelease: true,
      triggerBackendJob: 'RESEARCH_MODE',
      summaryLabel: 'Modalità Ricerca attiva (solo studio e backtest)',
    });
  }

  // Compare all strategies
  if (/\b(confronta(te)? (tutte )?le strategie|compara(te)? strategie|strategy lab)\b/i.test(m)) {
    return emptyDirective({
      action: 'STUDY',
      triggerBackendJob: 'COMPARE_STRATEGIES',
      focusSymbol: focusSymbol ?? 'BTCUSD',
      summaryLabel: `Confronto completo strategie OOS su ${focusSymbol ?? 'BTCUSD'}`,
    });
  }

  // 30-day error audit
  if (/\b(errori|sbagli).{0,25}(30 giorni|mese|ultimi|audit)\b/i.test(m) || /\baudit errori\b/i.test(m)) {
    return emptyDirective({
      action: 'MEETING',
      triggerBackendJob: 'ERROR_AUDIT_30D',
      summaryLabel: 'Audit errori e revisioni ultimi 30 giorni',
    });
  }

  // Top 5 opportunities
  if (/\b(cinque|5)\s+migliori\s+opportunit[aà]|\bmigliori\s+opportunit[aà]|\btop\s*5\b/i.test(m)) {
    return emptyDirective({
      action: 'MARKET_WALL',
      triggerBackendJob: 'TOP_OPPORTUNITIES',
      summaryLabel: 'Classifica 5 migliori opportunità live',
    });
  }

  // Full report
  if (/\b(rapporto completo|report completo|report generale|stato completo)\b/i.test(m)) {
    return emptyDirective({
      action: 'MEETING',
      triggerBackendJob: 'FULL_REPORT',
      summaryLabel: 'Preparazione rapporto completo Intelligence City',
    });
  }

  // Profit Lounge / Reward Club check
  if (/\b(profit lounge|sala premi|club privato|lounge premi|ricompensa)\b/i.test(m)) {
    return emptyDirective({
      action: 'LOUNGE',
      triggerBackendJob: 'LOUNGE_CHECK',
      summaryLabel: 'Verifica accesso The Profit Lounge (basato su PnL reale)',
    });
  }

  // Sit down command (stays locked until owner releases or assigns a new task!)
  if (
    /\b(sedetevi|siediti|seduti|seduto|al vostro posto|al tuo posto|ai vostri posti|non (?:vi )?alzat[ei])\b/i.test(
      m,
    )
  ) {
    return emptyDirective({
      action: 'SIT',
      lockedUntilOwnerRelease: true,
      focusSymbol,
      summaryLabel: 'Seduti alle scrivanie (in attesa di nuovo ordine)',
    });
  }

  // Close open PAPER trades command
  const ticketMatch = message.match(/\b(PAPER-\d+)\b/i);
  if (
    /\b(chiudi|chiudete)\b/i.test(m) &&
    (/\b(trade|operazion[ei]|posizion[ei]|tutto|tutte)\b/i.test(m) || Boolean(ticketMatch))
  ) {
    const closeTicketId = ticketMatch ? ticketMatch[1].toUpperCase() : 'ALL';
    return emptyDirective({
      action: 'MARKET_WALL',
      triggerBackendJob: 'CLOSE_TRADES',
      focusSymbol,
      closeTicketId,
      summaryLabel:
        closeTicketId === 'ALL'
          ? 'Chiusura posizioni PAPER aperte al prezzo reale'
          : `Chiusura ticket ${closeTicketId}`,
    });
  }

  // MT5 status is public read-only; bridge test/connect is admin.
  if (/\b(mt5|metatrader|bridge)\b/i.test(m)) {
    const wantsTest = /\b(testa|test|prova|collega|connetti|verifica bridge|controlla bridge)\b/i.test(m);
    return emptyDirective({
      action: 'MARKET_WALL',
      triggerBackendJob: wantsTest ? 'CHECK_MT5' : 'NONE',
      focusSymbol,
      summaryLabel: wantsTest ? 'Test bridge MT5 Demo (Admin)' : 'Stato MT5 Demo (lettura pubblica)',
    });
  }

  // Peer collaboration / help each other / talk to each other
  if (
    /\b(parlate(vi)?|confrontatevi|aiutatevi|collaborate|consultatevi|ragionate insieme|parla con|aiuta )\b/i.test(
      m,
    )
  ) {
    return emptyDirective({
      action: 'MEETING',
      triggerBackendJob: 'COLLABORATE',
      focusSymbol,
      summaryLabel: focusSymbol
        ? `Consultazione tra agenti su ${focusSymbol}`
        : 'Collaborazione diretta e scambio memoria tra agenti',
    });
  }

  // Out-of-sample historical backtest command
  if (/\b(backtest|testa(te)? (la )?strategia|simula storico)\b/i.test(m)) {
    return emptyDirective({
      action: 'STUDY',
      triggerBackendJob: 'BACKTEST',
      focusSymbol: focusSymbol ?? 'BTCUSD',
      summaryLabel: `Backtest fuori campione reale su ${focusSymbol ?? 'BTCUSD'}`,
    });
  }

  // Study in Biblioteca / Research Academy
  if (/\b(studiate|studia|studiare|biblioteca|academy|accademia|libri|ricerca|ricercate)\b/i.test(m)) {
    const cleaned = message
      .replace(/\b(alzatevi|alzati|e|andate|vai|tutti|a|studiate|studia|studiare|in|biblioteca|academy|accademia|ricerca|ricercate|su|il|la|lo|un|libro|tema)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return emptyDirective({
      action: 'STUDY',
      lockedUntilOwnerRelease: true,
      triggerBackendJob: 'STUDY',
      focusSymbol,
      studyQuery: cleaned.length >= 3 ? cleaned.slice(0, 80) : null,
      summaryLabel:
        cleaned.length >= 3
          ? `Studio reale su "${cleaned.slice(0, 40)}"`
          : 'Studio fonti reali in Research Academy',
    });
  }

  // Meeting in War Room / Sala Riunione
  if (/\b(riunione|riunitevi|riunisciti|sala riunioni|war room|briefing|discutete)\b/i.test(m)) {
    return emptyDirective({
      action: 'MEETING',
      lockedUntilOwnerRelease: true,
      triggerBackendJob: 'MEETING',
      focusSymbol,
      summaryLabel: 'Riunione operativa di tutti nella War Room',
    });
  }

  // Trade / analyze / scan markets
  if (
    /\b(operazioni|opera|operate|apri(te)? (un )?trade|compra(te)?|vendi|vendete|fai trading|fate trading|esegui|eseguite|scansiona|scan|mercati|analizza(te)?|controlla(te)?|valuta(te)?)\b/i.test(
      m,
    ) ||
    Boolean(focusSymbol && /\b(prezzo|trend|segnale|setup|come va)\b/i.test(m))
  ) {
    return emptyDirective({
      action: 'MARKET_WALL',
      triggerBackendJob: 'SCAN_AND_TRADE',
      focusSymbol,
      summaryLabel: focusSymbol
        ? `Analisi live e controllo segnali su ${focusSymbol}`
        : 'Analisi mercati reali ed esecuzione Paper/MT5 Demo',
    });
  }

  // Coffee / break
  if (/\b(caffè|caffe|pausa|rilassatevi|rilassati|lounge|divano)\b/i.test(m)) {
    return emptyDirective({
      action: 'COFFEE',
      lockedUntilOwnerRelease: true,
      focusSymbol,
      summaryLabel: 'Pausa in area Trading Office',
    });
  }

  // Stand up / release lock command
  if (
    !/\bnon (?:vi )?alzat/i.test(m) &&
    /\b(alzatevi|alzati|in piedi|liberi|riprendete|riprendi|tornate liberi|potete alzarvi|sblocca)\b/i.test(
      m,
    )
  ) {
    return emptyDirective({
      action: 'STAND',
      lockedUntilOwnerRelease: false,
      focusSymbol,
      summaryLabel: 'In piedi e ripresa autonomia',
    });
  }

  // Wave / greet / fun harmless gesture
  if (/\b(saluta|salutate|ciao|bravo|bravi|festeggiate|esulta|esultate|alza la mano|alzate le mani)\b/i.test(m)) {
    return emptyDirective({
      action: 'WAVE',
      focusSymbol,
      summaryLabel: 'Saluto al proprietario',
    });
  }

  return emptyDirective({
    action: 'WAVE',
    focusSymbol,
    summaryLabel: 'Esecuzione comando proprietario',
  });
}

/**
 * Backend jobs that change trading/risk/agent state. Via public chat these
 * must not execute without a valid Admin token (when one is configured);
 * the chat still replies normally explaining that nothing was executed.
 * Public jobs (scan/study/backtest/meeting/compare/reports/collaboration)
 * stay available without a token.
 */
export const ADMIN_ONLY_BACKEND_JOBS: ReadonlySet<OwnerBackendJob> = new Set([
  'SET_RISK',
  'KILL_SWITCH',
  'RESUME_TRADING',
  'HOLD_NO_TRADES',
  'RESEARCH_MODE',
  'CLOSE_TRADES',
  'CHECK_MT5',
  'PAUSE_SCAN',
]);

const ADMIN_ONLY_CHAT_PATTERNS: RegExp[] = [
  // Fire / rehire / power an agent (not parsed as a backend job today).
  /\b(licenzia|licenziate|licenziarlo|licenziarla|fire|riassumi|riassumete|rehire)\b/i,
  /\b(spegni|spegnete|accendi|accendete|disattiva|riattiva)\b[^.]{0,30}\b(agente|agenti)\b/i,
  /^\s*(spegni|accendi|riattiva|disattiva)\b/i,
  /\bpower[ _-]?(off|on)\b/i,
  // Kill / resume / hold phrasings the parser does not already route.
  /\b(kill|blocca|ferma|sblocca|riattiva|resume|riprendi)\b[^.]{0,20}\b(trading|operazioni|operativit[aà])\b/i,
  // Close trades/positions (English or ticket phrasing).
  /\b(close|chiudi|chiudete)\b[^.]{0,30}\b(trades?|positions?|posizion[ei]|operazion[ei]|ticket|paper-\d+)\b/i,
  // Risk confirmation / cancellation.
  /\b(conferma|annulla|cancella|confirm|cancel)\b[^.]{0,25}\b(rischio|risk)\b/i,
  // Config changes: pause/resume auto-scan, capital, limits, active strategy.
  /\b(pausa|metti in pausa|riprendi|ferma|riavvia|stop|resume)\b[^.]{0,25}\b(scan|scansione|automatico)\b/i,
  /\b(configura|imposta|modifica|cambia|set)\b[^.]{0,35}\b(configurazione|capitale|posizioni massime|daily stop|cooldown|auto ?scan|strategia attiva)\b/i,
];

export function isAdminOnlyChatDirective(
  directive: ParsedOwnerDirective,
  rawMessage: string,
  options?: { hasPendingRiskConfirmation?: boolean },
): boolean {
  // Unsafe requests keep their dedicated refusal reply, token or not.
  if (directive.unsafeRefusalReason) return false;
  if (ADMIN_ONLY_BACKEND_JOBS.has(directive.triggerBackendJob)) return true;
  if (
    options?.hasPendingRiskConfirmation &&
    /^\s*(conferma|annulla|cancella|confirm|cancel)\b/i.test(rawMessage)
  ) {
    return true;
  }
  return ADMIN_ONLY_CHAT_PATTERNS.some((pattern) => pattern.test(rawMessage));
}

export function applyDirectiveToAgents(
  agents: Agent[],
  targetAgentId: string | 'ALL',
  directive: ParsedOwnerDirective,
  rawMessage: string,
  nowIso: string,
): Agent[] {
  if (!directive.action || directive.unsafeRefusalReason) return [];

  const affected: Agent[] = [];
  for (const ag of agents) {
    if (ag.fired || ag.poweredOff) continue;
    if (targetAgentId !== 'ALL' && ag.id !== targetAgentId) continue;

    if (directive.action === 'STAND') {
      ag.directive = {
        action: 'STAND',
        lockedUntilOwnerRelease: false,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      ag.status = 'attivo';
      ag.currentTask = 'In piedi su ordine del proprietario, pronto al lavoro.';
    } else if (directive.action === 'SIT') {
      ag.directive = {
        action: 'SIT',
        lockedUntilOwnerRelease: true,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      ag.status = 'attivo';
      ag.currentZone = 'scrivanie';
      ag.currentTask = 'Seduto alla postazione su ordine del proprietario (in attesa del via libera).';
    } else if (directive.action === 'STUDY') {
      ag.directive = {
        action: 'STUDY',
        lockedUntilOwnerRelease: directive.lockedUntilOwnerRelease,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      ag.status = 'studia';
      ag.currentZone = 'biblioteca';
      ag.currentTask = 'Nella Research Academy per studiare fonti reali su ordine del proprietario.';
    } else if (directive.action === 'MEETING') {
      ag.directive = {
        action: 'MEETING',
        lockedUntilOwnerRelease: directive.lockedUntilOwnerRelease,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      ag.status = 'riunione';
      ag.currentZone = 'riunioni';
      ag.currentTask = 'Nella War Room per il briefing strategico su ordine del proprietario.';
    } else if (directive.action === 'MARKET_WALL') {
      ag.directive = {
        action: 'MARKET_WALL',
        lockedUntilOwnerRelease: false,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      ag.status = 'analizza';
      ag.currentZone = 'mercati';
      ag.currentTask = 'Analisi mercati reali al wall Trading Desk su ordine del proprietario.';
    } else if (directive.action === 'COFFEE') {
      ag.directive = {
        action: 'COFFEE',
        lockedUntilOwnerRelease: true,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      ag.status = 'pausa';
      ag.currentZone = 'scrivanie';
      ag.currentTask = 'In pausa caffè su ordine del proprietario.';
    } else if (directive.action === 'LOUNGE') {
      ag.directive = {
        action: 'LOUNGE',
        lockedUntilOwnerRelease: false,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      // Zone transition into profit_lounge is strictly enforced by server after checking real PnL!
      ag.currentTask = 'Verifica requisiti reali di accesso a The Profit Lounge.';
    } else if (directive.action === 'WAVE') {
      ag.directive = {
        action: 'WAVE',
        lockedUntilOwnerRelease: false,
        instruction: rawMessage.slice(0, 120),
        issuedAt: nowIso,
      };
      ag.status = 'attivo';
      ag.currentTask = `Esegue comando proprietario: "${rawMessage.slice(0, 80)}".`;
    }
    ag.updatedAt = nowIso;
    affected.push(ag);
  }

  return affected;
}

export function buildAgentAckReply(
  agent: Agent,
  directive: ParsedOwnerDirective,
  rawMessage: string,
): string {
  if (directive.unsafeRefusalReason) {
    return `Ricevuto "${rawMessage.slice(0, 50)}", ma blocco per sicurezza (${agent.role}): soldi reali sempre bloccati e SL/TP obbligatori.`;
  }
  if (directive.triggerBackendJob === 'SET_RISK') {
    const pct = directive.requestedRiskPct ?? 1;
    return `Preparata richiesta di rischio simulazione PAPER al ${pct}% (${agent.role}): confermala nella barra sotto. MT5 Demo resta fermo a max 2%.`;
  }
  if (directive.triggerBackendJob === 'KILL_SWITCH') {
    return `Kill Switch attivato! Nuovi ordini bloccati immediatamente (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'RESUME_TRADING') {
    return `Blocchi disattivati: torno operativo sui controlli live (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'HOLD_NO_TRADES') {
    return `Hold confermato: nessuna nuova posizione finché non dai il via libera (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'RESEARCH_MODE') {
    return `Entro in modalità Ricerca nella Research Academy: solo studio fonti e backtest (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'COMPARE_STRATEGIES') {
    return `Avvio il confronto OOS delle strategie su ${directive.focusSymbol ?? 'BTCUSD'} nello Strategy Lab (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'ERROR_AUDIT_30D') {
    return `Raccolgo errori, veti e revisioni degli ultimi 30 giorni dalla memoria strutturata (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'TOP_OPPORTUNITIES') {
    return `Classifico le 5 migliori opportunità sui dati live reali (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'FULL_REPORT') {
    return `Preparo il rapporto completo di Intelligence City con metriche reali (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'LOUNGE_CHECK') {
    return `Controllo le condizioni reali di accesso a The Profit Lounge (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'BACKTEST') {
    const sym = directive.focusSymbol ?? 'BTCUSD';
    return `Avvio test storico OOS su ${sym} (${agent.role}) e salvo le metriche reali.`;
  }
  if (directive.triggerBackendJob === 'COLLABORATE') {
    const sym = directive.focusSymbol ? ` su ${directive.focusSymbol}` : '';
    return `Mi confronto con i colleghi${sym} incrociando dati live e memoria (${agent.department}).`;
  }
  if (directive.triggerBackendJob === 'CLOSE_TRADES') {
    return `Verifico chiusura posizioni PAPER/Demo al prezzo live reale (${agent.role}).`;
  }
  if (directive.triggerBackendJob === 'CHECK_MT5') {
    return `Controllo stato reale del bridge MT5 Demo e account collegato (${agent.role}).`;
  }
  switch (directive.action) {
    case 'SIT':
      return `Ricevuto! Mi siedo subito alla mia scrivania (${agent.department}) e resto seduto finché non ci dai il via libera.`;
    case 'STAND':
      return `In piedi! Sbloccato e pronto a riprendere le attività di ${agent.role}.`;
    case 'STUDY':
      return `Vado subito nella Research Academy a studiare nuove fonti reali per ${agent.department}.`;
    case 'MEETING':
      return `Entro subito nella War Room per il briefing di squadra (${agent.role}).`;
    case 'MARKET_WALL': {
      const sym = directive.focusSymbol ? ` su ${directive.focusSymbol}` : '';
      return `Al wall Trading Desk! Controllo subito i prezzi reali${sym} nei limiti di rischio.`;
    }
    case 'COFFEE':
      return `Vado in area pausa finché non richiami al lavoro.`;
    case 'LOUNGE':
      return `Verifico subito se i risultati netti reali sbloccano l'accesso a The Profit Lounge.`;
    case 'WAVE':
    default:
      return `${agent.name}: ${agent.currentTask} Perimetro ${agent.specialties[0] ?? agent.role}; studi ${agent.studyCount}; ${agent.measuredTrades ? `PnL misurato ${agent.measuredPnl.toFixed(2)} €/${agent.measuredTrades} chiusi` : 'PnL non provato'}.`;
  }
}
