import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_RATE_LIMIT_PER_MINUTE,
  FixedWindowRateLimiter,
  POST_RATE_LIMIT_PER_MINUTE,
  classifyApiPost,
  hasValidOwnerToken,
  isOwnerAuthorized,
  requiresOwnerToken,
} from './apiAccess.js';

test('public POST routes need no token, chat is its own stricter class', () => {
  assert.equal(classifyApiPost('/api/chat'), 'chat');
  for (const path of [
    '/api/scan',
    '/api/study',
    '/api/backtest',
    '/api/meeting',
    '/api/mt5/lot-calc',
    '/api/strategy-lab/compare',
  ]) {
    assert.equal(classifyApiPost(path), 'public', path);
    assert.equal(requiresOwnerToken(path), false, path);
  }
  assert.equal(requiresOwnerToken('/api/chat'), false);
  assert.ok(CHAT_RATE_LIMIT_PER_MINUTE < POST_RATE_LIMIT_PER_MINUTE);
});

test('sensitive admin POST routes require a token when configured', () => {
  for (const path of [
    '/api/config',
    '/api/agents/chief/action',
    '/api/risk/request',
    '/api/risk/confirm',
    '/api/risk/cancel',
    '/api/kill-switch',
    '/api/paper-trades/PAPER-0001/close',
    '/api/mt5/test',
  ]) {
    assert.equal(classifyApiPost(path), 'admin', path);
    assert.equal(requiresOwnerToken(path), true, path);
  }
  // Unknown mutating routes fail closed.
  assert.equal(classifyApiPost('/api/anything-new'), 'admin');
});

test('owner token validation: configured token gates admin, unconfigured admin fails closed', () => {
  assert.equal(hasValidOwnerToken('Bearer secret-123', 'secret-123'), true);
  assert.equal(hasValidOwnerToken('Bearer wrong', 'secret-123'), false);
  assert.equal(hasValidOwnerToken(undefined, 'secret-123'), false);
  assert.equal(hasValidOwnerToken('secret-123', 'secret-123'), false);
  assert.equal(isOwnerAuthorized(undefined, 'secret-123'), false);
  assert.equal(isOwnerAuthorized('Bearer secret-123', 'secret-123'), true);
  assert.equal(isOwnerAuthorized(undefined, undefined), false);
  assert.equal(isOwnerAuthorized(undefined, '  '), false);
});

test('fixed-window limiter allows up to the limit then blocks until reset', () => {
  const limiter = new FixedWindowRateLimiter(3, 60_000);
  const t0 = 1_000_000;
  assert.equal(limiter.check('ip', t0).allowed, true);
  assert.equal(limiter.check('ip', t0 + 1).allowed, true);
  assert.equal(limiter.check('ip', t0 + 2).allowed, true);
  const blocked = limiter.check('ip', t0 + 3);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  // A different key has its own bucket, and the window resets.
  assert.equal(limiter.check('other', t0 + 3).allowed, true);
  assert.equal(limiter.check('ip', t0 + 60_001).allowed, true);
});
