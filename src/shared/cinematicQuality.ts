export interface CinematicQualityProfile {
  tier: 'software' | 'mobile' | 'low-desktop' | 'desktop';
  dustParticles: number;
  shadowMapSize: number;
  planarReflectionSize: number;
  volumetricCones: boolean;
  colorGradePass: boolean;
  textureSize: number;
}

/**
 * Reel-method 12-step quality ladder. The expensive planar reflection and
 * shader colour-grade pass are desktop-only; phones keep the same look via
 * ACES, clearcoat/env reflections, contact AO, dust and volumetric cones at
 * a much smaller particle/shadow budget so motion stays fluid.
 */
export function cinematicQualityProfile(input: {
  isMobile: boolean;
  portraitMobile: boolean;
  lowPower: boolean;
  isSoftwareGl: boolean;
}): CinematicQualityProfile {
  if (input.isSoftwareGl) {
    return {
      tier: 'software',
      dustParticles: 0,
      shadowMapSize: 0,
      planarReflectionSize: 0,
      volumetricCones: false,
      colorGradePass: false,
      textureSize: 256,
    };
  }
  if (input.isMobile) {
    return {
      tier: 'mobile',
      dustParticles: input.portraitMobile ? 110 : 80,
      shadowMapSize: input.portraitMobile ? 1024 : 768,
      planarReflectionSize: 0,
      volumetricCones: true,
      colorGradePass: false,
      textureSize: 512,
    };
  }
  if (input.lowPower) {
    return {
      tier: 'low-desktop',
      dustParticles: 180,
      shadowMapSize: 1024,
      planarReflectionSize: 512,
      volumetricCones: true,
      colorGradePass: false,
      textureSize: 512,
    };
  }
  return {
    tier: 'desktop',
    dustParticles: 320,
    shadowMapSize: 2048,
    planarReflectionSize: 768,
    volumetricCones: true,
    colorGradePass: true,
    textureSize: 1024,
  };
}
