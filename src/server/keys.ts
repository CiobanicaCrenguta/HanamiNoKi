/** Every Redis key the app uses, in one place. `uid` is a t2_ id. */
export const K = {
  /** hash: moves, par, points, at (a user's solve of one daily tree) */
  dailySolve: (uid: string, day: string) => `u:${uid}:d:${day}`,
  /** zset member=uid score=moves: who solved that day (the player count) */
  dayMoves: (day: string) => `d:${day}:moves`,
  /** hash moves → players: that day's results, for "better than X%" */
  dayHist: (day: string) => `d:${day}:hist`,
  /** counter: trees grown by everyone that day (the community tree) */
  blossoms: (day: string) => `d:${day}:blossoms`,
  /** zset member=day score=dayNum: the month calendar */
  days: (uid: string) => `u:${uid}:days`,
  /** zset member=uid score=points */
  lbAll: 'lb:all',
  lbWeek: (week: string) => `lb:w:${week}`,
  /** hash day → post id: the day's Hanami post (scheduler, menu or install) */
  posts: 'posts',
  /** hash level → best moves on the garden path */
  levels: (uid: string) => `u:${uid}:lv`,
  /** hash: points, trees, streak, best, last, since, band, storms, lv (highest level solved) */
  stats: (uid: string) => `u:${uid}:stats`,
  /** hash: name, avatar, at (display data, refreshed daily) */
  user: (uid: string) => `user:${uid}`,
  /** hash: n, shape, seed, d, par (the zen tree issued to this user) */
  zen: (uid: string) => `u:${uid}:zen`,
} as const
