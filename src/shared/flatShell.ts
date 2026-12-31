export const FLAT_SHELL = {
  width: 120,
  depth: 70,
  height: 28,
  rectangular: true,
  flatFloor: true,
  closedCeiling: true,
  cameraInside: true,
  glassSides: ['front'] as const,
  solidSides: ['back', 'left', 'right'] as const,
  contents: [] as const,
} as const;
