import test from 'node:test'; import assert from 'node:assert/strict';
import { masterAuditRows, memoryLevels, premiumRewards, riskPolicy } from './masterAudit.js';
const state:any={agents:[{id:'a1',name:'A',fired:false,poweredOff:false,studyCount:2,measuredPnl:999,measuredTrades:0}],structuredMemories:[{agentId:'a1',category:'EPISODIC'},{agentId:'SHARED',category:'SHARED'}],agentDialogues:[{fromAgentId:'a1',toAgentId:'a2'}],decisions:[],studies:[{}],workTasks:[{id:'t1',agentId:'a1',status:'COMPLETATO',artifact:{kind:'REPORT'},output:'x',collaboratorIds:['a2']}],config:{paperSimulationRiskPct:50,maxRiskPerTradePct:2},pendingRiskConfirmation:null};
test('master audit honest rows, rewards exclude PnL, risk caps demo',()=>{
 assert.equal(memoryLevels(state).individualAgentsWithMemory,1);
 assert.equal(premiumRewards(state)[0].points,17);
 assert.equal(riskPolicy(state).mt5DemoAuthorizedRiskPct,2); assert.equal(riskPolicy(state).liveAuthorized,false);
 const rows=masterAuditRows(state,{providersConfigured:5,providersTotal:18,providerTests:0,mt5Connected:false,persistenceMode:'postgres'});
 assert.ok(rows.length>=14); assert.ok(rows.every(r=>r.component&&r.status&&r.test&&r.result&&r.problem&&r.solution));
 assert.ok(rows.find(r=>r.component==='MT5 bridge')!.status==='NON COLLEGATO');
});
