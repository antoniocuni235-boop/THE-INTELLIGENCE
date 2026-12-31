import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGrandAgentRows, buildGrandHallTotals, formatRecordedSpan } from './grandHall';
import type { OfficeStateResponse } from './types';

const state = {
  agents: [
    { id:'a1', codeNumber:'01', name:'Ada', role:'Quant', department:'Ricerca', status:'attivo', fired:false, poweredOff:false, currentZone:'scrivanie', currentTask:'Backtest', measuredTrades:0, measuredPnl:0 },
    { id:'a2', codeNumber:'02', name:'Bruno', role:'Risk', department:'Rischio', status:'attivo', fired:false, poweredOff:false, currentZone:'scrivanie', currentTask:'Veto', measuredTrades:2, measuredPnl:-3.5 },
  ],
  studies:[{id:'s1',timestamp:'2026-12-31T00:00:00Z',agentId:'a1',agentName:'Ada',backtestSummary:{},collaborators:['Bruno (Risk)']}],
  decisions:[{id:'d1',timestamp:'2026-12-31T02:00:00Z',action:'VETO_BLOCCATO',proposedBy:'a1',votes:[{agentId:'a2'}]}],
  agentDialogues:[], messages:[{timestamp:'2026-12-31T01:00:00Z',senderId:'x',agentResponses:[{agentId:'a1'}]}],
  auditLogs:[{timestamp:'2026-12-31T03:00:00Z',agentId:'a1',agentName:'Ada'}],
  paperTrades:[{status:'APERTO'},{status:'CHIUSO'}],
  performance:{realizedNetPnlEur:4,unrealizedNetPnlEur:-1,totalNetPnlEur:3,totalCostsEur:2},
  mt5:{connected:false,statusLabel:'NON COLLEGATO',livePositions:[]},
} as unknown as OfficeStateResponse;

test('grand table: attività reali, span registrato, PnL non provato/misurato', () => {
  const rows = buildGrandAgentRows(state);
  assert.equal(rows[0].activityCount, 4);
  assert.equal(rows[0].recordedSpanMinutes, 180);
  assert.equal(rows[0].pnlLabel, 'NON PROVATO · 0 chiusi');
  assert.equal(rows[1].studies, 1);
  assert.equal(rows[1].vetoes, 1);
  assert.match(rows[1].pnlLabel, /-3\.50/);
  assert.equal(formatRecordedSpan(180), '3h');
});
test('grand totals: paper separato MT5 zero', () => {
  const t = buildGrandHallTotals(state);
  assert.equal(t.paperOpen,1); assert.equal(t.paperClosed,1);
  assert.equal(t.totalNetPnlEur,3); assert.equal(t.mt5RealTrades,0); assert.equal(t.mt5Connected,false);
});
