import * as THREE from 'three';
import type { MarketSnapshot } from '../../shared/types';
import { HUB_CENTER, MAT, box, cylSegment } from './common';

// Maxischermo curvo "NEXUS AURELIA - GLOBAL TRADING HUB": CanvasTexture con
// mercati VERI dal server, orologi veri, MT5 onesto. Redraw max 1 volta/sec.
export interface TradingWallRefs {
  group: THREE.Group;
  setData: (markets: MarketSnapshot[], mt5Label: string) => void;
  update: (t: number) => void;
}

export function buildTradingWall(mobile: boolean): TradingWallRefs {
  const g = new THREE.Group(); g.name = 'trading-wall';
  g.position.set(HUB_CENTER.x, 0, HUB_CENTER.z);
  const W = mobile ? 1024 : 1536, H = mobile ? 448 : 640;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; // vista da dentro cilindro

  let markets: MarketSnapshot[] = [];
  let mt5Label = 'NON COLLEGATO';
  let lastDraw = -10;

  const draw = () => {
    const x = canvas.getContext('2d')!;
    const s = W / 1536;
    x.fillStyle = '#0a1626'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(99,220,255,.25)'; x.lineWidth = 2;
    x.strokeRect(10 * s, 10 * s, W - 20 * s, H - 20 * s);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    x.font = `bold ${54 * s}px Georgia,serif`;
    x.fillText('NEXUS AURELIA - GLOBAL TRADING HUB', W / 2, 72 * s);
    x.fillStyle = '#63dcff'; x.font = `bold ${26 * s}px sans-serif`;
    x.fillText(`MT5 ${mt5Label} · PAPER NON PROVATO · dati reali server`, W / 2, 112 * s);
    // Orologi veri fusi orari.
    const zones: Array<[string, string]> = [['NEW YORK', 'America/New_York'], ['LONDRA', 'Europe/London'], ['DUBAI', 'Asia/Dubai'], ['TOKYO', 'Asia/Tokyo']];
    zones.forEach(([label, tz], i) => {
      const cx = W * (0.14 + i * 0.24), cy = 205 * s, r = 62 * s;
      x.strokeStyle = '#3d6a8a'; x.lineWidth = 4 * s;
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      const now = new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
      const ha = ((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2 - Math.PI / 2;
      const ma = (now.getMinutes() + now.getSeconds() / 60) / 60 * Math.PI * 2 - Math.PI / 2;
      x.strokeStyle = '#fff'; x.lineWidth = 6 * s;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(ha) * r * 0.55, cy + Math.sin(ha) * r * 0.55); x.stroke();
      x.lineWidth = 4 * s;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(ma) * r * 0.82, cy + Math.sin(ma) * r * 0.82); x.stroke();
      x.fillStyle = '#9fc6dd'; x.font = `bold ${24 * s}px sans-serif`;
      x.fillText(label, cx, cy + r + 34 * s);
    });
    // Mercati veri (o DATA UNAVAILABLE onesto).
    const rows = markets.filter((m) => typeof m.price === 'number' && m.price > 0).slice(0, 8);
    x.textAlign = 'left'; x.font = `bold ${30 * s}px monospace`;
    if (!rows.length) {
      x.fillStyle = '#f39c12';
      x.fillText('MERCATI: DATA UNAVAILABLE', 60 * s, 380 * s);
    }
    rows.forEach((m, i) => {
      const col = i < 4 ? 60 * s : W / 2 + 40 * s;
      const ry = (360 + (i % 4) * 62) * s;
      const chg = typeof m.change24hPct === 'number' ? m.change24hPct : null;
      x.fillStyle = '#dfeaf2';
      x.fillText(`${m.symbol}`, col, ry);
      x.fillStyle = '#ffffff';
      x.fillText(`${m.price!.toLocaleString('it-IT', { maximumFractionDigits: m.price! < 10 ? 4 : 2 })}`, col + 300 * s, ry);
      x.fillStyle = chg === null ? '#8aa' : chg >= 0 ? '#2ecc71' : '#e74c3c';
      x.fillText(chg === null ? 'n/d' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, col + 560 * s, ry);
    });
    // Sparkline prezzi veri della prima riga disponibile.
    if (rows.length > 2) {
      const prices = (rows[0].recentPrices?.length ?? 0) > 2 ? rows[0].recentPrices! : rows.map((m) => m.price!);
      const min = Math.min(...prices), max = Math.max(...prices), span = (max - min) || 1;
      x.strokeStyle = '#63dcff'; x.lineWidth = 4 * s; x.beginPath();
      prices.forEach((p, i) => {
        const px = 60 * s + i * ((W - 120 * s) / (prices.length - 1));
        const py = H - 40 * s - ((p - min) / span) * 70 * s;
        i ? x.lineTo(px, py) : x.moveTo(px, py);
      });
      x.stroke();
    }
    tex.needsUpdate = true;
  };
  draw();

  // Schermo curvo + cornice.
  const a0 = -Math.PI / 2 - 0.48, a1 = -Math.PI / 2 + 0.48;
  const screen = cylSegment(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), 31, 8.2, 13.6, a0, a1, 48);
  g.add(screen);
  const frameTop = cylSegment(MAT.darkMetal, 31.15, 0.35, 17.85, a0 - 0.02, a1 + 0.02, 48);
  const frameBot = cylSegment(MAT.darkMetal, 31.15, 0.35, 9.35, a0 - 0.02, a1 + 0.02, 48);
  g.add(frameTop); g.add(frameBot);
  for (const a of [a0, a1]) {
    const post = box(MAT.darkMetal, 0.35, 8.6, 0.35, Math.cos(a) * 31.1, 13.6, Math.sin(a) * 31.1);
    g.add(post);
  }
  return {
    group: g,
    setData: (m, label) => { markets = m ?? []; mt5Label = label; lastDraw = -10; },
    update: (t) => { if (t - lastDraw >= 1) { lastDraw = t; draw(); } },
  };
}
