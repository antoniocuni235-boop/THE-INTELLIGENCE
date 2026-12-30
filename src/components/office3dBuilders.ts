import * as THREE from 'three';
import type {
  MarketSnapshot,
  NewsItem,
  PaperTrade,
  ProfitLoungeStatus,
  StudyRecord,
} from '../shared/types';

export type MonitorAppKind =
  | 'mt5'
  | 'tradingview'
  | 'quant'
  | 'database'
  | 'ai'
  | 'mql5'
  | 'news'
  | 'backtest';

function setupTex(canvas: HTMLCanvasElement, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

export function makeDarkMarbleTexture(maxAniso: number, repeatX = 4, repeatY = 3): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#1e232c');
  grad.addColorStop(0.45, '#2a303b');
  grad.addColorStop(1, '#181c23');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Organic calcite marble veining
  ctx.lineWidth = 1.4;
  for (let v = 0; v < 22; v++) {
    ctx.beginPath();
    const alpha = v % 3 === 0 ? 0.16 : 0.08;
    ctx.strokeStyle = v % 5 === 0 ? `rgba(218, 198, 152, ${alpha})` : `rgba(205, 218, 235, ${alpha})`;
    let x = (v * 67) % 512;
    let y = (v * 43) % 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 12; s++) {
      x += 32 + Math.sin(v + s * 1.3) * 28;
      y += 18 + Math.cos(v * 0.8 + s * 1.1) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Polished marble slab seams
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeRect(256, 0, 256, 256);
  ctx.strokeRect(0, 256, 256, 256);
  ctx.strokeRect(256, 256, 256, 256);

  // Subtle gold inlay highlight along seam
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.10)';
  ctx.lineWidth = 1;
  ctx.strokeRect(1, 1, 510, 510);

  return setupTex(c, maxAniso, repeatX, repeatY);
}

export function makeMarbleBumpTexture(maxAniso: number, repeatX = 6, repeatY = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#383838';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeRect(256, 0, 256, 256);
  ctx.strokeRect(0, 256, 256, 256);
  ctx.strokeRect(256, 256, 256, 256);
  ctx.strokeStyle = 'rgba(180,180,180,0.45)';
  ctx.lineWidth = 1.2;
  for (let v = 0; v < 22; v++) {
    ctx.beginPath();
    let x = (v * 67) % 512;
    let y = (v * 43) % 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 12; s++) {
      x += 32 + Math.sin(v + s * 1.3) * 28;
      y += 18 + Math.cos(v * 0.8 + s * 1.1) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function makePlushRugTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#47433f';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 197) % 512;
    const y = (i * 313) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 110, 100, 0.16)' : 'rgba(42, 38, 35, 0.18)';
    ctx.fillRect(x, y, 4, 2);
  }
  ctx.strokeStyle = 'rgba(218, 185, 110, 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, 480, 480);
  return setupTex(c, maxAniso, 1, 1);
}

export function drawCrownOnCanvas(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = '#F3D27A') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = 'rgba(243, 210, 122, 0.18)';
  ctx.lineWidth = Math.max(2, size * 0.08);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-size * 0.55, size * 0.32);
  ctx.lineTo(-size * 0.65, -size * 0.25);
  ctx.lineTo(-size * 0.22, size * 0.02);
  ctx.lineTo(0, -size * 0.36);
  ctx.lineTo(size * 0.22, size * 0.02);
  ctx.lineTo(size * 0.65, -size * 0.25);
  ctx.lineTo(size * 0.55, size * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Base line
  ctx.beginPath();
  ctx.moveTo(-size * 0.48, size * 0.44);
  ctx.lineTo(size * 0.48, size * 0.44);
  ctx.stroke();
  ctx.restore();
}

export function makeGoldWallSignTexture(
  title: string,
  subtitle: string | undefined,
  maxAniso: number,
  options?: { crown?: boolean; w?: number; h?: number; titleSize?: number; accentColor?: string },
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = options?.w ?? 1024;
  c.height = options?.h ?? 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#0c1018');
  grad.addColorStop(0.5, '#141a24');
  grad.addColorStop(1, '#0b0e14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  if (options?.crown) {
    drawCrownOnCanvas(ctx, c.width / 2, 56, 46, options.accentColor ?? '#F3D27A');
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(243, 210, 122, 0.55)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = options?.accentColor ?? '#F6D98B';
  const tSize = options?.titleSize ?? (options?.crown ? 58 : 66);
  ctx.font = `700 ${tSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(title, c.width / 2, options?.crown ? 142 : subtitle ? 104 : c.height / 2, c.width - 48);

  if (subtitle) {
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(subtitle, c.width / 2, options?.crown ? 204 : 176, c.width - 60);
  }

  return setupTex(c, maxAniso);
}

export function drawMt5LogoWall(
  canvas: HTMLCanvasElement,
  statusLabel: string,
  connected: boolean,
  accountMode: string,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#070b12');
  grad.addColorStop(1, '#101826');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle gold frame
  ctx.strokeStyle = 'rgba(243, 210, 122, 0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Iconic colorful 3-figure MT5 emblem drawn procedurally
  const cx = w / 2;
  const cy = h * 0.34;
  const figures = [
    { dx: 0, dy: -46, color: '#22C55E', head: '#4ADE80' },
    { dx: -52, dy: 28, color: '#F59E0B', head: '#FCD34D' },
    { dx: 52, dy: 28, color: '#38BDF8', head: '#7DD3FC' },
  ];
  // Connecting energy ring
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 70, 0, Math.PI * 2);
  ctx.stroke();

  for (const f of figures) {
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.ellipse(cx + f.dx, cy + f.dy + 16, 36, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = f.head;
    ctx.beginPath();
    ctx.arc(cx + f.dx, cy + f.dy - 26, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shield badge "5"
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(cx + 38, cy - 32, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38BDF8';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('5', cx + 38, cy - 31);

  // Main "MT5" wordmark
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
  ctx.shadowBlur = 12;
  ctx.font = '800 92px system-ui, sans-serif';
  ctx.fillText('MT5', cx, h * 0.68);
  ctx.shadowBlur = 0;

  // Dynamic honest status banner (never claim DEMO READY when bridge is disconnected!)
  const isOk = connected && accountMode === 'DEMO';
  const badgeText = isOk ? 'DEMO CONNESSO' : statusLabel === 'BLOCCATO_CONTO_REALE' ? 'LIVE BLOCCATO' : 'NON COLLEGATO';
  const badgeColor = isOk ? '#22C55E' : statusLabel === 'BLOCCATO_CONTO_REALE' ? '#EF4444' : '#F59E0B';
  ctx.fillStyle = badgeColor;
  ctx.font = '800 38px system-ui, sans-serif';
  ctx.fillText(badgeText, cx, h * 0.84);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillText(isOk ? 'BRIDGE MT5 VERIFICATO' : 'IN ATTESA BRIDGE ESTERNO', cx, h * 0.92);
}

export function makeBrainWallTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 192, 24, 256, 192, 230);
  grad.addColorStop(0, '#0c243a');
  grad.addColorStop(1, '#070a10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 384);

  // Glowing cyan neural brain wireframe
  const cx = 256;
  const cy = 192;
  const nodes: Array<[number, number]> = [];
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const rx = 148 * (0.72 + 0.25 * Math.sin(i * 3.1));
    const ry = 104 * (0.75 + 0.22 * Math.cos(i * 2.7));
    nodes.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry - (Math.sin(a) > 0.35 ? 14 : 0)]);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    nodes.push([cx + Math.cos(a) * 68, cy + Math.sin(a) * 52]);
  }
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i][0] - nodes[j][0];
      const dy = nodes[i][1] - nodes[j][1];
      if (dx * dx + dy * dy < 3200) {
        ctx.beginPath();
        ctx.moveTo(nodes[i][0], nodes[i][1]);
        ctx.lineTo(nodes[j][0], nodes[j][1]);
        ctx.stroke();
      }
    }
  }
  // Center corpus split line
  ctx.strokeStyle = '#7DD3FC';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 92);
  ctx.bezierCurveTo(cx - 10, cy - 20, cx + 10, cy + 20, cx, cy + 88);
  ctx.stroke();
  for (const [x, y] of nodes) {
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.arc(x, y, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  return setupTex(c, maxAniso);
}

export function makeFeatureQuotesTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = 'rgba(243, 210, 122, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, 488, 360);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.font = '700 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('REAL DATA', 42, 100);
  ctx.fillText('REAL STRATEGIES', 42, 168);
  ctx.fillText('REAL INTELLIGENCE', 42, 236);
  ctx.fillStyle = '#F3D27A';
  ctx.font = '700 42px "IBM Plex Mono", monospace';
  ctx.fillText('24/7', 42, 306);
  return setupTex(c, maxAniso);
}

export function drawCandlestickWall(
  canvas: HTMLCanvasElement,
  markets: MarketSnapshot[],
  title = 'BTCUSD LIVE',
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#070c14';
  ctx.fillRect(0, 0, w, h);

  // Subtle grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  const btc = markets.find((m) => m.symbol === 'BTCUSD') ?? markets.find((m) => m.price !== null);
  const prices = btc?.recentPrices && btc.recentPrices.length >= 6
    ? btc.recentPrices.slice(-30)
    : [];

  ctx.fillStyle = '#7DD3FC';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  const liveLabel = btc?.price ? `${btc.symbol} ${btc.price} (${(btc.change24hPct ?? 0) >= 0 ? '+' : ''}${btc.change24hPct ?? 0}%)` : title;
  ctx.fillText(liveLabel, 18, 32);

  if (prices.length >= 2) {
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const span = Math.max(0.0001, maxP - minP);
    const stepX = (w - 40) / prices.length;
    for (let i = 1; i < prices.length; i++) {
      const o = prices[i - 1];
      const cl = prices[i];
      const up = cl >= o;
      const hi = Math.max(o, cl) + span * 0.08;
      const lo = Math.min(o, cl) - span * 0.08;
      const x = 20 + i * stepX;
      const mapY = (v: number) => h - 34 - ((v - minP) / span) * (h - 90);
      ctx.strokeStyle = up ? '#22C55E' : '#EF4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, mapY(hi));
      ctx.lineTo(x, mapY(lo));
      ctx.stroke();
      const yO = mapY(o);
      const yC = mapY(cl);
      ctx.fillStyle = up ? '#22C55E' : '#EF4444';
      ctx.fillRect(x - stepX * 0.28, Math.min(yO, yC), Math.max(3, stepX * 0.56), Math.max(3, Math.abs(yC - yO)));
    }
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.fillText('In attesa candele live...', 20, h / 2);
  }
}

export function drawWorldMapWall(
  canvas: HTMLCanvasElement,
  markets: MarketSnapshot[],
  mt5Status: string,
  openPaperCount: number,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#060c18');
  grad.addColorStop(1, '#0b1830');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stylized glowing continent silhouettes
  ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.65)';
  ctx.lineWidth = 2;
  const blobs = [
    [180, 140, 120, 62], // NA
    [260, 275, 58, 72],  // SA
    [470, 128, 78, 44],  // EU
    [495, 235, 68, 76],  // AF
    [660, 152, 138, 66], // AS
    [765, 290, 62, 34],  // AU
  ];
  for (const [bx, by, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Global trading hubs + glowing connections
  const hubs: Array<[string, number, number]> = [
    ['NY', 225, 142],
    ['LON', 442, 118],
    ['FRA', 478, 125],
    ['DXB', 562, 178],
    ['SGP', 688, 224],
    ['TYO', 762, 146],
  ];
  ctx.strokeStyle = 'rgba(243, 210, 122, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < hubs.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(hubs[i][1], hubs[i][2]);
    ctx.quadraticCurveTo((hubs[i][1] + hubs[i + 1][1]) / 2, Math.min(hubs[i][2], hubs[i + 1][2]) - 36, hubs[i + 1][1], hubs[i + 1][2]);
    ctx.stroke();
  }
  for (const [lbl, hx, hy] of hubs) {
    ctx.fillStyle = '#F3D27A';
    ctx.beginPath();
    ctx.arc(hx, hy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.fillText(lbl, hx + 8, hy + 4);
  }

  // Top live header + bottom live ticker strip
  ctx.fillStyle = '#7DD3FC';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.fillText(`GLOBAL LIQUIDITY & LIVE FEED · MT5: ${mt5Status}`, 22, 34);

  const liveSlice = markets.filter((m) => m.price !== null).slice(0, 5);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(0, h - 54, w, 54);
  ctx.font = '700 16px "IBM Plex Mono", monospace';
  liveSlice.forEach((m, idx) => {
    const x = 22 + idx * (w / 5.1);
    const ch = m.change24hPct ?? 0;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(`${m.symbol}`, x, h - 30);
    ctx.fillStyle = ch >= 0 ? '#4ADE80' : '#F87171';
    ctx.fillText(`${m.price} (${ch >= 0 ? '+' : ''}${ch}%)`, x, h - 10);
  });
  ctx.fillStyle = '#F3D27A';
  ctx.font = '600 15px "IBM Plex Mono", monospace';
  ctx.fillText(`PAPER APERTI: ${openPaperCount}`, 22, 62);
}

export function drawMonitorAppScreen(
  canvas: HTMLCanvasElement,
  kind: MonitorAppKind,
  markets: MarketSnapshot[],
  trades: PaperTrade[],
  studies: StudyRecord[],
  news: NewsItem[],
  mt5Status: string,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#07111e';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0f223d';
  ctx.fillRect(0, 0, w, 26);
  ctx.fillStyle = '#F3D27A';
  ctx.font = '700 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';

  const titles: Record<MonitorAppKind, string> = {
    mt5: `MT5 · ${mt5Status}`,
    tradingview: 'TRADINGVIEW · LIVE',
    quant: 'QUANT LAB · OOS',
    database: 'DB STORICO · TRADES',
    ai: 'AI RESEARCH · CORE',
    mql5: 'MQL5 · EA STUDIO',
    news: 'NEWS MACRO · RSS',
    backtest: 'BACKTEST · MONTE CARLO',
  };
  ctx.fillText(titles[kind], 8, 17);

  if (kind === 'mt5' || kind === 'tradingview') {
    const snap = markets.find((m) => m.symbol === (kind === 'mt5' ? 'XAUUSD' : 'BTCUSD')) ?? markets[0];
    const pts = snap?.recentPrices?.slice(-18) ?? [];
    if (pts.length >= 2) {
      const min = Math.min(...pts);
      const max = Math.max(...pts);
      const sp = Math.max(0.0001, max - min);
      ctx.strokeStyle = kind === 'mt5' ? '#22C55E' : '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = 10 + (idx / (pts.length - 1)) * (w - 20);
        const y = h - 18 - ((p - min) / sp) * (h - 62);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText(`${snap?.symbol ?? 'N/D'} ${snap?.price ?? '---'}`, 10, 44);
  } else if (kind === 'mql5') {
    ctx.fillStyle = '#38BDF8';
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    const lines = [
      'int OnInit() {',
      '  if(ACCOUNT_TRADE_MODE',
      '    != MODE_DEMO) return;',
      '  ValidateSLTP(Symbol());',
      '  return(INIT_SUCCEEDED);',
      '}',
    ];
    lines.forEach((ln, i) => ctx.fillText(ln, 10, 46 + i * 16));
  } else if (kind === 'database') {
    ctx.fillStyle = '#93C5FD';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    trades.slice(0, 5).forEach((t, i) => {
      ctx.fillStyle = t.pnlEur >= 0 ? '#4ADE80' : '#F87171';
      ctx.fillText(`${t.ticketId} ${t.symbol} ${t.direction} ${t.pnlEur.toFixed(1)}€`, 8, 46 + i * 18);
    });
    if (trades.length === 0) ctx.fillText('0 posizioni DB', 10, 60);
  } else if (kind === 'news') {
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    news.slice(0, 4).forEach((n, i) => {
      ctx.fillStyle = n.riskImpact === 'ALTO' ? '#FCA5A5' : '#CBD5E1';
      ctx.fillText(`• ${n.title.slice(0, 28)}`, 8, 46 + i * 22);
    });
  } else if (kind === 'backtest') {
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(10, 96, 30, 32);
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(50, 74, 30, 54);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(90, 86, 30, 42);
    ctx.fillStyle = '#A78BFA';
    ctx.fillRect(130, 60, 30, 68);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText('IS 60% / OOS 40% · MC200', 10, 44);
  } else {
    // quant / ai
    const st = studies[0];
    ctx.fillStyle = '#7DD3FC';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(`Studi reali: ${studies.length}`, 10, 46);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText((st?.title ?? 'arXiv q-fin / GitHub').slice(0, 26), 10, 68);
    ctx.fillStyle = '#4ADE80';
    ctx.fillText('Memory 6-layer ACTIVE', 10, 92);
    ctx.fillStyle = '#F3D27A';
    ctx.fillText('30 Specialists Sync', 10, 114);
  }
}

export function drawResearchMatrixWall(
  canvas: HTMLCanvasElement,
  studies: StudyRecord[],
  markets: MarketSnapshot[],
  trades: PaperTrade[],
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#070e1c';
  ctx.fillRect(0, 0, w, h);

  const cols = 4;
  const rows = 2;
  const pad = 12;
  const cw = (w - pad * (cols + 1)) / cols;
  const ch = (h - pad * (rows + 1)) / rows;
  const kinds: MonitorAppKind[] = ['quant', 'ai', 'mql5', 'backtest', 'tradingview', 'database', 'news', 'mt5'];
  for (let i = 0; i < 8; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const sub = document.createElement('canvas');
    sub.width = 240;
    sub.height = 140;
    drawMonitorAppScreen(sub, kinds[i], markets, trades, studies, [], 'DEMO');
    ctx.drawImage(sub, pad + col * (cw + pad), pad + row * (ch + pad), cw, ch);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(pad + col * (cw + pad), pad + row * (ch + pad), cw, ch);
  }
}

export function makeResearchWhiteboardTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#edf2f7';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 376);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('RESEARCH PIPELINE · 30 AI', 24, 44);
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#1e3a8a';
  ['1. Studio Web/arXiv/GitHub', '2. SMC / ICT / Vol Profile', '3. Backtest OOS + Costs', '4. Walk-Forward + MC 200', '5. Risk & Audit Veto', '6. Paper → MT5 Demo'].forEach((t, i) => {
    ctx.fillText(t, 28, 88 + i * 32);
  });
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(28, 336);
  ctx.lineTo(130, 310);
  ctx.lineTo(220, 326);
  ctx.lineTo(360, 280);
  ctx.lineTo(476, 260);
  ctx.stroke();
  return setupTex(c, maxAniso);
}

export function drawCinemaScreen(
  canvas: HTMLCanvasElement,
  profitLounge: ProfitLoungeStatus | undefined,
  studiesCount: number,
  dialoguesCount: number,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0a1326');
  grad.addColorStop(0.5, '#192a4c');
  grad.addColorStop(1, '#2d1f14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Cinematic horizon glow
  const sun = ctx.createRadialGradient(w * 0.5, h * 0.62, 12, w * 0.5, h * 0.62, w * 0.45);
  sun.addColorStop(0, profitLounge?.unlocked ? 'rgba(243, 210, 122, 0.42)' : 'rgba(56, 189, 248, 0.28)');
  sun.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(243, 210, 122, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#F6D98B';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('THE PROFIT LOUNGE · CINEMA', w / 2, 58);

  const msg = profitLounge?.unlocked
    ? `ACCESSO SBLOCCATO · +${profitLounge.netClosedPnlEur.toFixed(2)} € netti verificati`
    : profitLounge?.reason ?? 'Solo dopo profitto netto positivo e zero violazioni di rischio';
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 20px system-ui, sans-serif';
  const words = msg.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > w - 80 && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, w / 2, 108 + i * 28));

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText(`STUDI: ${studiesCount} · COLLABORAZIONI: ${dialoguesCount} · REWARD CLUB`, w / 2, h - 28);
}

export function makeEarthHoloTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(4, 24, 52, 0.35)';
  ctx.fillRect(0, 0, 512, 256);

  // Lat/Lon wireframe grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  // Glowing continents
  ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
  const conts = [
    [100, 82, 54, 34],
    [138, 168, 28, 42],
    [258, 72, 46, 26],
    [270, 146, 38, 44],
    [358, 86, 72, 38],
    [422, 182, 32, 20],
  ];
  for (const [cx, cy, rx, ry] of conts) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  return setupTex(c, maxAniso);
}

// ---------- COMPOSITE 3D ARCHITECTURAL & FURNITURE BUILDERS ----------

export function buildGoldCrownMesh(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.25);
  shape.lineTo(-0.65, 0.35);
  shape.lineTo(-0.22, 0.04);
  shape.lineTo(0, 0.48);
  shape.lineTo(0.22, 0.04);
  shape.lineTo(0.65, 0.35);
  shape.lineTo(0.55, -0.25);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color: '#F3D27A',
    emissive: '#D4AF37',
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.92,
  });
  const body = new THREE.Mesh(geo, mat);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 0.08), mat);
  base.position.y = -0.34;
  g.add(body, base);
  g.scale.setScalar(scale);
  return g;
}

export function buildHolographicEarthGlobe(maxAniso: number): {
  group: THREE.Group;
  earth: THREE.Mesh;
  ring1: THREE.Mesh;
  ring2: THREE.Mesh;
} {
  const group = new THREE.Group();
  const pedMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25, metalness: 0.78 });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.85 });

  // Multi-tier glowing circular podium
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.22, 48), pedMat);
  tier1.position.y = 0.11;
  const ringLed1 = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.045, 10, 48), glowMat);
  ringLed1.rotation.x = Math.PI / 2;
  ringLed1.position.y = 0.22;

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 0.26, 40), pedMat);
  tier2.position.y = 0.35;
  const ringLed2 = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.04, 10, 40), glowMat);
  ringLed2.rotation.x = Math.PI / 2;
  ringLed2.position.y = 0.48;

  // Holographic Earth sphere
  const earthTex = makeEarthHoloTexture(maxAniso);
  const earthMat = new THREE.MeshStandardMaterial({
    map: earthTex,
    color: '#7DD3FC',
    emissive: '#0EA5E9',
    emissiveMap: earthTex,
    emissiveIntensity: 1.45,
    transparent: true,
    opacity: 0.9,
    roughness: 0.18,
    metalness: 0.2,
    depthWrite: false,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1.22, 32, 24), earthMat);
  earth.position.y = 1.92;

  // Glowing core sphere inside Earth
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 20, 16),
    new THREE.MeshBasicMaterial({ color: '#0284C7', transparent: true, opacity: 0.26 }),
  );
  core.position.y = 1.92;

  // Orbital rings
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.62, 0.028, 10, 56),
    new THREE.MeshBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.72 }),
  );
  ring1.position.y = 1.92;
  ring1.rotation.x = Math.PI / 2.25;

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.88, 0.022, 8, 56),
    new THREE.MeshBasicMaterial({ color: '#F3D27A', transparent: true, opacity: 0.58 }),
  );
  ring2.position.y = 1.92;
  ring2.rotation.x = Math.PI / 3.1;
  ring2.rotation.y = Math.PI / 5;

  group.add(tier1, ringLed1, tier2, ringLed2, core, earth, ring1, ring2);
  return { group, earth, ring1, ring2 };
}

export function buildBilliardPoolTable(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#2e1d13', roughness: 0.36, metalness: 0.14 });
  const feltMat = new THREE.MeshStandardMaterial({ color: '#0f5c43', roughness: 0.88, metalness: 0.0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#D4AF37', roughness: 0.24, metalness: 0.92 });

  // 4 carved legs
  [[-1.8, -0.82], [1.8, -0.82], [-1.8, 0.82], [1.8, 0.82]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.72, 12), woodMat);
    leg.position.set(lx, 0.36, lz);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.06, 12), brassMat);
    foot.position.set(lx, 0.03, lz);
    g.add(leg, foot);
  });

  // Main body + felt playing surface
  const apron = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 2.15), woodMat);
  apron.position.y = 0.74;
  apron.castShadow = true;
  const felt = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.04, 1.82), feltMat);
  felt.position.y = 0.89;

  // Rails
  const railN = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.12, 0.18), woodMat);
  railN.position.set(0, 0.92, -1.0);
  const railS = railN.clone();
  railS.position.z = 1.0;
  const railW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 1.82), woodMat);
  railW.position.set(-2.05, 0.92, 0);
  const railE = railW.clone();
  railE.position.x = 2.05;

  // 6 brass pockets
  const pGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12);
  [[-1.92, -0.88], [0, -0.92], [1.92, -0.88], [-1.92, 0.88], [0, 0.92], [1.92, 0.88]].forEach(([px, pz]) => {
    const pocket = new THREE.Mesh(pGeo, brassMat);
    pocket.position.set(px, 0.95, pz);
    g.add(pocket);
  });

  // Colorful billiard balls triangle rack
  const ballColors = ['#FFFFFF', '#F59E0B', '#2563EB', '#DC2626', '#7C3AED', '#10B981', '#111827'];
  const bGeo = new THREE.SphereGeometry(0.052, 10, 10);
  const cueBall = new THREE.Mesh(bGeo, new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.15 }));
  cueBall.position.set(-1.1, 0.955, 0.02);
  g.add(cueBall);
  let idx = 1;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col <= row; col++) {
      const b = new THREE.Mesh(bGeo, new THREE.MeshStandardMaterial({ color: ballColors[idx % ballColors.length], roughness: 0.15 }));
      b.position.set(0.85 + row * 0.1, 0.955, (col - row / 2) * 0.11);
      g.add(b);
      idx++;
    }
  }

  g.add(apron, felt, railN, railS, railW, railE);
  return g;
}

export function buildCurvedSectionalSofa(): THREE.Group {
  const g = new THREE.Group();
  const taupeMat = new THREE.MeshStandardMaterial({ color: '#7e7064', roughness: 0.82, metalness: 0.04 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#5c5147', roughness: 0.86, metalness: 0.02 });
  const baseMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.35, metalness: 0.6 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#C9A23B', roughness: 0.28, metalness: 0.88 });

  const segments = 9;
  const radius = 2.42;
  for (let i = 0; i < segments; i++) {
    const angle = -Math.PI * 0.94 + (i / (segments - 1)) * (Math.PI * 1.18);
    const seg = new THREE.Group();
    seg.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    seg.rotation.y = -angle - Math.PI / 2;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.13, 0.98), baseMat);
    plinth.position.y = 0.065;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.27, 0.94), taupeMat);
    seat.position.y = 0.27;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 0.24), accentMat);
    back.position.set(0, 0.6, -0.37);
    back.castShadow = true;
    seg.add(plinth, seat, back);
    if (i % 2 === 1) {
      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.3, 0.11),
        i === 3 || i === 5 ? goldMat : accentMat,
      );
      pillow.position.set(0, 0.54, -0.2);
      pillow.rotation.x = -0.24;
      pillow.rotation.z = i === 3 ? 0.12 : -0.1;
      seg.add(pillow);
    }
    g.add(seg);
  }

  // Round dark marble coffee table with glowing golden centerpiece
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.08, 32), new THREE.MeshStandardMaterial({ color: '#151922', roughness: 0.18, metalness: 0.3 }));
  tableTop.position.set(0, 0.44, 0.3);
  const tableRim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.025, 10, 32), goldMat);
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.set(0, 0.44, 0.3);
  const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.4, 24), baseMat);
  tableBase.position.set(0, 0.2, 0.3);
  const candle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.24, 12),
    new THREE.MeshBasicMaterial({ color: '#FDE68A' }),
  );
  candle.position.set(0, 0.6, 0.3);
  g.add(tableTop, tableRim, tableBase, candle);
  return g;
}

export function buildBacklitBookshelf(width: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#2b1e16', roughness: 0.45, metalness: 0.15 });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });

  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.12), woodMat);
  back.position.set(0, height / 2, -0.24);
  g.add(back);

  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, height, 0.56), woodMat);
  sideL.position.set(-width / 2 + 0.06, height / 2, 0);
  const sideR = sideL.clone();
  sideR.position.x = width / 2 - 0.06;
  g.add(sideL, sideR);

  const rows = 5;
  const bookPalette = ['#1e3a5f', '#7c2d12', '#1f2937', '#92400e', '#0f4c5c', '#581c87', '#d4af37', '#e7e5e4'];
  for (let r = 0; r <= rows; r++) {
    const sy = 0.22 + (r / rows) * (height - 0.4);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.56), woodMat);
    shelf.position.set(0, sy, 0);
    g.add(shelf);
    if (r < rows) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.28, 0.02, 0.04), ledMat);
      strip.position.set(0, sy + 0.52, -0.14);
      g.add(strip);
      const count = Math.floor((width - 0.4) / 0.18);
      for (let b = 0; b < count; b++) {
        const bw = 0.08 + ((b * 7 + r * 3) % 5) * 0.014;
        const bh = 0.34 + ((b * 11 + r * 5) % 4) * 0.045;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, 0.32),
          new THREE.MeshStandardMaterial({ color: bookPalette[(b + r * 3) % bookPalette.length], roughness: 0.65 }),
        );
        book.position.set(-width / 2 + 0.26 + b * ((width - 0.5) / count), sy + 0.03 + bh / 2, 0.02);
        g.add(book);
      }
    }
  }
  return g;
}

export function buildPottedTropicalPlant(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.35, metalness: 0.45 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#B89232', roughness: 0.28, metalness: 0.88 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#134429', roughness: 0.62, metalness: 0.04, side: THREE.DoubleSide });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.62, 16), potMat);
  pot.position.y = 0.31;
  pot.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 8, 16), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.61;
  g.add(pot, rim);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.85, 6), leafMat);
    stem.position.set(Math.cos(a) * 0.14, 0.96, Math.sin(a) * 0.14);
    stem.rotation.z = -Math.cos(a) * 0.38;
    stem.rotation.x = Math.sin(a) * 0.38;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), leafMat);
    leaf.scale.set(1.55, 0.18, 0.62);
    leaf.position.set(Math.cos(a) * 0.36, 1.32 + (i % 2) * 0.16, Math.sin(a) * 0.36);
    leaf.rotation.y = -a;
    leaf.rotation.z = -0.35;
    g.add(stem, leaf);
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildBistroTableSet(): THREE.Group {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: '#1a1f28', roughness: 0.2, metalness: 0.3 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#D4AF37', roughness: 0.24, metalness: 0.9 });
  const chairMat = new THREE.MeshStandardMaterial({ color: '#3b332d', roughness: 0.72 });

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 24), marbleMat);
  top.position.y = 0.74;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.015, 8, 24), goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.74;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.72, 10), goldMat);
  pole.position.y = 0.36;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 16), goldMat);
  base.position.y = 0.02;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 10), new THREE.MeshBasicMaterial({ color: '#FDE68A' }));
  lamp.position.y = 0.85;
  g.add(top, rim, pole, base, lamp);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const ch = new THREE.Group();
    ch.position.set(Math.cos(a) * 0.88, 0, Math.sin(a) * 0.88);
    ch.rotation.y = -a + Math.PI / 2;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.08, 14), chairMat);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.07), chairMat);
    back.position.set(0, 0.64, -0.2);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.12, 0.44, 10), goldMat);
    leg.position.y = 0.22;
    ch.add(seat, back, leg);
    g.add(ch);
  }
  return g;
}

export function buildExecutiveChair(): THREE.Group {
  const g = new THREE.Group();
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.44, metalness: 0.14 });
  const stitchMat = new THREE.MeshStandardMaterial({ color: '#2b3240', roughness: 0.65, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.2, metalness: 0.9 });

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.36, 10), chromeMat);
  stem.position.y = 0.24;
  g.add(stem);
  // 5-star wheeled executive base
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.026, 0.3), chromeMat);
    arm.position.set(Math.sin(a) * 0.14, 0.06, Math.cos(a) * 0.14);
    arm.rotation.y = a;
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 8), leatherMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.28, 0.028, Math.cos(a) * 0.28);
    g.add(arm, wheel);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.085, 0.5), leatherMat);
  seat.position.y = 0.46;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.64, 0.075), leatherMat);
  back.position.set(0, 0.81, -0.22);
  back.rotation.x = -0.06;
  const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.025), stitchMat);
  bolster.position.set(0, 0.78, -0.175);
  bolster.rotation.x = -0.06;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.07), leatherMat);
  head.position.set(0, 1.19, -0.24);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.34), leatherMat);
  armL.position.set(-0.27, 0.64, -0.02);
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.035), chromeMat);
  postL.position.set(-0.27, 0.54, -0.05);
  const armR = armL.clone();
  armR.position.x = 0.27;
  const postR = postL.clone();
  postR.position.x = 0.27;
  g.add(seat, back, bolster, head, armL, postL, armR, postR);
  return g;
}

export function buildPanoramicAquarium(): {
  group: THREE.Group;
  fish: Array<{ mesh: THREE.Mesh; speed: number; phase: number; baseY: number; minX: number; maxX: number }>;
} {
  const group = new THREE.Group();
  const cabinetMat = new THREE.MeshStandardMaterial({ color: '#12161f', roughness: 0.32, metalness: 0.55 });
  const waterMat = new THREE.MeshBasicMaterial({ color: '#0369A1', transparent: true, opacity: 0.68 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#D4AF37', roughness: 0.25, metalness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.88, 5.4), cabinetMat);
  base.position.y = 0.44;
  const water = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.85, 5.05), waterMat);
  water.position.y = 1.8;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 1.92, 5.18),
    new THREE.MeshBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.18, depthWrite: false }),
  );
  glass.position.y = 1.8;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 5.46), cabinetMat);
  cap.position.y = 2.82;
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 5.1), new THREE.MeshBasicMaterial({ color: '#7DD3FC' }));
  led.position.set(0.32, 2.74, 0);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 5.42), frameMat);
  trim.position.y = 0.9;

  group.add(base, water, glass, cap, led, trim);

  // Coral floor rocks
  for (let i = 0; i < 6; i++) {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.24 + (i % 3) * 0.08, 0),
      new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#78350f' : '#1e3a5f', roughness: 0.88 }),
    );
    rock.position.set((i % 2 === 0 ? -0.08 : 0.08), 1.02, -2.0 + i * 0.8);
    group.add(rock);
  }

  // Sleek elongated tropical swimming fish with tail fins
  const fishPalette = ['#F97316', '#FACC15', '#38BDF8', '#FB7185', '#4ADE80', '#FDE047', '#F59E0B'];
  const fish: Array<{ mesh: THREE.Mesh; speed: number; phase: number; baseY: number; minX: number; maxX: number }> = [];
  for (let i = 0; i < 9; i++) {
    const fMat = new THREE.MeshBasicMaterial({ color: fishPalette[i % fishPalette.length] });
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), fMat);
    f.scale.set(0.45, 0.72, 1.85);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 4), fMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.14;
    tail.scale.set(0.35, 1, 1);
    f.add(tail);
    const baseY = 1.25 + (i % 4) * 0.34;
    f.position.set((i % 2 === 0 ? -0.14 : 0.14), baseY, -1.8 + (i * 0.45));
    group.add(f);
    fish.push({ mesh: f, speed: 0.45 + (i % 3) * 0.2, phase: i * 0.9, baseY, minX: -2.15, maxX: 2.15 });
  }
  return { group, fish };
}

export function buildNightCitySkyline(): THREE.Group {
  const g = new THREE.Group();
  // Procedural glowing skyscraper window texture
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 128;
  wCanvas.height = 256;
  const wCtx = wCanvas.getContext('2d');
  if (wCtx) {
    wCtx.fillStyle = '#090e18';
    wCtx.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 248; y += 12) {
      for (let x = 8; x < 120; x += 14) {
        const hash = (x * 37 + y * 17) % 13;
        if (hash < 4) {
          wCtx.fillStyle = hash === 0 ? 'rgba(253,230,138,0.68)' : hash === 1 ? 'rgba(56,189,248,0.48)' : 'rgba(226,232,240,0.34)';
          wCtx.fillRect(x, y, 8, 5);
        } else {
          wCtx.fillStyle = 'rgba(30,41,59,0.4)';
          wCtx.fillRect(x, y, 8, 5);
        }
      }
    }
  }
  const winTex = new THREE.CanvasTexture(wCanvas);
  winTex.colorSpace = THREE.SRGBColorSpace;
  winTex.wrapS = THREE.RepeatWrapping;
  winTex.wrapT = THREE.RepeatWrapping;

  const towerMat = new THREE.MeshStandardMaterial({
    color: '#0d1422',
    map: winTex,
    emissive: '#ffffff',
    emissiveMap: winTex,
    emissiveIntensity: 0.42,
    roughness: 0.58,
    metalness: 0.35,
  });

  const specs: Array<[number, number, number, number, number]> = [
    [-26, -24, 6, 18, 6],
    [-16, -26, 7, 24, 6],
    [-6, -28, 8, 28, 6],
    [6, -27, 7, 21, 7],
    [18, -25, 8, 30, 6],
    [28, -22, 6, 22, 6],
    [-29, -4, 6, 16, 10],
    [29, -2, 6, 20, 12],
  ];
  specs.forEach(([x, z, w, h, d]) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
    t.position.set(x, h / 2 - 12, z);
    g.add(t);
  });
  return g;
}
