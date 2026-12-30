import React from 'react';

interface TransparencyTableProps {
  compact?: boolean;
}

const ROWS = [
  {
    level: 'REALE',
    tone: 'text-[#15803D]',
    area: 'Prezzi e candele di mercato',
    detail: 'API pubbliche reali (Binance, CoinGecko, Yahoo Finance, Frankfurter BCE) con fonte e timestamp UTC. Se una fonte non risponde: DATA UNAVAILABLE.',
  },
  {
    level: 'REALE',
    tone: 'text-[#15803D]',
    area: 'Database e memoria permanente',
    detail: 'Salvataggio su disco server (studi, log, decisioni, snapshot, chat, licenziamenti/riassunzioni). Contatori reali da zero.',
  },
  {
    level: 'REALE',
    tone: 'text-[#15803D]',
    area: 'Studio web e news',
    detail: 'Ricerche tramite fonti pubbliche verificabili con link (RSS reali + ricerca web grounded). Nessuna citazione inventata.',
  },
  {
    level: 'REALE',
    tone: 'text-[#15803D]',
    area: 'Backtest e rischio duro',
    detail: 'Split fuori campione 60/40 su candele reali con spread, slippage e commissioni. Max rischio 1–2%, daily stop -6%, tri-approvazione.',
  },
  {
    level: 'DEMO / PAPER',
    tone: 'text-[#B45309]',
    area: 'Operazioni interne PAPER',
    detail: 'Ticket interni PAPER-XXXX su capitale paper dichiarato. PnL calcolato da prezzi reali meno costi dichiarati.',
  },
  {
    level: 'LIMITE',
    tone: 'text-[#B91C1C]',
    area: 'RoboForex MT5 Demo',
    detail: 'Bridge/EA MT5 NON ancora collegato né verificato. Nessun login, saldo o ordine MT5 simulato. Soldi reali sempre bloccati.',
  },
  {
    level: 'LIMITE',
    tone: 'text-[#B91C1C]',
    area: 'Libri protetti da copyright',
    detail: 'I libri commerciali sono studiati tramite schede, concetti e fonti pubbliche verificabili, non lettura integrale non verificata.',
  },
  {
    level: 'LIMITE',
    tone: 'text-[#B91C1C]',
    area: 'Orari mercati e API gratuite',
    detail: 'Solo Crypto è 24/7; Forex, Oro, Indici, Azioni e Materie Prime chiudono nei weekend o fuori orario di borsa.',
  },
];

export function TransparencyTable({ compact = false }: TransparencyTableProps) {
  const displayRows = compact ? ROWS.filter((r) => ['Prezzi e candele di mercato', 'Operazioni interne PAPER', 'RoboForex MT5 Demo', 'Backtest e rischio duro', 'Libri protetti da copyright'].includes(r.area)) : ROWS;

  return (
    <section aria-label="Tabella trasparenza Reale, Demo Paper e Limiti" className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-[#0F172A]">Tabella REALE / DEMO-PAPER / LIMITE</h2>
        <span className="text-xs text-[#64748B]">Nessun dato inventato · Soldi reali sempre bloccati</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-[#475569] bg-[#F8FAFC]">
              <th className="py-2.5 px-4 whitespace-nowrap">Classificazione</th>
              <th className="py-2.5 px-4 whitespace-nowrap">Ambito</th>
              <th className="py-2.5 px-4">Cosa succede esattamente</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {displayRows.map((row) => (
              <tr key={row.area} className="hover:bg-[#F8FAFC] transition-colors">
                <td className={`py-2.5 px-4 font-mono text-xs font-semibold whitespace-nowrap ${row.tone}`}>
                  {row.level}
                </td>
                <td className="py-2.5 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                  {row.area}
                </td>
                <td className="py-2.5 px-4 text-[#475569] leading-snug min-w-[240px]">
                  {row.detail}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
