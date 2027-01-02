import * as THREE from 'three';
import type { MarketSnapshot } from '../../shared/types';
import { HUB_CENTER, MAT, box, cylSegment, ringSlab } from './common';

// Maxischermo curvo "NEXUS AURELIA - GLOBAL TRADING HUB": UN solo arco
// CylinderGeometry aperto con UNA CanvasTexture 2048x512 (header, KPI,
// orologi veri, mercati VERI dal server, grafico) in un blocco continuo:
// niente bande nere vuote, niente pallini verdi flottanti. MT5 onesto.
// Redraw max 1 volta/sec.
export interface TradingWallRefs {
  group: THREE.Group;
  setData: (markets: MarketSnapshot[], mt5Label: string) => void;
  update: (t: number) => void;
}

export function buildTradingWall(mobile: boolean): TradingWallRefs {
  void mobile; // stessa texture fissa 2048x512 su telefono e PC
  const g = new THREE.Group(); g.name = 'trading-wall';
  g.position.set(HUB_CENTER.x, 0, HUB_CENTER.z);
  const W = 2048, H = 512;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; // vista da dentro cilindro

  let markets: MarketSnapshot[] = [];
  let mt5Label = 'NON COLLEGATO';
  let lastDraw = -10;

  const draw = () => {
    const x = canvas.getContext('2d')!;
    // Pannello unico continuo: gradiente + griglia leggera su TUTTA la
    // superficie, sezioni che riempiono il canvas senza bande vuote.
    const grad = x.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0d2038'); grad.addColorStop(0.55, '#0a1828'); grad.addColorStop(1, '#081220');
    x.fillStyle = grad; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(99,220,255,0.07)'; x.lineWidth = 1;
    for (let gx = 0; gx <= W; gx += 64) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = 0; gy <= H; gy += 64) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
    x.strokeStyle = 'rgba(99,220,255,0.55)'; x.lineWidth = 4; x.strokeRect(4, 4, W - 8, H - 8);

    const rows = markets.filter((m) => typeof m.price === 'number' && m.price > 0).slice(0, 8);
    // Header continuo a tutta larghezza.
    x.fillStyle = 'rgba(16,42,72,0.92)'; x.fillRect(8, 8, W - 16, 92);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    x.font = 'bold 56px Georgia,serif';
    x.fillText('NEXUS AURELIA - GLOBAL TRADING HUB', W / 2, 66);
    x.fillStyle = '#63dcff'; x.font = 'bold 27px sans-serif';
    x.fillText(`MT5 ${mt5Label} · PAPER NON PROVATO · mercati live ${rows.length}/25 · dati reali server`, W / 2, 94);

    // Colonna KPI sinistra: numeri veri o dichiarati, niente pallini.
    const kpis: Array<[string, string]> = [
      ['MERCATI LIVE', `${rows.length} / 25`],
      ['MT5', mt5Label],
      ['PAPER', 'NON PROVATO'],
      ['AGENTI', '30 / 30'],
    ];
    x.textAlign = 'left';
    kpis.forEach(([label, value], i) => {
      const ky = 118 + i * 96;
      x.fillStyle = 'rgba(13,34,58,0.9)'; x.fillRect(16, ky, 400, 86);
      x.strokeStyle = 'rgba(99,220,255,0.35)'; x.lineWidth = 2; x.strokeRect(16, ky, 400, 86);
      x.fillStyle = '#8fb8d8'; x.font = 'bold 24px sans-serif'; x.fillText(label, 36, ky + 34);
      x.fillStyle = '#ffffff'; x.font = 'bold 36px sans-serif'; x.fillText(value, 36, ky + 74);
    });

    // Orologi veri fusi orari (centro).
    const zones: Array<[string, string]> = [['NEW YORK', 'America/New_York'], ['LONDRA', 'Europe/London'], ['DUBAI', 'Asia/Dubai'], ['TOKYO', 'Asia/Tokyo']];
    zones.forEach(([label, tz], i) => {
      const cx = 560 + i * 190, cy = 205, r = 72;
      x.fillStyle = 'rgba(13,34,58,0.9)'; x.fillRect(cx - 88, 118, 176, 190);
      x.strokeStyle = 'rgba(99,220,255,0.35)'; x.lineWidth = 2; x.strokeRect(cx - 88, 118, 176, 190);
      x.strokeStyle = '#3d6a8a'; x.lineWidth = 5;
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
      const now = new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
      const ha = ((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2 - Math.PI / 2;
      const ma = (now.getMinutes() + now.getSeconds() / 60) / 60 * Math.PI * 2 - Math.PI / 2;
      x.strokeStyle = '#ffffff'; x.lineWidth = 7;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(ha) * r * 0.55, cy + Math.sin(ha) * r * 0.55); x.stroke();
      x.lineWidth = 5;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(ma) * r * 0.82, cy + Math.sin(ma) * r * 0.82); x.stroke();
      x.fillStyle = '#9fc6dd'; x.font = 'bold 25px sans-serif'; x.textAlign = 'center';
      x.fillText(label, cx, 298);
      x.textAlign = 'left';
    });

    // Tabella mercati veri destra (o DATA UNAVAILABLE onesto).
    x.fillStyle = 'rgba(13,34,58,0.9)'; x.fillRect(1330, 118, 702, 190);
    x.strokeStyle = 'rgba(99,220,255,0.35)'; x.lineWidth = 2; x.strokeRect(1330, 118, 702, 190);
    x.font = 'bold 31px monospace';
    if (!rows.length) {
      x.fillStyle = '#f39c12';
      x.fillText('MERCATI: DATA UNAVAILABLE', 1360, 190);
      x.fillStyle = '#8fb8d8'; x.font = '24px sans-serif';
      x.fillText('nessun prezzo inventato', 1360, 235);
    }
    rows.slice(0, 4).forEach((m, i) => {
      const ry = 162 + i * 42;
      const chg = typeof m.change24hPct === 'number' ? m.change24hPct : null;
      x.fillStyle = '#dfeaf2'; x.fillText(m.symbol, 1356, ry);
      x.fillStyle = '#ffffff';
      x.fillText(m.price!.toLocaleString('it-IT', { maximumFractionDigits: m.price! < 10 ? 4 : 2 }), 1560, ry);
      x.fillStyle = chg === null ? '#8aa5b8' : chg >= 0 ? '#7fd8a8' : '#e74c3c';
      x.fillText(chg === null ? 'n/d' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, 1840, ry);
    });

    // Fascia inferiore continua: seconda meta' mercati + grafico prezzi veri.
    x.fillStyle = 'rgba(11,28,48,0.92)'; x.fillRect(432, 322, 1600, 174);
    x.strokeStyle = 'rgba(99,220,255,0.35)'; x.lineWidth = 2; x.strokeRect(432, 322, 1600, 174);
    x.font = 'bold 29px monospace';
    rows.slice(4, 8).forEach((m, i) => {
      const col = i < 2 ? 460 : 940;
      const ry = 372 + (i % 2) * 52;
      const chg = typeof m.change24hPct === 'number' ? m.change24hPct : null;
      x.fillStyle = '#dfeaf2'; x.fillText(m.symbol, col, ry);
      x.fillStyle = '#ffffff';
      x.fillText(m.price!.toLocaleString('it-IT', { maximumFractionDigits: m.price! < 10 ? 4 : 2 }), col + 190, ry);
      x.fillStyle = chg === null ? '#8aa5b8' : chg >= 0 ? '#7fd8a8' : '#e74c3c';
      x.fillText(chg === null ? 'n/d' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, col + 390, ry);
    });
    if (rows.length > 2) {
      const prices = (rows[0].recentPrices?.length ?? 0) > 2 ? rows[0].recentPrices! : rows.map((m) => m.price!);
      const min = Math.min(...prices), max = Math.max(...prices), span = (max - min) || 1;
      x.fillStyle = '#8fb8d8'; x.font = 'bold 23px sans-serif';
      x.fillText(`${rows[0].symbol} serie vera`, 1460, 356);
      x.strokeStyle = '#63dcff'; x.lineWidth = 4; x.beginPath();
      prices.forEach((pr, i) => {
        const px = 1460 + i * (540 / Math.max(1, prices.length - 1));
        const py = 478 - ((pr - min) / span) * 100;
        if (i) x.lineTo(px, py); else x.moveTo(px, py);
      });
      x.stroke();
    } else if (rows.length) {
      x.fillStyle = '#8fb8d8'; x.font = 'bold 24px sans-serif';
      x.fillText('serie prezzi non disponibile', 1460, 410);
    }
    tex.needsUpdate = true;
  };
  draw();

  // UNICO arco schermo: CylinderGeometry aperto, una sola mesh/texture.
  // Alzato (+0,7 m) e avanzato verso il centro (r 31 -> 29,6), altezza
  // 7,4 m: la balconata superiore ha apertura centrale e non taglia piu'
  // il pannello dal basso; il bordo alto resta dentro la cupola.
  const a0 = -Math.PI / 2 - 0.48, a1 = -Math.PI / 2 + 0.48;
  const WALL_R = 29.6, WALL_Y = 14.3, WALL_H = 7.4;
  const screenGeo = new THREE.CylinderGeometry(WALL_R, WALL_R, WALL_H, 64, 1, true, Math.PI / 2 - a1, a1 - a0);
  const screen = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  screen.name = 'trading-wall-single-arc';
  screen.position.y = WALL_Y;
  g.add(screen);
  // Housing scuro sottile dietro (cornice, non banda nera sul pannello).
  const housing = new THREE.MeshStandardMaterial({
    color: 0x11181f, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide,
  });
  const back = cylSegment(housing, WALL_R + 0.45, WALL_H + 0.3, WALL_Y, a0 - 0.03, a1 + 0.03, 64);
  g.add(back);
  g.add(ringSlab(housing, WALL_R - 0.05, WALL_R + 0.5, WALL_Y + WALL_H / 2 + 0.16, 0.14, a0 - 0.03, a1 + 0.03, 64)); // chiusura sopra
  g.add(ringSlab(housing, WALL_R - 0.05, WALL_R + 0.5, WALL_Y - WALL_H / 2 - 0.02, 0.14, a0 - 0.03, a1 + 0.03, 64)); // chiusura sotto
  for (const a of [a0 - 0.03, a1 + 0.03]) {
    g.add(box(housing, 0.55, WALL_H + 0.3, 0.16, Math.cos(a) * (WALL_R + 0.2), WALL_Y, Math.sin(a) * (WALL_R + 0.2), -a));
  }
  // Bezel sottile sui bordi (0.18, non banda vuota).
  g.add(cylSegment(MAT.darkMetal, WALL_R - 0.05, 0.18, WALL_Y + WALL_H / 2 - 0.04, a0 - 0.01, a1 + 0.01, 64));
  g.add(cylSegment(MAT.darkMetal, WALL_R - 0.05, 0.18, WALL_Y - WALL_H / 2 + 0.04, a0 - 0.01, a1 + 0.01, 64));
  for (const a of [a0, a1]) {
    g.add(box(MAT.darkMetal, 0.14, WALL_H + 0.1, 0.14, Math.cos(a) * (WALL_R - 0.05), WALL_Y, Math.sin(a) * (WALL_R - 0.05), -a));
  }
  // Supporti radiali housing -> parete curva (r=35.5) con piastre.
  for (const a of [a0 + 0.14, -Math.PI / 2, a1 - 0.14]) {
    for (const y of [WALL_Y + 2.9, WALL_Y - 2.9]) {
      g.add(box(MAT.darkMetal, 5.55, 0.22, 0.22, Math.cos(a) * 32.78, y, Math.sin(a) * 32.78, -a));
      g.add(box(MAT.darkMetal, 0.16, 0.8, 0.8, Math.cos(a) * (WALL_R + 0.52), y, Math.sin(a) * (WALL_R + 0.52), -a));
      g.add(box(MAT.darkMetal, 0.16, 0.8, 0.8, Math.cos(a) * 35.42, y, Math.sin(a) * 35.42, -a));
    }
  }
  return {
    group: g,
    setData: (m, label) => { markets = m ?? []; mt5Label = label; lastDraw = -10; },
    update: (t) => { if (t - lastDraw >= 1) { lastDraw = t; draw(); } },
  };
}
