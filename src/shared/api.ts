/** Generic error detail for all responses. */
export type ErrorRsp = {error: string; status: number}

export type Tier = 'Sprout' | 'Sapling' | 'Grand tree' | 'Storm'

/** A tree the client builds itself from shape + seed + mode (same generator as the server). */
export type TreeSpec = {
  shape: string
  seed: number
  mode: 'daily' | 'zen'
  /** Server-computed: the fewest taps that win, over every winning layout. */
  par: number
  d: number
  tier: Tier
}

export type Me = {
  /** Undefined when logged out: play works, nothing is saved. */
  name?: string
  avatar?: string
  points: number
  trees: number
  streak: number
  best: number
  /** First day played, YYYY-MM-DD. */
  since?: string
}

export type DailyResult = {
  moves: number
  par: number
  points: number
  stars: 1 | 2 | 3
  /** Share of today's players who used more moves, 0-100. */
  betterThan: number
  players: number
}

export type InitRsp = {
  me: Me
  today: {
    day: string
    tree: TreeSpec
    result?: DailyResult
    players: number
    /** Trees grown by everyone today (daily and zen): the community tree on the splash. */
    blossoms: number
  }
  zen: {n: number; tree: TreeSpec}
  /** Days played in the last 7 (YYYY-MM-DD), for the splash's week row. */
  week: string[]
  /** Your place on the garden path. */
  levels: LevelsRsp
}

/** Progress on the garden path: best moves per level (index L-1, 0 = not solved yet). */
export type LevelsRsp = {
  best: number[]
  /** Highest level solved; level max+1 is the one to play. */
  max: number
}
export type LevelSolveReq = {level: number; taps: number[]}
export type LevelSolveRsp = {
  level: number
  moves: number
  par: number
  stars: 1 | 2 | 3
  /** Points added: only what beats your previous best on this level. */
  gained: number
  /** True when this solve beat your best (or was the first). */
  improved: boolean
  levels: LevelsRsp
  me: Me
  saved: boolean
}

export type DailySolveReq = {day: string; taps: number[]}
export type DailySolveRsp = {result: DailyResult; me: Me; saved: boolean}

export type ZenSolveReq = {n: number; taps: number[]}
export type ZenSolveRsp = {
  gained: number
  stars: 1 | 2 | 3
  me: Me
  next: {n: number; tree: TreeSpec}
  saved: boolean
}

export type ProfileRsp = {
  me: Me
  rankAll?: number
  rankWeek?: number
  /** Days played (YYYY-MM-DD) over the last 190 days, for the month calendar. */
  days: string[]
}

export type Period = 'week' | 'all'
export type BoardRow = {
  rank: number
  name: string
  avatar?: string
  points: number
  trees: number
}
export type LeaderboardRsp = {
  period: Period
  top: BoardRow[]
  me?: BoardRow
  players: number
}

export type Endpoint = (typeof Endpoint)[keyof typeof Endpoint]
export const Endpoint = {
  DailySolve: 'api/daily/solve',
  Init: 'api/init',
  Leaderboard: 'api/leaderboard',
  LevelSolve: 'api/level/solve',
  Levels: 'api/levels',
  OnAppInstall: 'internal/on/app/install',
  /** The scheduler, at 00:01 UTC (devvit.json scheduler.tasks.daily-post). */
  OnCronDailyPost: 'internal/cron/daily-post',
  OnMenuNewPost: 'internal/on/menu/new-post',
  Profile: 'api/profile',
  ZenSolve: 'api/zen/solve',
} as const

export const EndpointMethod = {
  [Endpoint.DailySolve]: 'POST',
  [Endpoint.Init]: 'GET',
  [Endpoint.Leaderboard]: 'GET',
  [Endpoint.LevelSolve]: 'POST',
  [Endpoint.Levels]: 'GET',
  [Endpoint.OnAppInstall]: 'POST',
  [Endpoint.OnCronDailyPost]: 'POST',
  [Endpoint.OnMenuNewPost]: 'POST',
  [Endpoint.Profile]: 'GET',
  [Endpoint.ZenSolve]: 'POST',
} as const satisfies {[endpoint: string]: 'GET' | 'POST'}
