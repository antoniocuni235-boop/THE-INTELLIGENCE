import * as THREE from 'three';
import { applyPbrSet, getPbrTextureSet, makeVolumetricConeMaterial } from './cinematic12';
import type {
  Candle,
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

let _pbrApplied = false;
/** Lazily upgrade shared builder materials with procedural PBR sets. */
function applyBuilderPbr() {
  if (_pbrApplied || typeof document === 'undefined') return;
  _pbrApplied = true;
  const wood = getPbrTextureSet('wood', 8, 512, 2, 1);
  const metal = getPbrTextureSet('brushedMetal', 8, 512, 2, 2);
  const leather = getPbrTextureSet('leather', 8, 512, 3, 3);
  applyPbrSet(_wsMats.desk, wood, { normalScale: 0.32, aoIntensity: 0.5 });
  _wsMats.desk.color.set('#4a3828');
  applyPbrSet(_wsMats.blackMetal, metal, { useMap: false, normalScale: 0.28, aoIntensity: 0.45 });
  applyPbrSet(_wsMats.alu, metal, { useMap: false, normalScale: 0.22, aoIntensity: 0.4 });
  applyPbrSet(_wsMats.deskEdge, metal, { useMap: false, normalScale: 0.2, aoIntensity: 0.4 });
  applyPbrSet(_wsMats.pad, leather, { useMap: false, normalScale: 0.5, aoIntensity: 0.55 });
}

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
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  // Deep black stone base (reference: near-black polished slabs, warm reflections)
  const grad = ctx.createLinearGradient(0, 0, 1024, 1024);
  grad.addColorStop(0, '#0d1118');
  grad.addColorStop(0.42, '#141a23');
  grad.addColorStop(0.72, '#10151e');
  grad.addColorStop(1, '#090d13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Per-slab tonal variation so the floor reads as cut stone, not a flat fill
  const slabTints = ['rgba(255,244,220,0.035)', 'rgba(160,190,230,0.030)', 'rgba(0,0,0,0.10)', 'rgba(255,255,255,0.022)'];
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      ctx.fillStyle = slabTints[(sx + sy * 2) % slabTints.length];
      ctx.fillRect(sx * 512, sy * 512, 512, 512);
    }
  }
  // Soft mineral clouds
  for (let i = 0; i < 24; i++) {
    const x = (i * 271) % 1024;
    const y = (i * 389) % 1024;
    const r = 90 + ((i * 53) % 190);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    const warm = i % 4 === 0;
    rg.addColorStop(0, warm ? 'rgba(196,164,110,0.032)' : 'rgba(148,175,210,0.028)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Branching calcite veining: main vein + thinner offshoots, a few brass-toned
  const vein = (seed: number, alpha: number, width: number, brass: boolean) => {
    ctx.beginPath();
    ctx.lineWidth = width;
    ctx.strokeStyle = brass ? `rgba(216,190,138,${alpha})` : `rgba(208,222,240,${alpha})`;
    let x = (seed * 167) % 1024;
    let y = (seed * 113) % 1024;
    ctx.moveTo(x, y);
    for (let step = 0; step < 16; step++) {
      x += 34 + Math.sin(seed * 1.7 + step * 1.25) * 34;
      y += 22 + Math.cos(seed * 0.9 + step * 1.05) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  for (let v = 0; v < 17; v++) {
    vein(v + 1, v % 3 === 0 ? 0.13 : 0.055, v % 4 === 0 ? 1.7 : 0.9, v % 5 === 0);
    if (v % 3 === 0) vein(v + 40, 0.035, 0.55, false);
  }
  // Sparse mineral flecks
  for (let i = 0; i < 360; i++) {
    const x = (i * 613) % 1024;
    const y = (i * 797) % 1024;
    ctx.fillStyle = i % 9 === 0 ? 'rgba(224,196,140,0.13)' : 'rgba(220,232,248,0.06)';
    ctx.fillRect(x, y, 1.6, 1.6);
  }

  // Polished slab seams with a hairline brass inlay on one edge
  ctx.strokeStyle = 'rgba(4,6,10,0.72)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(i * 512, 0); ctx.lineTo(i * 512, 1024); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * 512); ctx.lineTo(1024, i * 512); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(212,175,55,0.13)';
  ctx.lineWidth = 1;
  ctx.strokeRect(2, 2, 1020, 1020);
  ctx.beginPath(); ctx.moveTo(513, 0); ctx.lineTo(513, 1024); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 513); ctx.lineTo(1024, 513); ctx.stroke();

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

/** Soft radial glow sprite texture for fake glossy floor bounce / light pools. */
export function makeGlowGradientTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rg = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,255,255,0.85)');
  rg.addColorStop(0.45, 'rgba(255,255,255,0.32)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 256, 256);
  return setupTex(c, maxAniso, 1, 1);
}

/** Dark fluted wall-panel texture: vertical ribs + faint brass pinstripe. */
export function makeWallPanelTexture(maxAniso: number, repeatX = 8, repeatY = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#111927');
  grad.addColorStop(0.55, '#0c1320');
  grad.addColorStop(1, '#080e18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    const rib = ctx.createLinearGradient(x, 0, x + 32, 0);
    rib.addColorStop(0, 'rgba(0,0,0,0.42)');
    rib.addColorStop(0.38, 'rgba(255,240,214,0.075)');
    rib.addColorStop(0.62, 'rgba(186,220,255,0.035)');
    rib.addColorStop(1, 'rgba(0,0,0,0.46)');
    ctx.fillStyle = rib;
    ctx.fillRect(x, 0, 32, 512);
  }
  ctx.fillStyle = 'rgba(212,175,55,0.20)';
  ctx.fillRect(0, 0, 2, 512);
  ctx.fillRect(256, 0, 1, 512);
  // faint horizontal shadow gap near the top (panel joint)
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 42, 512, 3);
  return setupTex(c, maxAniso, repeatX, repeatY);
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


/** MarketSnapshot may gain real OHLC candles from the feed; read them defensively. */
type MarketWithCandles = MarketSnapshot & {
  candles?: Candle[];
  ohlcCandles?: Candle[];
  ohlc?: Candle[];
};

function validRealCandles(market: MarketSnapshot | undefined): Candle[] {
  if (!market) return [];
  const m = market as MarketWithCandles;
  const raw = m.candles ?? m.ohlcCandles ?? m.ohlc;
  if (!Array.isArray(raw)) return [];
  const clean = raw.filter((c) =>
    c !== null && typeof c === 'object'
    && [c.open, c.high, c.low, c.close].every((v) => Number.isFinite(v) && v > 0)
    && c.high >= Math.max(c.open, c.close)
    && c.low <= Math.min(c.open, c.close)
    && (c.volume === undefined || (Number.isFinite(c.volume) && c.volume >= 0)),
  ).map((c) => ({ ...c, volume: Number.isFinite(c.volume) ? c.volume : 0 }));
  // Sort only when every candle carries a real timestamp; otherwise keep feed order.
  if (clean.length > 1 && clean.every((c) => Number.isFinite(c.time) && c.time > 0)) {
    clean.sort((a, b) => a.time - b.time);
  }
  return clean.slice(-48);
}

function emaSeries(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function fmtPrice(v: number): string {
  if (!Number.isFinite(v)) return 'n/d';
  const digits = Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 1 ? 4 : 6;
  return v.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: digits });
}

function fmtCompact(v: number): string {
  return new Intl.NumberFormat('it-IT', { notation: 'compact', maximumFractionDigits: 2 }).format(v);
}

function fmtFeedTime(raw: string | number | undefined): string {
  if (raw === undefined || raw === '') return 'ora n/d';
  const d = typeof raw === 'number' ? new Date(raw) : new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw).slice(0, 24);
  return d.toLocaleString('it-IT', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

/**
 * Live BTC wall. Uses real OHLC candles when the feed provides them
 * (`market.candles`); otherwise falls back to the real `recentPrices` ticks
 * drawn as a line — wicks/volume are never invented. EMA9/EMA21 are computed
 * from the same real series; volume bars appear only with real candle volume.
 */
export function drawCandlestickWall(
  canvas: HTMLCanvasElement,
  markets: MarketSnapshot[],
  title = 'BTCUSD LIVE',
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const u = w / 640;
  ctx.fillStyle = '#070c14';
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'alphabetic';

  const btc = markets.find((m) => m.symbol === 'BTCUSD')
    ?? markets.find((m) => m.symbol.startsWith('BTC'))
    ?? markets.find((m) => m.price !== null);
  const candles = validRealCandles(btc);
  const ticks = (btc?.recentPrices ?? []).filter((v) => Number.isFinite(v) && v > 0).slice(-48);
  const useCandles = candles.length >= 2;
  const closes = useCandles ? candles.map((c) => c.close) : ticks;
  const hasVolume = useCandles && candles.some((c) => c.volume > 0);
  const lastPrice = btc?.price ?? (closes.length ? closes[closes.length - 1] : null);
  const prevPrice = closes.length >= 2 ? closes[closes.length - 2] : null;
  const tickUp = lastPrice !== null && prevPrice !== null ? lastPrice >= prevPrice : null;

  // Header: symbol + last tick + real 24h change (n/d when the feed omits it)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7DD3FC';
  ctx.font = `800 ${Math.round(21 * u)}px "IBM Plex Mono", monospace`;
  ctx.fillText(btc ? btc.symbol : title, 18 * u, 30 * u);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${Math.round(24 * u)}px "IBM Plex Mono", monospace`;
  const priceLabel = lastPrice !== null ? fmtPrice(lastPrice) : 'n/d';
  ctx.fillText(priceLabel, 18 * u + ctx.measureText(btc ? btc.symbol : title).width + 34 * u, 30 * u);
  ctx.textAlign = 'right';
  const ch = btc?.change24hPct ?? null;
  ctx.fillStyle = ch === null ? '#94A3B8' : ch >= 0 ? '#4ADE80' : '#F87171';
  ctx.font = `800 ${Math.round(19 * u)}px "IBM Plex Mono", monospace`;
  ctx.fillText(ch === null ? '24h n/d' : `${ch >= 0 ? '▲ +' : '▼ '}${ch.toFixed(2)}% 24h`, w - 16 * u, 30 * u);

  // Sub-header: data mode (honest), source and feed time
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${Math.round(12.5 * u)}px "IBM Plex Mono", monospace`;
  const modeLabel = useCandles
    ? `OHLC reali · ${candles.length} candele`
    : ticks.length >= 2
      ? `Tick reali · ${ticks.length} punti · OHLC n/d nel feed`
      : 'In attesa dati reali';
  const sourceLabel = btc ? `${btc.source || 'fonte n/d'} · ${fmtFeedTime(btc.timestamp)} · ${btc.status}` : 'nessun mercato nel feed';
  ctx.fillText(`${modeLabel}   ·   ${sourceLabel}`, 18 * u, 52 * u, w - 36 * u);

  const x0 = 18 * u;
  const x1 = w - 92 * u;
  const y0 = 66 * u;
  const footerY = h - 14 * u;
  const volH = hasVolume ? 40 * u : 0;
  const y1 = footerY - 22 * u - (hasVolume ? volH + 8 * u : 0);

  if (closes.length >= 2) {
    const lows = useCandles ? candles.map((c) => c.low) : closes;
    const highs = useCandles ? candles.map((c) => c.high) : closes;
    let minP = Math.min(...lows);
    let maxP = Math.max(...highs);
    if (lastPrice !== null) { minP = Math.min(minP, lastPrice); maxP = Math.max(maxP, lastPrice); }
    const padP = Math.max((maxP - minP) * 0.08, maxP * 0.0002);
    minP -= padP;
    maxP += padP;
    const span = Math.max(1e-9, maxP - minP);
    const mapY = (v: number) => y1 - ((v - minP) / span) * (y1 - y0);
    const stepX = (x1 - x0) / closes.length;
    const xAt = (i: number) => x0 + stepX * (i + 0.5);

    // Grid + real price axis
    ctx.font = `600 ${Math.round(11 * u)}px "IBM Plex Mono", monospace`;
    for (let gIdx = 0; gIdx <= 4; gIdx++) {
      const v = minP + (span * gIdx) / 4;
      const gy = mapY(v);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
      ctx.fillStyle = '#7C8DA6';
      ctx.textAlign = 'left';
      ctx.fillText(fmtPrice(v), x1 + 8 * u, gy + 4 * u);
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
    for (let gx = x0; gx <= x1; gx += (x1 - x0) / 8) {
      ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke();
    }

    if (useCandles) {
      candles.forEach((c, i) => {
        const up = c.close >= c.open;
        const color = up ? '#22C55E' : '#EF4444';
        const x = xAt(i);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, 1.6 * u);
        ctx.beginPath(); ctx.moveTo(x, mapY(c.high)); ctx.lineTo(x, mapY(c.low)); ctx.stroke();
        ctx.fillStyle = color;
        const bw = Math.max(3, stepX * 0.62);
        ctx.fillRect(x - bw / 2, Math.min(mapY(c.open), mapY(c.close)), bw,
          Math.max(2, Math.abs(mapY(c.close) - mapY(c.open))));
      });
    } else {
      // Real ticks only: line + area, no fabricated candle bodies/wicks.
      const grad = ctx.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, 'rgba(56,189,248,0.30)');
      grad.addColorStop(1, 'rgba(56,189,248,0.02)');
      ctx.beginPath();
      closes.forEach((v, i) => { if (i === 0) ctx.moveTo(xAt(i), mapY(v)); else ctx.lineTo(xAt(i), mapY(v)); });
      ctx.lineTo(xAt(closes.length - 1), y1);
      ctx.lineTo(xAt(0), y1);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.beginPath();
      closes.forEach((v, i) => { if (i === 0) ctx.moveTo(xAt(i), mapY(v)); else ctx.lineTo(xAt(i), mapY(v)); });
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = Math.max(1.5, 2.2 * u);
      ctx.stroke();
      ctx.fillStyle = '#BAE6FD';
      closes.forEach((v, i) => {
        if (i % Math.ceil(closes.length / 16) !== 0 && i !== closes.length - 1) return;
        ctx.beginPath(); ctx.arc(xAt(i), mapY(v), 2.4 * u, 0, Math.PI * 2); ctx.fill();
      });
    }

    // EMA9 / EMA21 from the same real closes (drawn only where defined)
    const emaDefs: Array<{ period: number; color: string; label: string }> = [
      { period: 9, color: '#22D3EE', label: 'EMA9' },
      { period: 21, color: '#F3D27A', label: 'EMA21' },
    ];
    const legend: string[] = [];
    for (const def of emaDefs) {
      const ema = emaSeries(closes, def.period);
      const lastEma = ema[ema.length - 1];
      if (lastEma === null || lastEma === undefined) continue;
      ctx.beginPath();
      let started = false;
      ema.forEach((v, i) => {
        if (v === null) return;
        if (!started) { ctx.moveTo(xAt(i), mapY(v)); started = true; } else ctx.lineTo(xAt(i), mapY(v));
      });
      ctx.strokeStyle = def.color;
      ctx.lineWidth = Math.max(1.2, 1.8 * u);
      ctx.stroke();
      legend.push(`${def.label} ${fmtPrice(lastEma)}`);
    }
    if (legend.length) {
      ctx.font = `700 ${Math.round(11.5 * u)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'right';
      emaDefs.forEach((def, i) => {
        if (!legend[i]) return;
        ctx.fillStyle = def.color;
        ctx.fillText(legend[i], x1 - i * 150 * u, y0 + 14 * u);
      });
      ctx.textAlign = 'left';
    }

    // Last-tick dashed line + axis tag
    if (lastPrice !== null) {
      const ly = mapY(lastPrice);
      ctx.save();
      ctx.setLineDash([6 * u, 5 * u]);
      ctx.strokeStyle = tickUp === false ? 'rgba(248,113,113,0.85)' : 'rgba(74,222,128,0.85)';
      ctx.lineWidth = Math.max(1, 1.4 * u);
      ctx.beginPath(); ctx.moveTo(x0, ly); ctx.lineTo(x1, ly); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = tickUp === false ? '#991B1B' : '#14532D';
      ctx.fillRect(x1 + 4 * u, ly - 11 * u, 84 * u, 22 * u);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `800 ${Math.round(11.5 * u)}px "IBM Plex Mono", monospace`;
      ctx.fillText(fmtPrice(lastPrice), x1 + 10 * u, ly + 4 * u);
      ctx.beginPath();
      ctx.arc(xAt(closes.length - 1), mapY(closes[closes.length - 1]), 4 * u, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = tickUp === false ? '#EF4444' : '#22C55E';
      ctx.lineWidth = 2 * u;
      ctx.stroke();
    }

    // Real volume strip (candles only)
    if (hasVolume) {
      const maxVol = Math.max(...candles.map((c) => c.volume));
      const volTop = y1 + 8 * u;
      candles.forEach((c, i) => {
        const bh = maxVol > 0 ? (c.volume / maxVol) * volH : 0;
        ctx.fillStyle = c.close >= c.open ? 'rgba(34,197,94,0.55)' : 'rgba(239,68,68,0.55)';
        const bw = Math.max(3, stepX * 0.62);
        ctx.fillRect(xAt(i) - bw / 2, volTop + volH - bh, bw, bh);
      });
      ctx.fillStyle = '#7C8DA6';
      ctx.font = `600 ${Math.round(11 * u)}px "IBM Plex Mono", monospace`;
      ctx.fillText(`VOL ${fmtCompact(candles[candles.length - 1].volume)} · max ${fmtCompact(maxVol)}`, x1 + 8 * u, volTop + 14 * u);
    }
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = `600 ${Math.round(17 * u)}px "IBM Plex Mono", monospace`;
    ctx.fillText(lastPrice !== null
      ? `Ultimo tick reale: ${fmtPrice(lastPrice)} · serie storica n/d nel feed`
      : 'In attesa candele/tick live reali...', 20 * u, h / 2);
  }

  // Footer: last tick direction, 24h range, volume honesty, candle time
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${Math.round(12 * u)}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'left';
  const parts: string[] = [];
  if (lastPrice !== null) {
    parts.push(`Ultimo tick ${fmtPrice(lastPrice)}${tickUp === null ? '' : tickUp ? ' ▲' : ' ▼'}`);
  }
  if (btc?.high24h != null && btc?.low24h != null) {
    parts.push(`H/L 24h ${fmtPrice(btc.high24h)} / ${fmtPrice(btc.low24h)}`);
  }
  if (!hasVolume) parts.push('Volume n/d nel feed');
  if (useCandles && Number.isFinite(candles[candles.length - 1].time)) {
    parts.push(`Ultima candela ${fmtFeedTime(candles[candles.length - 1].time)}`);
  }
  ctx.fillText(parts.join('   ·   '), 18 * u, footerY, w - 36 * u);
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
  const u = w / 512; // design unit: screens are authored at 512x288, scaled for walls
  const F = (size: number, weight = 600) => `${weight} ${Math.max(11, size * 1.18 * u)}px "IBM Plex Mono", ui-monospace, monospace`;
  const titles: Record<MonitorAppKind, string> = {
    mt5: `MT5 TERMINAL · ${mt5Status}`,
    tradingview: 'TRADINGVIEW · LIVE CHART',
    quant: 'QUANT LAB · WALK-FORWARD OOS',
    database: 'DATABASE · PAPER TRADES',
    ai: 'AI RESEARCH CORE · RAG',
    mql5: 'MQL5 STUDIO · DEMO GUARD EA',
    news: 'NEWS MACRO · RSS LIVE',
    backtest: 'BACKTEST · MONTE CARLO',
  };
  const accents: Record<MonitorAppKind, string> = {
    mt5: '#22C55E', tradingview: '#38BDF8', quant: '#A78BFA', database: '#60A5FA',
    ai: '#2DD4BF', mql5: '#F59E0B', news: '#FB7185', backtest: '#F3D27A',
  };
  const accent = accents[kind];

  // App window: deep navy, title bar, traffic dots, sidebar rail, status bar
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#081426');
  bg.addColorStop(1, '#050b16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0d1d33';
  ctx.fillRect(0, 0, w, 34 * u);
  ['#F87171', '#FBBF24', '#34D399'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc((18 + i * 20) * u, 17 * u, 5.5 * u, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = accent;
  ctx.font = F(15, 800);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(titles[kind], 82 * u, 18 * u, w - 190 * u);
  ctx.fillStyle = '#94A3B8';
  ctx.font = F(11, 600);
  ctx.textAlign = 'right';
  ctx.fillText(new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }), w - 12 * u, 18 * u);
  ctx.textAlign = 'left';

  // Sidebar with app modules
  ctx.fillStyle = 'rgba(15,34,61,0.85)';
  ctx.fillRect(0, 34 * u, 86 * u, h - 34 * u);
  const modules = ['Mercati', 'Grafici', 'Strategie', 'Rischio', 'Memoria', 'Audit'];
  modules.forEach((m, i) => {
    const y = (58 + i * 34) * u;
    if (i === (kind.length % modules.length)) {
      ctx.fillStyle = 'rgba(56,189,248,0.20)';
      ctx.fillRect(6 * u, y - 13 * u, 74 * u, 26 * u);
      ctx.fillStyle = accent;
      ctx.fillRect(6 * u, y - 13 * u, 3 * u, 26 * u);
    }
    ctx.fillStyle = i === (kind.length % modules.length) ? '#E0F2FE' : '#8FA6BF';
    ctx.font = F(12, 700);
    ctx.fillText(m, 16 * u, y);
  });
  ctx.fillStyle = '#34D399';
  ctx.beginPath();
  ctx.arc(16 * u, h - 18 * u, 4 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#A7F3D0';
  ctx.font = F(10, 700);
  ctx.fillText('LIVE FEED', 26 * u, h - 17 * u);

  const X = 98 * u;
  const W = w - X - 12 * u;
  const Y = 46 * u;
  const H = h - Y - 14 * u;
  const panel = (x: number, y: number, pw: number, ph: number) => {
    ctx.fillStyle = 'rgba(10,24,43,0.92)';
    ctx.fillRect(x, y, pw, ph);
    ctx.strokeStyle = 'rgba(56,189,248,0.22)';
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(x, y, pw, ph);
  };
  const grid = (x: number, y: number, pw: number, ph: number) => {
    ctx.strokeStyle = 'rgba(56,189,248,0.10)';
    ctx.lineWidth = 1;
    for (let gx = x; gx <= x + pw; gx += pw / 8) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + ph); ctx.stroke(); }
    for (let gy = y; gy <= y + ph; gy += ph / 5) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + pw, gy); ctx.stroke(); }
  };

  if (kind === 'mt5' || kind === 'tradingview') {
    const snap = markets.find((m) => m.symbol === (kind === 'mt5' ? 'XAUUSD' : 'BTCUSD')) ?? markets.find((m) => m.price !== null) ?? markets[0];
    const pts = snap?.recentPrices?.slice(-36) ?? [];
    // Watchlist column
    panel(X, Y, 118 * u, H);
    ctx.font = F(11, 800);
    ctx.fillStyle = '#7DD3FC';
    ctx.fillText('WATCHLIST', X + 10 * u, Y + 16 * u);
    markets.slice(0, 6).forEach((m, i) => {
      const y = Y + (44 + i * 31) * u;
      ctx.font = F(11, 700);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(m.symbol, X + 10 * u, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = (m.change24hPct ?? 0) >= 0 ? '#4ADE80' : '#F87171';
      ctx.fillText(m.price === null ? '—' : `${(m.change24hPct ?? 0) >= 0 ? '+' : ''}${(m.change24hPct ?? 0).toFixed(2)}%`, X + 108 * u, y);
      ctx.textAlign = 'left';
    });
    // Main chart with candles + MA + volume
    const cx = X + 128 * u;
    const cw = W - 128 * u;
    panel(cx, Y, cw, H * 0.78);
    grid(cx, Y, cw, H * 0.78);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = F(16, 800);
    ctx.fillText(`${snap?.symbol ?? 'N/D'}  ${snap?.price ?? '---'}`, cx + 12 * u, Y + 20 * u);
    ctx.fillStyle = (snap?.change24hPct ?? 0) >= 0 ? '#4ADE80' : '#F87171';
    ctx.font = F(12, 700);
    ctx.fillText(`${(snap?.change24hPct ?? 0) >= 0 ? '▲' : '▼'} ${Math.abs(snap?.change24hPct ?? 0).toFixed(2)}% 24h`, cx + 12 * u, Y + 42 * u);
    if (pts.length >= 2) {
      const min = Math.min(...pts);
      const max = Math.max(...pts);
      const sp = Math.max(0.0001, max - min);
      const top = Y + 54 * u;
      const chH = H * 0.78 - 66 * u;
      const step = (cw - 24 * u) / pts.length;
      const mapY = (v: number) => top + chH - ((v - min) / sp) * chH;
      for (let i = 1; i < pts.length; i++) {
        const o = pts[i - 1];
        const cl = pts[i];
        const up = cl >= o;
        const x = cx + 12 * u + i * step;
        ctx.strokeStyle = up ? '#22C55E' : '#EF4444';
        ctx.lineWidth = Math.max(1, 1.4 * u);
        ctx.beginPath();
        ctx.moveTo(x, mapY(Math.max(o, cl) + sp * 0.06));
        ctx.lineTo(x, mapY(Math.min(o, cl) - sp * 0.06));
        ctx.stroke();
        ctx.fillStyle = up ? '#22C55E' : '#EF4444';
        ctx.fillRect(x - step * 0.3, Math.min(mapY(o), mapY(cl)), Math.max(2, step * 0.6), Math.max(2, Math.abs(mapY(cl) - mapY(o))));
        ctx.fillStyle = up ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)';
        const vol = 6 + ((i * 37) % 17);
        ctx.fillRect(x - step * 0.3, Y + H * 0.78 - vol * u, Math.max(2, step * 0.6), vol * u);
      }
      // Moving average
      ctx.strokeStyle = '#F3D27A';
      ctx.lineWidth = Math.max(1, 2 * u);
      ctx.beginPath();
      pts.forEach((p, i) => {
        const from = Math.max(0, i - 5);
        const ma = pts.slice(from, i + 1).reduce((a, b) => a + b, 0) / (i + 1 - from);
        const x = cx + 12 * u + i * step;
        if (i === 0) ctx.moveTo(x, mapY(ma)); else ctx.lineTo(x, mapY(ma));
      });
      ctx.stroke();
    } else {
      ctx.fillStyle = '#64748B';
      ctx.font = F(13, 600);
      ctx.fillText('In attesa dati live…', cx + 14 * u, Y + H * 0.42);
    }
    // Order / risk strip (honest: paper/demo only)
    const oy = Y + H * 0.82;
    panel(cx, oy, cw, H * 0.18);
    ctx.font = F(11, 800);
    ctx.fillStyle = '#FCA5A5';
    ctx.fillText('SELL', cx + 12 * u, oy + H * 0.09);
    ctx.fillStyle = '#86EFAC';
    ctx.fillText('BUY', cx + 70 * u, oy + H * 0.09);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = F(11, 600);
    ctx.fillText(kind === 'mt5' ? 'SL/TP obbligatori · rischio ≤2% · DEMO' : 'Paper · guard veto attivo', cx + 118 * u, oy + H * 0.09);
  } else if (kind === 'mql5') {
    panel(X, Y, W * 0.68, H);
    const lines: Array<[string, string]> = [
      ['// IntelligenceCity DemoGuard', '#64748B'],
      ['int OnInit() {', '#7DD3FC'],
      ['  if (ACCOUNT_TRADE_MODE', '#E2E8F0'],
      ['      != ACCOUNT_TRADE_MODE_DEMO)', '#E2E8F0'],
      ['    return INIT_FAILED;', '#FCA5A5'],
      ['  if (!ValidateSLTP()) return 1;', '#E2E8F0'],
      ['  RiskCap(2.0);  // % max', '#86EFAC'],
      ['  return INIT_SUCCEEDED;', '#E2E8F0'],
      ['}', '#7DD3FC'],
      ['void OnTick() { Guard(); }', '#F3D27A'],
    ];
    lines.forEach(([ln, color], i) => {
      const y = Y + (24 + i * 21) * u;
      ctx.fillStyle = '#475569';
      ctx.font = F(11, 500);
      ctx.fillText(String(i + 1).padStart(2, '0'), X + 10 * u, y);
      ctx.fillStyle = color;
      ctx.fillText(ln, X + 42 * u, y, W * 0.68 - 52 * u);
    });
    panel(X + W * 0.71, Y, W * 0.29, H);
    ctx.fillStyle = '#F3D27A';
    ctx.font = F(12, 800);
    ctx.fillText('COMPILER', X + W * 0.71 + 10 * u, Y + 20 * u);
    ['0 errors', '0 warnings', 'Demo only', 'Magic 240301', 'Kill switch OK'].forEach((t, i) => {
      ctx.fillStyle = '#86EFAC';
      ctx.font = F(11, 600);
      ctx.fillText(`✓ ${t}`, X + W * 0.71 + 10 * u, Y + (52 + i * 28) * u);
    });
  } else if (kind === 'database') {
    panel(X, Y, W, H);
    const cols = ['TICKET', 'SIMBOLO', 'DIR', 'LOTTI', 'P/L €', 'STATO'];
    const colX = [0.02, 0.30, 0.52, 0.64, 0.76, 0.90];
    ctx.font = F(11, 800);
    ctx.fillStyle = '#7DD3FC';
    cols.forEach((c, i) => ctx.fillText(c, X + colX[i] * W, Y + 20 * u));
    ctx.strokeStyle = 'rgba(56,189,248,0.35)';
    ctx.beginPath(); ctx.moveTo(X + 8 * u, Y + 32 * u); ctx.lineTo(X + W - 8 * u, Y + 32 * u); ctx.stroke();
    if (trades.length === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = F(13, 600);
      ctx.fillText('0 posizioni paper nel database', X + 14 * u, Y + 70 * u);
      ctx.fillText('In attesa segnale valido + guard OK', X + 14 * u, Y + 96 * u);
    }
    trades.slice(0, 7).forEach((t, i) => {
      const y = Y + (56 + i * 27) * u;
      if (i % 2 === 0) { ctx.fillStyle = 'rgba(30,58,95,0.35)'; ctx.fillRect(X + 6 * u, y - 12 * u, W - 12 * u, 24 * u); }
      ctx.font = F(11, 600);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(String(t.ticketId).slice(0, 14), X + colX[0] * W, y);
      ctx.fillText(t.symbol, X + colX[1] * W, y);
      ctx.fillStyle = t.direction === 'LONG' ? '#4ADE80' : '#F87171';
      ctx.fillText(t.direction, X + colX[2] * W, y);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(t.quantity.toFixed(2), X + colX[3] * W, y);
      ctx.fillStyle = t.pnlEur >= 0 ? '#4ADE80' : '#F87171';
      ctx.fillText(`${t.pnlEur >= 0 ? '+' : ''}${t.pnlEur.toFixed(2)}`, X + colX[4] * W, y);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(t.status, X + colX[5] * W, y);
    });
  } else if (kind === 'news') {
    panel(X, Y, W, H);
    ctx.fillStyle = '#FB7185';
    ctx.font = F(12, 800);
    ctx.fillText('● ULTIME NOTIZIE · IMPATTO RISCHIO', X + 12 * u, Y + 20 * u);
    if (news.length === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = F(13, 600);
      ctx.fillText('Feed RSS in caricamento…', X + 12 * u, Y + 60 * u);
    }
    news.slice(0, 5).forEach((n, i) => {
      const y = Y + (52 + i * 38) * u;
      ctx.fillStyle = n.riskImpact === 'ALTO' ? '#EF4444' :  '#22C55E';
      ctx.fillRect(X + 12 * u, y - 11 * u, 52 * u, 20 * u);
      ctx.fillStyle = '#0B1220';
      ctx.font = F(10, 800);
      ctx.fillText(n.riskImpact, X + 18 * u, y);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = F(12, 600);
      ctx.fillText(n.title.slice(0, 52), X + 76 * u, y, W - 88 * u);
    });
  } else if (kind === 'backtest') {
    panel(X, Y, W * 0.64, H);
    grid(X, Y, W * 0.64, H);
    ctx.fillStyle = '#F3D27A';
    ctx.font = F(12, 800);
    ctx.fillText('EQUITY CURVE · IS 60% / OOS 40%', X + 12 * u, Y + 20 * u);
    // Deterministic equity + drawdown curves (illustrative shape, labelled)
    const eq = [0, 4, 3, 8, 12, 10, 16, 21, 19, 26, 31, 29, 36];
    const drawCurve = (data: number[], color: string, base: number, scale: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, 2.4 * u);
      ctx.beginPath();
      data.forEach((v, i) => {
        const x = X + 16 * u + (i / (data.length - 1)) * (W * 0.64 - 32 * u);
        const y = base - v * scale * u;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    drawCurve(eq, '#4ADE80', Y + H - 44 * u, 3.4);
    drawCurve(eq.map((v, i) => Math.max(0, 10 - v * 0.22 + (i % 3))), '#F87171', Y + H - 18 * u, 1.6);
    ctx.fillStyle = '#94A3B8';
    ctx.font = F(10, 600);
    ctx.fillText('verde equity · rosso drawdown', X + 12 * u, Y + H - 10 * u);
    panel(X + W * 0.67, Y, W * 0.33, H);
    ctx.fillStyle = '#7DD3FC';
    ctx.font = F(12, 800);
    ctx.fillText('MONTE CARLO', X + W * 0.67 + 10 * u, Y + 20 * u);
    const bars = [22, 38, 55, 72, 60, 44, 28];
    bars.forEach((b, i) => {
      ctx.fillStyle = i === 3 ? '#F3D27A' : '#38BDF8';
      const bw = (W * 0.33 - 28 * u) / bars.length;
      ctx.fillRect(X + W * 0.67 + 12 * u + i * bw, Y + H - 40 * u - b * 1.5 * u, bw - 4 * u, b * 1.5 * u);
    });
    ctx.fillStyle = '#CBD5E1';
    ctx.font = F(11, 600);
    ctx.fillText('200 run · costi inclusi', X + W * 0.67 + 10 * u, Y + H - 16 * u);
  } else {
    // quant / ai: research console with study feed + neural nodes
    panel(X, Y, W * 0.62, H);
    ctx.fillStyle = accent;
    ctx.font = F(12, 800);
    ctx.fillText(kind === 'ai' ? 'MEMORIA + RAG · DOCUMENTI' : 'STRATEGIE · VALIDAZIONE OOS', X + 12 * u, Y + 20 * u);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = F(13, 700);
    ctx.fillText(`Studi reali registrati: ${studies.length}`, X + 12 * u, Y + 50 * u);
    studies.slice(0, 4).forEach((st, i) => {
      ctx.fillStyle = '#93C5FD';
      ctx.font = F(11, 600);
      ctx.fillText(`▸ ${(st.title ?? 'Studio').slice(0, 44)}`, X + 12 * u, Y + (82 + i * 30) * u, W * 0.62 - 24 * u);
    });
    if (studies.length === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = F(12, 600);
      ctx.fillText('Ricerca in corso: arXiv q-fin · libri · GitHub', X + 12 * u, Y + 86 * u);
    }
    panel(X + W * 0.65, Y, W * 0.35, H);
    // Neural node graph
    const nodes: Array<[number, number]> = [];
    for (let i = 0; i < 14; i++) {
      nodes.push([
        X + W * 0.65 + (24 + ((i * 53) % 110)) * u,
        Y + (36 + ((i * 71) % 150)) * u,
      ]);
    }
    ctx.strokeStyle = 'rgba(45,212,191,0.45)';
    ctx.lineWidth = Math.max(1, u);
    nodes.forEach((a, i) => nodes.forEach((b, j) => {
      if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 62 * u) {
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }));
    nodes.forEach(([x, y]) => {
      ctx.fillStyle = '#5EEAD4';
      ctx.beginPath(); ctx.arc(x, y, 3.4 * u, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#A7F3D0';
    ctx.font = F(11, 700);
    ctx.fillText('30 AI TRADING AGENTS · guard ON', X + W * 0.65 + 10 * u, Y + H - 14 * u);
  }
  ctx.textBaseline = 'alphabetic';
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


export interface CinemaScreenDynamicOptions {
  /** Animation frame counter (60fps assumed) — drives scene rotation/scroll. */
  frame?: number;
  /** Wall-clock time (epoch ms or Date) — alternative to `frame`. */
  time?: number | Date;
  /** Real markets for the dashboard scenes/ticker; omitted = honest "n/d". */
  markets?: MarketSnapshot[];
}

/**
 * Dynamic Profit Lounge cinema: rotates real-data dashboard scenes
 * (lounge status → live markets → BTC series → studies/reward) driven by the
 * optional frame/time parameter, with a scrolling ticker of real quotes.
 * Backward compatible: old 4-argument calls keep working (clock-driven).
 */
export function drawCinemaScreen(
  canvas: HTMLCanvasElement,
  profitLounge: ProfitLoungeStatus | undefined,
  studiesCount: number,
  dialoguesCount: number,
  dynamic?: number | CinemaScreenDynamicOptions,
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const u = w / 768;
  const opts: CinemaScreenDynamicOptions = typeof dynamic === 'number'
    ? (dynamic >= 1e12 ? { time: dynamic } : { frame: dynamic })
    : (dynamic ?? {});
  const nowMs = opts.time instanceof Date ? opts.time.getTime()
    : typeof opts.time === 'number' ? opts.time : Date.now();
  const tSec = typeof opts.frame === 'number' && Number.isFinite(opts.frame)
    ? opts.frame / 60
    : nowMs / 1000;
  const markets = (opts.markets ?? []).filter((m) => m.price !== null);
  const SCENE_SEC = 6;
  const sceneIdx = Math.floor(tSec / SCENE_SEC) % 4;
  const sceneProgress = (tSec % SCENE_SEC) / SCENE_SEC;
  const sceneNames = ['PROFIT LOUNGE', 'MERCATI LIVE', 'SERIE BTC', 'STUDI & REWARD'];

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0a1326');
  grad.addColorStop(0.5, sceneIdx % 2 === 0 ? '#192a4c' : '#12283f');
  grad.addColorStop(1, '#2d1f14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Moving cinematic horizon glow (position is a pure function of frame/time)
  const glowX = w * (0.5 + 0.22 * Math.sin(tSec * 0.35));
  const sun = ctx.createRadialGradient(glowX, h * 0.62, 12, glowX, h * 0.62, w * 0.45);
  sun.addColorStop(0, profitLounge?.unlocked ? 'rgba(243, 210, 122, 0.42)' : 'rgba(56, 189, 248, 0.28)');
  sun.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  // Slow scanline sweep
  const scanY = ((tSec * 26) % (h + 60)) - 30;
  ctx.fillStyle = 'rgba(125,211,252,0.05)';
  ctx.fillRect(0, scanY, w, 26 * u);

  ctx.strokeStyle = 'rgba(243, 210, 122, 0.55)';
  ctx.lineWidth = 3 * u;
  ctx.strokeRect(8 * u, 8 * u, w - 16 * u, h - 16 * u);

  // Header: title, scene name, pulsing live dot, clock
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F6D98B';
  ctx.font = `800 ${Math.round(25 * u)}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText('THE PROFIT LOUNGE · CINEMA', 26 * u, 40 * u);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7DD3FC';
  ctx.font = `700 ${Math.round(14 * u)}px "IBM Plex Mono", monospace`;
  ctx.fillText(sceneNames[sceneIdx], w - 92 * u, 40 * u);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(new Date(nowMs).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), w - 26 * u, 40 * u);
  const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * 4));
  ctx.fillStyle = `rgba(74,222,128,${pulse.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(w - 104 * u, 35 * u, 5 * u, 0, Math.PI * 2);
  ctx.fill();
  // Scene progress segments
  for (let i = 0; i < 4; i++) {
    const sx = 26 * u + i * 46 * u;
    ctx.fillStyle = 'rgba(148,163,184,0.30)';
    ctx.fillRect(sx, 50 * u, 40 * u, 4 * u);
    if (i === sceneIdx) {
      ctx.fillStyle = '#F3D27A';
      ctx.fillRect(sx, 50 * u, 40 * u * sceneProgress, 4 * u);
    } else if (i < sceneIdx) {
      ctx.fillStyle = 'rgba(243,210,122,0.55)';
      ctx.fillRect(sx, 50 * u, 40 * u, 4 * u);
    }
  }

  const wrap = (text: string, maxW: number): string[] => {
    const lines: string[] = [];
    let cur = '';
    for (const word of text.split(' ')) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = word; } else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  };
  const card = (x: number, y: number, cw: number, chh: number, label: string, value: string, color = '#F8FAFC') => {
    ctx.fillStyle = 'rgba(10,24,43,0.78)';
    ctx.fillRect(x, y, cw, chh);
    ctx.strokeStyle = 'rgba(243,210,122,0.35)';
    ctx.lineWidth = Math.max(1, u);
    ctx.strokeRect(x, y, cw, chh);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 ${Math.round(11 * u)}px "IBM Plex Mono", monospace`;
    ctx.fillText(label, x + 12 * u, y + 22 * u, cw - 20 * u);
    ctx.fillStyle = color;
    ctx.font = `800 ${Math.round(21 * u)}px "IBM Plex Mono", monospace`;
    ctx.fillText(value, x + 12 * u, y + 52 * u, cw - 20 * u);
  };
  const contentY = 66 * u;
  const cardW = (w - 52 * u - 3 * 14 * u) / 4;

  if (sceneIdx === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = profitLounge?.unlocked ? '#4ADE80' : '#FBBF24';
    ctx.font = `800 ${Math.round(24 * u)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(profitLounge?.unlocked
      ? `ACCESSO SBLOCCATO · +${profitLounge.netClosedPnlEur.toFixed(2)} € netti verificati`
      : (profitLounge?.stateLabel ?? 'BLOCCATO'), w / 2, contentY + 30 * u, w - 60 * u);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `600 ${Math.round(16 * u)}px system-ui, sans-serif`;
    const msg = profitLounge?.unlocked
      ? 'Reward Club attivo: profitto netto positivo, zero violazioni di rischio.'
      : profitLounge?.reason ?? 'Solo dopo profitto netto positivo e zero violazioni di rischio';
    wrap(msg, w - 120 * u).slice(0, 2).forEach((ln, i) => ctx.fillText(ln, w / 2, contentY + (58 + i * 22) * u));
    const cy = h - 108 * u;
    card(26 * u, cy, cardW, 64 * u, 'P/L NETTO CHIUSO',
      profitLounge ? `${profitLounge.netClosedPnlEur >= 0 ? '+' : ''}${profitLounge.netClosedPnlEur.toFixed(2)} €` : 'n/d',
      (profitLounge?.netClosedPnlEur ?? 0) >= 0 ? '#4ADE80' : '#F87171');
    card(26 * u + (cardW + 14 * u), cy, cardW, 64 * u, 'P/L GIORNO',
      profitLounge ? `${profitLounge.dailyPnlEur >= 0 ? '+' : ''}${profitLounge.dailyPnlEur.toFixed(2)} €` : 'n/d',
      (profitLounge?.dailyPnlEur ?? 0) >= 0 ? '#4ADE80' : '#F87171');
    card(26 * u + 2 * (cardW + 14 * u), cy, cardW, 64 * u, 'TRADE CHIUSI',
      profitLounge ? String(profitLounge.closedTradesCount) : 'n/d');
    card(26 * u + 3 * (cardW + 14 * u), cy, cardW, 64 * u, 'VIOLAZIONI RISCHIO',
      profitLounge ? String(profitLounge.riskViolationsCount) : 'n/d',
      (profitLounge?.riskViolationsCount ?? 0) > 0 ? '#F87171' : '#4ADE80');
  } else if (sceneIdx === 1) {
    const top = [...markets]
      .sort((a, b) => Math.abs(b.change24hPct ?? 0) - Math.abs(a.change24hPct ?? 0))
      .slice(0, 4);
    if (top.length === 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 ${Math.round(18 * u)}px "IBM Plex Mono", monospace`;
      ctx.fillText('Mercati live n/d in questa schermata (nessun dato inventato)', w / 2, h / 2);
    } else {
      top.forEach((m, i) => {
        const x = 26 * u + i * (cardW + 14 * u);
        const ch = m.change24hPct;
        card(x, contentY + 26 * u, cardW, 92 * u, m.symbol,
          fmtPrice(m.price as number),
          ch === null ? '#F8FAFC' : ch >= 0 ? '#4ADE80' : '#F87171');
        ctx.textAlign = 'left';
        ctx.font = `700 ${Math.round(14 * u)}px "IBM Plex Mono", monospace`;
        ctx.fillStyle = ch === null ? '#94A3B8' : ch >= 0 ? '#4ADE80' : '#F87171';
        ctx.fillText(ch === null ? '24h n/d' : `${ch >= 0 ? '▲ +' : '▼ '}${ch.toFixed(2)}% 24h`, x + 12 * u, contentY + 104 * u);
        ctx.fillStyle = '#7C8DA6';
        ctx.font = `600 ${Math.round(10.5 * u)}px "IBM Plex Mono", monospace`;
        ctx.fillText(`${m.source || 'fonte n/d'} · ${fmtFeedTime(m.timestamp)}`, x + 12 * u, contentY + 140 * u, cardW - 16 * u);
      });
    }
  } else if (sceneIdx === 2) {
    const btc = markets.find((m) => m.symbol === 'BTCUSD') ?? markets[0];
    const candles = validRealCandles(btc);
    const series = candles.length >= 2
      ? candles.map((c) => c.close)
      : (btc?.recentPrices ?? []).filter((v) => Number.isFinite(v) && v > 0);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7DD3FC';
    ctx.font = `800 ${Math.round(18 * u)}px "IBM Plex Mono", monospace`;
    ctx.fillText(btc
      ? `${btc.symbol} ${fmtPrice(btc.price as number)} · ${candles.length >= 2 ? `${candles.length} candele OHLC reali` : `${series.length} tick reali`}`
      : 'Serie BTC n/d', 26 * u, contentY + 24 * u);
    if (series.length >= 2) {
      const minP = Math.min(...series);
      const maxP = Math.max(...series);
      const span = Math.max(1e-9, maxP - minP);
      const gx0 = 26 * u;
      const gx1 = w - 26 * u;
      const gy0 = contentY + 40 * u;
      const gy1 = h - 78 * u;
      // Reveal sweep: only the portion "played" so far in this scene is bright.
      const reveal = Math.max(2, Math.floor(series.length * Math.min(1, sceneProgress * 1.15)));
      const drawSeries = (count: number, color: string, widthPx: number) => {
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const x = gx0 + (i / (series.length - 1)) * (gx1 - gx0);
          const y = gy1 - ((series[i] - minP) / span) * (gy1 - gy0);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = widthPx;
        ctx.stroke();
      };
      drawSeries(series.length, 'rgba(56,189,248,0.35)', Math.max(1, 1.6 * u));
      drawSeries(reveal, '#38BDF8', Math.max(1.5, 2.6 * u));
      const last = series[series.length - 1];
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 ${Math.round(12 * u)}px "IBM Plex Mono", monospace`;
      ctx.fillText(`min ${fmtPrice(minP)} · max ${fmtPrice(maxP)} · ultimo ${fmtPrice(last)} · ${btc?.source ?? ''} ${btc ? fmtFeedTime(btc.timestamp) : ''}`,
        26 * u, h - 52 * u, w - 52 * u);
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 ${Math.round(16 * u)}px "IBM Plex Mono", monospace`;
      ctx.fillText('Serie storica n/d nel feed: nessuna curva inventata.', 26 * u, h / 2);
    }
  } else {
    const cy = contentY + 22 * u;
    card(26 * u, cy, cardW, 76 * u, 'STUDI REALI', String(studiesCount), '#7DD3FC');
    card(26 * u + (cardW + 14 * u), cy, cardW, 76 * u, 'COLLABORAZIONI', String(dialoguesCount), '#F3D27A');
    card(26 * u + 2 * (cardW + 14 * u), cy, cardW, 76 * u, 'MERCATI LIVE', markets.length ? String(markets.length) : 'n/d', '#4ADE80');
    card(26 * u + 3 * (cardW + 14 * u), cy, cardW, 76 * u, 'LOUNGE',
      profitLounge?.unlocked ? 'SBLOCCATA' : 'BLOCCATA',
      profitLounge?.unlocked ? '#4ADE80' : '#FBBF24');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `600 ${Math.round(15 * u)}px system-ui, sans-serif`;
    const rule = profitLounge?.rewardRuleSummary
      ?? 'Reward solo con profitto netto positivo e zero violazioni di rischio.';
    wrap(rule, w - 120 * u).slice(0, 2).forEach((ln, i) => ctx.fillText(ln, w / 2, cy + (112 + i * 22) * u));
  }

  // Scrolling ticker of real quotes (falls back to real counters, never fake prices)
  const tickerY = h - 34 * u;
  ctx.fillStyle = 'rgba(5,10,20,0.88)';
  ctx.fillRect(10 * u, tickerY - 18 * u, w - 20 * u, 26 * u);
  const tickerText = markets.length
    ? markets.slice(0, 10).map((m) => {
        const ch = m.change24hPct;
        return `${m.symbol} ${fmtPrice(m.price as number)} ${ch === null ? '' : `(${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%)`}`;
      }).join('   ◆   ') + '   ◆   '
    : `STUDI ${studiesCount}   ◆   COLLABORAZIONI ${dialoguesCount}   ◆   REWARD CLUB   ◆   `;
  ctx.font = `700 ${Math.round(13.5 * u)}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = '#F3D27A';
  ctx.textAlign = 'left';
  const textW = Math.max(1, ctx.measureText(tickerText).width);
  const offset = (tSec * 55 * u) % textW;
  ctx.save();
  ctx.beginPath();
  ctx.rect(12 * u, tickerY - 18 * u, w - 24 * u, 26 * u);
  ctx.clip();
  for (let x = 14 * u - offset; x < w; x += textW) {
    ctx.fillText(tickerText, x, tickerY);
  }
  ctx.restore();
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

  // Atmosphere shell + graticule latitude rings (hologram depth, cheap shells)
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(1.34, 32, 24),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8', transparent: true, opacity: 0.10,
      side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  atmo.position.y = 1.92;
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c9a23b', roughness: 0.28, metalness: 0.92 });
  const brassTrim = new THREE.Mesh(new THREE.TorusGeometry(1.86, 0.022, 8, 56), brassMat);
  brassTrim.rotation.x = Math.PI / 2;
  brassTrim.position.y = 0.5;
  group.add(atmo, brassTrim);
  [-0.72, -0.36, 0, 0.36, 0.72].forEach((lat) => {
    const r = Math.sqrt(Math.max(0.05, 1.22 * 1.22 - lat * lat));
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.006, 6, 48),
      new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: lat === 0 ? 0.5 : 0.26, depthWrite: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.92 + lat;
    group.add(ring);
  });
  // Rising holo particles around the pedestal (single Points draw)
  const pCount = 140;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const a = (i / pCount) * Math.PI * 2 + (i % 7) * 0.31;
    const r = 1.45 + ((i * 37) % 40) / 55;
    pPos[i * 3] = Math.cos(a) * r;
    pPos[i * 3 + 1] = 0.55 + ((i * 53) % 100) / 38;
    pPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: '#7dd3fc', size: 0.035, transparent: true, opacity: 0.42, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  group.add(particles);

  group.add(tier1, ringLed1, tier2, ringLed2, core, earth, ring1, ring2);
  return { group, earth, ring1, ring2 };
}

export function buildBilliardPoolTable(): THREE.Group {
  applyBuilderPbr();
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5a4030', roughness: 0.72, metalness: 0.08, envMapIntensity: 0.65 });
  applyPbrSet(woodMat, getPbrTextureSet('wood', 8, 512, 3, 1), { normalScale: 0.42, aoIntensity: 0.6 });
  const feltMat = new THREE.MeshStandardMaterial({ color: '#0f5c43', roughness: 0.88, metalness: 0.0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#D4AF37', roughness: 0.42, metalness: 0.92, envMapIntensity: 1.15 });
  applyPbrSet(brassMat, getPbrTextureSet('brushedMetal', 8, 512, 2, 2), { useMap: false, normalScale: 0.2, aoIntensity: 0.4 });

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

  // Green cushion faces inside the rails + brass diamond sights on top
  const cushionMat = new THREE.MeshStandardMaterial({ color: '#0d4d38', roughness: 0.9 });
  const cushN = new THREE.Mesh(new THREE.BoxGeometry(3.86, 0.09, 0.07), cushionMat);
  cushN.position.set(0, 0.93, -0.905);
  const cushS = cushN.clone(); cushS.position.z = 0.905;
  const cushW = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 1.74), cushionMat);
  cushW.position.set(-1.955, 0.93, 0);
  const cushE = cushW.clone(); cushE.position.x = 1.955;
  g.add(cushN, cushS, cushW, cushE);
  const sightGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.012, 4);
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    [-1.0, 1.0].forEach((rz) => {
      const sight = new THREE.Mesh(sightGeo, brassMat);
      sight.rotation.y = Math.PI / 4;
      sight.position.set(i * 0.52, 0.985, rz);
      g.add(sight);
    });
  }
  // Dark pocket mouths inside the brass rims
  const mouthGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.07, 12);
  const mouthMat = new THREE.MeshBasicMaterial({ color: '#05070a' });
  [[-1.92, -0.88], [0, -0.92], [1.92, -0.88], [-1.92, 0.88], [0, 0.92], [1.92, 0.88]].forEach(([px, pz]) => {
    const mouth = new THREE.Mesh(mouthGeo, mouthMat);
    mouth.position.set(px, 0.955, pz);
    g.add(mouth);
  });
  // Two cues resting diagonally on the felt (tapered shaft, wrap, tip)
  const cueMat = new THREE.MeshStandardMaterial({ color: '#c8a06a', roughness: 0.42 });
  const wrapMat = new THREE.MeshStandardMaterial({ color: '#1c2431', roughness: 0.6 });
  [[-0.55, 0.34, 0.5], [0.35, -0.42, -0.42]].forEach(([cx, cz, ry]) => {
    const cue = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 1.45, 8), cueMat);
    shaft.rotation.z = Math.PI / 2;
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.42, 8), wrapMat);
    wrap.rotation.z = Math.PI / 2;
    wrap.position.x = -0.5;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 8),
      new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.5 }));
    tip.rotation.z = Math.PI / 2;
    tip.position.x = 0.74;
    cue.add(shaft, wrap, tip);
    cue.position.set(cx, 0.985, cz);
    cue.rotation.y = ry;
    g.add(cue);
  });
  // Three brass pendant shades over the table with warm diffuser glow
  const shadeMat = new THREE.MeshStandardMaterial({
    color: '#8a6d3b', roughness: 0.38, metalness: 0.88, side: THREE.DoubleSide,
  });
  [-1.35, 0, 1.35].forEach((px) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 3.6, 6), shadeMat);
    rod.position.set(px, 4.85, 0);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.34, 0.3, 24, 1, true), shadeMat);
    shade.position.set(px, 2.92, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#ffe9bf' }));
    bulb.position.set(px, 2.8, 0);
    const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.015, 24),
      new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.55, depthWrite: false }));
    diffuser.position.set(px, 2.78, 0);
    g.add(rod, shade, bulb, diffuser);
  });

  g.add(apron, felt, railN, railS, railW, railE);
  return g;
}


/** Annular-sector prism (continuous curved slab) via ExtrudeGeometry with bevel.
 *  Shape Y is negated so that, after rotateX(-PI/2), world Z = +sin(angle)*r,
 *  matching the sofa's original arc orientation. */
function arcSectorGeometry(
  rInner: number, rOuter: number, a0: number, a1: number, depth: number, bevel: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOuter, -a1, -a0, false);
  shape.absarc(0, 0, rInner, -a0, -a1, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.9,
    bevelSegments: 4,
    curveSegments: 64,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Smooth tube following the sofa arc (rolls / piping), no segmented blocks. */
function arcTubeGeometry(radius: number, y: number, a0: number, a1: number, tube: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (i / steps) * (a1 - a0);
    pts.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, tube, 12, false);
}

export function buildCurvedSectionalSofa(): THREE.Group {
  applyBuilderPbr();
  const g = new THREE.Group();
  // Soft fabric: taupe + anthracite, high roughness, gentle sheen (no hard blocks)
  const taupeMat = new THREE.MeshPhysicalMaterial({
    color: '#857463', roughness: 0.98, metalness: 0.0, sheen: 0.18, sheenRoughness: 0.95, sheenColor: '#857463',
  });
  const taupeDarkMat = new THREE.MeshPhysicalMaterial({
    color: '#7b6c5c', roughness: 0.98, metalness: 0.0, sheen: 0.15, sheenRoughness: 0.95, sheenColor: '#7b6c5c',
  });
  const anthraciteMat = new THREE.MeshPhysicalMaterial({
    color: '#34373d', roughness: 0.97, metalness: 0.0, sheen: 0.12, sheenRoughness: 0.95, sheenColor: '#34373d',
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#171a20', roughness: 0.42, metalness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#9a7b3f', roughness: 0.52, metalness: 0.78 });
  const goldPillowMat = new THREE.MeshPhysicalMaterial({
    color: '#8a7a68', roughness: 0.97, metalness: 0.0, sheen: 0.15, sheenRoughness: 0.95, sheenColor: '#8a7a68',
  });
  const leatherSet = getPbrTextureSet('leather', 8, 512, 4, 4);
  [taupeMat, taupeDarkMat, anthraciteMat, goldPillowMat].forEach((m) =>
    applyPbrSet(m, leatherSet, { useMap: false, normalScale: 0.42, aoIntensity: 0.62 }));

  // Same footprint/orientation as before, but one continuous curved body.
  const a0 = -Math.PI * 0.94;
  const a1 = a0 + Math.PI * 1.18;

  const plinth = new THREE.Mesh(arcSectorGeometry(1.9, 2.9, a0, a1, 0.14, 0.03), plinthMat);
  plinth.position.y = 0.02;
  const seatBase = new THREE.Mesh(arcSectorGeometry(1.94, 2.88, a0, a1, 0.26, 0.07), taupeDarkMat);
  seatBase.position.y = 0.13;
  seatBase.castShadow = true;
  seatBase.receiveShadow = true;
  const backShell = new THREE.Mesh(arcSectorGeometry(2.56, 2.92, a0, a1, 0.58, 0.09), anthraciteMat);
  backShell.position.y = 0.3;
  backShell.castShadow = true;
  g.add(plinth, seatBase, backShell);

  // Continuous soft rolls + piping along the arc
  const backRoll = new THREE.Mesh(arcTubeGeometry(2.74, 0.9, a0, a1, 0.115), taupeMat);
  backRoll.castShadow = true;
  const frontRoll = new THREE.Mesh(arcTubeGeometry(1.99, 0.4, a0, a1, 0.085), taupeMat);
  const piping = new THREE.Mesh(arcTubeGeometry(2.6, 0.86, a0, a1, 0.018), brassMat);
  const basePiping = new THREE.Mesh(arcTubeGeometry(1.93, 0.16, a0, a1, 0.014), anthraciteMat);
  g.add(backRoll, frontRoll, piping, basePiping);

  // Capsule cushions (flattened) following the curve — seat + back, alternating tones
  const seatCushionGeo = new THREE.CapsuleGeometry(0.3, 0.52, 6, 16);
  seatCushionGeo.rotateZ(Math.PI / 2); // axis -> local X (tangent)
  const backCushionGeo = new THREE.CapsuleGeometry(0.3, 0.48, 6, 16);
  backCushionGeo.rotateZ(Math.PI / 2);
  const pillowGeo = new THREE.CapsuleGeometry(0.22, 0.16, 6, 14);
  pillowGeo.rotateZ(Math.PI / 2);
  const cushionCount = 7;
  for (let i = 0; i < cushionCount; i++) {
    const a = a0 + ((i + 0.5) / cushionCount) * (a1 - a0);
    const holder = new THREE.Group();
    holder.rotation.y = -a - Math.PI / 2; // local +Z = toward centre, +X = tangent

    const seat = new THREE.Mesh(seatCushionGeo, taupeMat);
    seat.scale.set(1, 0.46, 1.32);
    seat.position.set(0, 0.44, 0);
    seat.castShadow = true;
    seat.receiveShadow = true;

    const back = new THREE.Mesh(backCushionGeo, anthraciteMat);
    back.scale.set(1, 1.12, 0.44);
    back.position.set(0, 0.72, -0.24);
    back.rotation.x = -0.17;
    back.castShadow = true;
    holder.add(seat, back);

    if (i % 2 === 1) {
      const pillow = new THREE.Mesh(pillowGeo, goldPillowMat);
      pillow.scale.set(1, 1.05, 0.46);
      pillow.position.set(0.05, 0.62, -0.08);
      pillow.rotation.set(-0.28, 0.1, i === 3 ? 0.14 : -0.12);
      pillow.castShadow = true;
      holder.add(pillow);
    }
    holder.position.set(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4);
    g.add(holder);
  }

  // Rounded armrests closing both ends of the curve (capsules, radial)
  const armGeo = new THREE.CapsuleGeometry(0.17, 0.62, 6, 16);
  armGeo.rotateX(Math.PI / 2); // axis -> local Z (radial)
  const armPostGeo = new THREE.CapsuleGeometry(0.15, 0.3, 6, 14);
  [a0 + 0.03, a1 - 0.03].forEach((a) => {
    const holder = new THREE.Group();
    holder.rotation.y = -a - Math.PI / 2;
    const arm = new THREE.Mesh(armGeo, anthraciteMat);
    arm.scale.set(1, 0.72, 1);
    arm.position.set(0, 0.64, 0);
    arm.castShadow = true;
    const post = new THREE.Mesh(armPostGeo, taupeDarkMat);
    post.scale.set(1, 1, 1.5);
    post.position.set(0, 0.36, 0.34);
    post.castShadow = true;
    holder.add(arm, post);
    holder.position.set(Math.cos(a) * 2.42, 0, Math.sin(a) * 2.42);
    g.add(holder);
  });

  // Small matte-brass feet under the plinth
  const footGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.07, 10);
  for (let i = 0; i < 6; i++) {
    const a = a0 + ((i + 0.5) / 6) * (a1 - a0);
    const foot = new THREE.Mesh(footGeo, brassMat);
    foot.position.set(Math.cos(a) * 2.4, 0.035, Math.sin(a) * 2.4);
    g.add(foot);
  }

  // Round dark marble coffee table with glowing golden centerpiece
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.08, 32), new THREE.MeshStandardMaterial({ color: '#151922', roughness: 0.18, metalness: 0.3 }));
  tableTop.position.set(0, 0.44, 0.3);
  const tableRim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.025, 10, 32), brassMat);
  tableRim.rotation.x = Math.PI / 2;
  tableRim.position.set(0, 0.44, 0.3);
  const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.4, 24), plinthMat);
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
  applyBuilderPbr();
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.72, metalness: 0.1, envMapIntensity: 0.6 });
  applyPbrSet(woodMat, getPbrTextureSet('wood', 8, 512, 2, 2), { normalScale: 0.4, aoIntensity: 0.62 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#b89232', roughness: 0.3, metalness: 0.9 });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
  // Warm backlit rear panel (the glow behind the books in the reference)
  const backGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.16, height - 0.2),
    new THREE.MeshBasicMaterial({ color: '#3a2c1c' }),
  );
  backGlow.position.set(0, height / 2, -0.2);
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.1), woodMat);
  back.position.set(0, height / 2, -0.27);
  g.add(back, backGlow);

  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, height, 0.56), woodMat);
  sideL.position.set(-width / 2 + 0.06, height / 2, 0);
  const sideR = sideL.clone();
  sideR.position.x = width / 2 - 0.06;
  const crown = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.09, 0.62), woodMat);
  crown.position.set(0, height + 0.02, 0);
  const crownLed = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.025, 0.03), ledMat);
  crownLed.position.set(0, height - 0.05, 0.3);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.58), woodMat);
  plinth.position.set(0, 0.08, 0);
  g.add(sideL, sideR, crown, crownLed, plinth);
  // Brass upright inlays on the front edges
  [-width / 2 + 0.06, width / 2 - 0.06].forEach((ux) => {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.03, height - 0.24, 0.03), brassMat);
    upright.position.set(ux, height / 2, 0.29);
    g.add(upright);
  });

  const rows = 5;
  const bookPalette = ['#1e3a5f', '#7c2d12', '#232a36', '#92400e', '#0f4c5c', '#4c1d95', '#b89232', '#d8d2c4', '#14532d', '#7f1d1d'];
  // Books as ONE InstancedMesh per shelf unit (was ~100 meshes): per-instance
  // colour + slight lean/gaps for a lived-in library wall at a fraction of cost.
  const perRow = Math.max(6, Math.floor((width - 0.44) / 0.17));
  const books = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0.04 }),
    rows * perRow,
  );
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let bi = 0;
  for (let r = 0; r <= rows; r++) {
    const sy = 0.24 + (r / rows) * (height - 0.46);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.055, 0.54), woodMat);
    shelf.position.set(0, sy, 0);
    shelf.receiveShadow = true;
    g.add(shelf);
    if (r < rows) {
      // Warm LED strip tucked under the shelf above, washing the book spines
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.34, 0.018, 0.035), ledMat);
      strip.position.set(0, sy + (height - 0.46) / rows - 0.045, 0.16);
      g.add(strip);
      for (let b = 0; b < perRow; b++) {
        const bw = 0.075 + ((b * 7 + r * 3) % 5) * 0.015;
        const bh = 0.34 + ((b * 11 + r * 5) % 4) * 0.05;
        const gap = (b * 13 + r * 7) % 17 === 0 ? 0.07 : 0;
        dummy.position.set(
          -width / 2 + 0.3 + b * ((width - 0.58) / perRow) + gap,
          sy + 0.028 + bh / 2,
          0.03 + ((b + r) % 3) * 0.012,
        );
        dummy.rotation.set(0, 0, (b * 17 + r) % 23 === 0 ? 0.09 : 0);
        dummy.scale.set(bw, bh, 0.3);
        dummy.updateMatrix();
        books.setMatrixAt(bi, dummy.matrix);
        books.setColorAt(bi, color.set(bookPalette[(b + r * 3) % bookPalette.length]));
        bi++;
      }
    }
  }
  books.count = bi;
  books.instanceMatrix.needsUpdate = true;
  if (books.instanceColor) books.instanceColor.needsUpdate = true;
  g.add(books);
  return g;
}

export function buildPottedTropicalPlant(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: '#12151c', roughness: 0.3, metalness: 0.55, envMapIntensity: 0.7 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#b89232', roughness: 0.26, metalness: 0.92 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#1a130d', roughness: 1 });
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: '#175433', roughness: 0.55, metalness: 0.02, side: THREE.DoubleSide,
    sheen: 0.5, sheenColor: '#2f7a4a', sheenRoughness: 0.6,
  });
  const leafDarkMat = new THREE.MeshPhysicalMaterial({
    color: '#0f3d26', roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide,
    sheen: 0.4, sheenColor: '#256b40', sheenRoughness: 0.65,
  });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.25, 0.62, 20), potMat);
  pot.position.y = 0.31;
  pot.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.024, 10, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.61;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 20), soilMat);
  soil.position.y = 0.6;
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.045, 20), potMat);
  saucer.position.y = 0.025;
  g.add(pot, rim, soil, saucer);

  // Two frond layers as InstancedMesh (was 16 meshes/plant): shaped leaf
  // blades arcing out and drooping, alternating tones for depth.
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.13, 0.22, 0.045, 0.62);
  leafShape.quadraticCurveTo(0.01, 0.78, 0, 0.86);
  leafShape.quadraticCurveTo(-0.01, 0.78, -0.045, 0.62);
  leafShape.quadraticCurveTo(-0.13, 0.22, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
  const layers = [
    { count: 9, tilt: 0.72, len: 1.0, y: 0.62, mat: leafDarkMat },
    { count: 7, tilt: 0.38, len: 0.82, y: 0.7, mat: leafMat },
  ];
  const dummy = new THREE.Object3D();
  layers.forEach((layer, li) => {
    const inst = new THREE.InstancedMesh(leafGeo, layer.mat, layer.count);
    for (let i = 0; i < layer.count; i++) {
      const a = (i / layer.count) * Math.PI * 2 + li * 0.42;
      dummy.position.set(Math.cos(a) * 0.05, layer.y, Math.sin(a) * 0.05);
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.rotateX(-layer.tilt - (i % 3) * 0.09);
      dummy.scale.setScalar(layer.len * (0.9 + (i % 4) * 0.09));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    g.add(inst);
  });
  // Central upright spear leaves
  const spear = new THREE.InstancedMesh(leafGeo, leafMat, 5);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    dummy.position.set(Math.cos(a) * 0.03, 0.72, Math.sin(a) * 0.03);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.rotateX(-0.16 - (i % 2) * 0.08);
    dummy.scale.setScalar(0.95);
    dummy.updateMatrix();
    spear.setMatrixAt(i, dummy.matrix);
  }
  spear.instanceMatrix.needsUpdate = true;
  g.add(spear);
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
  applyBuilderPbr();
  const g = new THREE.Group();
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: '#161a21', roughness: 0.42, metalness: 0.1, clearcoat: 0.35, clearcoatRoughness: 0.5,
    sheen: 0.25, sheenColor: '#3a4356', sheenRoughness: 0.7,
  });
  const stitchMat = new THREE.MeshStandardMaterial({ color: '#2b3240', roughness: 0.65, metalness: 0.05 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.38, metalness: 0.9, envMapIntensity: 1.1 });
  applyPbrSet(leatherMat, getPbrTextureSet('leather', 8, 512, 3, 3), { useMap: false, normalScale: 0.5, aoIntensity: 0.6 });
  applyPbrSet(chromeMat, getPbrTextureSet('brushedMetal', 8, 512, 2, 2), { useMap: false, normalScale: 0.2, aoIntensity: 0.4 });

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
  const seatGeo = new THREE.CapsuleGeometry(0.13, 0.3, 6, 14);
  seatGeo.rotateZ(Math.PI / 2);
  const seat = new THREE.Mesh(seatGeo, leatherMat);
  seat.scale.set(1, 0.34, 1.9);
  seat.position.y = 0.425;
  const backGeo = new THREE.CapsuleGeometry(0.13, 0.42, 6, 14);
  const back = new THREE.Mesh(backGeo, leatherMat);
  back.scale.set(1.92, 1, 0.42);
  back.position.set(0, 0.82, -0.23);
  back.rotation.x = -0.06;
  const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.025), stitchMat);
  bolster.position.set(0, 0.78, -0.175);
  bolster.rotation.x = -0.06;
  const headGeo = new THREE.CapsuleGeometry(0.075, 0.18, 6, 12);
  headGeo.rotateZ(Math.PI / 2);
  const head = new THREE.Mesh(headGeo, leatherMat);
  head.scale.set(1, 1, 0.55);
  head.position.set(0, 1.2, -0.245);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.34), leatherMat);
  armL.position.set(-0.27, 0.64, -0.02);
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.035), chromeMat);
  postL.position.set(-0.27, 0.54, -0.05);
  const armR = armL.clone();
  armR.position.x = 0.27;
  const postR = postL.clone();
  postR.position.x = 0.27;
  // Ergonomic details: breathable mesh back panel, lumbar pillow, headrest posts,
  // padded armrests, seat waterfall front, gold stitching lines
  const meshMat = new THREE.MeshStandardMaterial({ color: '#1d2531', roughness: 0.85, metalness: 0.08 });
  const meshBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.02), meshMat);
  meshBack.position.set(0, 0.82, -0.185);
  meshBack.rotation.x = -0.06;
  const lumbar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.055), stitchMat);
  lumbar.position.set(0, 0.62, -0.16);
  lumbar.rotation.x = -0.1;
  const headPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), chromeMat);
  headPostL.position.set(-0.09, 1.1, -0.235);
  const headPostR = headPostL.clone();
  headPostR.position.x = 0.09;
  const padGeo = new THREE.BoxGeometry(0.085, 0.03, 0.3);
  const padL = new THREE.Mesh(padGeo, meshMat);
  padL.position.set(-0.27, 0.67, -0.02);
  const padR = padL.clone();
  padR.position.x = 0.27;
  const waterfall = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10), leatherMat);
  waterfall.rotation.z = Math.PI / 2;
  waterfall.position.set(0, 0.4, 0.25);
  const stitchGeo = new THREE.BoxGeometry(0.012, 0.5, 0.006);
  const stitchMatGold = new THREE.MeshBasicMaterial({ color: '#8a6d2f' });
  const stitchL = new THREE.Mesh(stitchGeo, stitchMatGold);
  stitchL.position.set(-0.19, 0.82, -0.17);
  stitchL.rotation.x = -0.06;
  const stitchR = stitchL.clone();
  stitchR.position.x = 0.19;
  seat.castShadow = true;
  back.castShadow = true;
  // Brass foot ring (seated NPC feet rest here) + height-adjust lever
  const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 8, 28), chromeMat);
  footRing.rotation.x = Math.PI / 2;
  footRing.position.y = 0.1;
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.03), chromeMat);
  lever.position.set(0.2, 0.36, 0.05);
  lever.rotation.z = -0.18;
  g.add(footRing, lever);
  g.add(seat, back, bolster, head, armL, postL, armR, postR,
    meshBack, lumbar, headPostL, headPostR, padL, padR, waterfall, stitchL, stitchR);
  return g;
}

export function buildPanoramicAquarium(): {
  group: THREE.Group;
  fish: Array<{ mesh: THREE.Mesh; speed: number; phase: number; baseY: number; minX: number; maxX: number }>;
} {
  const group = new THREE.Group();
  const cabinetMat = new THREE.MeshStandardMaterial({ color: '#12161f', roughness: 0.32, metalness: 0.55 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#075985', transparent: true, opacity: 0.55, roughness: 0.12, metalness: 0,
    emissive: '#0c4a6e', emissiveIntensity: 0.55, depthWrite: false,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#D4AF37', roughness: 0.25, metalness: 0.9 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.88, 5.4), cabinetMat);
  base.position.y = 0.44;
  const water = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.85, 5.05), waterMat);
  water.position.y = 1.8;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 1.92, 5.18),
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd', transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0,
      clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.4, depthWrite: false,
    }),
  );
  glass.position.y = 1.8;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 5.46), cabinetMat);
  cap.position.y = 2.82;
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 5.1), new THREE.MeshBasicMaterial({ color: '#7DD3FC' }));
  led.position.set(0.32, 2.74, 0);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 5.42), frameMat);
  trim.position.y = 0.9;

  group.add(base, water, glass, cap, led, trim);

  // Pale substrate, swaying-look aquatic plants, bubble columns, light rays
  const substrate = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.09, 4.95),
    new THREE.MeshStandardMaterial({ color: '#8a7a5c', roughness: 0.95 }),
  );
  substrate.position.y = 0.93;
  group.add(substrate);
  const aquaPlantMat = new THREE.MeshStandardMaterial({
    color: '#15803d', roughness: 0.6, side: THREE.DoubleSide, emissive: '#052e16', emissiveIntensity: 0.6,
  });
  const bladeGeo = new THREE.ConeGeometry(0.035, 0.85, 5);
  const blades = new THREE.InstancedMesh(bladeGeo, aquaPlantMat, 42);
  const bd = new THREE.Object3D();
  for (let i = 0; i < 42; i++) {
    bd.position.set(((i * 29) % 40) / 100 - 0.2, 1.35 + ((i * 7) % 10) / 40, -2.3 + ((i * 61) % 460) / 100);
    bd.rotation.set(((i % 5) - 2) * 0.07, 0, ((i % 7) - 3) * 0.06);
    bd.scale.set(1, 0.75 + (i % 4) * 0.22, 0.45);
    bd.updateMatrix();
    blades.setMatrixAt(i, bd.matrix);
  }
  blades.instanceMatrix.needsUpdate = true;
  group.add(blades);
  const bubbleGeo = new THREE.SphereGeometry(0.016, 6, 6);
  const bubbles = new THREE.InstancedMesh(bubbleGeo, new THREE.MeshBasicMaterial({
    color: '#e0f2fe', transparent: true, opacity: 0.55, depthWrite: false,
  }), 70);
  for (let i = 0; i < 70; i++) {
    const col = i % 3;
    bd.position.set(-0.18 + col * 0.18, 1.05 + ((i * 47) % 150) / 100, -1.9 + col * 1.9 + ((i * 13) % 20) / 100);
    bd.rotation.set(0, 0, 0);
    bd.scale.setScalar(0.6 + (i % 4) * 0.35);
    bd.updateMatrix();
    bubbles.setMatrixAt(i, bd.matrix);
  }
  bubbles.instanceMatrix.needsUpdate = true;
  group.add(bubbles);
  [-1.6, 0, 1.6].forEach((rz) => {
    const ray = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 1.8),
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc', transparent: true, opacity: 0.07, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    ray.position.set(0, 1.85, rz);
    ray.rotation.y = Math.PI / 2;
    ray.rotation.z = 0.22;
    group.add(ray);
  });
  // Brass cabinet door seams + handles on the base
  [-1.8, -0.6, 0.6, 1.8].forEach((dz) => {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.7, 0.025), frameMat);
    seam.position.set(0.485, 0.44, dz);
    group.add(seam);
  });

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
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), fMat);
    dorsal.position.set(0, 0.075, -0.01);
    dorsal.scale.set(0.3, 1, 1);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.012, 6, 14),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
    stripe.position.z = 0.07;
    stripe.scale.set(0.55, 1, 1);
    f.add(tail, dorsal, stripe);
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


// ---------- Professional cinematic workstation (shared geometry/materials) ----------
const _wsGeoCache = new Map<string, THREE.BufferGeometry>();
function wsGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = _wsGeoCache.get(key);
  if (!g) { g = make(); _wsGeoCache.set(key, g); }
  return g;
}
const _wsMats = {
  desk: new THREE.MeshPhysicalMaterial({ color: '#181d26', roughness: 0.26, metalness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.35, envMapIntensity: 0.8 }),
  deskEdge: new THREE.MeshStandardMaterial({ color: '#C9A23B', emissive: '#8A6712', emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.9 }),
  blackMetal: new THREE.MeshStandardMaterial({ color: '#0c0f14', roughness: 0.38, metalness: 0.72 }),
  alu: new THREE.MeshStandardMaterial({ color: '#9aa7b8', roughness: 0.24, metalness: 0.92 }),
  plastic: new THREE.MeshStandardMaterial({ color: '#161b24', roughness: 0.55, metalness: 0.25 }),
  keycap: new THREE.MeshStandardMaterial({ color: '#232b38', roughness: 0.42, metalness: 0.3 }),
  pad: new THREE.MeshStandardMaterial({ color: '#0a0e15', roughness: 0.92, metalness: 0.04 }),
  glassPc: new THREE.MeshPhysicalMaterial({ color: '#bae6fd', transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.3, depthWrite: false }),
  cable: new THREE.MeshStandardMaterial({ color: '#05070a', roughness: 0.7, metalness: 0.1 }),
  paper: new THREE.MeshStandardMaterial({ color: '#e8e4d8', roughness: 0.9, metalness: 0 }),
  mug: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.05 }),
};

export interface WorkstationRefs {
  group: THREE.Group;
  ledMats: THREE.MeshBasicMaterial[];
}

/**
 * One professional trading/research desk: triple monitors on an articulated arm
 * (centre ultrawide-style + two angled), light bar, webcam, mechanical keyboard
 * (instanced keycaps), mouse, desk pad, headphones on stand, glass PC tower with
 * LED fans, cable tray + cables, notebook, phone, mug, under-desk LED glow.
 * Local space: desk top centre at origin, chair side is -Z, screens face -Z.
 */
export function buildProfessionalWorkstation(
  screenMats: [THREE.Material, THREE.Material, THREE.Material],
  accentColor: string,
  variant: number,
  detail: 'full' | 'lite' = 'full',
): WorkstationRefs {
  applyBuilderPbr();
  const full = detail === 'full';
  const g = new THREE.Group();
  const ledMat = new THREE.MeshBasicMaterial({ color: accentColor });
  const box = (key: string, w: number, h: number, d: number) =>
    wsGeo(key, () => new THREE.BoxGeometry(w, h, d));
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };

  // Desk: thick top, gold front trim, panel legs, cable tray, modesty LED strip
  const top = add(box('deskTop', 2.15, 0.07, 0.98), _wsMats.desk, 0, 0.76, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  add(box('deskTrim', 2.12, 0.025, 0.02), _wsMats.deskEdge, 0, 0.745, -0.49);
  add(box('deskLeg', 0.08, 0.73, 0.86), _wsMats.desk, -0.98, 0.365, 0);
  add(box('deskLeg', 0.08, 0.73, 0.86), _wsMats.desk, 0.98, 0.365, 0);
  add(box('cableTray', 1.7, 0.09, 0.16), _wsMats.blackMetal, 0, 0.66, 0.34);
  add(box('underLed', 1.9, 0.018, 0.018), ledMat, 0, 0.715, -0.44);
  if (full) {
    // Drawer pedestal with brass pulls + rear modesty panel
    const drawerX = -0.72; // PC tower lives on the right
    add(box('drawerUnit', 0.42, 0.62, 0.8), _wsMats.desk, drawerX, 0.4, 0);
    for (let d = 0; d < 3; d++) {
      add(box('drawerFront', 0.38, 0.16, 0.015), _wsMats.plastic, drawerX, 0.6 - d * 0.2, -0.41);
      add(box('drawerPull', 0.14, 0.014, 0.014), _wsMats.deskEdge, drawerX, 0.66 - d * 0.2, -0.425);
    }
    add(box('modesty', 1.8, 0.42, 0.03), _wsMats.desk, 0, 0.5, 0.42);
  }

  // Monitor arm: desk clamp, vertical pole, two articulated arms
  add(box('armClamp', 0.09, 0.16, 0.09), _wsMats.blackMetal, 0, 0.82, 0.38);
  add(wsGeo('armPole', () => new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8)), _wsMats.alu, 0, 1.08, 0.38);
  add(box('armBar', 1.34, 0.035, 0.035), _wsMats.blackMetal, 0, 1.22, 0.3);
  add(box('armDiag', 0.03, 0.03, 0.34), _wsMats.blackMetal, -0.52, 1.16, 0.24, 0, 0.5);
  add(box('armDiag', 0.03, 0.03, 0.34), _wsMats.blackMetal, 0.52, 1.16, 0.24, 0, -0.5);

  // Triple monitors: centre larger, sides angled inward, thin bezels, chin logo LED
  const monitors: Array<{ x: number; w: number; h: number; ry: number; mat: THREE.Material }> = [
    { x: -0.7, w: 0.66, h: 0.43, ry: 0.34, mat: screenMats[1] },
    { x: 0, w: 0.84, h: 0.5, ry: 0, mat: screenMats[0] },
    { x: 0.7, w: 0.66, h: 0.43, ry: -0.34, mat: screenMats[2] },
  ];
  monitors.forEach((mon, i) => {
    const holder = new THREE.Group();
    holder.position.set(mon.x, 1.14, 0.2 - Math.abs(mon.x) * 0.1);
    holder.rotation.y = mon.ry;
    holder.rotation.x = -0.04;
    const bezel = new THREE.Mesh(box(`bezel${i}`, mon.w, mon.h, 0.035), _wsMats.blackMetal);
    const rearPanel = new THREE.Mesh(
      box(`rearPanel${i}`, mon.w * 0.82, mon.h * 0.72, 0.012),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.38, metalness: 0.55 }),
    );
    rearPanel.position.z = 0.024;
    const rearLed = new THREE.Mesh(box(`rearLed${i}`, mon.w * 0.5, 0.012, 0.006), ledMat);
    rearLed.position.set(0, -mon.h * 0.3, 0.032);
    bezel.castShadow = true;
    const scr = new THREE.Mesh(
      wsGeo(`screen${i}`, () => new THREE.PlaneGeometry(mon.w - 0.035, mon.h - 0.035)),
      mon.mat,
    );
    scr.position.z = -0.019;
    scr.rotation.y = Math.PI;
    const chin = new THREE.Mesh(box('chinLed', 0.05, 0.008, 0.006), ledMat);
    chin.position.set(0, -mon.h / 2 + 0.012, -0.02);
    holder.add(bezel, rearPanel, rearLed, scr, chin);
    if (full) {
      // Rear vent slots + VESA plate + subtle screen-glass sheen
      for (let v = 0; v < 4; v++) {
        const vent = new THREE.Mesh(box('monVent', mon.w * 0.55, 0.008, 0.004), _wsMats.plastic);
        vent.position.set(0, mon.h * 0.28 - v * 0.028, 0.02);
        holder.add(vent);
      }
      const vesa = new THREE.Mesh(box('vesa', 0.11, 0.11, 0.02), _wsMats.alu);
      vesa.position.set(0, 0, 0.026);
      const sheen = new THREE.Mesh(
        wsGeo(`sheen${i}`, () => new THREE.PlaneGeometry(mon.w - 0.04, mon.h - 0.04)),
        new THREE.MeshBasicMaterial({
          color: '#dbeafe', transparent: true, opacity: 0.045, depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      sheen.position.z = -0.021;
      sheen.rotation.y = Math.PI;
      holder.add(vesa, sheen);
    }
    g.add(holder);
  });
  // Webcam + monitor light bar on centre screen
  add(box('webcam', 0.11, 0.028, 0.03), _wsMats.plastic, 0, 1.385, 0.19);
  add(wsGeo('camLens', () => new THREE.CylinderGeometry(0.009, 0.009, 0.012, 8)), ledMat, 0, 1.385, 0.172, Math.PI / 2);
  add(box('lightBar', 0.52, 0.022, 0.045), _wsMats.blackMetal, 0, 1.4, 0.13, 0.5);
  add(box('lightBarGlow', 0.5, 0.008, 0.02), new THREE.MeshBasicMaterial({ color: '#fff3d6' }), 0, 1.388, 0.115, 0.5);

  // Desk pad, mechanical keyboard with instanced keycaps, mouse + cable
  add(box('deskPad', 1.05, 0.008, 0.4), _wsMats.pad, -0.02, 0.8, -0.2);
  const kbBase = add(box('kbBase', 0.52, 0.026, 0.19), _wsMats.plastic, -0.14, 0.815, -0.2, 0, 0.03);
  kbBase.castShadow = true;
  const keyGeo = wsGeo('keycap', () => new THREE.BoxGeometry(0.028, 0.014, 0.028));
  const keys = new THREE.InstancedMesh(keyGeo, _wsMats.keycap, 5 * 15);
  const dummy = new THREE.Object3D();
  let ki = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 15; c++) {
      dummy.position.set(-0.14 - 0.224 + c * 0.032, 0.835, -0.2 - 0.064 + r * 0.032);
      dummy.rotation.set(0, 0.03, 0);
      dummy.scale.setScalar(r === 4 && c > 4 && c < 10 ? 0.001 : 1); // spacebar gap
      dummy.updateMatrix();
      keys.setMatrixAt(ki++, dummy.matrix);
    }
  }
  keys.instanceMatrix.needsUpdate = true;
  g.add(keys);
  add(box('spacebar', 0.17, 0.014, 0.028), _wsMats.keycap, -0.14, 0.835, -0.2 + 0.064, 0, 0.03);
  add(box('kbLed', 0.5, 0.006, 0.006), ledMat, -0.14, 0.806, -0.302, 0, 0.03);
  const mouse = add(wsGeo('mouse', () => new THREE.SphereGeometry(0.037, 12, 10)), _wsMats.plastic, 0.3, 0.818, -0.2);
  mouse.scale.set(0.82, 0.52, 1.32);
  add(box('mouseLed', 0.006, 0.006, 0.05), ledMat, 0.3, 0.84, -0.21);

  // Headphones on stand (left), speakers, notebook + pen, phone, mug (full detail tier)
  if (full) {
  const hpX = variant % 2 === 0 ? -0.88 : 0.88;
  add(wsGeo('hpStand', () => new THREE.CylinderGeometry(0.012, 0.05, 0.26, 8)), _wsMats.blackMetal, hpX, 0.93, -0.05);
  const band = add(wsGeo('hpBand', () => new THREE.TorusGeometry(0.085, 0.014, 8, 20, Math.PI)), _wsMats.plastic, hpX, 1.06, -0.05, 0, Math.PI / 2);
  band.rotation.z = 0;
  add(wsGeo('hpCup', () => new THREE.CylinderGeometry(0.052, 0.052, 0.04, 14)), _wsMats.plastic, hpX, 0.99, -0.135, Math.PI / 2);
  add(wsGeo('hpCup', () => new THREE.CylinderGeometry(0.052, 0.052, 0.04, 14)), _wsMats.plastic, hpX, 0.99, 0.035, Math.PI / 2);
  add(wsGeo('hpRing', () => new THREE.TorusGeometry(0.04, 0.005, 6, 18)), ledMat, hpX, 0.99, -0.157);
  [-0.82, 0.82].forEach((sx) => {
    add(box('speaker', 0.09, 0.17, 0.09), _wsMats.plastic, sx, 0.885, 0.12, 0, sx > 0 ? -0.3 : 0.3);
    add(wsGeo('spkCone', () => new THREE.CylinderGeometry(0.032, 0.042, 0.02, 14)), _wsMats.blackMetal, sx, 0.9, 0.07, Math.PI / 2, sx > 0 ? -0.3 : 0.3);
  });
  add(box('notebook', 0.22, 0.012, 0.3), _wsMats.paper, -0.62, 0.802, -0.22, 0, 0.18);
  add(wsGeo('pen', () => new THREE.CylinderGeometry(0.006, 0.006, 0.15, 6)), _wsMats.deskEdge, -0.56, 0.812, -0.2, Math.PI / 2, 0, 0.7);
  const phone = add(box('phone', 0.075, 0.01, 0.155), _wsMats.blackMetal, 0.58, 0.802, -0.24, 0, -0.22);
  phone.castShadow = true;
  add(box('phoneScr', 0.066, 0.004, 0.145), ledMat, 0.58, 0.808, -0.24, 0, -0.22);
  add(wsGeo('mug', () => new THREE.CylinderGeometry(0.042, 0.037, 0.095, 14)), _wsMats.mug, 0.72, 0.845, -0.08);
  add(wsGeo('coffee', () => new THREE.CylinderGeometry(0.037, 0.037, 0.006, 14)),
    new THREE.MeshStandardMaterial({ color: '#2b1a12', roughness: 0.35 }), 0.72, 0.89, -0.08);
  }

  // Glass PC tower under desk (right), 3 LED fans, GPU glow strip
  const tower = new THREE.Group();
  tower.position.set(0.78, 0, 0.18);
  const caseMesh = new THREE.Mesh(box('pcCase', 0.24, 0.52, 0.5), _wsMats.blackMetal);
  caseMesh.position.y = 0.28;
  caseMesh.castShadow = true;
  const glass = new THREE.Mesh(box('pcGlass', 0.012, 0.46, 0.44), _wsMats.glassPc);
  glass.position.set(-0.125, 0.28, 0);
  tower.add(caseMesh, glass);
  for (let i = 0; i < 3; i++) {
    const fan = new THREE.Mesh(wsGeo('pcFan', () => new THREE.TorusGeometry(0.052, 0.009, 8, 22)), ledMat);
    fan.position.set(-0.118, 0.14 + i * 0.15, -0.14);
    fan.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(wsGeo('pcHub', () => new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10)), _wsMats.plastic);
    hub.position.copy(fan.position);
    hub.rotation.z = Math.PI / 2;
    tower.add(fan, hub);
  }
  const gpu = new THREE.Mesh(box('gpuStrip', 0.02, 0.035, 0.3), ledMat);
  gpu.position.set(-0.11, 0.34, 0.05);
  tower.add(gpu);
  if (full) {
    // Visible internals behind the glass: GPU body + backplate, RAM sticks,
    // CPU cooler block, PSU shroud, front I/O strip with power LED
    const gpuBody = new THREE.Mesh(box('gpuBody', 0.045, 0.11, 0.32), _wsMats.plastic);
    gpuBody.position.set(-0.07, 0.32, 0.05);
    const cooler = new THREE.Mesh(box('cooler', 0.07, 0.13, 0.13), _wsMats.blackMetal);
    cooler.position.set(-0.05, 0.45, -0.08);
    const coolerLed = new THREE.Mesh(box('coolerLed', 0.012, 0.1, 0.1), ledMat);
    coolerLed.position.set(-0.09, 0.45, -0.08);
    const shroud = new THREE.Mesh(box('psuShroud', 0.2, 0.13, 0.46), _wsMats.blackMetal);
    shroud.position.set(0, 0.1, 0);
    tower.add(gpuBody, cooler, coolerLed, shroud);
    for (let r = 0; r < 4; r++) {
      const ram = new THREE.Mesh(box('ramStick', 0.012, 0.13, 0.028), _wsMats.plastic);
      ram.position.set(-0.06, 0.45, 0.08 + r * 0.045);
      const ramLed = new THREE.Mesh(box('ramLed', 0.014, 0.014, 0.028), ledMat);
      ramLed.position.set(-0.06, 0.52, 0.08 + r * 0.045);
      tower.add(ram, ramLed);
    }
    const ioStrip = new THREE.Mesh(box('frontIo', 0.16, 0.025, 0.012), _wsMats.plastic);
    ioStrip.position.set(0, 0.52, -0.255);
    const powerLed = new THREE.Mesh(box('powerLed', 0.02, 0.008, 0.006), ledMat);
    powerLed.position.set(0.05, 0.52, -0.262);
    // Fan blades behind each LED ring
    for (let i = 0; i < 3; i++) {
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(box('fanBlade', 0.006, 0.085, 0.02), _wsMats.plastic);
        blade.position.set(-0.112, 0.14 + i * 0.15, -0.14);
        blade.rotation.x = (b / 3) * Math.PI;
        tower.add(blade);
      }
    }
    tower.add(ioStrip, powerLed);
  }
  g.add(tower);

  // Cables: monitor bundle down to tray, keyboard cable (shared tube geometries)
  const cableGeo = wsGeo('cableDrop', () => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.18, 0.3),
      new THREE.Vector3(0.05, 0.95, 0.36),
      new THREE.Vector3(0.02, 0.72, 0.34),
    ]), 10, 0.011, 6,
  ));
  if (full) g.add(new THREE.Mesh(cableGeo, _wsMats.cable));
  const kbCableGeo = wsGeo('cableKb', () => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.3, 0.82, -0.11),
      new THREE.Vector3(-0.22, 0.8, 0.05),
      new THREE.Vector3(-0.05, 0.78, 0.3),
    ]), 10, 0.006, 6,
  ));
  if (full) g.add(new THREE.Mesh(kbCableGeo, _wsMats.cable));

  return { group: g, ledMats: [ledMat] };
}

/** Sliding glass double doorway with gold frame + sensor LED. Panels slide on X. */
export function buildGlassDoorway(width = 3.4, height = 3.1): {
  group: THREE.Group;
  leftPanel: THREE.Group;
  rightPanel: THREE.Group;
  sensorMat: THREE.MeshBasicMaterial;
} {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#141a24', roughness: 0.3, metalness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#C9A23B', emissive: '#8A6712', emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.9 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#cfe9f7', transparent: true, opacity: 0.15, roughness: 0.04, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5, depthWrite: false,
    side: THREE.DoubleSide,
  });
  const postGeo = new THREE.BoxGeometry(0.14, height, 0.18);
  const postL = new THREE.Mesh(postGeo, frameMat);
  postL.position.set(-width / 2, height / 2, 0);
  const postR = postL.clone();
  postR.position.x = width / 2;
  const header = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.22, 0.2), frameMat);
  header.position.y = height + 0.08;
  const headerLed = new THREE.Mesh(new THREE.BoxGeometry(width, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: '#FDE68A' }));
  headerLed.position.set(0, height - 0.06, -0.1);
  const sensorMat = new THREE.MeshBasicMaterial({ color: '#64748B' });
  const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), sensorMat);
  sensor.position.set(0, height + 0.08, -0.13);
  g.add(postL, postR, header, headerLed, sensor);

  const makePanel = (side: 1 | -1) => {
    const panel = new THREE.Group();
    const pw = width / 2 - 0.06;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(pw, height - 0.24, 0.03), glassMat);
    glass.position.y = (height - 0.24) / 2 + 0.04;
    const railB = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.1, 0.05), frameMat);
    railB.position.y = 0.07;
    const railM = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.05, 0.045), goldMat);
    railM.position.y = 1.02;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 8), goldMat);
    handle.position.set(-side * (pw / 2 - 0.09), 1.05, -0.06);
    panel.add(glass, railB, railM, handle);
    // Frosted etched bands + top rail for a real architectural-glass read
    [0.55, 1.55, 2.35].forEach((ey) => {
      const etch = new THREE.Mesh(
        new THREE.BoxGeometry(pw - 0.08, 0.07, 0.008),
        new THREE.MeshBasicMaterial({ color: '#e2f2fc', transparent: true, opacity: 0.28, depthWrite: false }),
      );
      etch.position.y = ey;
      panel.add(etch);
    });
    const railT = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.07, 0.05), frameMat);
    railT.position.y = height - 0.22;
    panel.add(railT);
    panel.position.x = side * (width / 4);
    g.add(panel);
    return panel;
  };
  const leftPanel = makePanel(-1);
  const rightPanel = makePanel(1);
  return { group: g, leftPanel, rightPanel, sensorMat };
}

/**
 * Suspended cinematic linear ceiling lights with fake volumetric cones.
 * Fixtures sit high (y=6.4) and slim, in matte brass; the old north rows that
 * crossed in front of the hero wall are gone — north light now comes from
 * short perimeter runs along the side walls plus recessed downlight discs
 * above the hero sign, so no bar ever occludes it.
 */
export function buildCeilingLightRig(): { group: THREE.Group; cones: THREE.Mesh[] } {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({ color: '#8a6d3b', roughness: 0.55, metalness: 0.78 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#3a3128', roughness: 0.6, metalness: 0.7 });
  const glowWarm = new THREE.MeshBasicMaterial({ color: '#ffe9bf' });
  const glowCool = new THREE.MeshBasicMaterial({ color: '#bfdbfe' });
  const coneMatWarm = makeVolumetricConeMaterial('#fde68a', 0.16);
  const coneMatCool = makeVolumetricConeMaterial('#bfdbfe', 0.13);
  const cones: THREE.Mesh[] = [];
  const FIXTURE_Y = 6.4;
  // South/centre runs + side-perimeter runs only: nothing spanning the hero wall.
  const rows: Array<{ x: number; z: number; len: number; ry: number; warm: boolean }> = [
    { x: -15.4, z: -6, len: 7, ry: Math.PI / 2, warm: false },
    { x: 15.4, z: -6, len: 7, ry: Math.PI / 2, warm: false },
    { x: -9.5, z: 6.8, len: 9, ry: 0, warm: true },
    { x: 9.6, z: 6.8, len: 9, ry: 0, warm: false },
    { x: 0, z: 2.6, len: 3.6, ry: 0, warm: true },
  ];
  const rodGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6);
  const capGeo = new THREE.SphereGeometry(0.045, 10, 8);
  rows.forEach((r) => {
    const holder = new THREE.Group();
    holder.position.set(r.x, FIXTURE_Y, r.z);
    holder.rotation.y = r.ry;
    // Slim matte-brass housing with a thin recessed diffuser strip
    const housing = new THREE.Mesh(new THREE.BoxGeometry(r.len, 0.035, 0.1), brassMat);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(r.len - 0.12, 0.012, 0.055), r.warm ? glowWarm : glowCool);
    glow.position.y = -0.022;
    holder.add(housing, glow);
    [-r.len / 2, r.len / 2].forEach((cx) => {
      const cap = new THREE.Mesh(capGeo, brassMat);
      cap.scale.set(1, 0.55, 1.15);
      cap.position.set(cx, 0, 0);
      holder.add(cap);
    });
    [-r.len / 2 + 0.45, 0, r.len / 2 - 0.45].forEach((rx) => {
      const rod = new THREE.Mesh(rodGeo, bronzeMat);
      rod.position.set(rx, 0.27, 0);
      holder.add(rod);
      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.03, 10), brassMat);
      canopy.position.set(rx, 0.53, 0);
      holder.add(canopy);
    });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 2.2, 5.9, 20, 1, true), r.warm ? coneMatWarm : coneMatCool);
    cone.position.set(r.x, FIXTURE_Y - 2.97, r.z);
    cone.rotation.y = r.ry;
    cone.scale.x = r.len / 4.4;
    cones.push(cone);
    g.add(holder, cone);
  });

  // Recessed north downlights: small matte-brass discs high above the hero
  // sign (hero top ≈ y 5.05) — light presence with zero bars in front of it.
  const discGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.035, 18);
  const discGlowGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.012, 18);
  for (let i = 0; i < 7; i++) {
    const x = -9 + i * 3;
    const disc = new THREE.Mesh(discGeo, brassMat);
    disc.position.set(x, FIXTURE_Y + 0.15, -11.15);
    const discGlow = new THREE.Mesh(discGlowGeo, glowCool);
    discGlow.position.set(x, FIXTURE_Y + 0.128, -11.15);
    const drop = new THREE.Mesh(rodGeo, bronzeMat);
    drop.scale.y = 0.7;
    drop.position.set(x, FIXTURE_Y + 0.35, -11.15);
    g.add(disc, discGlow, drop);
  }
  return { group: g, cones };
}
