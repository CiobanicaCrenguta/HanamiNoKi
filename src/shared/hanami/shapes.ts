/** Crown masks: `X` is a branch cell. The trunk enters the middle of the bottom row. */
export const SHAPES = {
  sprout: ['XXX', 'XXX', '.X.'],
  diamond: ['..X..', '.XXX.', 'XXXXX', '.XXX.', '..X..'],
  crown: ['.XXX.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'],
  canopy: ['..XXX..', '.XXXXX.', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  grand: [
    '..XXX..',
    '.XXXXX.',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...',
  ],
} as const satisfies {[name: string]: readonly string[]}

export type ShapeName = keyof typeof SHAPES
export const SHAPE_NAMES = Object.keys(SHAPES) as ShapeName[]

/** Today's tree shape by UTC weekday, Sunday first (like `Date.getUTCDay()`). */
export const WEEK: readonly ShapeName[] = [
  'grand',
  'diamond',
  'crown',
  'crown',
  'canopy',
  'canopy',
  'grand',
]
