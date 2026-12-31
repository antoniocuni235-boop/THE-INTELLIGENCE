import assert from 'node:assert/strict';
import test from 'node:test';
import { cinematicQualityProfile } from './cinematicQuality';

test('cinematic quality keeps phones fluid and desktop rich', () => {
  const phone = cinematicQualityProfile({
    isMobile: true, portraitMobile: true, lowPower: true, isSoftwareGl: false,
  });
  assert.equal(phone.tier, 'mobile');
  assert.equal(phone.planarReflectionSize, 0);
  assert.equal(phone.colorGradePass, false);
  assert.ok(phone.dustParticles > 0 && phone.dustParticles <= 120);
  assert.ok(phone.shadowMapSize >= 768);

  const desktop = cinematicQualityProfile({
    isMobile: false, portraitMobile: false, lowPower: false, isSoftwareGl: false,
  });
  assert.equal(desktop.tier, 'desktop');
  assert.ok(desktop.planarReflectionSize >= 512);
  assert.equal(desktop.colorGradePass, true);
  assert.ok(desktop.shadowMapSize >= 1536);

  const software = cinematicQualityProfile({
    isMobile: false, portraitMobile: false, lowPower: true, isSoftwareGl: true,
  });
  assert.equal(software.dustParticles, 0);
  assert.equal(software.shadowMapSize, 0);
  assert.equal(software.volumetricCones, false);
});
