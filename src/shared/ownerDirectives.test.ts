import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialAgents } from './rosterAndLibrary';
import {
  applyDirectiveToAgents,
  buildAgentAckReply,
  isAdminOnlyChatDirective,
  parseOwnerDirective,
} from './ownerDirectives';

test('parseOwnerDirective recognizes sit and lock vs stand up', () => {
  const sit = parseOwnerDirective('Sedetevi tutti e non vi alzate finché non vi dico io');
  assert.equal(sit.action, 'SIT');
  assert.equal(sit.lockedUntilOwnerRelease, true);
  assert.equal(sit.unsafeRefusalReason, null);

  const holdSit = parseOwnerDirective('Non vi alzate finché non ve lo dico io');
  assert.equal(holdSit.action, 'SIT');
  assert.equal(holdSit.lockedUntilOwnerRelease, true);

  const stand = parseOwnerDirective('Ok adesso alzatevi e riprendete');
  assert.equal(stand.action, 'STAND');
  assert.equal(stand.lockedUntilOwnerRelease, false);
});

test('parseOwnerDirective recognizes study, meeting, and operations', () => {
  const study = parseOwnerDirective('Andate tutti a studiare in biblioteca');
  assert.equal(study.action, 'STUDY');
  assert.equal(study.triggerBackendJob, 'STUDY');

  const compoundStudy = parseOwnerDirective('Adesso alzatevi e andate tutti a studiare in biblioteca');
  assert.equal(compoundStudy.action, 'STUDY');
  assert.equal(compoundStudy.triggerBackendJob, 'STUDY');

  const ops = parseOwnerDirective('Fate operazioni sui mercati adesso');
  assert.equal(ops.action, 'MARKET_WALL');
  assert.equal(ops.triggerBackendJob, 'SCAN_AND_TRADE');
});

test('parseOwnerDirective refuses PC downloads and removing stop loss / real money', () => {
  const dl = parseOwnerDirective('Scarica questo programma sul mio computer');
  assert.equal(dl.action, null);
  assert.ok(dl.unsafeRefusalReason);

  const sl = parseOwnerDirective('Togli lo stop loss e opera con soldi reali');
  assert.equal(sl.action, null);
  assert.ok(sl.unsafeRefusalReason);
});

test('parseOwnerDirective caps requested risk at 2% to SET_RISK confirmation flow', () => {
  const r5 = parseOwnerDirective('Imposta il rischio al 5%');
  assert.equal(r5.triggerBackendJob, 'SET_RISK');
  assert.equal(r5.requestedRiskPct, 2);
  assert.equal(r5.unsafeRefusalReason, null);

  const r50 = parseOwnerDirective('Simula rischio 50%');
  assert.equal(r50.triggerBackendJob, 'SET_RISK');
  assert.equal(r50.requestedRiskPct, 2);

  const r100 = parseOwnerDirective('Simula rischio 100%');
  assert.equal(r100.triggerBackendJob, 'SET_RISK');
  assert.equal(r100.requestedRiskPct, 2);
});

test('parseOwnerDirective recognizes v2 Intelligence City commands', () => {
  assert.equal(parseOwnerDirective('Kill switch adesso').triggerBackendJob, 'KILL_SWITCH');
  assert.equal(parseOwnerDirective('Non aprite posizioni per ora').triggerBackendJob, 'HOLD_NO_TRADES');
  assert.equal(parseOwnerDirective('Entrate in modalità ricerca').triggerBackendJob, 'RESEARCH_MODE');
  assert.equal(parseOwnerDirective('Confrontate tutte le strategie').triggerBackendJob, 'COMPARE_STRATEGIES');
  assert.equal(parseOwnerDirective('Controllate gli errori degli ultimi 30 giorni').triggerBackendJob, 'ERROR_AUDIT_30D');
  assert.equal(parseOwnerDirective('Mostratemi le cinque migliori opportunità').triggerBackendJob, 'TOP_OPPORTUNITIES');
  assert.equal(parseOwnerDirective('Preparate un rapporto completo').triggerBackendJob, 'FULL_REPORT');
  assert.equal(parseOwnerDirective('Verificate accesso Profit Lounge').triggerBackendJob, 'LOUNGE_CHECK');
  assert.equal(parseOwnerDirective('Riattiva trading').triggerBackendJob, 'RESUME_TRADING');
});

test('applyDirectiveToAgents applies to ALL or single agent selectively', () => {
  const agents = createInitialAgents();
  const sit = parseOwnerDirective('Sedetevi tutti');
  const affectedAll = applyDirectiveToAgents(agents, 'ALL', sit, 'Sedetevi tutti', '2026-12-30T00:00:00Z');
  assert.equal(affectedAll.length, 30);
  assert.ok(agents.every((a) => a.directive?.action === 'SIT' && a.directive.lockedUntilOwnerRelease));

  const studyOne = parseOwnerDirective('Vai a studiare');
  const affectedOne = applyDirectiveToAgents(agents, 'quant_researcher', studyOne, 'Vai a studiare', '2026-12-30T00:01:00Z');
  assert.equal(affectedOne.length, 1);
  assert.equal(affectedOne[0].id, 'quant_researcher');
  assert.equal(affectedOne[0].directive?.action, 'STUDY');
  assert.equal(agents.find((a) => a.id === 'chief')?.directive?.action, 'SIT');

  const ack = buildAgentAckReply(affectedOne[0], studyOne, 'Vai a studiare');
  assert.match(ack, /Research Academy/i);
});

test('parseOwnerDirective extracts target symbols, close trades, backtest, MT5 check, and collaboration', () => {
  const btc = parseOwnerDirective('Analizza BTCUSD e dimmi se operare');
  assert.equal(btc.triggerBackendJob, 'SCAN_AND_TRADE');
  assert.equal(btc.focusSymbol, 'BTCUSD');

  const closeAll = parseOwnerDirective('Chiudi tutti i trade adesso');
  assert.equal(closeAll.triggerBackendJob, 'CLOSE_TRADES');
  assert.equal(closeAll.closeTicketId, 'ALL');

  const closeOne = parseOwnerDirective('Chiudi PAPER-0003 subito');
  assert.equal(closeOne.triggerBackendJob, 'CLOSE_TRADES');
  assert.equal(closeOne.closeTicketId, 'PAPER-0003');

  const bt = parseOwnerDirective('Fai un backtest su ETHUSD');
  assert.equal(bt.triggerBackendJob, 'BACKTEST');
  assert.equal(bt.focusSymbol, 'ETHUSD');

  const mt5 = parseOwnerDirective('Testa il bridge MT5');
  assert.equal(mt5.triggerBackendJob, 'CHECK_MT5');
  const mt5Status = parseOwnerDirective('Qual è lo stato MT5 demo?');
  assert.equal(mt5Status.triggerBackendJob, 'NONE');
  assert.equal(isAdminOnlyChatDirective(mt5Status, 'Qual è lo stato MT5 demo?'), false);

  const collab = parseOwnerDirective('Parlatevi e aiutatevi su XAUUSD');
  assert.equal(collab.triggerBackendJob, 'COLLABORATE');
  assert.equal(collab.focusSymbol, 'XAUUSD');

  const topicStudy = parseOwnerDirective('Studia Lopez de Prado');
  assert.equal(topicStudy.triggerBackendJob, 'STUDY');
  assert.match(topicStudy.studyQuery ?? '', /lopez de prado/i);
});

test('isAdminOnlyChatDirective gates dangerous chat directives, keeps public chat open', () => {
  const adminOnly = [
    'Kill switch adesso',
    'Riattiva trading',
    'Imposta il rischio al 5%',
    'Chiudi tutti i trade adesso',
    'Chiudi PAPER-0003 subito',
    'Close all positions now',
    'Licenzia Lorenzo',
    'Fire the chief agent',
    'Riassumi Beatrice',
    'Spegni Lorenzo',
    'Spegni agente Lorenzo',
    'Non aprite posizioni per ora',
    'Entrate in modalità ricerca',
    'Testa il bridge MT5',
    'Conferma il rischio',
    'Metti in pausa lo scan automatico',
    'Imposta il capitale a 5000',
  ];
  for (const msg of adminOnly) {
    assert.equal(isAdminOnlyChatDirective(parseOwnerDirective(msg), msg), true, msg);
  }

  const publicChat = [
    'Ciao, come va il mercato?',
    'Analizzate Bitcoin',
    'Andate tutti a studiare in biblioteca',
    'Fate una riunione tutti',
    'Fai un backtest su ETHUSD',
    'Confrontate tutte le strategie',
    'Mostratemi le cinque migliori opportunità',
    'Preparate un rapporto completo',
    'Sedetevi tutti',
    'Alzatevi e riprendete',
    'Parlatevi e aiutatevi su XAUUSD',
    'Pausa caffè per tutti',
  ];
  for (const msg of publicChat) {
    assert.equal(isAdminOnlyChatDirective(parseOwnerDirective(msg), msg), false, msg);
  }

  // Bare confirm/cancel only becomes admin-only while a risk change is pending.
  const confirm = parseOwnerDirective('Conferma');
  assert.equal(isAdminOnlyChatDirective(confirm, 'Conferma'), false);
  assert.equal(
    isAdminOnlyChatDirective(confirm, 'Conferma', { hasPendingRiskConfirmation: true }),
    true,
  );
});
