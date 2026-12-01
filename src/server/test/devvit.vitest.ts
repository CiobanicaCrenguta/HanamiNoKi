// Layer 2: the server on Devvit's own test harness (@devvit/test + vitest).
// The handlers run against Devvit's real Redis client (over ioredis-mock), the
// Reddit plugin mock and a real request context. That catches what the FakeRedis
// tests can't: how Devvit's client translates each call (a by-score range to
// '+inf', the reversed board, nil replies, hSetNX's 0/1, expiry).
// Run: npm run test:devvit
import type {IncomingMessage, ServerResponse} from 'node:http'
import {Readable} from 'node:stream'
import {createDevvitTest} from '@devvit/test/server/vitest'
import {reddit, redis} from '@devvit/web/server'
import {afterEach, beforeEach, expect, vi} from 'vitest'
import {
  type DailySolveRsp,
  Endpoint,
  type ErrorRsp,
  type InitRsp,
  type LeaderboardRsp,
  type LevelSolveRsp,
  type LevelsRsp,
  type ProfileRsp,
  type TreeSpec,
  type ZenSolveRsp,
} from '../../shared/api.ts'
import {level} from '../../shared/hanami/levels.ts'
import {type Game, makeGame, turnBy} from '../../shared/hanami/puzzle.ts'
import {SHAPES, type ShapeName} from '../../shared/hanami/shapes.ts'
import {dailyTree, recordMoves, solveDaily} from '../hanami.ts'
import {K} from '../keys.ts'
import {onReq} from '../server.ts'
import {clock, dayKey, isoWeek} from '../time.ts'

const ME = 't2_crenguta'
const test = createDevvitTest({userId: ME, username: 'crenguta'})
const T0 = Date.parse('2026-12-02T09:00:00Z')

beforeEach(() => {
  clock.now = () => T0
})
afterEach(() => {
  clock.now = () => Date.now()
})

/** One request through the app's handler, as Devvit's server would send it. */
async function call<T>(path: string, body?: unknown): Promise<[number, T]> {
  const req = Readable.from(
    body === undefined ? [] : [Buffer.from(JSON.stringify(body))],
  ) as unknown as IncomingMessage
  Object.assign(req, {
    headers: {},
    method: body === undefined ? 'GET' : 'POST',
    url: `/${path}`,
  })
  let status = 0
  let out = ''
  const rsp = {
    end: (b: string) => {
      out = b
    },
    writeHead: (s: number) => {
      status = s
    },
  } as unknown as ServerResponse
  await onReq(req, rsp)
  return [status, JSON.parse(out) as T]
}

/** Taps that grow the tree; each extra adds four wasted taps first. */
function winTaps(g: Game, extra: number = 0): number[] {
  const taps: number[] = []
  const c0 = g.puzzle.cells[1] ?? g.puzzle.root
  for (let i = 0; i < extra; i++) taps.push(c0, c0, c0, c0)
  for (const c of g.puzzle.cells) {
    let k = 0
    while (
      turnBy(g.puzzle.mask[c] ?? 0, (g.start[c] ?? 0) + k) !== g.puzzle.mask[c]
    )
      k++
    for (let i = 0; i < k; i++) taps.push(c)
  }
  return taps
}

const levelGame = (L: number): Game => {
  const l = level(L)
  if (!l) throw Error(`no level ${L}`)
  return makeGame(l.mask, l.seed, 'zen')
}

const issuedGame = (t: TreeSpec): Game =>
  makeGame(SHAPES[t.shape as ShapeName], t.seed, 'zen')

test('init: one zen tree issued; empty reads come back as nothing', async () => {
  const [status, first] = await call<InitRsp>(Endpoint.Init)
  expect(status).toBe(200)
  expect(first.today).toMatchObject({
    blossoms: 0,
    day: '2026-12-02',
    players: 0,
  })
  expect(first.today.result).toBeUndefined()
  expect(first.zen.n).toBe(1)
  expect(first.me).toMatchObject({name: 'crenguta', points: 0, streak: 0})
  expect(first.levels).toEqual({best: [], max: 0})
  const [, again] = await call<InitRsp>(Endpoint.Init)
  expect(again.zen).toEqual(first.zen)
  // zRank and zScore of someone not on a board: undefined, not null or 0
  const [, prof] = await call<ProfileRsp>(Endpoint.Profile)
  expect(prof.rankAll).toBeUndefined()
  expect(prof.rankWeek).toBeUndefined()
  const [, board] = await call<LeaderboardRsp>(
    `${Endpoint.Leaderboard}?period=all`,
  )
  expect(board).toMatchObject({players: 0, top: []})
  expect(board.me).toBeUndefined()
})

test('daily: better-than from a by-score range, a replay refused, the calendar', async () => {
  const day = dayKey()
  const g = dailyTree(day).game
  await solveDaily('t2_slow', {day, taps: winTaps(g, 3)})
  await solveDaily('t2_fast', {day, taps: winTaps(g)})
  const [status, mine] = await call<DailySolveRsp>(Endpoint.DailySolve, {
    day,
    taps: winTaps(g, 1),
  })
  expect(status).toBe(200)
  expect(mine.result).toMatchObject({betterThan: 50, players: 3})
  expect(mine.me).toMatchObject({streak: 1, trees: 1})
  expect(mine.me.points).toBe(mine.result.points)
  // hSetNX refuses a second first solve: a tidier replay changes nothing
  const [, replay] = await call<DailySolveRsp>(Endpoint.DailySolve, {
    day,
    taps: winTaps(g),
  })
  expect(replay.result.moves).toBe(mine.result.moves)
  expect(replay.me.points).toBe(mine.me.points)
  const [, init] = await call<InitRsp>(Endpoint.Init)
  expect(init.today).toMatchObject({blossoms: 3, players: 3})
  expect(init.today.result).toMatchObject({betterThan: 50})
  expect(init.week).toEqual([day])
  const [, prof] = await call<ProfileRsp>(Endpoint.Profile)
  expect(prof.days).toEqual([day])
  // keys that must not live forever
  for (const k of [K.dayMoves(day), K.dayHist(day), K.blossoms(day)])
    expect(await redis.expireTime(k)).toBeGreaterThan(0)
})

test('daily: better-than stays exact past 1000 players', async () => {
  const day = dayKey()
  for (let i = 0; i < 1200; i++) await recordMoves(day, `t2_p${i}`, 999)
  const [, mine] = await call<DailySolveRsp>(Endpoint.DailySolve, {
    day,
    taps: winTaps(dailyTree(day).game),
  })
  expect(mine.result).toMatchObject({betterThan: 100, players: 1201})
  // without the histogram (a day recorded before it existed) the set is counted
  await redis.del(K.dayHist(day))
  const [, init] = await call<InitRsp>(Endpoint.Init)
  expect(init.today.result).toMatchObject({betterThan: 100, players: 1201})
})

test('daily: yesterday’s tree and junk taps are refused', async () => {
  const day = dayKey()
  const taps = winTaps(dailyTree(day).game)
  expect(
    (await call<ErrorRsp>(Endpoint.DailySolve, {day: '2026-12-01', taps}))[0],
  ).toBe(409)
  expect((await call<ErrorRsp>(Endpoint.DailySolve, {day, taps: 'x'}))[0]).toBe(
    400,
  )
  expect(
    (await call<ErrorRsp>(Endpoint.DailySolve, {day, taps: taps.slice(1)}))[0],
  ).toBe(400)
})

test('zen: a bot-fast solve earns nothing, a human one does; trees not issued are refused', async () => {
  const [, init] = await call<InitRsp>(Endpoint.Init)
  const [, fast] = await call<ZenSolveRsp>(Endpoint.ZenSolve, {
    n: 1,
    taps: winTaps(issuedGame(init.zen.tree)),
  })
  expect(fast.gained).toBe(0)
  expect(fast.next.n).toBe(2)
  clock.now = () => T0 + 60_000
  const [, human] = await call<ZenSolveRsp>(Endpoint.ZenSolve, {
    n: 2,
    taps: winTaps(issuedGame(fast.next.tree)),
  })
  expect(human.gained).toBeGreaterThan(0)
  expect(human.me.points).toBe(human.gained)
  expect(human.me.trees).toBe(2)
  expect((await call<ErrorRsp>(Endpoint.ZenSolve, {n: 2, taps: []}))[0]).toBe(
    409,
  )
})

test('levels: open in order, 403 for a locked one, only a better solve pays', async () => {
  expect(
    (
      await call<ErrorRsp>(Endpoint.LevelSolve, {
        level: 2,
        taps: winTaps(levelGame(2)),
      })
    )[0],
  ).toBe(403)
  const g1 = levelGame(1)
  const [, first] = await call<LevelSolveRsp>(Endpoint.LevelSolve, {
    level: 1,
    taps: winTaps(g1, 2),
  })
  expect(first).toMatchObject({improved: true, levels: {max: 1}, saved: true})
  expect(first.gained).toBeGreaterThan(0)
  const [, worse] = await call<LevelSolveRsp>(Endpoint.LevelSolve, {
    level: 1,
    taps: winTaps(g1, 3),
  })
  expect(worse).toMatchObject({gained: 0, improved: false})
  const [, better] = await call<LevelSolveRsp>(Endpoint.LevelSolve, {
    level: 1,
    taps: winTaps(g1),
  })
  expect(better.improved).toBe(true)
  expect(better.me.points).toBe(first.gained + better.gained)
  expect(better.me.trees).toBe(1)
  const [, two] = await call<LevelSolveRsp>(Endpoint.LevelSolve, {
    level: 2,
    taps: winTaps(levelGame(2)),
  })
  expect(two.levels.max).toBe(2)
  const [, lv] = await call<LevelsRsp>(Endpoint.Levels)
  expect(lv).toEqual(two.levels)
})

test('boards: the reversed top 50, ranks from zRank, your own row, the week expires', async () => {
  const week = K.lbWeek(isoWeek())
  for (const [uid, pts] of [
    ['t2_a', 5000],
    ['t2_b', 300],
    ['t2_c', 40],
  ] as const) {
    await redis.zIncrBy(K.lbAll, uid, pts)
    await redis.zIncrBy(week, uid, pts)
  }
  const g1 = levelGame(1)
  const [, solved] = await call<LevelSolveRsp>(Endpoint.LevelSolve, {
    level: 1,
    taps: winTaps(g1),
  })
  const mine = solved.me.points
  expect(mine).toBeGreaterThan(40)
  expect(mine).toBeLessThan(300)
  for (const period of ['all', 'week'] as const) {
    const [, b] = await call<LeaderboardRsp>(
      `${Endpoint.Leaderboard}?period=${period}`,
    )
    expect(b.players).toBe(4)
    expect(b.top.map(r => [r.rank, r.points])).toEqual([
      [1, 5000],
      [2, 300],
      [3, mine],
      [4, 40],
    ])
    expect(b.me).toMatchObject({name: 'u/crenguta', points: mine, rank: 3})
  }
  const [, prof] = await call<ProfileRsp>(Endpoint.Profile)
  expect(prof).toMatchObject({rankAll: 3, rankWeek: 3})
  expect(await redis.expireTime(week)).toBeGreaterThan(0)
})

test('daily post: the scheduler posts once a day, the menu always can', async () => {
  const submit = vi.spyOn(reddit, 'submitCustomPost')
  const cron = () =>
    call<object>(Endpoint.OnCronDailyPost, {data: {}, name: 'daily-post'})
  expect(await cron()).toEqual([200, {}])
  expect(submit).toHaveBeenCalledTimes(1)
  expect(submit.mock.calls[0]?.[0]).toMatchObject({
    title: 'Hanami: grow today’s tree (Wednesday, December 2)',
  })
  await cron() // the same day again: nothing
  expect(submit).toHaveBeenCalledTimes(1)
  const [status, menu] = await call<{navigateTo?: string}>(
    Endpoint.OnMenuNewPost,
    {},
  )
  expect(status).toBe(200)
  expect(menu.navigateTo).toBeTruthy()
  expect(submit).toHaveBeenCalledTimes(2)
  clock.now = () => T0 + 86_400_000 // the next day
  await cron()
  expect(submit).toHaveBeenCalledTimes(3)
  expect(Object.keys(await redis.hGetAll(K.posts))).toEqual([
    '2026-12-02',
    '2026-12-03',
  ])
})
