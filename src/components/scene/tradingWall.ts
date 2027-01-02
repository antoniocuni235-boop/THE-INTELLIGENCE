import * as THREE from 'three';
import type { MarketSnapshot } from '../../shared/types';
import { HUB_CENTER, MAT, box, cylSegment, ringSlab } from './common';

// Maxischermo curvo "NEXUS AURELIA - GLOBAL TRADING HUB": UN solo arco
// CylinderGeometry aperto con UNA CanvasTexture 3072x768 (layout logico 2048x512, scala 1.5), disegno a
// livelli per nitidezza senza uccidere gli FPS telefono:
// - statico (sfondo, griglia, pannelli, quadranti orologi, titolo)
//   disegnato UNA volta su canvas offscreen e riusato;
// - dinamico (lancette 5 orologi veri con secondi fluidi, KPI, tabella
//   mercati veri con spread dichiarato, grafico candele/linea vero,
//   ticker scorrevole) ridisegnato a intervallo controllato:
//   100 ms camera vicina / Vista foto, 250 ms lontano. Mai ogni frame.
// anisotropy clamp 4 + mipmaps: niente impastamento da lontano.
// Dati solo veri dal server: manca il dato = DATA UNAVAILABLE, MT5 onesto.
export interface TradingWallRefs {
  group: THREE.Group;
  setData: (markets: MarketSnapshot[], mt5Label: string) => void;
  update: (t: number, camPos?: THREE.Vector3) => void;
}

export const WALL_CLOCKS: Array<[string, string]> = [
  ['NEW YORK', 'America/New_York'],
  ['LONDRA', 'Europe/London'],
  ['ATENE', 'Europe/Athens'],
  ['TOKYO', 'Asia/Tokyo'],
  ['SYDNEY', 'Australia/Sydney'],
];
export const WALL_TEXTURE = { width: 3072, height: 768, logicalWidth: 2048, logicalHeight: 512, anisotropy: 4, clockMsNear: 100, clockMsFar: 250 } as const;

// Ora vera in un fuso, secondi fluidi: parti da Intl + millisecondi reali
// (gli offset di fuso sono minuti interi, i ms sono gli stessi ovunque).
export function zonedTime(tz: string, now = new Date()): { h: number; m: number; s: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { h: get('hour') % 24, m: get('minute'), s: get('second') + now.getMilliseconds() / 1000 };
}

const fmtPrice = (v: number) => v.toLocaleString('it-IT', { maximumFractionDigits: v < 10 ? 4 : 2 });

export function buildTradingWall(mobile: boolean): TradingWallRefs {
  void mobile; // stessa texture fissa 3072x768 su telefono e PC
  const g = new THREE.Group(); g.name = 'trading-wall';
  g.position.set(HUB_CENTER.x, 0, HUB_CENTER.z);
  const W = WALL_TEXTURE.width, H = WALL_TEXTURE.height;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = WALL_TEXTURE.anisotropy; // clamp 4: nitido, costo basso
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.repeat.x = -1; tex.offset.x = 1; // UV 0..1 specchiata, niente doppie bande

  let markets: MarketSnapshot[] = [];
  let mt5Label = 'NON COLLEGATO';
  let lastDraw = -10;

  // Layout unico (px canvas): header / KPI+orologi+tabella / grafico+mercati / ticker.
  const CLOCK_CY = 176, CLOCK_R = 58;
  const clockCx = (i: number) => 452 + i * 172;

  // --- Livello statico: disegnato una volta sola su canvas offscreen. ---
  const staticCanvas = document.createElement('canvas'); staticCanvas.width = W; staticCanvas.height = H;
  {
    const x = staticCanvas.getContext('2d')!; x.scale(W / 2048, H / 512);
    const grad = x.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0d2038'); grad.addColorStop(0.55, '#0a1828'); grad.addColorStop(1, '#081220');
    x.fillStyle = grad; x.fillRect(0, 0, 2048, 512);
    x.strokeStyle = 'rgba(99,220,255,0.06)'; x.lineWidth = 1;
    for (let gx = 0; gx <= 2048; gx += 64) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, 512); x.stroke(); }
    for (let gy = 0; gy <= 512; gy += 64) { x.beginPath(); x.moveTo(0, gy); x.lineTo(2048, gy); x.stroke(); }
    x.strokeStyle = 'rgba(99,220,255,0.55)'; x.lineWidth = 4; x.strokeRect(4, 4, 2040, 504);
    // Header + titolo (statico), stato connessione disegnato nel dinamico.
    x.fillStyle = 'rgba(16,42,72,0.92)'; x.fillRect(8, 8, 2032, 76);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    x.font = 'bold 50px Georgia,serif';
    x.fillText('NEXUS AURELIA - GLOBAL TRADING HUB', 1024, 60);
    x.textAlign = 'left';
    const panel = (px: number, py: number, pw: number, ph: number) => {
      x.fillStyle = 'rgba(13,34,58,0.9)'; x.fillRect(px, py, pw, ph);
      x.strokeStyle = 'rgba(99,220,255,0.35)'; x.lineWidth = 2; x.strokeRect(px, py, pw, ph);
    };
    // KPI sinistra (etichette statiche, valori dinamici).
    ['MERCATI LIVE', 'MT5', 'PAPER', 'AGENTI'].forEach((label, i) => {
      const ky = 96 + i * 90;
      panel(16, ky, 320, 82);
      x.fillStyle = '#8fb8d8'; x.font = 'bold 22px sans-serif'; x.fillText(label, 34, ky + 32);
    });
    // Pannello orologi: quadranti, tacche e nomi statici; lancette dinamiche.
    panel(352, 96, 880, 204);
    WALL_CLOCKS.forEach(([label], i) => {
      const cx = clockCx(i);
      x.fillStyle = '#0a1a2e'; x.beginPath(); x.arc(cx, CLOCK_CY, CLOCK_R + 6, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#3d6a8a'; x.lineWidth = 5;
      x.beginPath(); x.arc(cx, CLOCK_CY, CLOCK_R, 0, Math.PI * 2); x.stroke();
      for (let tick = 0; tick < 60; tick++) {
        const a = tick / 60 * Math.PI * 2, big = tick % 5 === 0;
        const r1 = CLOCK_R - (big ? 13 : 7);
        x.strokeStyle = big ? '#dfeaf2' : 'rgba(159,198,221,0.55)'; x.lineWidth = big ? 4 : 2;
        x.beginPath();
        x.moveTo(cx + Math.sin(a) * r1, CLOCK_CY - Math.cos(a) * r1);
        x.lineTo(cx + Math.sin(a) * (CLOCK_R - 3), CLOCK_CY - Math.cos(a) * (CLOCK_R - 3));
        x.stroke();
      }
      x.fillStyle = '#9fc6dd'; x.font = 'bold 23px sans-serif'; x.textAlign = 'center';
      x.fillText(label, cx, 290);
      x.textAlign = 'left';
    });
    // Tabella mercati destra: intestazioni statiche.
    panel(1248, 96, 784, 204);
    x.fillStyle = '#8fb8d8'; x.font = 'bold 21px sans-serif';
    x.fillText('TICKER', 1272, 128); x.fillText('PREZZO', 1470, 128);
    x.fillText('24H %', 1700, 128); x.fillText('SPREAD DIC.', 1850, 128);
    // Grafico principale + seconda meta' mercati.
    panel(352, 312, 880, 132);
    panel(1248, 312, 784, 132);
    // Barra ticker in basso.
    x.fillStyle = 'rgba(8,20,38,0.96)'; x.fillRect(8, 456, 2032, 48);
    x.strokeStyle = 'rgba(243,210,122,0.5)'; x.lineWidth = 2; x.strokeRect(8, 456, 2032, 48);
  }

  const draw = (t: number) => {
    const x = canvas.getContext('2d')!;
    x.save(); x.scale(W / 2048, H / 512);
    x.drawImage(staticCanvas, 0, 0, 2048, 512); // statico cachato, mai ridisegnato
    const rows = markets.filter((m) => typeof m.price === 'number' && m.price > 0).slice(0, 8);
    const now = new Date();
    // Stato connessione + ora locale/UTC nell'header.
    x.textAlign = 'right'; x.fillStyle = '#63dcff'; x.font = 'bold 24px sans-serif';
    x.fillText(`MT5 ${mt5Label} · LIVE ${rows.length}/25`, 2020, 44);
    x.fillStyle = '#9fc6dd'; x.font = '21px monospace';
    x.fillText(`${now.toLocaleTimeString('it-IT')} locale · ${now.toISOString().slice(11, 19)} UTC`, 2020, 72);
    x.textAlign = 'left'; x.fillStyle = '#f3d27a'; x.font = 'bold 24px sans-serif';
    x.fillText('PAPER NON PROVATO', 28, 44);
    x.fillStyle = '#9fc6dd'; x.font = '21px sans-serif';
    x.fillText('dati reali server', 28, 72);

    // Valori KPI veri o dichiarati.
    const kpiValues = [`${rows.length} / 25`, mt5Label, 'NON PROVATO', '30 / 30'];
    kpiValues.forEach((value, i) => {
      x.fillStyle = '#ffffff'; x.font = 'bold 33px sans-serif';
      x.fillText(value, 34, 96 + i * 90 + 68);
    });

    // Lancette vere 5 fusi: ore/minuti/secondi fluidi + ora digitale.
    WALL_CLOCKS.forEach(([, tz], i) => {
      const cx = clockCx(i);
      const { h, m, s } = zonedTime(tz, now);
      const hand = (angle: number, len: number, width: number, color: string) => {
        x.strokeStyle = color; x.lineWidth = width; x.lineCap = 'round';
        x.beginPath();
        x.moveTo(cx - Math.sin(angle) * 10, CLOCK_CY + Math.cos(angle) * 10);
        x.lineTo(cx + Math.sin(angle) * len, CLOCK_CY - Math.cos(angle) * len);
        x.stroke(); x.lineCap = 'butt';
      };
      hand(((h % 12) + m / 60) / 12 * Math.PI * 2, CLOCK_R * 0.52, 8, '#ffffff');
      hand((m + s / 60) / 60 * Math.PI * 2, CLOCK_R * 0.78, 5, '#dfeaf2');
      hand(s / 60 * Math.PI * 2, CLOCK_R * 0.88, 2.5, '#f3d27a'); // secondi fluidi
      x.fillStyle = '#f3d27a'; x.beginPath(); x.arc(cx, CLOCK_CY, 5, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#ffffff'; x.font = 'bold 22px monospace'; x.textAlign = 'center';
      x.fillText(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(Math.floor(s)).padStart(2, '0')}`, cx, CLOCK_CY + CLOCK_R + 30);
      x.textAlign = 'left';
    });

    // Tabella prezzi veri con variazione e spread dichiarato dal server.
    x.font = 'bold 28px monospace';
    if (!rows.length) {
      x.fillStyle = '#f39c12'; x.fillText('MERCATI: DATA UNAVAILABLE', 1272, 190);
      x.fillStyle = '#8fb8d8'; x.font = '23px sans-serif';
      x.fillText('nessun prezzo inventato', 1272, 232);
    }
    rows.slice(0, 4).forEach((m, i) => {
      const ry = 170 + i * 36;
      const chg = typeof m.change24hPct === 'number' ? m.change24hPct : null;
      x.fillStyle = '#dfeaf2'; x.fillText(m.symbol, 1272, ry);
      x.fillStyle = '#ffffff'; x.fillText(fmtPrice(m.price!), 1470, ry);
      x.fillStyle = chg === null ? '#8aa5b8' : chg >= 0 ? '#7fd8a8' : '#e74c3c';
      x.fillText(chg === null ? 'n/d' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, 1700, ry);
      x.fillStyle = '#9fc6dd';
      x.fillText(`${(m.spreadPctDeclared ?? 0).toFixed(3)}%`, 1850, ry);
    });

    // Grafico principale: candele vere se ci sono, altrimenti linea serie
    // vera, griglia orizzontale, asse prezzi a destra, ultimo prezzo.
    const chart = rows[0];
    x.fillStyle = '#8fb8d8'; x.font = 'bold 22px sans-serif';
    x.fillText(chart ? `${chart.symbol} · serie vera server` : 'grafico: DATA UNAVAILABLE', 376, 342);
    const gx0 = 376, gx1 = 1130, gy0 = 352, gy1 = 432;
    x.strokeStyle = 'rgba(99,220,255,0.16)'; x.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const gy = gy0 + (gy1 - gy0) * i / 3;
      x.beginPath(); x.moveTo(gx0, gy); x.lineTo(gx1, gy); x.stroke();
    }
    if (chart) {
      const candles = (chart.candles ?? []).slice(-48);
      const pts = candles.length > 2 ? candles.map((c) => c.close) : (chart.recentPrices ?? []).slice(-60);
      if (pts.length > 2) {
        const lo = candles.length > 2 ? Math.min(...candles.map((c) => c.low)) : Math.min(...pts);
        const hi = candles.length > 2 ? Math.max(...candles.map((c) => c.high)) : Math.max(...pts);
        const span = (hi - lo) || 1;
        const Y = (v: number) => gy1 - ((v - lo) / span) * (gy1 - gy0);
        x.fillStyle = '#8aa5b8'; x.font = '19px monospace';
        x.fillText(fmtPrice(hi), gx1 + 10, gy0 + 8);
        x.fillText(fmtPrice(lo), gx1 + 10, gy1);
        if (candles.length > 2) {
          const bw = (gx1 - gx0) / candles.length;
          candles.forEach((c, i) => {
            const px = gx0 + i * bw, up = c.close >= c.open;
            x.strokeStyle = x.fillStyle = up ? '#2ecc71' : '#e74c3c'; x.lineWidth = 1.6;
            x.beginPath(); x.moveTo(px + bw / 2, Y(c.high)); x.lineTo(px + bw / 2, Y(c.low)); x.stroke();
            x.fillRect(px + 1, Math.min(Y(c.open), Y(c.close)), Math.max(2, bw - 2), Math.max(2, Math.abs(Y(c.close) - Y(c.open))));
          });
        } else {
          // Linea continua + media mobile semplice sulla serie vera.
          const line = (values: number[], color: string, width: number) => {
            x.strokeStyle = color; x.lineWidth = width; x.beginPath();
            values.forEach((v, i) => {
              const px = gx0 + i * ((gx1 - gx0) / Math.max(1, values.length - 1));
              if (i) x.lineTo(px, Y(v)); else x.moveTo(px, Y(v));
            });
            x.stroke();
          };
          const ma = pts.map((_, i) => {
            const slice = pts.slice(Math.max(0, i - 6), i + 1);
            return slice.reduce((a, b) => a + b, 0) / slice.length;
          });
          line(ma, 'rgba(243,210,122,0.85)', 2.5);
          line(pts, '#63dcff', 3.5);
        }
        const lastY = Y(chart.price!);
        x.strokeStyle = 'rgba(243,210,122,0.75)'; x.lineWidth = 1.6; x.setLineDash([7, 6]);
        x.beginPath(); x.moveTo(gx0, lastY); x.lineTo(gx1, lastY); x.stroke(); x.setLineDash([]);
        x.fillStyle = '#f3d27a'; x.font = 'bold 21px monospace';
        x.fillText(fmtPrice(chart.price!), gx1 + 10, Math.max(gy0 + 18, Math.min(gy1, lastY + 7)));
      } else {
        x.fillStyle = '#f39c12'; x.font = 'bold 23px sans-serif';
        x.fillText('SERIE PREZZI NON DISPONIBILE', gx0, 402);
      }
    }
    // Seconda meta' mercati veri.
    x.font = 'bold 27px monospace';
    rows.slice(4, 8).forEach((m, i) => {
      const col = i < 2 ? 1272 : 1660;
      const ry = 372 + (i % 2) * 46;
      const chg = typeof m.change24hPct === 'number' ? m.change24hPct : null;
      x.fillStyle = '#dfeaf2'; x.fillText(m.symbol, col, ry);
      x.fillStyle = '#ffffff'; x.fillText(fmtPrice(m.price!), col + 150, ry);
      x.fillStyle = chg === null ? '#8aa5b8' : chg >= 0 ? '#7fd8a8' : '#e74c3c';
      x.fillText(chg === null ? 'n/d' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`, col + 300, ry);
    });
    if (rows.length <= 4 && rows.length) {
      x.fillStyle = '#8fb8d8'; x.font = '22px sans-serif';
      x.fillText('altri mercati: DATA UNAVAILABLE', 1272, 390);
    }

    // Ticker scorrevole in basso: solo mercati veri, offset dal tempo.
    const ticker = rows.length
      ? rows.map((m) => `${m.symbol} ${fmtPrice(m.price!)} ${typeof m.change24hPct === 'number' ? `${m.change24hPct >= 0 ? '+' : ''}${m.change24hPct.toFixed(2)}%` : 'n/d'}`).join('   ◆   ')
      : 'MERCATI DATA UNAVAILABLE · nessun prezzo inventato';
    x.save();
    x.beginPath(); x.rect(12, 458, 2024, 44); x.clip();
    x.fillStyle = '#f3d27a'; x.font = 'bold 27px monospace';
    const tw = Math.max(1, x.measureText(ticker).width);
    const offset = -((t * 90) % (tw + 240));
    x.fillText(ticker, 24 + offset, 490);
    x.fillText(ticker, 24 + offset + tw + 240, 490);
    x.restore();
    x.restore();
    tex.needsUpdate = true;
  };
  draw(0);

  // UNICO arco schermo: CylinderGeometry aperto, una sola mesh/texture.
  // Alzato e avanzato verso il centro: la balconata non taglia il pannello.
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
  g.add(ringSlab(housing, WALL_R - 0.05, WALL_R + 0.5, WALL_Y + WALL_H / 2 + 0.16, 0.14, a0 - 0.03, a1 + 0.03, 64));
  g.add(ringSlab(housing, WALL_R - 0.05, WALL_R + 0.5, WALL_Y - WALL_H / 2 - 0.02, 0.14, a0 - 0.03, a1 + 0.03, 64));
  for (const a of [a0 - 0.03, a1 + 0.03]) {
    g.add(box(housing, 0.55, WALL_H + 0.3, 0.16, Math.cos(a) * (WALL_R + 0.2), WALL_Y, Math.sin(a) * (WALL_R + 0.2), -a));
  }
  g.add(cylSegment(MAT.darkMetal, WALL_R - 0.05, 0.18, WALL_Y + WALL_H / 2 - 0.04, a0 - 0.01, a1 + 0.01, 64));
  g.add(cylSegment(MAT.darkMetal, WALL_R - 0.05, 0.18, WALL_Y - WALL_H / 2 + 0.04, a0 - 0.01, a1 + 0.01, 64));
  for (const a of [a0, a1]) {
    g.add(box(MAT.darkMetal, 0.14, WALL_H + 0.1, 0.14, Math.cos(a) * (WALL_R - 0.05), WALL_Y, Math.sin(a) * (WALL_R - 0.05), -a));
  }
  for (const a of [a0 + 0.14, -Math.PI / 2, a1 - 0.14]) {
    for (const y of [WALL_Y + 2.9, WALL_Y - 2.9]) {
      g.add(box(MAT.darkMetal, 5.55, 0.22, 0.22, Math.cos(a) * 32.78, y, Math.sin(a) * 32.78, -a));
      g.add(box(MAT.darkMetal, 0.16, 0.8, 0.8, Math.cos(a) * (WALL_R + 0.52), y, Math.sin(a) * (WALL_R + 0.52), -a));
      g.add(box(MAT.darkMetal, 0.16, 0.8, 0.8, Math.cos(a) * 35.42, y, Math.sin(a) * 35.42, -a));
    }
  }
  const wallWorld = new THREE.Vector3(HUB_CENTER.x, WALL_Y, HUB_CENTER.z - WALL_R);
  return {
    group: g,
    setData: (m, label) => { markets = m ?? []; mt5Label = label; lastDraw = -10; },
    update: (t, camPos) => {
      // Lancette fluide vicino (100 ms), throttle lontano (250 ms):
      // texture upload controllato, FPS telefono protetti.
      const near = !camPos || camPos.distanceTo(wallWorld) < 55;
      const interval = (near ? WALL_TEXTURE.clockMsNear : WALL_TEXTURE.clockMsFar) / 1000;
      if (t - lastDraw >= interval) { lastDraw = t; draw(t); }
    },
  };
}
