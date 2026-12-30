import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CENTRAL_DOOR,
  clampTooltip,
  cleanTooltipText,
  estimateTooltipHeight,
  computeAgentMotivation,
  findOfficePath,
  formatSseEvent,
  segmentIntersectsObstacle,
  separateAgents,
  smoothOfficePath,
  updateAgentMotivation,
  type OfficePoint,
} from './liveRealism';

function assertPathFree(path: OfficePoint[]): void {
  assert.ok(path.length >= 2, 'il percorso deve avere almeno partenza e arrivo');
  for (let i = 0; i < path.length - 1; i += 1) {
    assert.equal(
      segmentIntersectsObstacle(path[i], path[i + 1]),
      false,
      `segmento ${i} ${JSON.stringify(path[i])} -> ${JSON.stringify(path[i + 1])} attraversa un ostacolo`,
    );
  }
}

function hasPoint(path: OfficePoint[], expected: OfficePoint): boolean {
  return path.some(
    (point) => Math.abs(point.x - expected.x) < 1e-9 && Math.abs(point.z - expected.z) < 1e-9,
  );
}

function hasSpinePoint(path: OfficePoint[]): boolean {
  return path.some((point) => point.x === 0 && point.z >= 3.4 && point.z <= 10.8);
}

test('clampTooltip mantiene il tooltip dentro il viewport con margine', () => {
  assert.deepEqual(clampTooltip(100, 80, 200, 60, 1000, 700, 8), { x: 100, y: 80 });
  assert.deepEqual(clampTooltip(-50, -20, 200, 60, 1000, 700, 8), { x: 8, y: 8 });
  assert.deepEqual(clampTooltip(950, 680, 200, 60, 1000, 700, 8), { x: 792, y: 632 });
  assert.deepEqual(
    clampTooltip({ x: 999, y: 999, width: 120, height: 40, viewportWidth: 320, viewportHeight: 240, margin: 10 }),
    { x: 190, y: 190 },
  );
  // Tooltip più grande del viewport: ancorato al margine, non fuori schermo.
  assert.deepEqual(clampTooltip(50, 50, 500, 300, 320, 240, 8), { x: 8, y: 8 });
});

test('segmentIntersectsObstacle riconosce divider, spine, acquario e scrivanie', () => {
  // Attraverso il divider fuori dalla porta centrale: bloccato.
  assert.equal(segmentIntersectsObstacle({ x: -5, z: 0 }, { x: -5, z: 3 }), true);
  assert.equal(segmentIntersectsObstacle({ x: 6, z: 0 }, { x: 6, z: 3 }), true);
  // Attraverso la porta centrale (0, 1.6): libero.
  assert.equal(segmentIntersectsObstacle({ x: 0, z: 0 }, { x: 0, z: 3 }), false);
  // Tratto chiuso della spine a nord (z < 3.4): bloccato.
  assert.equal(segmentIntersectsObstacle({ x: -3, z: 2.6 }, { x: 3, z: 2.6 }), true);
  // Acquario davanti all'ingresso lounge.
  assert.equal(segmentIntersectsObstacle({ x: -4, z: 5.2 }, { x: 0, z: 5.2 }), true);
  // Scrivania trading floor.
  assert.equal(segmentIntersectsObstacle({ x: -8.2, z: -6.2 }, { x: -8.2, z: -8.6 }), true);
  // Biliardo e globo.
  assert.equal(segmentIntersectsObstacle({ x: -13, z: 9.7 }, { x: -7, z: 9.7 }), true);
  assert.equal(segmentIntersectsObstacle({ x: 6, z: 7 }, { x: 13, z: 7 }), true);
});

test('path nord -> lounge passa dalla porta centrale e dalla spine, senza muri', () => {
  const from = { x: -8.2, z: -6.7 }; // sedia scrivania trading floor
  const to = { x: -14, z: 10 }; // lounge, a ovest del biliardo
  const path = findOfficePath(from, to);

  assert.deepEqual(path[0], from);
  assert.deepEqual(path[path.length - 1], to);
  assert.ok(hasPoint(path, CENTRAL_DOOR), 'deve passare esattamente da (0, 1.6)');
  assert.ok(hasSpinePoint(path), 'deve entrare in lounge dalla spine x=0, z 3.4..10.8');
  assertPathFree(path);
});

test('path nord -> academy passa dalla porta centrale e dalla spine, senza muri', () => {
  const from = { x: 7.4, z: -3.3 };
  const to = { x: 16.8, z: 9.4 }; // academy est, vicino alla whiteboard
  const path = findOfficePath(from, to);

  assert.ok(hasPoint(path, CENTRAL_DOOR));
  assert.ok(hasSpinePoint(path));
  assertPathFree(path);
});

test('path lounge -> academy usa la spine e non attraversa spine/acquario/globo', () => {
  const path = findOfficePath({ x: -14, z: 10 }, { x: 16.8, z: 9.4 });
  assert.ok(hasSpinePoint(path), 'lounge <-> academy deve passare dalla spine x=0');
  assert.equal(hasPoint(path, CENTRAL_DOOR), false, 'non deve risalire alla porta nord');
  assertPathFree(path);
});

test('path nella stessa zona nord non usa la porta centrale', () => {
  const path = findOfficePath({ x: -8.2, z: -6.7 }, { x: 7.4, z: -3.3 });
  assert.equal(hasPoint(path, CENTRAL_DOOR), false);
  assert.ok(path.every((point) => point.z <= 1.6), 'resta sul trading floor');
  assertPathFree(path);
});

test('smoothOfficePath accorcia solo segmenti liberi', () => {
  const free = smoothOfficePath([
    { x: -6, z: -2.5 },
    { x: -3, z: -2.5 },
    { x: 0, z: -2.5 },
    { x: 3, z: -2.5 },
  ]);
  assert.deepEqual(free, [
    { x: -6, z: -2.5 },
    { x: 3, z: -2.5 },
  ]);

  // La scorciatoia diretta attraverserebbe il divider: i waypoint restano.
  const aroundDoor = smoothOfficePath([
    { x: 5, z: 0 },
    { x: 0, z: 0 },
    { x: 0, z: 1.6 },
    { x: 0, z: 8.5 },
    { x: 3, z: 8.5 },
  ]);
  assert.ok(hasPoint(aroundDoor, CENTRAL_DOOR));
  for (let i = 0; i < aroundDoor.length - 1; i += 1) {
    assert.equal(segmentIntersectsObstacle(aroundDoor[i], aroundDoor[i + 1]), false);
  }
});

test('separateAgents sposta lateralmente due agenti frontali senza mutare input', () => {
  const agents = [
    { id: 'a', x: -0.2, z: 0, vx: 1, vz: 0 },
    { id: 'b', x: 0.2, z: 0, vx: -1, vz: 0 },
  ];
  const separated = separateAgents(agents, { minDistance: 0.72 });

  assert.equal(agents[0].z, 0);
  assert.equal(agents[1].z, 0);
  // Movimento laterale: x invariata, z opposte.
  assert.equal(separated[0].x, -0.2);
  assert.equal(separated[1].x, 0.2);
  assert.ok(separated[0].z > 0.2);
  assert.ok(separated[1].z < -0.2);
  const distance = Math.hypot(
    separated[0].x - separated[1].x,
    separated[0].z - separated[1].z,
  );
  assert.ok(distance >= 0.72 - 1e-9, `distanza finale ${distance}`);
  assert.ok(separated[0].vz > 0);
  assert.ok(separated[1].vz < 0);
});

test('separateAgents risolve sovrapposizione totale e lascia liberi gli agenti lontani', () => {
  const overlapped = separateAgents(
    [
      { id: 'a', x: 0, z: 0, vx: 1, vz: 0 },
      { id: 'b', x: 0, z: 0, vx: -1, vz: 0 },
      { id: 'c', x: 5, z: 5, vx: 0, vz: 0 },
    ],
    { minDistance: 0.72 },
  );
  const distance = Math.hypot(overlapped[0].x - overlapped[1].x, overlapped[0].z - overlapped[1].z);
  assert.ok(distance >= 0.72 - 1e-9);
  assert.equal(overlapped[2].separated, false);
  assert.equal(overlapped[2].x, 5);
  assert.equal(overlapped[2].z, 5);
});

test('motivazione: profitto reale e lounge sbloccata portano in lounge', () => {
  const state = computeAgentMotivation({
    agentId: 'agent-1',
    netPnl: 85,
    drawdown: 0.5,
    veto: 0,
    errori: 0,
    studi: 9,
    loungeUnlocked: true,
    measuredTrades: 12,
    now: '2026-12-30T22:00:00.000Z',
  });

  assert.equal(state.nextZone, 'profit_lounge');
  assert.ok(state.loungeActivity !== null);
  assert.equal(state.attivitaScelta, state.loungeActivity);
  assert.ok(state.soddisfazione > 75);
  assert.ok(state.punteggioReale > 75);
  assert.ok(state.desiderioLounge >= 55);
  assert.match(state.reason, /PnL netto \+85\.00 €/);
  assert.match(state.reason, /lounge sbloccata/);
  assert.equal(state.updatedAt, '2026-12-30T22:00:00.000Z');
});

test('motivazione: lounge bloccata non viene scelta anche con desiderio alto', () => {
  const state = computeAgentMotivation({
    netPnl: -40,
    drawdown: 6,
    veto: 4,
    errori: 3,
    studi: 16,
    loungeUnlocked: false,
    measuredTrades: 8,
  });

  assert.notEqual(state.nextZone, 'profit_lounge');
  assert.equal(state.loungeActivity, null);
  assert.ok(state.stress > 70);
  assert.ok(state.concentrazione < 45);
  assert.ok(state.punteggioReale < 35);
  assert.match(state.reason, /lounge bloccata/);
});

test('motivazione: ordine proprietario vince, ma non sblocca la lounge', () => {
  const study = computeAgentMotivation({
    netPnl: 90,
    drawdown: 0,
    veto: 0,
    errori: 0,
    studi: 4,
    ownerOrder: 'STUDY',
    loungeUnlocked: true,
  });
  assert.equal(study.attivitaScelta, 'studio');
  assert.equal(study.nextZone, 'biblioteca');

  const lockedLoungeOrder = computeAgentMotivation({
    netPnl: 0,
    drawdown: 0,
    veto: 0,
    errori: 0,
    studi: 0,
    ownerOrder: 'LOUNGE',
    loungeUnlocked: false,
  });
  assert.equal(lockedLoungeOrder.attivitaScelta, 'attesa');
  assert.equal(lockedLoungeOrder.nextZone, 'scrivanie');
  assert.match(lockedLoungeOrder.reason, /lounge bloccata/);
});

test('motivazione: update smorza verso lo stato precedente senza nascondere i segnali', () => {
  const previous = computeAgentMotivation({
    netPnl: -60,
    drawdown: 8,
    veto: 5,
    errori: 4,
    studi: 1,
    loungeUnlocked: false,
  });
  const updated = updateAgentMotivation(previous, {
    netPnl: 60,
    drawdown: 0,
    veto: 0,
    errori: 0,
    studi: 9,
    loungeUnlocked: true,
    measuredTrades: 10,
  });
  const fresh = computeAgentMotivation({
    netPnl: 60,
    drawdown: 0,
    veto: 0,
    errori: 0,
    studi: 9,
    loungeUnlocked: true,
    measuredTrades: 10,
  });

  assert.ok(updated.soddisfazione > previous.soddisfazione);
  assert.ok(updated.soddisfazione < fresh.soddisfazione, 'lo smorzamento deve essere visibile');
  assert.equal(updated.punteggioReale, fresh.punteggioReale, 'punteggio reale non smorzato');
  assert.ok(updated.drivers.some((driver) => driver.includes('PnL netto +60.00 €')));
});

test('formatSseEvent produce id/event/retry/data con riga vuota finale', () => {
  assert.equal(
    formatSseEvent({ id: '42', type: 'agent-motivation', retry: 3000, data: { energia: 80 } }),
    'id: 42\nevent: agent-motivation\nretry: 3000\ndata: {"energia":80}\n\n',
  );
  assert.equal(
    formatSseEvent('heartbeat', { ok: true }),
    'event: heartbeat\ndata: {"ok":true}\n\n',
  );
  assert.equal(
    formatSseEvent({ event: 'nota', data: 'riga uno\nriga due' }),
    'event: nota\ndata: riga uno\ndata: riga due\n\n',
  );
  // Newline in id/event vengono neutralizzate: niente injection di campi SSE.
  assert.equal(
    formatSseEvent({ id: '1\ndata: falso', type: 'x\ndata: falso', data: null }),
    'id: 1 data: falso\nevent: x data: falso\ndata: null\n\n',
  );
});


test('tooltip text: ellipsis a confine parola, altezza stimata per wrap', () => {
  const out = cleanTooltipText('parola '.repeat(30), 88);
  assert.ok(out.endsWith('…') && !out.endsWith(' …') && out.length <= 88);
  assert.equal(cleanTooltipText('  testo   pulito '), 'testo pulito');
  assert.ok(estimateTooltipHeight('x'.repeat(88), 180) > estimateTooltipHeight(undefined, 180));
});
