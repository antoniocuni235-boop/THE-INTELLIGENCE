//+------------------------------------------------------------------+
//|                                 IntelligenceCity_DemoGuard.mq5   |
//|                   Centramind — The Intelligence City             |
//|     Expert Advisor di protezione: accetta SOLO conti DEMO        |
//+------------------------------------------------------------------+
#property copyright "Centramind — The Intelligence City"
#property version   "1.10"
#property strict

input double InpMaxRiskPct      = 2.0;    // Rischio massimo consentito su DEMO (%)
input int    InpMaxPositions    = 4;      // Limite posizioni contemporanee aperte
input double InpMaxDailyLossPct = 6.0;    // Stop giornaliero massimo (%)
input int    InpCheckSeconds    = 10;     // Frequenza controllo posizioni (secondi)
input long   InpMagic           = 240301; // Chiude SOLO posizioni bridge con questo magic
input bool   InpActiveClose     = true;   // Blocco attivo: chiudi magic su daily-loss/SL-TP mancanti (solo DEMO)

datetime g_lastCheck = 0;

bool IsDemoAccount()
{
   return AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO;
}

bool ClosePositionByTicket(ulong ticket, string reason)
{
   if(!IsDemoAccount())
      return false;
   if(!PositionSelectByTicket(ticket))
      return false;
   if(PositionGetInteger(POSITION_MAGIC) != InpMagic)
      return false; // mai toccare posizioni manuali/altri EA
   string symbol = PositionGetString(POSITION_SYMBOL);
   double volume = PositionGetDouble(POSITION_VOLUME);
   long type = PositionGetInteger(POSITION_TYPE);
   MqlTick tick;
   if(!SymbolInfoTick(symbol, tick))
      return false;
   MqlTradeRequest req;
   MqlTradeResult res;
   ZeroMemory(req);
   ZeroMemory(res);
   req.action = TRADE_ACTION_DEAL;
   req.position = ticket;
   req.symbol = symbol;
   req.volume = volume;
   req.deviation = 20;
   req.magic = InpMagic;
   req.comment = "IC-DEMOGUARD";
   if(type == POSITION_TYPE_BUY)
   {
      req.type = ORDER_TYPE_SELL;
      req.price = tick.bid;
   }
   else
   {
      req.type = ORDER_TYPE_BUY;
      req.price = tick.ask;
   }
   bool sent = OrderSend(req, res);
   PrintFormat("[DemoGuard] Chiusura ticket #%I64u (%s) motivo=%s sent=%s retcode=%u",
               ticket, symbol, reason, sent ? "true" : "false", res.retcode);
   return sent && (res.retcode == TRADE_RETCODE_DONE || res.retcode == TRADE_RETCODE_DONE_PARTIAL);
}

void CloseMagicPositions(string reason)
{
   if(!InpActiveClose || !IsDemoAccount())
      return;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket))
         continue;
      if(PositionGetInteger(POSITION_MAGIC) == InpMagic)
         ClosePositionByTicket(ticket, reason);
   }
}
double   g_dayStartEquity = 0.0;
int      g_dayKey = -1;

int CurrentDayKey()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   return dt.year * 10000 + dt.mon * 100 + dt.day;
}

int OnInit()
{
   if(AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_DEMO)
   {
      Print("[BLOCCATO] IntelligenceCity_DemoGuard gira SOLO su conti DEMO! Account reale rilevato.");
      return(INIT_FAILED);
   }
   g_dayKey = CurrentDayKey();
   g_dayStartEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   PrintFormat("[OK] DemoGuard attivo su %s | Equity iniziale giorno: %.2f | MaxPos: %d | MaxRisk: %.2f%%",
               AccountInfoString(ACCOUNT_SERVER), g_dayStartEquity, InpMaxPositions, InpMaxRiskPct);
   return(INIT_SUCCEEDED);
}

void OnTick()
{
   datetime now = TimeCurrent();
   if(now - g_lastCheck < InpCheckSeconds)
      return;
   g_lastCheck = now;

   int today = CurrentDayKey();
   if(today != g_dayKey)
   {
      g_dayKey = today;
      g_dayStartEquity = AccountInfoDouble(ACCOUNT_EQUITY);
   }

   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   if(g_dayStartEquity > 0.0)
   {
      double dailyDropPct = ((g_dayStartEquity - equity) / g_dayStartEquity) * 100.0;
      if(dailyDropPct >= InpMaxDailyLossPct)
      {
         PrintFormat("[ALERTA DAILY STOP] Drawdown giornaliero %.2f%% >= %.2f%%! Chiusura attiva posizioni magic %I64d.",
                     dailyDropPct, InpMaxDailyLossPct, InpMagic);
         CloseMagicPositions("DAILY_LOSS");
      }
   }

   int total = PositionsTotal();
   if(total > InpMaxPositions)
   {
      PrintFormat("[ALERTA ESPOSIZIONE] %d posizioni aperte > limite %d!", total, InpMaxPositions);
   }

   for(int i = total - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(!PositionSelectByTicket(ticket))
         continue;
      double sl = PositionGetDouble(POSITION_SL);
      double tp = PositionGetDouble(POSITION_TP);
      if(sl <= 0.0 || tp <= 0.0)
      {
         PrintFormat("[ALERTA SICUREZZA] Ticket #%I64u (%s) privo di SL o TP obbligatori!",
                     ticket, PositionGetString(POSITION_SYMBOL));
         if(InpActiveClose && PositionGetInteger(POSITION_MAGIC) == InpMagic)
            ClosePositionByTicket(ticket, "MISSING_SL_TP");
      }
   }
}
