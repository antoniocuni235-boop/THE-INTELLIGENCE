import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CENTRAMIND_PHOTO_BRIEF, PROVIDER_ROLES, isCentramindBuildCommand } from './centramindPhotoBrief';

test('brief foto completo per tutti agenti/API', () => {
  for (const k of ['cupola vetro','Solo piano terra','niente balconi','cascate','koi','pod vetro','piscina','globo Terra','100 m','Three.js','instancing','LOD','PBR','HDRI','bloom','planar reflection','Unreal','Kimi','MiniMax','GLM','Gemini'])
    assert.ok(CENTRAMIND_PHOTO_BRIEF.includes(k), k);
  assert.equal(PROVIDER_ROLES.length, 5);
  assert.ok(isCentramindBuildCommand('tutte le api insieme costruite Centramind come foto'));
  assert.ok(!isCentramindBuildCommand('prezzo BTCUSD'));
});
