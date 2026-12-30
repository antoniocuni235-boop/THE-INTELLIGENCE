//+------------------------------------------------------------------+
//|                                 IntelligenceCity_DemoGuard.mq5   |
//|                   Centramind — The Intelligence City             |
//|     Expert Advisor di protezione: accetta SOLO conti DEMO        |
//+------------------------------------------------------------------+
#property copyright "Centramind — The Intelligence City"
#property version   "1.00"
#property strict

input double InpMaxRiskPct      = 2.0;    // Rischio massimo consentito su DEMO (%)
input int    InpMaxPositions    = 4;      // Limite posizioni contemporanee aperte
input double InpMaxDailyLossPct = 6.0;    // Stop giornaliero massimo (%)
input int    InpCheckSeconds    = 10;     // Frequenza controllo posizioni (secondi)

datetime g_lastCheck = 0;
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
         PrintFormat("[ALERTA DAILY STOP] Drawdown giornaliero %.2f%% >= %.2f%%! Sospendere nuovi ordini.",
                     dailyDropPct, InpMaxDailyLossPct);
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
      }
   }
}
