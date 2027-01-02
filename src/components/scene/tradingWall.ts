import * as THREE from 'three';
import type { MarketSnapshot } from '../../shared/types';
import { HUB_CENTER, MAT, box, cylSegment, ringSlab } from './common';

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

  // Schermo curvo + housing scuro con spessore: pannello retro dietro il
  // display (r=31.45), chiusure sopra/sotto/lati tra display (r=31) e retro,
  // bezel frontale sui bordi. Niente retro specchiato a vista.
  const a0 = -Math.PI / 2 - 0.48, a1 = -Math.PI / 2 + 0.48;
  const screen = cylSegment(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), 31, 8.2, 13.6, a0, a1, 48);
  g.add(screen);
  const housing = new THREE.MeshStandardMaterial({
    color: 0x11181f, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide,
  });
  const back = cylSegment(housing, 31.45, 8.95, 13.6, a0 - 0.04, a1 + 0.04, 48); // y 9.125..18.075
  g.add(back);
  g.add(ringSlab(housing, 30.9, 31.5, 18.08, 0.16, a0 - 0.04, a1 + 0.04, 48)); // chiusura sopra
  g.add(ringSlab(housing, 30.9, 31.5, 9.28, 0.16, a0 - 0.04, a1 + 0.04, 48)); // chiusura sotto
  for (const a of [a0 - 0.04, a1 + 0.04]) {
    // Chiusura laterale radiale tra display e pannello retro.
    g.add(box(housing, 0.62, 8.95, 0.18, Math.cos(a) * 31.2, 13.6, Math.sin(a) * 31.2, -a));
  }
  // Bezel frontale scuro sui 4 bordi del display.
  g.add(cylSegment(MAT.darkMetal, 30.93, 0.34, 17.72, a0 - 0.015, a1 + 0.015, 48));
  g.add(cylSegment(MAT.darkMetal, 30.93, 0.34, 9.48, a0 - 0.015, a1 + 0.015, 48));
  for (const a of [a0, a1]) {
    g.add(box(MAT.darkMetal, 0.18, 8.6, 0.18, Math.cos(a) * 30.93, 13.6, Math.sin(a) * 30.93, -a));
  }
  // Supporti radiali housing -> parete curva (r=35.5): 3 alti sulla parete
  // balconata 2 (y=16.7), 3 bassi sulla parete balconata 1 (y=10.3, sotto
  // la soletta livello 2). Piastre di attacco su retro e parete.
  for (const a of [a0 + 0.14, -Math.PI / 2, a1 - 0.14]) {
    for (const y of [16.7, 10.3]) {
      g.add(box(MAT.darkMetal, 4.35, 0.22, 0.22, Math.cos(a) * 33.45, y, Math.sin(a) * 33.45, -a));
      g.add(box(MAT.darkMetal, 0.16, 0.8, 0.8, Math.cos(a) * 31.52, y, Math.sin(a) * 31.52, -a));
      g.add(box(MAT.darkMetal, 0.16, 0.8, 0.8, Math.cos(a) * 35.42, y, Math.sin(a) * 35.42, -a));
    }
  }
  return {
    group: g,
    setData: (m, label) => { markets = m ?? []; mt5Label = label; lastDraw = -10; },
    update: (t) => { if (t - lastDraw >= 1) { lastDraw = t; draw(); } },
  };
}
