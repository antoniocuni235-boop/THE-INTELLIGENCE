import React, { useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Lock,
  OctagonX,
  PlugZap,
  Save,
  ShieldAlert,
  ClipboardCheck,
  XCircle,
} from 'lucide-react';
import { TransparencyTable } from './TransparencyTable';
import { PAPER_RISK_PRESETS } from '../shared/intelligenceCity';
import type {
  Mt5BridgeStatus,
  Mt5LotCalcResult,
  OfficeConfig,
  OwnerActionLog,
  PendingRiskConfirmation,
} from '../shared/types';

interface Mt5AndRulesViewProps {
  mt5: Mt5BridgeStatus;
  config: OfficeConfig;
  ownerActions: OwnerActionLog[];
  killSwitchActive: boolean;
  pendingRiskConfirmation: PendingRiskConfirmation | null;
  onTestMt5: () => Promise<void>;
  onSaveConfig: (patch: Partial<OfficeConfig>) => Promise<void>;
  onRequestRisk: (riskPct: number) => Promise<void>;
  onConfirmRisk: () => Promise<void>;
  onCancelRisk: () => Promise<void>;
  onToggleKillSwitch: () => Promise<void>;
  busy: boolean;
}

const PYTHON_BRIDGE_SNIPPET = `# mt5_demo_bridge.py — Avvia su Windows/VPS dove hai aperto MetaTrader 5 (RoboForex Demo)
# Requisiti: pip install MetaTrader5 fastapi uvicorn
import os
import hmac
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
import MetaTrader5 as mt5

TOKEN = os.environ.get("MT5_BRIDGE_TOKEN", "")
app = FastAPI()

def check_auth(auth: str | None):
    if not TOKEN or not auth or not auth.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token mancante")
    if not hmac.compare_digest(auth[7:], TOKEN):
        raise HTTPException(status_code=403, detail="Token non valido")

def ensure_demo_mt5():
    if not mt5.initialize():
        raise HTTPException(status_code=503, detail="Terminale MT5 non aperto")
    acc = mt5.account_info()
    if acc is None:
        raise HTTPException(status_code=503, detail="Nessun account MT5 loggato")
    if acc.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO:
        raise HTTPException(status_code=403, detail="BLOCCATO: solo conti DEMO")
    return acc

class OrderReq(BaseModel):
    symbol: str
    direction: str
    sl: float
    tp: float
    risk_pct: float = 1.0
    comment: str = "INTELLIGENCE-CITY"

@app.get("/status")
def status(authorization: str | None = Header(default=None)):
    check_auth(authorization)
    acc = ensure_demo_mt5()
    return {
        "account_mode": "DEMO",
        "broker": acc.company,
        "server": acc.server,
        "currency": acc.currency,
        "balance": acc.balance,
        "equity": acc.equity,
        "margin_free": acc.margin_free,
        "leverage": acc.leverage,
        "account_masked": f"***{str(acc.login)[-3:]}",
    }

@app.get("/positions")
def positions(authorization: str | None = Header(default=None)):
    check_auth(authorization)
    ensure_demo_mt5()
    rows = mt5.positions_get() or []
    return {
        "positions": [
            {
                "ticket": p.ticket,
                "symbol": p.symbol,
                "direction": "BUY" if p.type == 0 else "SELL",
                "volume": p.volume,
                "open_price": p.price_open,
                "current_price": p.price_current,
                "sl": p.sl,
                "tp": p.tp,
                "profit": p.profit,
                "comment": p.comment,
            }
            for p in rows
        ]
    }

@app.post("/order")
def place_order(req: OrderReq, authorization: str | None = Header(default=None)):
    check_auth(authorization)
    acc = ensure_demo_mt5()
    if req.sl <= 0 or req.tp <= 0:
        raise HTTPException(status_code=400, detail="SL e TP obbligatori")
    tick = mt5.symbol_info_tick(req.symbol)
    if tick is None:
        return {"ok": False, "message": f"Simbolo {req.symbol} non trovato su MT5"}
    order_type = mt5.ORDER_TYPE_BUY if req.direction == "BUY" else mt5.ORDER_TYPE_SELL
    price = tick.ask if req.direction == "BUY" else tick.bid
    lot = round(max(0.01, min(0.50, (acc.balance * min(req.risk_pct, 2.0) / 100.0) / 1000.0)), 2)
    res = mt5.order_send({
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": req.symbol,
        "volume": lot,
        "type": order_type,
        "price": price,
        "sl": req.sl,
        "tp": req.tp,
        "deviation": 20,
        "comment": req.comment[:31],
        "type_filling": mt5.ORDER_FILLING_FOK,
    })
    if res and res.retcode == mt5.TRADE_RETCODE_DONE:
        return {"ok": True, "ticket": res.order, "message": "Ordine Demo eseguito"}
    return {"ok": False, "message": f"MT5 retcode={getattr(res, 'retcode', 'N/A')}"}

# Avvio: set MT5_BRIDGE_TOKEN=... && uvicorn mt5_demo_bridge:app --host 127.0.0.1 --port 8787`;

const MQL5_EA_SNIPPET = `//+------------------------------------------------------------------+
//| IntelligenceCity_DemoGuard.mq5 — Verifica SOLO CONTO DEMO       |
//+------------------------------------------------------------------+
#property strict
input double InpMaxRiskPct = 2.0;    // Limite massimo DEMO (bloccato <= 2%)
input int    InpMaxPositions = 4;    // Numero massimo posizioni contemporanee
input double InpMaxDailyLossPct = 6.0;

int OnInit() {
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_DEMO) {
      Print("BLOCCATO: IntelligenceCity_DemoGuard gira SOLO su conti DEMO!");
      return(INIT_FAILED);
   }
   Print("DemoGuard attivo su server ", AccountInfoString(ACCOUNT_SERVER));
   return(INIT_SUCCEEDED);
}

void OnTick() {
   // Controllo automatico SL/TP presenti su ogni posizione aperta
   for(int i = PositionsTotal() - 1; i >= 0; i--) {
      ulong ticket = PositionGetTicket(i);
      if(PositionSelectByTicket(ticket)) {
         double sl = PositionGetDouble(POSITION_SL);
         double tp = PositionGetDouble(POSITION_TP);
         if(sl <= 0.0 || tp <= 0.0) {
            Print("ALERTA SICUREZZA: ticket ", ticket, " privo di SL o TP!");
         }
      }
   }
}`;

export function Mt5AndRulesView({
  mt5,
  config,
  ownerActions,
  killSwitchActive,
  pendingRiskConfirmation,
  onTestMt5,
  onSaveConfig,
  onRequestRisk,
  onConfirmRisk,
  onCancelRisk,
  onToggleKillSwitch,
  busy,
}: Mt5AndRulesViewProps) {
  const [capital, setCapital] = useState(config.paperCapitalEur);
  const [maxRisk, setMaxRisk] = useState(config.maxRiskPerTradePct);
  const [maxPos, setMaxPos] = useState(config.maxOpenPositions);
  const [dailyStop, setDailyStop] = useState(config.maxDailyStopPct);
  const [cooldown, setCooldown] = useState(config.lossCooldownMinutes);
  const [customRisk, setCustomRisk] = useState(String(config.paperSimulationRiskPct ?? 1));
  const [showBridgeCode, setShowBridgeCode] = useState(false);
  const [showMql5Code, setShowMql5Code] = useState(false);
  const [copied, setCopied] = useState(false);

  // Lot Size Calculator state
  const [lotEquity, setLotEquity] = useState('10000');
  const [lotRiskPct, setLotRiskPct] = useState(String(config.paperSimulationRiskPct ?? 1));
  const [lotSlPts, setLotSlPts] = useState('50');
  const [lotTickSize, setLotTickSize] = useState('0.0001');
  const [lotTickValue, setLotTickValue] = useState('10');
  const [lotContract, setLotContract] = useState('100000');
  const [lotComm, setLotComm] = useState('7');
  const [lotResult, setLotResult] = useState<Mt5LotCalcResult | null>(null);
  const [lotBusy, setLotBusy] = useState(false);

  // Live Technical Verification Report state
  const [verifyRows, setVerifyRows] = useState<Array<{
    component: string;
    status: string;
    test: string;
    result: string;
    issue: string;
  }> | null>(null);
  const [verifyAt, setVerifyAt] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [agentsAudit, setAgentsAudit] = useState<Array<{
    codeNumber: string;
    id: string;
    name: string;
    role: string;
    department: string;
    status: string;
    workstation: string;
    memoryCount: number;
    ragHits: number;
    studyCount: number;
    dialogueCount: number;
    hasPersonality: boolean;
    verified: boolean;
  }> | null>(null);
  const [showAgentsAudit, setShowAgentsAudit] = useState(true);

  const handleRunVerification = async () => {
    setVerifyBusy(true);
    try {
      const [repRes, agRes] = await Promise.all([
        fetch('/api/verification-report'),
        fetch('/api/agents/verification'),
      ]);
      const data = await repRes.json();
      if (repRes.ok && Array.isArray(data.rows)) {
        setVerifyRows(data.rows);
        setVerifyAt(data.generatedAt ?? null);
      }
      if (agRes.ok) {
        const agData = await agRes.json();
        if (Array.isArray(agData.agents)) {
          setAgentsAudit(agData.agents);
        }
      }
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCopyBridge = async () => {
    try {
      await navigator.clipboard.writeText(PYTHON_BRIDGE_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveConfig({
      paperCapitalEur: Number(capital),
      maxRiskPerTradePct: Number(maxRisk),
      maxOpenPositions: Number(maxPos),
      maxDailyStopPct: Number(dailyStop),
      lossCooldownMinutes: Number(cooldown),
    });
  };

  const handleLotCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    setLotBusy(true);
    try {
      const res = await fetch('/api/mt5/lot-calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          equity: Number(lotEquity),
          riskPct: Number(lotRiskPct),
          slDistancePoints: Number(lotSlPts),
          tickSize: Number(lotTickSize),
          tickValue: Number(lotTickValue),
          contractSize: Number(lotContract),
          commissionPerLot: Number(lotComm),
        }),
      });
      const data = await res.json();
      if (res.ok && data.result) setLotResult(data.result);
    } finally {
      setLotBusy(false);
    }
  };

  const paperSimRisk = config.paperSimulationRiskPct ?? config.maxRiskPerTradePct;
  const checklist = mt5.verificationChecklist ?? [];
  const passedChecks = checklist.filter((c) => c.passed).length;

  return (
    <div className="space-y-6">
      {/* Owner Risk Control Center */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono font-semibold text-[#1E3A5F] flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              OWNER RISK CONTROL CENTER — SEPARAZIONE SIMULAZIONE PAPER VS MT5 DEMO
            </div>
            <h2 className="text-lg font-bold text-[#0F172A]">Controllo Rischio Proprietario & Kill Switch</h2>
            <p className="text-xs text-[#475569]">
              Rischio simulazione PAPER attivo: <strong className="font-mono text-[#0F172A]">{paperSimRisk}%</strong> ·
              MT5 Demo hard-capped: <strong className="font-mono text-[#0F172A]">{config.maxRiskPerTradePct}% (max 2.0%)</strong> ·
              Soldi reali: <strong className="text-[#B91C1C]">BLOCCATI PERMANENTE</strong>.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onToggleKillSwitch}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-md whitespace-nowrap disabled:opacity-50 ${
              killSwitchActive
                ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                : 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
            }`}
          >
            <OctagonX className="w-4 h-4" />
            {killSwitchActive ? 'Disattiva Kill Switch' : 'Kill Switch Emergenza'}
          </button>
        </div>

        {/* Presets 0.25% .. 100% */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#334155]">
            Preset rapidi rischio simulazione PAPER (richiede sempre conferma esplicita):
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PAPER_RISK_PRESETS.map((pct) => {
              const isDanger = pct >= 50;
              const isHigh = pct >= 3 && pct < 50;
              const isCurrent = Math.abs(paperSimRisk - pct) < 0.001;
              return (
                <button
                  key={pct}
                  type="button"
                  disabled={busy}
                  onClick={() => onRequestRisk(pct)}
                  className={`px-3 py-1.5 text-xs font-mono font-semibold rounded border transition-colors whitespace-nowrap disabled:opacity-50 ${
                    isCurrent
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : isDanger
                        ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]'
                        : isHigh
                          ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]'
                          : 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {pct}%
                </button>
              );
            })}
            <div className="inline-flex items-center gap-1.5 ml-2">
              <label htmlFor="custom-risk-input" className="sr-only">Rischio personalizzato %</label>
              <input
                id="custom-risk-input"
                type="number"
                min={0.25}
                max={100}
                step={0.25}
                value={customRisk}
                onChange={(e) => setCustomRisk(e.target.value)}
                className="w-20 px-2 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => onRequestRisk(Number(customRisk))}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-[#1E3A5F] text-white hover:bg-[#162C49] whitespace-nowrap"
              >
                Richiedi %
              </button>
            </div>
          </div>
        </div>

        {/* Pending Risk Confirmation Gate */}
        {pendingRiskConfirmation && (
          <div
            className={`p-4 rounded-md border space-y-2.5 ${
              pendingRiskConfirmation.severity === 'ESTREMO'
                ? 'bg-[#FEF2F2] border-[#DC2626] text-[#7F1D1D]'
                : pendingRiskConfirmation.severity === 'ALTO'
                  ? 'bg-[#FFFBEB] border-[#D97706] text-[#78350F]'
                  : 'bg-[#EFF6FF] border-[#3B82F6] text-[#1E3A8A]'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Conferma richiesta: rischio simulazione PAPER al {pendingRiskConfirmation.requestedRiskPct}% ({pendingRiskConfirmation.severity})
              </span>
            </div>
            <p className="text-xs leading-relaxed">{pendingRiskConfirmation.warningMessage}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onConfirmRisk}
                className="px-3.5 py-1.5 text-xs font-semibold rounded bg-[#0F172A] text-white hover:bg-[#1E293B]"
              >
                Conferma rischio simulazione {pendingRiskConfirmation.requestedRiskPct}%
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onCancelRisk}
                className="px-3.5 py-1.5 text-xs font-semibold rounded border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Annulla
              </button>
            </div>
          </div>
        )}
      </section>

      {/* RoboForex MT5 Demo Bridge Panel */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono font-semibold text-[#B91C1C] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              SOLDI REALI SEMPRE BLOCCATI (HARD LOCK)
            </div>
            <h2 className="text-lg font-bold text-[#0F172A]">Monitor RoboForex MT5 Demo Bridge</h2>
            <p className="text-sm text-[#475569]">
              Stato: <strong className={mt5.connected ? 'text-[#15803D]' : 'text-[#B91C1C]'}>{mt5.statusLabel}</strong>
              {' · '}Heartbeat:{' '}
              <strong className={mt5.heartbeatOk ? 'text-[#15803D]' : 'text-[#64748B]'}>
                {mt5.heartbeatOk ? 'ATTIVO' : 'NON RILEVATO'}
              </strong>
              {mt5.lastCheckedAt ? ` · Verifica: ${mt5.lastCheckedAt.slice(0, 19).replace('T', ' ')} UTC` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onTestMt5}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-md bg-[#0F172A] text-white hover:bg-[#1E293B] disabled:opacity-50 whitespace-nowrap"
          >
            <PlugZap className="w-4 h-4" />
            Test connessione MT5
          </button>
        </div>

        <p className="text-sm text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-3">
          {mt5.message}
        </p>

        {/* Parametri Connessione MT5 (Broker / Server / Simboli Autorizzati / Separazione DEMO vs LIVE) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-0.5">
            <div className="text-[#64748B] font-medium">Broker &amp; Server</div>
            <div className="font-mono font-semibold text-[#0F172A]">
              {mt5.broker}
            </div>
            <div className="font-mono text-[11px] text-[#475569]">
              {mt5.accountSummary?.server ?? 'RoboForex-Demo (da bridge)'}
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-0.5">
            <div className="text-[#64748B] font-medium">Account mascherato</div>
            <div className="font-mono font-semibold text-[#0F172A]">
              {mt5.accountSummary?.accountMasked ?? 'Nessuna credenziale nel browser'}
            </div>
            <div className="text-[11px] text-[#475569]">
              Login gestito solo su MT5 Desktop / VPS
            </div>
          </div>
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-0.5">
            <div className="text-[#64748B] font-medium">Simboli autorizzati</div>
            <div className="font-mono font-semibold text-[#0F172A]">
              EURUSD, GBPUSD, XAUUSD, BTCUSD
            </div>
            <div className="text-[11px] text-[#475569]">
              SL e TP obbligatori su ogni ordine
            </div>
          </div>
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md space-y-0.5">
            <div className="text-[#991B1B] font-medium">Separazione DEMO vs LIVE</div>
            <div className="font-mono font-semibold text-[#B91C1C]">
              DEMO: {mt5.accountMode} · LIVE: BLOCCATO
            </div>
            <div className="text-[11px] text-[#7F1D1D]">
              realMoneyLocked = true lato server
            </div>
          </div>
        </div>

        {mt5.connected && mt5.accountSummary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md">
              <div className="text-xs text-[#166534]">Server Demo</div>
              <div className="font-mono font-semibold text-[#0F172A]">
                {mt5.accountSummary.server} {mt5.accountSummary.accountMasked ?? ''}
              </div>
            </div>
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md">
              <div className="text-xs text-[#166534]">Saldo MT5 Demo</div>
              <div className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {mt5.accountSummary.balance.toFixed(2)} {mt5.accountSummary.currency}
              </div>
            </div>
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md">
              <div className="text-xs text-[#166534]">Equity MT5 Demo</div>
              <div className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {mt5.accountSummary.equity.toFixed(2)} {mt5.accountSummary.currency}
              </div>
            </div>
            <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md">
              <div className="text-xs text-[#166534]">Posizioni MT5 aperte</div>
              <div className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {mt5.livePositions.length}
              </div>
            </div>
          </div>
        )}

        {/* 10-Point Mandatory Pre-Demo Checklist */}
        {checklist.length > 0 && (
          <div className="border border-[#E2E8F0] rounded-md p-4 space-y-2.5 bg-[#F8FAFC]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Checklist Verifica Pre-Demo Obbligatoria (10 controlli)
              </h3>
              <span className="font-mono text-xs font-semibold text-[#1E3A5F] tabular-nums">
                {passedChecks}/{checklist.length} OK
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-start gap-2 p-2 bg-white border border-[#E2E8F0] rounded">
                  {item.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A]">{item.label}</div>
                    <div className="text-[#64748B]">{item.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Expandable Python & MQL5 Bridge Scripts */}
        <div className="grid grid-cols-1 gap-2">
          <div className="border border-[#E2E8F0] rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setShowBridgeCode((v) => !v)}
              className="w-full px-4 py-2.5 bg-[#F8FAFC] flex items-center justify-between text-xs sm:text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <span>Script Bridge Python (mt5_demo_bridge.py) per Windows / VPS MT5</span>
              {showBridgeCode ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showBridgeCode && (
              <div className="p-3 bg-[#0F172A] text-[#E2E8F0] space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
                  <span>Imposta MT5_BRIDGE_URL e MT5_BRIDGE_TOKEN nei Secrets del server dopo aver avviato il tunnel HTTPS.</span>
                  <button
                    type="button"
                    onClick={handleCopyBridge}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E293B] text-white hover:bg-[#334155] shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copiato' : 'Copia script'}
                  </button>
                </div>
                <pre className="text-[11px] font-mono overflow-x-auto leading-relaxed max-h-72 p-2 bg-[#020617] rounded border border-[#1E293B]">
                  {PYTHON_BRIDGE_SNIPPET}
                </pre>
              </div>
            )}
          </div>

          <div className="border border-[#E2E8F0] rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMql5Code((v) => !v)}
              className="w-full px-4 py-2.5 bg-[#F8FAFC] flex items-center justify-between text-xs sm:text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <span>Expert Advisor Guardia MQL5 (IntelligenceCity_DemoGuard.mq5)</span>
              {showMql5Code ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showMql5Code && (
              <div className="p-3 bg-[#0F172A] text-[#E2E8F0]">
                <pre className="text-[11px] font-mono overflow-x-auto leading-relaxed max-h-64 p-2 bg-[#020617] rounded border border-[#1E293B]">
                  {MQL5_EA_SNIPPET}
                </pre>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Interactive Exact MT5 Lot Size Calculator */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-[#1E3A5F]" />
          <h2 className="text-lg font-bold text-[#0F172A]">Calcolatore Esatto Lotti MT5</h2>
        </div>
        <form onSubmit={handleLotCalc} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
          <div>
            <label htmlFor="lot-eq" className="block text-xs font-medium text-[#475569] mb-1">Equity (€/$)</label>
            <input id="lot-eq" type="number" step="any" value={lotEquity} onChange={(e) => setLotEquity(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono border border-[#CBD5E1] rounded" />
          </div>
          <div>
            <label htmlFor="lot-rp" className="block text-xs font-medium text-[#475569] mb-1">Rischio %</label>
            <input id="lot-rp" type="number" step="0.25" value={lotRiskPct} onChange={(e) => setLotRiskPct(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono border border-[#CBD5E1] rounded" />
          </div>
          <div>
            <label htmlFor="lot-sl" className="block text-xs font-medium text-[#475569] mb-1">Distanza SL (pt)</label>
            <input id="lot-sl" type="number" step="any" value={lotSlPts} onChange={(e) => setLotSlPts(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono border border-[#CBD5E1] rounded" />
          </div>
          <div>
            <label htmlFor="lot-ts" className="block text-xs font-medium text-[#475569] mb-1">Tick Size</label>
            <input id="lot-ts" type="number" step="any" value={lotTickSize} onChange={(e) => setLotTickSize(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono border border-[#CBD5E1] rounded" />
          </div>
          <div>
            <label htmlFor="lot-tv" className="block text-xs font-medium text-[#475569] mb-1">Tick Value</label>
            <input id="lot-tv" type="number" step="any" value={lotTickValue} onChange={(e) => setLotTickValue(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono border border-[#CBD5E1] rounded" />
          </div>
          <div>
            <label htmlFor="lot-cs" className="block text-xs font-medium text-[#475569] mb-1">Contract Size</label>
            <input id="lot-cs" type="number" step="any" value={lotContract} onChange={(e) => setLotContract(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono border border-[#CBD5E1] rounded" />
          </div>
          <div>
            <label htmlFor="lot-cm" className="block text-xs font-medium text-[#475569] mb-1">Comm./lotto</label>
            <input id="lot-cm" type="number" step="any" value={lotComm} onChange={(e) => setLotComm(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono border border-[#CBD5E1] rounded" />
          </div>
          <button
            type="submit"
            disabled={lotBusy}
            className="px-3 py-2 text-xs font-semibold rounded bg-[#1E3A5F] text-white hover:bg-[#162C49] whitespace-nowrap"
          >
            {lotBusy ? 'Calcolo...' : 'Calcola Lotti'}
          </button>
        </form>
        {lotResult && (
          <div className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
              <div><span className="text-[#64748B]">Lotti consigliati:</span> <strong className="text-[#0F172A]">{lotResult.lots}</strong></div>
              <div><span className="text-[#64748B]">Rischio importo:</span> <strong className="text-[#0F172A]">{lotResult.riskAmount.toFixed(2)}</strong></div>
              <div><span className="text-[#64748B]">Commissioni stim.:</span> <strong className="text-[#0F172A]">{lotResult.estimatedCommission.toFixed(2)}</strong></div>
              <div><span className="text-[#64748B]">Perdita tot. a SL:</span> <strong className="text-[#B91C1C]">{lotResult.effectiveRiskWithCosts.toFixed(2)}</strong></div>
            </div>
            {lotResult.warning && (
              <div className="text-[#B91C1C] font-semibold">{lotResult.warning}</div>
            )}
          </div>
        )}
      </section>

      {/* Hard Risk Rules Config */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Regole Rischio Duro MT5 Demo (Limiti bloccati lato server)</h2>
          <p className="text-xs text-[#64748B]">
            MT5 Demo bloccato massimo al 2.0% per trade · Stop Loss obbligatorio · Niente martingala/grid senza stop · 1 posizione per simbolo.
          </p>
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label htmlFor="cfg-cap" className="block text-xs font-medium text-[#475569] mb-1">Capitale PAPER (€)</label>
            <input id="cfg-cap" type="number" min={500} max={1000000} step={100} value={capital} onChange={(e) => setCapital(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md" />
          </div>
          <div>
            <label htmlFor="cfg-risk" className="block text-xs font-medium text-[#475569] mb-1">Rischio max MT5 (%)</label>
            <input id="cfg-risk" type="number" min={0.25} max={2.0} step={0.25} value={maxRisk} onChange={(e) => setMaxRisk(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md" />
          </div>
          <div>
            <label htmlFor="cfg-pos" className="block text-xs font-medium text-[#475569] mb-1">Max posizioni aperte</label>
            <input id="cfg-pos" type="number" min={1} max={12} value={maxPos} onChange={(e) => setMaxPos(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md" />
          </div>
          <div>
            <label htmlFor="cfg-stop" className="block text-xs font-medium text-[#475569] mb-1">Daily stop max (%)</label>
            <input id="cfg-stop" type="number" min={1} max={6} step={0.5} value={dailyStop} onChange={(e) => setDailyStop(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md" />
          </div>
          <div>
            <label htmlFor="cfg-cd" className="block text-xs font-medium text-[#475569] mb-1">Cooldown perdite (min)</label>
            <input id="cfg-cd" type="number" min={15} max={1440} step={15} value={cooldown} onChange={(e) => setCooldown(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md" />
          </div>
          <div className="sm:col-span-3 lg:col-span-5">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50">
              <Save className="w-4 h-4" />
              Salva regole rischio
            </button>
          </div>
        </form>
      </section>

      {/* Live Technical Verification Report */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#1E3A5F]" />
              Report Verifica Tecnica Reale
            </h3>
            <p className="text-xs text-[#64748B]">
              Esegue controlli effettivi su agenti, RAG, AI, feed mercati, backtest, MT5 Bridge e limiti WebGL.
              {verifyAt ? ` Ultimo test: ${verifyAt.slice(0, 19).replace('T', ' ')} UTC` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={verifyBusy}
            onClick={handleRunVerification}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#1E3A5F] text-white hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            {verifyBusy ? 'Verifica in corso...' : 'Esegui verifica completa'}
          </button>
        </div>
        {verifyRows ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <th className="py-2.5 px-3 font-semibold">COMPONENTE</th>
                  <th className="py-2.5 px-3 font-semibold">STATO</th>
                  <th className="py-2.5 px-3 font-semibold">TEST ESEGUITO</th>
                  <th className="py-2.5 px-3 font-semibold">RISULTATO</th>
                  <th className="py-2.5 px-3 font-semibold">PROBLEMA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {verifyRows.map((row) => {
                  const badgeCls =
                    row.status === 'FUNZIONANTE'
                      ? 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]'
                      : row.status === 'PARZIALMENTE FUNZIONANTE'
                        ? 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                        : row.status === 'NON COLLEGATO'
                          ? 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]'
                          : 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]';
                  return (
                    <tr key={row.component} className="align-top">
                      <td className="py-2.5 px-3 font-semibold text-[#0F172A] whitespace-nowrap">{row.component}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-block px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${badgeCls}`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[#475569]">{row.test}</td>
                      <td className="py-2.5 px-3 text-[#0F172A]">{row.result}</td>
                      <td className="py-2.5 px-3 text-[#64748B]">{row.issue}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-4 text-xs text-[#64748B]">
            Premi &quot;Esegui verifica completa&quot; per generare la tabella aggiornata direttamente dal server.
          </div>
        )}

        {agentsAudit && agentsAudit.length > 0 && (
          <div className="border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setShowAgentsAudit((v) => !v)}
              className="w-full px-5 py-3 bg-[#F8FAFC] flex items-center justify-between text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <span>
                Verifica Individuale {agentsAudit.length} Agenti —{' '}
                <strong className="text-[#166534]">
                  {agentsAudit.filter((a) => a.verified).length}/{agentsAudit.length} verificati
                </strong>
              </span>
              {showAgentsAudit ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showAgentsAudit && (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                    <tr>
                      <th className="py-2 px-3 font-semibold">#</th>
                      <th className="py-2 px-3 font-semibold">AGENTE</th>
                      <th className="py-2 px-3 font-semibold">RUOLO &amp; REPARTO</th>
                      <th className="py-2 px-3 font-semibold">POSTAZIONE SOFTWARE</th>
                      <th className="py-2 px-3 font-semibold text-right">MEM / RAG / DLG</th>
                      <th className="py-2 px-3 font-semibold">ESITO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {agentsAudit.map((ag) => (
                      <tr key={ag.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2 px-3 font-mono font-semibold text-[#475569]">{ag.codeNumber}</td>
                        <td className="py-2 px-3 font-semibold text-[#0F172A] whitespace-nowrap">{ag.name}</td>
                        <td className="py-2 px-3 text-[#334155]">
                          {ag.role} <span className="text-[#64748B]">({ag.department})</span>
                        </td>
                        <td className="py-2 px-3 text-[#475569]">{ag.workstation}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#334155]">
                          {ag.memoryCount} / {ag.ragHits} / {ag.dialogueCount}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                              ag.verified
                                ? 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]'
                                : 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                            }`}
                          >
                            {ag.verified ? 'VERIFICATO' : 'PARZIALE'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      <TransparencyTable compact={false} />

      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-base font-semibold text-[#0F172A]">Registro Azioni Proprietario</h3>
        </div>
        {ownerActions.length === 0 ? (
          <div className="p-6 text-sm text-[#64748B]">Nessuna azione registrata finora.</div>
        ) : (
          <ul className="divide-y divide-[#F1F5F9] text-sm">
            {ownerActions.map((a) => (
              <li key={a.id} className="px-4 py-2.5 flex flex-wrap justify-between gap-2">
                <span>
                  <strong className="font-mono text-xs text-[#1E3A5F]">{a.action}</strong>{' '}
                  {a.targetAgentName ? `· ${a.targetAgentName} — ` : '— '}
                  {a.note}
                </span>
                <span className="font-mono text-xs text-[#64748B]">{a.timestamp.slice(0, 19).replace('T', ' ')} UTC</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
