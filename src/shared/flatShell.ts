export const FLAT_SHELL = {
  width: 64,
  depth: 40,
  height: 9,
  rectangular: true,
  flatFloor: true,
  closedCeiling: true,
  glassSides: ['north', 'south', 'east', 'west'] as const,
  contents: [] as const,
} as const;
