import React, { useEffect, useRef, useState } from 'react';
import type { Agent, MarketSnapshot, OfficeZone } from '../shared/types';

interface OfficeCanvasProps {
  agents: Agent[];
  markets: MarketSnapshot[];
  onSelectAgent: (agent: Agent) => void;
  paused: boolean;
}

interface SimNpc {
  id: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  homeX: number;
  homeY: number;
  zone: OfficeZone;
  phase: number;
  waitTimer: number;
  facing: number; // -1 left, 1 right
  isSeated: boolean;
}

const WORLD_W = 1400;
const WORLD_H = 740;

// Clear architectural room layout inside WORLD_W x WORLD_H
const ZONES: Record<OfficeZone, { label: string; sub: string; x: number; y: number; w: number; h: number }> = {
  mercati: { label: 'Sala Mercati 24/7', sub: 'Quotazioni reali & monitor multi-timeframe', x: 24, y: 24, w: 690, h: 210 },
  riunioni: { label: 'Sala Riunioni & Governance', sub: 'Chief · Risk · Watchdog · Auditor', x: 734, y: 24, w: 642, h: 210 },
  scrivanie: { label: 'Area Operativa Scrivanie (PC)', sub: '30 postazioni agenti AI/NPC', x: 24, y: 256, w: 940, h: 460 },
  biblioteca: { label: 'Research Academy', sub: 'Studio libri, paper pubblici & ricerca quant', x: 984, y: 256, w: 392, h: 310 },
  profit_lounge: { label: 'The Profit Lounge', sub: 'Area premio sbloccata solo da profitti verificati', x: 984, y: 580, w: 392, h: 136 },
};

// Fixed desk coordinates for all 24 agents (4 rows x 6 cols inside Scrivanie area)
function getDeskCoord(index: number): { x: number; y: number } {
  const cols = 6;
  const col = index % cols;
  const row = Math.floor(index / cols);
  const startX = 104;
  const startY = 338;
  const stepX = 152;
  const stepY = 102;
  return {
    x: startX + col * stepX,
    y: startY + row * stepY,
  };
}

// Fixed deterministic slots inside non-desk zones so NPCs never pile up on top of each other or cover ticker prices
const ZONE_SLOTS: Record<Exclude<OfficeZone, 'scrivanie'>, Array<{ x: number; y: number }>> = {
  mercati: [
    { x: 90, y: 184 },
    { x: 196, y: 184 },
    { x: 302, y: 184 },
    { x: 408, y: 184 },
    { x: 514, y: 184 },
    { x: 620, y: 184 },
  ],
  riunioni: [
    { x: 842, y: 144 },
    { x: 965, y: 94 },
    { x: 1085, y: 94 },
    { x: 1205, y: 94 },
    { x: 1280, y: 144 },
    { x: 1055, y: 196 },
  ],
  biblioteca: [
    { x: 1060, y: 372 },
    { x: 1190, y: 372 },
    { x: 1310, y: 372 },
    { x: 1060, y: 486 },
    { x: 1200, y: 486 },
    { x: 1310, y: 486 },
  ],
  profit_lounge: [
    { x: 1060, y: 650 },
    { x: 1180, y: 650 },
    { x: 1300, y: 650 },
  ],
};

function getZoneWaypoint(zone: OfficeZone, slotIdx: number): { x: number; y: number } {
  if (zone === 'scrivanie') {
    return getDeskCoord(slotIdx % 24);
  }
  const slots = ZONE_SLOTS[zone];
  return slots[Math.abs(slotIdx) % slots.length];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getShortRoleLabel(agent: Agent): string {
  switch (agent.id) {
    case 'chief': return 'Chief';
    case 'risk_manager': return 'Risk';
    case 'watchdog': return 'Watchdog';
    case 'coach': return 'Coach';
    case 'compliance': return 'Compliance';
    case 'data_engineer': return 'Data Eng';
    case 'api_engineer': return 'API Eng';
    case 'mt5_engineer': return 'MT5 Eng';
    case 'scan_crypto': return 'Crypto';
    case 'scan_forex': return 'Forex';
    case 'scan_gold': return 'Oro';
    case 'scan_indices': return 'Indici';
    case 'scan_equities': return 'Azioni';
    case 'scan_commodities': return 'Materie';
    case 'scan_macro': return 'Macro';
    case 'tech_analyst': return 'Tecnico';
    case 'quant_researcher': return 'Quant';
    case 'backtest_eng': return 'Backtest';
    case 'librarian': return 'Biblioteca';
    case 'study_coach': return 'Study';
    case 'memory_keeper': return 'Memory';
    case 'exec_demo': return 'Paper Exec';
    case 'portfolio_mgr': return 'Portfolio';
    case 'auditor': return 'Auditor';
    default: return agent.role.slice(0, 10);
  }
}

function drawRealisticNpc(
  ctx: CanvasRenderingContext2D,
  agent: Agent,
  sim: SimNpc,
  time: number,
  isHovered: boolean,
) {
  const walking = Math.hypot(sim.targetX - sim.x, sim.targetY - sim.y) > 4;
  const stride = walking ? Math.sin(time * 7 + sim.phase) * 4.5 : 0;
  const bob = walking ? Math.abs(Math.cos(time * 7 + sim.phase)) * 1.4 : 0;
  const cx = sim.x;
  const cy = sim.y - bob;

  ctx.save();
  if (agent.fired) {
    ctx.globalAlpha = 0.28;
  } else if (agent.poweredOff) {
    ctx.globalAlpha = 0.5;
  }

  // Ground contact shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.ellipse(cx, sim.y + 18, 16, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isHovered) {
    ctx.strokeStyle = '#1E3A5F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, sim.y + 18, 22, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Full-body trousers & shoes
  ctx.fillStyle = '#1F2937';
  if (sim.isSeated && !walking) {
    drawRoundedRect(ctx, cx - 8, cy + 5, 7, 11, 2);
    ctx.fill();
    drawRoundedRect(ctx, cx + 1, cy + 5, 7, 11, 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cx - 8, cy + 14, 7, 3);
    ctx.fillRect(cx + 1, cy + 14, 7, 3);
  } else {
    drawRoundedRect(ctx, cx - 7, cy + 4 + stride * 0.25, 6, 13 - stride * 0.15, 2);
    ctx.fill();
    drawRoundedRect(ctx, cx + 1, cy + 4 - stride * 0.25, 6, 13 + stride * 0.15, 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cx - 8, cy + 15 + stride * 0.15, 7, 3);
    ctx.fillRect(cx + 1, cy + 15 - stride * 0.15, 7, 3);
  }

  // Tailored suit torso
  ctx.fillStyle = agent.visual.suit;
  drawRoundedRect(ctx, cx - 12, cy - 15, 24, 22, 6);
  ctx.fill();

  // Shirt collar V
  ctx.fillStyle = agent.visual.shirt;
  ctx.beginPath();
  ctx.moveTo(cx - 4.5, cy - 15);
  ctx.lineTo(cx + 4.5, cy - 15);
  ctx.lineTo(cx, cy - 3);
  ctx.closePath();
  ctx.fill();

  // Tie
  if (agent.visual.tie) {
    ctx.fillStyle = agent.visual.tie;
    ctx.beginPath();
    ctx.moveTo(cx - 1.4, cy - 14);
    ctx.lineTo(cx + 1.4, cy - 14);
    ctx.lineTo(cx + 1.9, cy - 5.5);
    ctx.lineTo(cx, cy - 2.5);
    ctx.lineTo(cx - 1.9, cy - 5.5);
    ctx.closePath();
    ctx.fill();
  }

  // Arms
  const armSwing = walking ? -stride * 0.45 : sim.isSeated ? Math.sin(time * 6 + sim.phase) * 1.1 : 0;
  ctx.fillStyle = agent.visual.suit;
  drawRoundedRect(ctx, cx - 16, cy - 13 + armSwing * 0.25, 5, 15, 2.5);
  ctx.fill();
  drawRoundedRect(ctx, cx + 11, cy - 13 - armSwing * 0.25, 5, 15, 2.5);
  ctx.fill();

  // Hands
  ctx.fillStyle = agent.visual.skin;
  ctx.beginPath();
  ctx.arc(cx - 13.5, cy + 2 + armSwing * 0.35, 2.3, 0, Math.PI * 2);
  ctx.arc(cx + 13.5, cy + 2 - armSwing * 0.35, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Open book prop in library
  if (agent.currentZone === 'biblioteca' && !walking) {
    ctx.fillStyle = '#1E3A5F';
    ctx.fillRect(cx - 8, cy - 4, 16, 8);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(cx - 6.5, cy - 2.5, 5.5, 5);
    ctx.fillRect(cx + 1, cy - 2.5, 5.5, 5);
  }

  // Neck
  ctx.fillStyle = agent.visual.skin;
  ctx.fillRect(cx - 3, cy - 19, 6, 5);

  // Back hair silhouettes BEFORE face so face stays completely clear
  ctx.fillStyle = agent.visual.hair;
  if (agent.visual.hairStyle === 'bun') {
    ctx.beginPath();
    ctx.arc(cx, cy - 38.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy - 29.5, 10.6, 9.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (agent.visual.hairStyle === 'bob') {
    drawRoundedRect(ctx, cx - 11, cy - 35, 22, 16, 7);
    ctx.fill();
  } else if (agent.visual.hairStyle === 'curly') {
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 33, 5.2, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy - 33, 5.2, 0, Math.PI * 2);
    ctx.arc(cx, cy - 36, 6.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 30.5, 10.2, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face / Head (slightly elongated oval, clearly drawn over back hair)
  ctx.fillStyle = agent.visual.skin;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 27, 8.8, 9.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle side ears
  ctx.beginPath();
  ctx.arc(cx - 8.6, cy - 26.5, 2.1, 0, Math.PI * 2);
  ctx.arc(cx + 8.6, cy - 26.5, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Top hairline fringe (strictly ABOVE forehead/eyes at cy - 33)
  ctx.fillStyle = agent.visual.hair;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 33.8, 8.4, 3.8, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (agent.visual.hairStyle === 'parted') {
    ctx.beginPath();
    ctx.ellipse(cx - 2.5, cy - 32.8, 5.6, 2.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (agent.visual.hairStyle === 'short' || agent.visual.hairStyle === 'buzz') {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 33.5, 8.6, 3.0, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  // Eyes (clear, friendly, readable)
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(cx - 3.1, cy - 26.8, 1.15, 0, Math.PI * 2);
  ctx.arc(cx + 3.1, cy - 26.8, 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Subtle smile
  ctx.strokeStyle = 'rgba(120, 72, 52, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(cx, cy - 23.6, 2.6, 0.2, Math.PI - 0.2);
  ctx.stroke();

  // Glasses (clean slim frames strictly around eyes)
  if (agent.visual.glasses) {
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.95;
    ctx.strokeRect(cx - 5.6, cy - 28.8, 4.6, 3.8);
    ctx.strokeRect(cx + 1.0, cy - 28.8, 4.6, 3.8);
    ctx.beginPath();
    ctx.moveTo(cx - 1.0, cy - 27.1);
    ctx.lineTo(cx + 1.0, cy - 27.1);
    ctx.stroke();
  }

  // Clean role plate
  const firstName = agent.name.split(' ')[0];
  const label = `${firstName} · ${getShortRoleLabel(agent)}`;
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  const tw = ctx.measureText(label).width;
  const pw = tw + 10;
  ctx.fillStyle = isHovered ? '#1E3A5F' : 'rgba(255,255,255,0.95)';
  ctx.strokeStyle = isHovered ? '#1E3A5F' : '#CBD5E1';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, cx - pw / 2, cy + 20, pw, 16, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isHovered ? '#FFFFFF' : '#0F172A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 28);

  if (agent.fired) {
    ctx.font = '600 9px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#B91C1C';
    ctx.fillText('LICENZIATO', cx, cy - 45);
  } else if (agent.poweredOff) {
    ctx.font = '600 9px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#64748B';
    ctx.fillText('SPENTO', cx, cy - 45);
  }

  ctx.restore();
}

export function OfficeCanvas({ agents, markets, onSelectAgent, paused }: OfficeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<Map<string, SimNpc>>(new Map());
  const agentsRef = useRef<Agent[]>(agents);
  const marketsRef = useRef<MarketSnapshot[]>(markets);
  const hoveredIdRef = useRef<string | null>(null);
  const pausedRef = useRef<boolean>(paused);
  const [hoveredAgent, setHoveredAgent] = useState<Agent | null>(null);

  agentsRef.current = agents;
  marketsRef.current = markets;
  pausedRef.current = paused;

  // Initialize deterministic NON-OVERLAPPING NPC coordinates once per agent
  useEffect(() => {
    const map = simRef.current;
    const zoneCounters: Record<OfficeZone, number> = {
      scrivanie: 0,
      mercati: 0,
      riunioni: 0,
      biblioteca: 0,
      profit_lounge: 0,
    };
    agents.forEach((ag, idx) => {
      const desk = getDeskCoord(ag.visual.deskIndex);
      if (!map.has(ag.id)) {
        let startZone: OfficeZone = ag.currentZone;
        if (startZone !== 'scrivanie' && zoneCounters[startZone] >= ZONE_SLOTS[startZone].length) {
          startZone = 'scrivanie';
        }
        const slotIndex = zoneCounters[startZone]++;
        const start = startZone === 'scrivanie' ? desk : getZoneWaypoint(startZone, slotIndex);
        map.set(ag.id, {
          id: ag.id,
          x: start.x,
          y: start.y,
          targetX: start.x,
          targetY: start.y,
          homeX: desk.x,
          homeY: desk.y,
          zone: startZone,
          phase: idx * 0.9,
          waitTimer: 5 + (idx % 6) * 2.1,
          facing: 1,
          isSeated: startZone === 'scrivanie',
        });
      }
    });
  }, [agents]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = WORLD_W;
    canvas.height = WORLD_H;

    // Pre-render static architectural office floorplan once onto an offscreen canvas
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = WORLD_W;
    bgCanvas.height = WORLD_H;
    const bctx = bgCanvas.getContext('2d');
    if (bctx) {
      bctx.fillStyle = '#E9EDF2';
      bctx.fillRect(0, 0, WORLD_W, WORLD_H);

      (Object.entries(ZONES) as Array<[OfficeZone, (typeof ZONES)[OfficeZone]]>).forEach(([key, z]) => {
        bctx.fillStyle =
          key === 'biblioteca' ? '#EFE9DF' :
          key === 'riunioni' ? '#F3F6FA' :
          key === 'mercati' ? '#EEF2F7' : '#F8FAFC';
        drawRoundedRect(bctx, z.x, z.y, z.w, z.h, 8);
        bctx.fill();
        bctx.strokeStyle = '#CBD5E1';
        bctx.lineWidth = 1.25;
        bctx.stroke();

        if (key === 'biblioteca') {
          bctx.strokeStyle = 'rgba(120, 90, 60, 0.08)';
          bctx.lineWidth = 1;
          for (let py = z.y + 24; py < z.y + z.h; py += 22) {
            bctx.beginPath();
            bctx.moveTo(z.x + 1, py);
            bctx.lineTo(z.x + z.w - 1, py);
            bctx.stroke();
          }
        }
        if (key === 'scrivanie') {
          bctx.strokeStyle = 'rgba(100, 116, 139, 0.08)';
          bctx.lineWidth = 1;
          for (let px = z.x + 60; px < z.x + z.w; px += 60) {
            bctx.beginPath();
            bctx.moveTo(px, z.y + 1);
            bctx.lineTo(px, z.y + z.h - 1);
            bctx.stroke();
          }
        }

        bctx.fillStyle = '#0F172A';
        bctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
        bctx.textAlign = 'left';
        bctx.textBaseline = 'top';
        bctx.fillText(z.label, z.x + 16, z.y + 12);

        bctx.fillStyle = '#64748B';
        bctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        bctx.fillText(z.sub, z.x + 16, z.y + 30);
      });

      // Meeting Room Table
      bctx.fillStyle = '#D6C7B2';
      drawRoundedRect(bctx, 915, 118, 280, 60, 30);
      bctx.fill();
      bctx.strokeStyle = '#B8A68E';
      bctx.lineWidth = 2;
      bctx.stroke();
      bctx.fillStyle = '#6B5C49';
      bctx.font = '600 10px "IBM Plex Mono", monospace';
      bctx.textAlign = 'center';
      bctx.textBaseline = 'middle';
      bctx.fillText('COMITATO RISCHIO', 1055, 148);

      // Library Bookshelves
      for (let shelf = 0; shelf < 3; shelf++) {
        const bx = 1006 + shelf * 118;
        const by = 310;
        bctx.fillStyle = '#5C4634';
        drawRoundedRect(bctx, bx, by, 96, 22, 3);
        bctx.fill();
        const colors = ['#1E3A5F', '#7C2D12', '#14532D', '#3F3F46', '#92400E', '#1E293B'];
        for (let b = 0; b < 9; b++) {
          bctx.fillStyle = colors[(b + shelf * 2) % colors.length];
          bctx.fillRect(bx + 6 + b * 9, by + 3, 7, 16);
        }
      }
      // Study Tables
      bctx.fillStyle = '#E2D4BF';
      drawRoundedRect(bctx, 1020, 440, 140, 56, 6);
      bctx.fill();
      bctx.strokeStyle = '#C6B39A';
      bctx.stroke();
      drawRoundedRect(bctx, 1200, 440, 140, 56, 6);
      bctx.fill();
      bctx.stroke();
      drawRoundedRect(bctx, 1090, 574, 175, 56, 6);
      bctx.fill();
      bctx.stroke();

      // Plants
      [
        [956, 286],
        [44, 686],
        [1352, 686],
        [1352, 282],
      ].forEach(([px, py]) => {
        bctx.fillStyle = '#CBD5E1';
        bctx.beginPath();
        bctx.arc(px, py, 12, 0, Math.PI * 2);
        bctx.fill();
        bctx.fillStyle = '#3F6A4A';
        for (let a = 0; a < 5; a++) {
          const ang = (a / 5) * Math.PI * 2;
          bctx.beginPath();
          bctx.ellipse(px + Math.cos(ang) * 7, py + Math.sin(ang) * 7, 7, 4, ang, 0, Math.PI * 2);
          bctx.fill();
        }
      });
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let elapsed = 0;
    let lastTs = performance.now();

    const drawFrame = () => {
      const nowTs = performance.now();
      const dt = Math.min(0.12, (nowTs - lastTs) / 1000);
      lastTs = nowTs;
      if (!pausedRef.current && !prefersReduced) {
        elapsed += dt;
      }

      ctx.drawImage(bgCanvas, 0, 0);

      // === MARKET WALL (Diverse 6-symbol institutional board, 100% unobstructed) ===
      const wallX = 48;
      const wallY = 66;
      const wallW = 642;
      const wallH = 68;
      ctx.fillStyle = '#0F172A';
      drawRoundedRect(ctx, wallX, wallY, wallW, wallH, 6);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      const preferredSymbols = ['BTCUSD', 'ETHUSD', 'EURUSD', 'XAUUSD', 'SPX', 'AAPL'];
      const liveBySym = new Map(marketsRef.current.filter((m) => m.price !== null).map((m) => [m.symbol, m]));
      const liveSlice = preferredSymbols
        .map((s) => liveBySym.get(s))
        .filter((x): x is MarketSnapshot => Boolean(x));
      if (liveSlice.length < 6) {
        for (const m of marketsRef.current) {
          if (m.price !== null && !liveSlice.some((x) => x.symbol === m.symbol)) {
            liveSlice.push(m);
            if (liveSlice.length === 6) break;
          }
        }
      }

      if (liveSlice.length === 0) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 12px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('In attesa di prezzi reali dalle API pubbliche (Scan mercati 24/7)...', wallX + wallW / 2, wallY + wallH / 2);
      } else {
        const colW = wallW / 6;
        liveSlice.forEach((m, i) => {
          const sx = wallX + i * colW + 10;
          ctx.fillStyle = '#94A3B8';
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(m.symbol, sx, wallY + 10);

          ctx.fillStyle = '#F8FAFC';
          ctx.font = '600 13px "IBM Plex Mono", monospace';
          const priceStr = m.price! >= 1000 ? m.price!.toFixed(0) : m.price! >= 10 ? m.price!.toFixed(2) : m.price!.toFixed(4);
          ctx.fillText(priceStr, sx, wallY + 26);

          const chg = m.change24hPct;
          ctx.fillStyle = chg == null ? '#94A3B8' : chg >= 0 ? '#4ADE80' : '#F87171';
          ctx.font = '500 10px "IBM Plex Mono", monospace';
          ctx.fillText(chg == null ? m.status : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, sx, wallY + 46);

          if (i < 5) {
            ctx.strokeStyle = '#1E293B';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(wallX + (i + 1) * colW, wallY + 10);
            ctx.lineTo(wallX + (i + 1) * colW, wallY + wallH - 10);
            ctx.stroke();
          }
        });
      }

      // === 24 WORKSTATION DESKS + DUAL MONITORS ===
      agentsRef.current.forEach((ag) => {
        const desk = getDeskCoord(ag.visual.deskIndex);
        ctx.fillStyle = '#E2E8F0';
        drawRoundedRect(ctx, desk.x - 42, desk.y - 44, 84, 30, 4);
        ctx.fill();
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = ag.fired || ag.poweredOff ? '#64748B' : '#0F172A';
        ctx.fillRect(desk.x - 28, desk.y - 38, 25, 16);
        ctx.fillRect(desk.x + 3, desk.y - 38, 25, 16);

        if (!ag.fired && !ag.poweredOff) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(desk.x - 25, desk.y - 26);
          ctx.lineTo(desk.x - 19, desk.y - 31);
          ctx.lineTo(desk.x - 12, desk.y - 28);
          ctx.lineTo(desk.x - 6, desk.y - 34);
          ctx.stroke();

          ctx.strokeStyle = '#4ADE80';
          ctx.beginPath();
          ctx.moveTo(desk.x + 6, desk.y - 26);
          ctx.lineTo(desk.x + 12, desk.y - 29);
          ctx.lineTo(desk.x + 18, desk.y - 25);
          ctx.lineTo(desk.x + 25, desk.y - 33);
          ctx.stroke();
        }

        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(desk.x, desk.y + 4, 10, 0, Math.PI * 2);
        ctx.fill();
      });

      // Calmly move NPCs between their desk and a free slot in another room
      const simMap = simRef.current;
      const drawable: Array<{ agent: Agent; sim: SimNpc }> = [];
      const occupiedTargets = new Set<string>();
      for (const s of simMap.values()) {
        occupiedTargets.add(`${Math.round(s.targetX)},${Math.round(s.targetY)}`);
      }

      agentsRef.current.forEach((ag, idx) => {
        const sim = simMap.get(ag.id);
        if (!sim) return;

        if (!pausedRef.current && !prefersReduced && !ag.fired && !ag.poweredOff) {
          const dx = sim.targetX - sim.x;
          const dy = sim.targetY - sim.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            const speed = 42;
            sim.x += (dx / dist) * Math.min(dist, speed * dt);
            sim.y += (dy / dist) * Math.min(dist, speed * dt);
            sim.isSeated = false;
            sim.facing = dx >= 0 ? 1 : -1;
          } else {
            sim.isSeated = sim.zone === 'scrivanie';
            sim.waitTimer -= dt;
            if (sim.waitTimer <= 0) {
              const targetZone: OfficeZone =
                sim.zone !== 'scrivanie' ? 'scrivanie' : ag.preferredZone;
              if (targetZone === 'scrivanie') {
                sim.zone = 'scrivanie';
                sim.targetX = sim.homeX;
                sim.targetY = sim.homeY;
              } else {
                const slots = ZONE_SLOTS[targetZone];
                const free = slots.find((sl) => !occupiedTargets.has(`${Math.round(sl.x)},${Math.round(sl.y)}`));
                if (free) {
                  occupiedTargets.add(`${Math.round(free.x)},${Math.round(free.y)}`);
                  sim.zone = targetZone;
                  sim.targetX = free.x;
                  sim.targetY = free.y;
                }
              }
              sim.waitTimer = 7 + (idx % 5) * 2.4;
            }
          }
        } else if (ag.fired || ag.poweredOff) {
          sim.x = sim.homeX;
          sim.y = sim.homeY;
          sim.targetX = sim.homeX;
          sim.targetY = sim.homeY;
          sim.isSeated = true;
        }
        drawable.push({ agent: ag, sim });
      });

      drawable.sort((a, b) => a.sim.y - b.sim.y);
      drawable.forEach(({ agent, sim }) => {
        drawRealisticNpc(ctx, agent, sim, elapsed, hoveredIdRef.current === agent.id);
      });
    };

    // Draw immediately, then tick calmly at ~16 fps so CPU stays minimal
    drawFrame();
    const timerId = window.setInterval(() => {
      if (!document.hidden) drawFrame();
    }, 62);

    return () => window.clearInterval(timerId);
  }, []);

  const hitTestAgent = (clientX: number, clientY: number): Agent | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const wx = ((clientX - rect.left) / rect.width) * WORLD_W;
    const wy = ((clientY - rect.top) / rect.height) * WORLD_H;

    let best: Agent | null = null;
    let bestDist = 36;
    for (const ag of agentsRef.current) {
      const sim = simRef.current.get(ag.id);
      if (!sim) continue;
      const d = Math.hypot(wx - sim.x, wy - (sim.y - 8));
      if (d < bestDist) {
        bestDist = d;
        best = ag;
      }
    }
    return best;
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Ufficio Operativo — {agents.length} Agenti AI / NPC</h2>
          <p className="text-xs text-[#64748B]">
            Agenti AI/NPC simulati (mai persone umane vere) · Clicca un personaggio per scheda completa, log reali e comando singolo
          </p>
        </div>
        {hoveredAgent ? (
          <div className="text-xs text-[#0F172A] font-medium truncate max-w-[320px]">
            {hoveredAgent.name} · {hoveredAgent.role} · Studi: {hoveredAgent.studyCount}
          </div>
        ) : (
          <div className="text-xs text-[#64748B]">
            4 aree: Mercati · Riunioni · Scrivanie · Biblioteca
          </div>
        )}
      </div>

      <div className="relative w-full overflow-x-auto bg-[#E9EDF2]">
        <canvas
          ref={canvasRef}
          data-testid="office-canvas"
          aria-label={`Mappa interattiva dell'ufficio trading con ${agents.length} agenti AI/NPC`}
          className="w-full min-w-[780px] h-auto block cursor-pointer"
          onMouseMove={(e) => {
            const hit = hitTestAgent(e.clientX, e.clientY);
            hoveredIdRef.current = hit?.id ?? null;
            setHoveredAgent(hit);
          }}
          onMouseLeave={() => {
            hoveredIdRef.current = null;
            setHoveredAgent(null);
          }}
          onClick={(e) => {
            const hit = hitTestAgent(e.clientX, e.clientY);
            if (hit) onSelectAgent(hit);
          }}
        />
      </div>
    </div>
  );
}
