import {reddit, redis} from '@devvit/web/server'
import type {
  BoardRow,
  DailyResult,
  DailySolveReq,
  DailySolveRsp,
  InitRsp,
  LeaderboardRsp,
  LevelSolveReq,
  LevelSolveRsp,
  LevelsRsp,
  Me,
  Period,
  ProfileRsp,
  TreeSpec,
  ZenSolveReq,
  ZenSolveRsp,
} from '../shared/api.ts'
import {
  type Analysis,
  analyze,
  points,
  stars,
} from '../shared/hanami/difficulty.ts'
import {LEVEL_COUNT, level} from '../shared/hanami/levels.ts'
import {
  type Game,
  type Mode,
  makeGame,
  replay,
} from '../shared/hanami/puzzle.ts'
import {randomSeed} from '../shared/hanami/rng.ts'
import {SHAPES, type ShapeName, WEEK} from '../shared/hanami/shapes.ts'
import {K} from './keys.ts'
import {clock, dayKey, dayNum, daySeed, isoWeek, weekday} from './time.ts'

/** A request the client got wrong; becomes a 4xx. */
export class BadReq extends Error {
  readonly status: number
  constructor(msg: string, status: number = 400) {
    super(msg)
    this.status = status
  }
}

type Tree = {spec: TreeSpec; game: Game; a: Analysis}

function tree(shape: ShapeName, seed: number, mode: Mode): Tree {
  const game = makeGame(SHAPES[shape], seed, mode)
  const a = analyze(game)
  return {a, game, spec: {d: a.d, mode, par: a.par, seed, shape, tier: a.tier}}
}

/** Today's tree is the same for everyone: shape by weekday, seed by date. */
export const dailyTree = (day: string): Tree =>
  tree(WEEK[weekday(day)] ?? 'crown', daySeed(day), 'daily')

// Typical D per shape (p10-p90 from the 15k study): which shapes can reach a band.
const REACH: [ShapeName, number, number][] = [
  ['sprout', 6, 10],
  ['diamond', 12, 45],
  ['crown', 15, 42],
  ['canopy', 22, 66],
  ['grand', 30, 82],
]
const BAND_START = 9
const BAND_MIN = 7
const BAND_MAX = 75

/**
 * A fresh zen tree near difficulty `band`: random shape that can reach it,
 * crypto seed, measured; up to 40 candidates (≈6 ms), the closest wins.
 * Never a third Storm in a row.
 */
export function pickZen(band: number, storms: number): Tree {
  const fit = REACH.filter(([, lo, hi]) => band >= lo && band <= hi)
  const pool = fit.length ? fit : [REACH[band < 12 ? 0 : 4] ?? REACH[0]]
  let best: Tree | undefined
  let bestGap = Infinity
  for (let i = 0; i < 40; i++) {
    const [shape] = pool[randomSeed() % pool.length] ?? ['crown']
    const t = tree(shape as ShapeName, randomSeed(), 'zen')
    if (t.a.tier === 'Storm' && storms >= 2) continue
    const gap = Math.abs(t.a.d - band)
    if (gap < bestGap) {
      best = t
      bestGap = gap
    }
    if (gap <= Math.max(3, band * 0.2)) break
  }
  return best ?? tree('crown', randomSeed(), 'zen')
}

/** Difficulty follows the player: up after a tidy solve, down after a hard one. */
export function nextBand(band: number, moves: number, par: number): number {
  const b = moves <= par ? band * 1.1 : moves > par * 1.5 ? band * 0.85 : band
  return Math.min(BAND_MAX, Math.max(BAND_MIN, Math.round(b * 10) / 10))
}

const num = (s: string | undefined, fallback: number = 0): number =>
  s === undefined || s === '' || Number.isNaN(Number(s)) ? fallback : Number(s)

async function readMe(uid: string): Promise<Me> {
  const [s, u] = await Promise.all([
    redis.hGetAll(K.stats(uid)),
    redis.hGetAll(K.user(uid)),
  ])
  const today = dayNum(dayKey())
  // a streak only lasts while yesterday or today was played
  const alive = num(s.last, -9) >= today - 1
  return {
    avatar: u.avatar || undefined,
    best: num(s.best),
    name: u.name || undefined,
    points: num(s.points),
    since: s.since || undefined,
    streak: alive ? num(s.streak) : 0,
    trees: num(s.trees),
  }
}

/** Cache the Reddit name and snoovatar for leaderboard rows (refreshed daily). */
async function ensureUser(uid: string): Promise<void> {
  const u = await redis.hGetAll(K.user(uid))
  if (u.name && clock.now() - num(u.at) < 86_400_000) return
  try {
    const name = await reddit.getCurrentUsername()
    if (!name) return
    const avatar =
      (await reddit.getSnoovatarUrl(name).catch(() => undefined)) ?? ''
    await redis.hSet(K.user(uid), {at: `${clock.now()}`, avatar, name})
  } catch (err) {
    console.error(`user lookup failed; ${err}`)
  }
}

async function addPoints(uid: string, gained: number): Promise<void> {
  if (gained <= 0) return
  const week = K.lbWeek(isoWeek())
  // a name for the board row, even when this solve came before any init
  // (sent again from the outbox after init failed)
  await ensureUser(uid)
  await Promise.all([
    redis.hIncrBy(K.stats(uid), 'points', gained),
    redis.zIncrBy(K.lbAll, uid, gained),
    redis.zIncrBy(week, uid, gained),
  ])
  await redis.expire(week, 21 * 86_400)
}

async function issueZen(uid: string, n: number, band: number, storms: number) {
  const t = pickZen(band, storms)
  await redis.hSet(K.zen(uid), {
    at: `${clock.now()}`,
    n: `${n}`,
    seed: `${t.spec.seed}`,
    shape: t.spec.shape,
  })
  return {n, tree: t.spec}
}

async function dailyResult(
  uid: string,
  day: string,
): Promise<DailyResult | undefined> {
  const r = await redis.hGetAll(K.dailySolve(uid, day))
  if (!r.moves) return
  const moves = num(r.moves)
  return {
    ...(await standing(day, moves)),
    moves,
    par: num(r.par),
    points: num(r.points),
    stars: stars(moves, num(r.par)),
  }
}

/**
 * Where `moves` sits among today's players: the share who needed more.
 * Counted from the day's histogram (a few dozen fields however many play):
 * Devvit's by-score zRange returns at most 1000 members, so counting the
 * set's members would stall at 1000 on a busy day.
 */
async function standing(
  day: string,
  moves: number,
): Promise<{betterThan: number; players: number}> {
  const [players, hist] = await Promise.all([
    redis.zCard(K.dayMoves(day)),
    redis.hGetAll(K.dayHist(day)),
  ])
  if (players <= 1) return {betterThan: 100, players}
  let counted = 0
  let worse = 0
  for (const [m, n] of Object.entries(hist)) {
    counted += num(n)
    if (num(m) > moves) worse += num(n)
  }
  if (counted !== players) {
    // a solve caught between its two writes: count the set's members instead
    const more = await redis.zRange(K.dayMoves(day), moves + 1, '+inf', {
      by: 'score',
      limit: {count: players, offset: 0},
    })
    worse = more.length
  }
  return {betterThan: Math.round((100 * worse) / (players - 1)), players}
}

/** A day's first solve by `uid`: counted once in the player set and histogram. */
export async function recordMoves(
  day: string,
  uid: string,
  moves: number,
): Promise<void> {
  await Promise.all([
    redis.zAdd(K.dayMoves(day), {member: uid, score: moves}),
    redis.hIncrBy(K.dayHist(day), `${moves}`, 1),
  ])
  await Promise.all([
    redis.expire(K.dayMoves(day), 8 * 86_400),
    redis.expire(K.dayHist(day), 8 * 86_400),
  ])
}

async function bloom(day: string): Promise<void> {
  await redis.incrBy(K.blossoms(day), 1)
  await redis.expire(K.blossoms(day), 8 * 86_400)
}

export async function init(uid: string | undefined): Promise<InitRsp> {
  const day = dayKey()
  const daily = dailyTree(day)
  const [players, blossoms] = await Promise.all([
    redis.zCard(K.dayMoves(day)),
    redis.get(K.blossoms(day)),
  ])
  if (!uid) {
    // logged out: play everything, save nothing
    const z = pickZen(BAND_START, 0)
    return {
      me: {best: 0, points: 0, streak: 0, trees: 0},
      today: {blossoms: num(blossoms), day, players, tree: daily.spec},
      levels: {best: [], max: 0},
      week: [],
      zen: {n: 1, tree: z.spec},
    }
  }
  await ensureUser(uid)
  const today = dayNum(day)
  const [me, result, issued, s, week, lv] = await Promise.all([
    readMe(uid),
    dailyResult(uid, day),
    redis.hGetAll(K.zen(uid)),
    redis.hGetAll(K.stats(uid)),
    redis.zRange(K.days(uid), today - 6, today, {by: 'score'}),
    readLevels(uid),
  ])
  const zen = issued.n
    ? {
        n: num(issued.n),
        tree: tree(issued.shape as ShapeName, num(issued.seed), 'zen').spec,
      }
    : await issueZen(uid, 1, num(s.band, BAND_START), num(s.storms))
  return {
    levels: lv,
    me,
    today: {blossoms: num(blossoms), day, players, result, tree: daily.spec},
    week: week.map(d => d.member),
    zen,
  }
}

/* ---------- the garden path ---------- */

async function readLevels(uid: string): Promise<LevelsRsp> {
  const h = await redis.hGetAll(K.levels(uid))
  const best: number[] = []
  let max = 0
  for (const [k, v] of Object.entries(h)) {
    const L = num(k)
    if (!Number.isInteger(L) || L < 1 || L > LEVEL_COUNT) continue
    best[L - 1] = num(v)
    max = Math.max(max, L)
  }
  for (let i = 0; i < max; i++) best[i] ??= 0
  return {best, max}
}

export async function levels(uid: string | undefined): Promise<LevelsRsp> {
  return uid ? readLevels(uid) : {best: [], max: 0}
}

/**
 * A solved level: replayed on the server, stars from par, points only for what
 * beats your previous best there (replaying an easy level earns nothing new).
 * Levels open in order: you can replay any solved level or play the next one.
 */
export async function solveLevel(
  uid: string | undefined,
  req: LevelSolveReq,
): Promise<LevelSolveRsp> {
  const L = req.level
  const spec = level(L)
  if (!spec) throw new BadReq('no such level', 404)
  // a level that isn't open yet is refused before any work is done on it
  const before = uid ? await readLevels(uid) : undefined
  if (before && L > before.max + 1)
    throw new BadReq('that level is not open yet', 403)
  const game = makeGame(spec.mask, spec.seed, 'zen')
  const r = replay(game, checkTaps(req.taps))
  if (!r.ok) throw new BadReq(`not a solve: ${r.reason}`)
  const moves = r.moves
  const result = {
    level: L,
    moves,
    par: spec.par,
    stars: stars(moves, spec.par),
  }
  if (!uid)
    return {
      ...result,
      gained: 0,
      improved: true,
      levels: {best: [], max: 0},
      me: await guestMe(),
      saved: false,
    }
  if (!before) throw new BadReq('no progress read')
  const prev = before.best[L - 1] ?? 0
  const improved = !prev || moves < prev
  let gained = 0
  if (improved) {
    gained =
      points(spec.d, moves, spec.par, false) -
      (prev ? points(spec.d, prev, spec.par, false) : 0)
    await redis.hSet(K.levels(uid), {[`${L}`]: `${moves}`})
    const s = await redis.hGetAll(K.stats(uid))
    await redis.hSet(K.stats(uid), {
      lv: `${Math.max(num(s.lv), L)}`,
      since: s.since || dayKey(),
    })
    if (!prev) {
      await redis.hIncrBy(K.stats(uid), 'trees', 1)
      await bloom(dayKey())
    }
    await addPoints(uid, gained)
  }
  const [me, after] = await Promise.all([readMe(uid), readLevels(uid)])
  return {...result, gained, improved, levels: after, me, saved: true}
}

function checkTaps(taps: unknown): number[] {
  if (
    !Array.isArray(taps) ||
    taps.length > 2000 ||
    !taps.every(Number.isInteger)
  )
    throw new BadReq('taps must be a list of cell indexes')
  return taps as number[]
}

export async function solveDaily(
  uid: string | undefined,
  req: DailySolveReq,
): Promise<DailySolveRsp> {
  const day = dayKey()
  if (req.day !== day) throw new BadReq('that tree is no longer today’s', 409)
  const t = dailyTree(day)
  const taps = checkTaps(req.taps)
  const r = replay(t.game, taps)
  if (!r.ok) throw new BadReq(`not a solve: ${r.reason}`)
  const moves = r.moves
  const fresh: DailyResult = {
    betterThan: 100,
    moves,
    par: t.a.par,
    players: 0,
    points: points(t.a.d, moves, t.a.par, true),
    stars: stars(moves, t.a.par),
  }
  if (!uid) return {me: await guestMe(), result: fresh, saved: false}

  // first solve of the day counts; replays return the saved result
  const first = await redis.hSetNX(K.dailySolve(uid, day), 'moves', `${moves}`)
  if (first) {
    await redis.hSet(K.dailySolve(uid, day), {
      at: `${clock.now()}`,
      par: `${t.a.par}`,
      points: `${fresh.points}`,
    })
    await redis.expire(K.dailySolve(uid, day), 400 * 86_400)
    const today = dayNum(day)
    const s = await redis.hGetAll(K.stats(uid))
    const last = num(s.last, -9)
    const streak =
      last === today
        ? num(s.streak)
        : last === today - 1
          ? num(s.streak) + 1
          : 1
    await Promise.all([
      recordMoves(day, uid, moves),
      redis.zAdd(K.days(uid), {member: day, score: today}),
      redis.hSet(K.stats(uid), {
        best: `${Math.max(streak, num(s.best))}`,
        last: `${today}`,
        since: s.since || day,
        streak: `${streak}`,
      }),
      redis.hIncrBy(K.stats(uid), 'trees', 1),
    ])
    await addPoints(uid, fresh.points)
    await bloom(day)
  }
  const result = (await dailyResult(uid, day)) ?? fresh
  return {me: await readMe(uid), result, saved: true}
}

async function guestMe(): Promise<Me> {
  return {best: 0, points: 0, streak: 0, trees: 0}
}

const ZEN_PER_HOUR = 120
const MS_PER_TAP = 120

export async function solveZen(
  uid: string | undefined,
  req: ZenSolveReq,
): Promise<ZenSolveRsp> {
  if (!uid) throw new BadReq('log in to save zen trees', 401)
  const issued = await redis.hGetAll(K.zen(uid))
  if (!issued.n || num(issued.n) !== req.n)
    throw new BadReq('that zen tree was not issued to you', 409)
  const t = tree(issued.shape as ShapeName, num(issued.seed), 'zen')
  const taps = checkTaps(req.taps)
  const r = replay(t.game, taps)
  if (!r.ok) throw new BadReq(`not a solve: ${r.reason}`)
  const s = await redis.hGetAll(K.stats(uid))

  // pace and hourly cap: a solve faster than a person can tap earns nothing
  const hour = Math.floor(clock.now() / 3_600_000)
  const count = num(s.zh) === hour ? num(s.zc) : 0
  const human = clock.now() - num(issued.at) >= r.moves * MS_PER_TAP
  const gained =
    human && count < ZEN_PER_HOUR ? points(t.a.d, r.moves, t.a.par, false) : 0

  const band = nextBand(num(s.band, BAND_START), r.moves, t.a.par)
  const storms = t.a.tier === 'Storm' ? num(s.storms) + 1 : 0
  await redis.hSet(K.stats(uid), {
    band: `${band}`,
    since: s.since || dayKey(),
    storms: `${storms}`,
    zc: `${count + 1}`,
    zh: `${hour}`,
  })
  await redis.hIncrBy(K.stats(uid), 'trees', 1)
  await addPoints(uid, gained)
  await bloom(dayKey())
  const next = await issueZen(uid, req.n + 1, band, storms)
  return {
    gained,
    me: await readMe(uid),
    next,
    saved: true,
    stars: stars(r.moves, t.a.par),
  }
}

/** Rank in a leaderboard, 1 = most points; undefined when not on it. */
async function rankIn(key: string, uid: string): Promise<number | undefined> {
  const r = await redis.zRank(key, uid)
  if (r === undefined) return
  return (await redis.zCard(key)) - r
}

export async function profile(uid: string | undefined): Promise<ProfileRsp> {
  if (!uid) return {days: [], me: await guestMe()}
  await ensureUser(uid)
  const today = dayNum(dayKey())
  const [me, rankAll, rankWeek, days] = await Promise.all([
    readMe(uid),
    rankIn(K.lbAll, uid),
    rankIn(K.lbWeek(isoWeek()), uid),
    redis.zRange(K.days(uid), today - 190, today, {by: 'score'}),
  ])
  return {days: days.map(d => d.member), me, rankAll, rankWeek}
}

async function row(uid: string, rank: number, pts: number): Promise<BoardRow> {
  const [u, trees] = await Promise.all([
    redis.hGetAll(K.user(uid)),
    redis.hGet(K.stats(uid), 'trees'),
  ])
  return {
    avatar: u.avatar || undefined,
    name: u.name ? `u/${u.name}` : 'a gardener',
    points: pts,
    rank,
    trees: num(trees),
  }
}

export async function leaderboard(
  uid: string | undefined,
  period: Period,
): Promise<LeaderboardRsp> {
  const key = period === 'week' ? K.lbWeek(isoWeek()) : K.lbAll
  const [top, players] = await Promise.all([
    redis.zRange(key, 0, 49, {by: 'rank', reverse: true}),
    redis.zCard(key),
  ])
  const rows = await Promise.all(
    top.map((m, i) => row(m.member, i + 1, m.score)),
  )
  let me: BoardRow | undefined
  if (uid) {
    const rank = await rankIn(key, uid)
    const pts = await redis.zScore(key, uid)
    if (rank !== undefined && pts !== undefined) me = await row(uid, rank, pts)
  }
  return {me, period, players, top: rows}
}
