"""
Centramind — The Intelligence City
Standalone MetaTrader 5 DEMO Bridge (FastAPI + MetaTrader5 Python SDK)

Sicurezza obbligatoria:
- Autenticazione Bearer costante (MT5_BRIDGE_TOKEN in variabile d'ambiente).
- Blocco rigido SOLO CONTO DEMO (ACCOUNT_TRADE_MODE_DEMO). Conto REALE rifiutato con HTTP 403.
- Stop Loss (sl) e Take Profit (tp) obbligatori e validati direzionalmente.
- Limite massimo rischio per ordine bloccato a <= 2.0%.
- Controllo anti-duplicato su paper_ticket_id/comment e posizione aperta sullo stesso simbolo.
- Endpoint /close-all (Kill Switch) per chiusura emergenza posizioni DEMO aperte dal bridge.
- Log audit locale strutturato senza password o token.
"""

from __future__ import annotations

import hmac
import json
import logging
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

try:
    import MetaTrader5 as mt5  # type: ignore
except ImportError as exc:
    raise RuntimeError(
        "Pacchetto MetaTrader5 non installato. Esegui su Windows/VPS con MT5 aperto: "
        "pip install MetaTrader5 fastapi uvicorn pydantic"
    ) from exc

TOKEN = os.environ.get("MT5_BRIDGE_TOKEN", "").strip()
ALLOWED_SYMBOLS = {
    s.strip().upper()
    for s in os.environ.get("MT5_ALLOWED_SYMBOLS", "EURUSD,GBPUSD,USDJPY,XAUUSD,BTCUSD,ETHUSD").split(",")
    if s.strip()
}
MAX_RISK_PCT_CAP = 2.0
MAX_OPEN_POSITIONS = int(os.environ.get("MT5_MAX_OPEN_POSITIONS", "4"))
# Commissione stimata per lotto (stessa formula web calculateMt5LotSize: lossPerLot = ticks*tickValue + commissionPerLot)
COMMISSION_PER_LOT = max(0.0, float(os.environ.get("MT5_COMMISSION_PER_LOT", "7")))
LOG_PATH = Path(os.environ.get("MT5_AUDIT_LOG", "mt5_bridge_audit.jsonl"))

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("intelligence_city_mt5")

app = FastAPI(title="Intelligence City MT5 Demo Bridge", version="1.0.0")


def write_audit(event: str, payload: dict) -> None:
    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event": event,
        **payload,
    }
    logger.info("%s", json.dumps(record, ensure_ascii=False))
    try:
        with LOG_PATH.open("a", encoding="utf-8") as f:
            f.write(json.dumps(record, ensure_ascii=False) + "\n")
    except OSError:
        logger.warning("Impossibile scrivere nel file di audit locale %s", LOG_PATH)


def check_auth(authorization: str | None) -> None:
    if not TOKEN:
        raise HTTPException(status_code=503, detail="MT5_BRIDGE_TOKEN non configurato lato bridge.")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Header Authorization Bearer mancante.")
    supplied = authorization[7:].strip()
    if not hmac.compare_digest(supplied, TOKEN):
        raise HTTPException(status_code=403, detail="Token bridge non valido.")


def ensure_demo_mt5(retries: int = 2):
    last_err = None
    for attempt in range(retries):
        if mt5.initialize():
            acc = mt5.account_info()
            if acc is None:
                last_err = f"Account MT5 non loggato: {mt5.last_error()}"
            elif acc.trade_mode != mt5.ACCOUNT_TRADE_MODE_DEMO:
                write_audit("REAL_ACCOUNT_BLOCKED", {"server": acc.server, "mode": int(acc.trade_mode)})
                raise HTTPException(status_code=403, detail="BLOCCATO: questo bridge accetta SOLO conti DEMO.")
            else:
                return acc
        else:
            last_err = f"mt5.initialize() fallita: {mt5.last_error()}"
        if attempt < retries - 1:
            mt5.shutdown()
            time.sleep(0.75)
    raise HTTPException(status_code=503, detail=last_err or "Terminale MetaTrader 5 non raggiungibile.")


def compute_safe_lot(acc_equity: float, risk_pct: float, symbol_info, entry_price: float, sl_price: float, commission_per_lot: float | None = None) -> float:
    bounded_risk = max(0.25, min(float(risk_pct), MAX_RISK_PCT_CAP))
    sl_distance = abs(entry_price - sl_price)
    if sl_distance <= 0:
        raise HTTPException(status_code=400, detail="Distanza Stop Loss non valida.")

    tick_size = float(symbol_info.trade_tick_size or symbol_info.point or 0.0001)
    tick_value = float(symbol_info.trade_tick_value or 1.0)
    if tick_size <= 0 or tick_value <= 0:
        raise HTTPException(status_code=400, detail="Specifiche tick simbolo non disponibili.")

    risk_money = acc_equity * (bounded_risk / 100.0)
    commission = COMMISSION_PER_LOT if commission_per_lot is None else max(0.0, float(commission_per_lot))
    loss_per_lot = (sl_distance / tick_size) * tick_value + commission
    raw_lot = risk_money / loss_per_lot if loss_per_lot > 0 else 0.0

    vol_min = float(symbol_info.volume_min or 0.01)
    vol_max = min(float(symbol_info.volume_max or 1.0), 1.0)  # Hard safety cap DEMO 1.0 lot
    vol_step = float(symbol_info.volume_step or 0.01)
    steps = max(0, int(raw_lot / vol_step))
    lot = min(vol_max, steps * vol_step)
    if lot < vol_min:
        raise HTTPException(status_code=400, detail="Volume sicuro inferiore al minimo: ordine bloccato per non superare il rischio.")
    return round(lot, 2)


class OrderRequest(BaseModel):
    symbol: str = Field(..., min_length=3, max_length=20)
    direction: Literal["BUY", "SELL"]
    sl: float = Field(..., gt=0)
    tp: float = Field(..., gt=0)
    risk_pct: float = Field(default=1.0, gt=0, le=100)
    paper_ticket_id: str | None = Field(default=None, max_length=40)
    comment: str = Field(default="INTELLIGENCE-CITY", max_length=31)
    strategy: str | None = Field(default=None, max_length=64)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "token_configured": bool(TOKEN),
        "allowed_symbols": sorted(ALLOWED_SYMBOLS),
        "max_risk_pct_cap": MAX_RISK_PCT_CAP,
        "max_open_positions": MAX_OPEN_POSITIONS,
    }


@app.get("/status")
def status(authorization: str | None = Header(default=None)):
    check_auth(authorization)
    acc = ensure_demo_mt5()
    login_str = str(acc.login)
    return {
        "account_mode": "DEMO",
        "broker": acc.company,
        "server": acc.server,
        "currency": acc.currency,
        "balance": float(acc.balance),
        "equity": float(acc.equity),
        "margin_free": float(acc.margin_free),
        "leverage": int(acc.leverage),
        "account_masked": f"***{login_str[-3:]}" if len(login_str) >= 3 else "***",
    }


@app.get("/positions")
def positions(authorization: str | None = Header(default=None)):
    check_auth(authorization)
    ensure_demo_mt5()
    rows = mt5.positions_get() or []
    return {
        "positions": [
            {
                "ticket": int(p.ticket),
                "symbol": p.symbol,
                "direction": "BUY" if p.type == mt5.POSITION_TYPE_BUY else "SELL",
                "volume": float(p.volume),
                "open_price": float(p.price_open),
                "current_price": float(p.price_current),
                "sl": float(p.sl) if p.sl else None,
                "tp": float(p.tp) if p.tp else None,
                "profit": float(p.profit),
                "comment": p.comment,
                "opened_at": datetime.fromtimestamp(p.time, tz=timezone.utc).isoformat(),
            }
            for p in rows
        ]
    }


@app.post("/order")
def place_order(req: OrderRequest, authorization: str | None = Header(default=None)):
    check_auth(authorization)
    acc = ensure_demo_mt5()

    symbol = req.symbol.strip().upper()
    if ALLOWED_SYMBOLS and symbol not in ALLOWED_SYMBOLS:
        raise HTTPException(status_code=400, detail=f"Simbolo {symbol} non autorizzato.")

    if not mt5.symbol_select(symbol, True):
        return {"ok": False, "message": f"Simbolo {symbol} non disponibile nel Market Watch MT5."}

    sym_info = mt5.symbol_info(symbol)
    tick = mt5.symbol_info_tick(symbol)
    if sym_info is None or tick is None:
        return {"ok": False, "message": f"Quotazione live non disponibile per {symbol}."}

    open_positions = mt5.positions_get() or []
    if len(open_positions) >= MAX_OPEN_POSITIONS:
        write_audit("ORDER_REJECTED_MAX_POS", {"symbol": symbol, "open_count": len(open_positions)})
        return {"ok": False, "message": f"Limite massimo posizioni raggiunto ({MAX_OPEN_POSITIONS})."}

    order_comment = (req.comment or f"IC|{req.paper_ticket_id or 'DEMO'}")[:31]
    for p in open_positions:
        if p.symbol == symbol:
            write_audit("ORDER_REJECTED_DUPLICATE_SYMBOL", {"symbol": symbol, "existing_ticket": int(p.ticket)})
            return {"ok": False, "message": f"Esiste già una posizione aperta su {symbol} (ticket {p.ticket})."}
        if req.paper_ticket_id and req.paper_ticket_id in (p.comment or ""):
            return {"ok": False, "message": f"Ordine duplicato bloccato per {req.paper_ticket_id}."}

    price = float(tick.ask if req.direction == "BUY" else tick.bid)
    if req.direction == "BUY" and not (req.sl < price < req.tp):
        raise HTTPException(status_code=400, detail="Per BUY deve valere SL < prezzo < TP.")
    if req.direction == "SELL" and not (req.tp < price < req.sl):
        raise HTTPException(status_code=400, detail="Per SELL deve valere TP < prezzo < SL.")

    lot = compute_safe_lot(float(acc.equity), req.risk_pct, sym_info, price, req.sl)
    order_type = mt5.ORDER_TYPE_BUY if req.direction == "BUY" else mt5.ORDER_TYPE_SELL
    filling = mt5.ORDER_FILLING_IOC if (sym_info.filling_mode & 2) else mt5.ORDER_FILLING_FOK

    request_payload = {
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": symbol,
        "volume": lot,
        "type": order_type,
        "price": price,
        "sl": float(req.sl),
        "tp": float(req.tp),
        "deviation": 20,
        "magic": 240301,
        "comment": order_comment,
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": filling,
    }
    res = mt5.order_send(request_payload)
    if res is not None and res.retcode == mt5.TRADE_RETCODE_DONE:
        write_audit(
            "ORDER_EXECUTED_DEMO",
            {
                "ticket": int(res.order),
                "symbol": symbol,
                "direction": req.direction,
                "volume": lot,
                "price": float(res.price or price),
                "sl": req.sl,
                "tp": req.tp,
                "strategy": req.strategy,
                "comment": order_comment,
            },
        )
        return {"ok": True, "ticket": int(res.order), "volume": lot, "message": "Ordine DEMO eseguito su MT5."}

    retcode = getattr(res, "retcode", "N/A")
    comment = getattr(res, "comment", str(mt5.last_error()))
    write_audit("ORDER_FAILED", {"symbol": symbol, "retcode": str(retcode), "detail": comment})
    return {"ok": False, "message": f"Ordine rifiutato da MT5 (retcode={retcode}: {comment})."}


@app.post("/close-all")
def close_all_positions(authorization: str | None = Header(default=None)):
    check_auth(authorization)
    ensure_demo_mt5()
    open_positions = mt5.positions_get() or []
    closed = []
    errors = []

    for p in open_positions:
        if p.magic != 240301:
            continue
        tick = mt5.symbol_info_tick(p.symbol)
        if tick is None:
            errors.append({"ticket": int(p.ticket), "error": "Tick non disponibile"})
            continue
        close_type = mt5.ORDER_TYPE_SELL if p.type == mt5.POSITION_TYPE_BUY else mt5.ORDER_TYPE_BUY
        price = float(tick.bid if p.type == mt5.POSITION_TYPE_BUY else tick.ask)
        res = mt5.order_send(
            {
                "action": mt5.TRADE_ACTION_DEAL,
                "symbol": p.symbol,
                "volume": float(p.volume),
                "type": close_type,
                "position": int(p.ticket),
                "price": price,
                "deviation": 20,
                "magic": 240301,
                "comment": "IC-KILL-SWITCH",
            }
        )
        if res is not None and res.retcode == mt5.TRADE_RETCODE_DONE:
            closed.append(int(p.ticket))
        else:
            errors.append({"ticket": int(p.ticket), "retcode": getattr(res, "retcode", "N/A")})

    write_audit("KILL_SWITCH_CLOSE_ALL", {"closed": closed, "errors": errors})
    return {"ok": len(errors) == 0, "closed": closed, "errors": errors}
