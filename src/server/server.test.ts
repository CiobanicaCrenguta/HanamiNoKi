import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import type {AddressInfo, Server} from 'node:net'
import {after, before, beforeEach, test} from 'node:test'
import {type Context, reddit, redis, runWithContext} from '@devvit/web/server'
import {
  type DailySolveRsp,
  Endpoint,
  type ErrorRsp,
  type InitRsp,
  type LeaderboardRsp,
  type LevelSolveRsp,
  type LevelsRsp,
  type ProfileRsp,
  type ZenSolveRsp,
} from '../shared/api.ts'
import {analyze} from '../shared/hanami/difficulty.ts'
import {LEVEL_COUNT, level} from '../shared/hanami/levels.ts'
import type {Game} from '../shared/hanami/puzzle.ts'
import {makeGame, turnBy} from '../shared/hanami/puzzle.ts'
import {SHAPES, type ShapeName} from '../shared/hanami/shapes.ts'
import {dailyTree, nextBand, pickZen, recordMoves} from './hanami.ts'
import {K} from './keys.ts'
import {onReq} from './server.ts'
import {FakeRedis} from './test/fake-redis.ts'
import {clock, dayKey} from './time.ts'

const fake = new FakeRedis()
const posted: string[] = []
let failPost = false
let server: Server
let base: string
const NOV30 = Date.parse('2026-11-30T09:00:00Z')

before(async () => {
  for (const name of Object.getOwnPropertyNames(FakeRedis.prototype)) {
    if (name === 'constructor') continue
    // biome-ignore lint/suspicious/noExplicitAny: test double
    ;(redis as any)[name] = (fake as any)[name].bind(fake)
  }
  // biome-ignore lint/suspicious/noExplicitAny: test double
  const r = reddit as any
  r.getCurrentUsername = async () => 'crenguta'
  r.getSnoovatarUrl = async () => 'https://example/snoo.png'
  r.submitCustomPost = async (o: {title: string}) => {
    if (failPost) throw Error('reddit is down')
    posted.push(o.title)
    return {
      id: `t3_${posted.length}`,
      url: `https://reddit/t3_${posted.length}`,
    }
  }

  server = createServer((req, rsp) => {
    const user = req.headers['x-test-user']
    return runWithContext(
      {
        appName: 'hanami-daily',
        postId: 't3_123',
        userId: typeof user === 'string' ? user : undefined,
        username: 'crenguta',
      } as unknown as Context,
      () => onReq(req, rsp),
    )
  })
  await new Promise<void>(res => server.listen(0, '127.0.0.1', () => res()))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(async () => {
  await new Promise<void>((res, rej) => server.close(e => (e ? rej(e) : res())))
})

beforeEach(() => {
  fake.clear()
  clock.now = () => NOV30
  posted.length = 0
  failPost = false
})

async function get<T>(path: string, user?: string): Promise<[number, T]> {
  const rsp = await fetch(`${base}/${path}`, {
    headers: user ? {'x-test-user': user} : {},
  })
  return [rsp.status, (await rsp.json()) as T]
}
async function post<T>(
  path: string,
  body: unknown,
  user?: string,
): Promise<[number, T]> {
  const rsp = await fetch(`${base}/${path}`, {
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(user ? {'x-test-user': user} : {}),
    },
    method: 'POST',
  })
  return [rsp.status, (await rsp.json()) as T]
}

/** Taps that turn the start into the grown tree (always a win). */
function winTaps(g: Game, extra: number = 0): number[] {
  const taps: number[] = []
  // wasted full turns first, so the last tap is still the winning one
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

test('init: today’s tree is the shared daily tree; a zen tree is issued', async () => {
  const [status, rsp] = await get<InitRsp>(Endpoint.Init, 't2_a')
  assert.equal(status, 200)
  const d = dailyTree('2026-11-30')
  assert.equal(rsp.today.day, '2026-11-30')
  assert.deepEqual(rsp.today.tree, d.spec)
  assert.equal(rsp.today.tree.shape, 'diamond') // Monday
  assert.equal(rsp.zen.n, 1)
  assert.equal(rsp.me.name, 'crenguta')
  assert.equal(rsp.me.streak, 0)
  // a second init returns the same zen tree, not a new one
  const [, again] = await get<InitRsp>(Endpoint.Init, 't2_a')
  assert.deepEqual(again.zen, rsp.zen)
})

test('daily solve: points, stars, streak; a replay does not count twice', async () => {
  const g = dailyTree('2026-11-30')
  const taps = winTaps(g.game)
  const [status, rsp] = await post<DailySolveRsp>(
    Endpoint.DailySolve,
    {day: '2026-11-30', taps},
    't2_a',
  )
  assert.equal(status, 200)
  assert.equal(rsp.saved, true)
  assert.equal(rsp.result.moves, taps.length)
  assert.ok(rsp.result.points > 0)
  assert.equal(rsp.me.streak, 1)
  assert.equal(rsp.me.trees, 1)
  assert.equal(rsp.me.points, rsp.result.points)
  const [, again] = await post<DailySolveRsp>(
    Endpoint.DailySolve,
    {day: '2026-11-30', taps},
    't2_a',
  )
  assert.equal(again.me.points, rsp.me.points)
  assert.equal(again.me.trees, 1)
})

test('daily solve rejects yesterday, junk taps and unfinished trees', async () => {
  const g = dailyTree('2026-11-30')
  const taps = winTaps(g.game)
  assert.equal(
    (
      await post<ErrorRsp>(
        Endpoint.DailySolve,
        {day: '2026-11-29', taps},
        't2_a',
      )
    )[0],
    409,
  )
  assert.equal(
    (
      await post<ErrorRsp>(
        Endpoint.DailySolve,
        {day: '2026-11-30', taps: 'x'},
        't2_a',
      )
    )[0],
    400,
  )
  assert.equal(
    (
      await post<ErrorRsp>(
        Endpoint.DailySolve,
        {day: '2026-11-30', taps: taps.slice(1)},
        't2_a',
      )
    )[0],
    400,
  )
  const [, me] = await get<ProfileRsp>(Endpoint.Profile, 't2_a')
  assert.equal(me.me.points, 0)
})

test('streak: grows on consecutive days, resets after a missed day', async () => {
  const play = async (iso: string) => {
    clock.now = () => Date.parse(`${iso}T10:00:00Z`)
    const g = dailyTree(iso)
    return (
      await post<DailySolveRsp>(
        Endpoint.DailySolve,
        {day: iso, taps: winTaps(g.game)},
        't2_a',
      )
    )[1]
  }
  assert.equal((await play('2026-11-28')).me.streak, 1)
  assert.equal((await play('2026-11-29')).me.streak, 2)
  assert.equal((await play('2026-11-30')).me.streak, 3)
  clock.now = () => Date.parse('2026-12-02T10:00:00Z') // missed Dec 1
  assert.equal(
    (await get<ProfileRsp>(Endpoint.Profile, 't2_a'))[1].me.streak,
    0,
  )
  const r = await play('2026-12-02')
  assert.equal(r.me.streak, 1)
  assert.equal(r.me.best, 3)
  const [, prof] = await get<ProfileRsp>(Endpoint.Profile, 't2_a')
  assert.deepEqual(prof.days, [
    '2026-11-28',
    '2026-11-29',
    '2026-11-30',
    '2026-12-02',
  ])
  const [, init] = await get<InitRsp>(Endpoint.Init, 't2_a')
  // the week row on the splash: the last 7 days (Nov 26 - Dec 2)
  assert.deepEqual(init.week, [
    '2026-11-28',
    '2026-11-29',
    '2026-11-30',
    '2026-12-02',
  ])
})

test('better-than: share of today’s players who needed more moves', async () => {
  const g = dailyTree('2026-11-30')
  await post(
    Endpoint.DailySolve,
    {day: '2026-11-30', taps: winTaps(g.game, 3)},
    't2_slow',
  )
  await post(
    Endpoint.DailySolve,
    {day: '2026-11-30', taps: winTaps(g.game, 1)},
    't2_mid',
  )
  const [, fast] = await post<DailySolveRsp>(
    Endpoint.DailySolve,
    {day: '2026-11-30', taps: winTaps(g.game)},
    't2_fast',
  )
  assert.equal(fast.result.players, 3)
  assert.equal(fast.result.betterThan, 100)
  const [, init] = await get<InitRsp>(Endpoint.Init, 't2_mid')
  assert.equal(init.today.result?.betterThan, 50)
})

test('better-than stays exact past 1000 players (Devvit caps a by-score range)', async () => {
  const day = '2026-11-30'
  for (let i = 0; i < 1200; i++) await recordMoves(day, `t2_p${i}`, 999)
  const [, fast] = await post<DailySolveRsp>(
    Endpoint.DailySolve,
    {day, taps: winTaps(dailyTree(day).game)},
    't2_fast',
  )
  assert.equal(fast.result.players, 1201)
  assert.equal(fast.result.betterThan, 100)
  // a day without the histogram (recorded before it existed) counts the set
  await redis.del(K.dayHist(day))
  const [, again] = await get<InitRsp>(Endpoint.Init, 't2_fast')
  assert.equal(again.today.result?.betterThan, 100)
})

test('zen: solve the issued tree, earn points, get the next one', async () => {
  const [, init] = await get<InitRsp>(Endpoint.Init, 't2_a')
  const t = init.zen.tree
  const g = makeGame(SHAPES[t.shape as ShapeName], t.seed, 'zen')
  clock.now = () => NOV30 + 60_000 // a minute of play
  const [status, rsp] = await post<ZenSolveRsp>(
    Endpoint.ZenSolve,
    {n: 1, taps: winTaps(g)},
    't2_a',
  )
  assert.equal(status, 200)
  assert.ok(rsp.gained > 0)
  assert.equal(rsp.next.n, 2)
  assert.notDeepEqual(rsp.next.tree, t)
  assert.equal(rsp.me.trees, 1)
  const [, after] = await get<InitRsp>(Endpoint.Init, 't2_b')
  assert.equal(after.today.blossoms, 1) // the community tree grew
  // the old tree can't be cashed in again
  assert.equal(
    (
      await post<ErrorRsp>(Endpoint.ZenSolve, {n: 1, taps: winTaps(g)}, 't2_a')
    )[0],
    409,
  )
})

test('zen: a solve faster than a person can tap earns nothing; guests get 401', async () => {
  const [, init] = await get<InitRsp>(Endpoint.Init, 't2_a')
  const t = init.zen.tree
  const g = makeGame(SHAPES[t.shape as ShapeName], t.seed, 'zen')
  const [, rsp] = await post<ZenSolveRsp>(
    Endpoint.ZenSolve,
    {n: 1, taps: winTaps(g)},
    't2_a',
  )
  assert.equal(rsp.gained, 0)
  assert.equal(
    (await post<ErrorRsp>(Endpoint.ZenSolve, {n: 1, taps: []}))[0],
    401,
  )
})

test('leaderboard: top by points, your own row, week and all time', async () => {
  for (const [uid, pts] of [
    ['t2_a', 500],
    ['t2_b', 900],
    ['t2_c', 100],
  ] as const) {
    await fake.zIncrBy(K.lbAll, uid, pts)
    await fake.hSet(K.user(uid), {
      at: `${NOV30}`,
      avatar: '',
      name: uid.slice(3),
    })
    await fake.hSet(K.stats(uid), {trees: '3'})
  }
  await fake.zIncrBy('lb:w:2026-W49', 't2_c', 50)
  const [, all] = await get<LeaderboardRsp>(
    `${Endpoint.Leaderboard}?period=all`,
    't2_a',
  )
  assert.deepEqual(
    all.top.map(r => [r.rank, r.name, r.points]),
    [
      [1, 'u/b', 900],
      [2, 'u/a', 500],
      [3, 'u/c', 100],
    ],
  )
  assert.equal(all.me?.rank, 2)
  const [, week] = await get<LeaderboardRsp>(Endpoint.Leaderboard, 't2_a')
  assert.equal(week.period, 'week')
  assert.equal(week.top.length, 1)
  assert.equal(week.me, undefined)
})

test('logged out: play works, nothing is saved', async () => {
  const [, init] = await get<InitRsp>(Endpoint.Init)
  assert.equal(init.me.name, undefined)
  const g = dailyTree('2026-11-30')
  const [, rsp] = await post<DailySolveRsp>(Endpoint.DailySolve, {
    day: '2026-11-30',
    taps: winTaps(g.game),
  })
  assert.equal(rsp.saved, false)
  assert.equal(await fake.zCard(K.dayMoves('2026-11-30')), 0)
})

test('zen difficulty: picks near the band, follows the player', () => {
  for (const band of [8, 20, 40]) {
    const t = pickZen(band, 0)
    assert.ok(
      Math.abs(t.a.d - band) <= Math.max(8, band * 0.5),
      `band ${band} got ${t.a.d}`,
    )
  }
  assert.ok(nextBand(20, 10, 10) > 20)
  assert.ok(nextBand(20, 16, 10) < 20)
  assert.equal(nextBand(7, 99, 10), 7)
  assert.equal(nextBand(75, 1, 10), 75)
})

const levelGame = (L: number): Game => {
  const l = level(L)
  if (!l) throw Error(`no level ${L}`)
  return makeGame(l.mask, l.seed, 'zen')
}

test('levels: open in order, stars, points only for a better solve', async () => {
  const [, start] = await get<LevelsRsp>(Endpoint.Levels, 't2_a')
  assert.deepEqual(start, {best: [], max: 0})
  // level 2 is not open before level 1 is solved
  assert.equal(
    (
      await post<ErrorRsp>(
        Endpoint.LevelSolve,
        {level: 2, taps: winTaps(levelGame(2))},
        't2_a',
      )
    )[0],
    403,
  )
  const g1 = levelGame(1)
  const [s1, first] = await post<LevelSolveRsp>(
    Endpoint.LevelSolve,
    {level: 1, taps: winTaps(g1, 2)},
    't2_a',
  )
  assert.equal(s1, 200)
  assert.equal(first.improved, true)
  assert.ok(first.gained > 0)
  assert.equal(first.levels.max, 1)
  assert.equal(first.levels.best[0], first.moves)
  assert.equal(first.me.trees, 1)
  assert.equal(first.me.points, first.gained)
  // a worse replay earns nothing and keeps the best
  const [, worse] = await post<LevelSolveRsp>(
    Endpoint.LevelSolve,
    {level: 1, taps: winTaps(g1, 3)},
    't2_a',
  )
  assert.equal(worse.improved, false)
  assert.equal(worse.gained, 0)
  assert.equal(worse.levels.best[0], first.moves)
  // a better replay earns only the difference, and the tree is not counted twice
  const [, better] = await post<LevelSolveRsp>(
    Endpoint.LevelSolve,
    {level: 1, taps: winTaps(g1)},
    't2_a',
  )
  assert.equal(better.improved, true)
  assert.ok(better.stars >= first.stars)
  assert.equal(better.me.points, first.gained + better.gained)
  assert.equal(better.me.trees, 1)
  // now level 2 is open; init carries the progress for the map
  const [s2] = await post<LevelSolveRsp>(
    Endpoint.LevelSolve,
    {level: 2, taps: winTaps(levelGame(2))},
    't2_a',
  )
  assert.equal(s2, 200)
  const [, init] = await get<InitRsp>(Endpoint.Init, 't2_a')
  assert.equal(init.levels.max, 2)
  assert.equal(init.levels.best.length, 2)
})

test('levels: junk taps, unknown levels, guests play without saving', async () => {
  assert.equal(
    (
      await post<ErrorRsp>(Endpoint.LevelSolve, {level: 1, taps: [0]}, 't2_a')
    )[0],
    400,
  )
  assert.equal(
    (
      await post<ErrorRsp>(
        Endpoint.LevelSolve,
        {level: LEVEL_COUNT + 1, taps: []},
        't2_a',
      )
    )[0],
    404,
  )
  const [s, guest] = await post<LevelSolveRsp>(Endpoint.LevelSolve, {
    level: 1,
    taps: winTaps(levelGame(1)),
  })
  assert.equal(s, 200)
  assert.equal(guest.saved, false)
})

test('level table: every level matches its measured par and difficulty', () => {
  for (let L = 1; L <= LEVEL_COUNT; L++) {
    const l = level(L)
    assert.ok(l, `level ${L}`)
    const a = analyze(levelGame(L))
    assert.equal(a.par, l.par, `par of level ${L}`)
    assert.equal(a.d, l.d, `D of level ${L}`)
  }
})

test('daily post: the scheduler posts once a day, the menu always can', async () => {
  const cron = () =>
    post<object>(Endpoint.OnCronDailyPost, {data: {}, name: 'daily-post'})
  assert.deepEqual(await cron(), [200, {}])
  assert.deepEqual(posted, ['Hanami: grow today’s tree (Monday, November 30)'])
  await cron() // a second run the same day posts nothing
  assert.equal(posted.length, 1)
  const [, menu] = await post<{navigateTo: string}>(Endpoint.OnMenuNewPost, {})
  assert.equal(menu.navigateTo, 'https://reddit/t3_2')
  assert.equal(posted.length, 2)
  // the next day: a failed post gives the day back, and the retry posts
  clock.now = () => NOV30 + 86_400_000
  failPost = true
  assert.equal((await cron())[0], 500)
  failPost = false
  await cron()
  assert.equal(posted.at(-1), 'Hanami: grow today’s tree (Tuesday, December 1)')
  assert.equal(posted.length, 3)
})

test('404 and wrong method', async () => {
  assert.equal((await get<ErrorRsp>('nope'))[0], 404)
  assert.equal((await get<ErrorRsp>(Endpoint.DailySolve))[0], 404)
  assert.equal(dayKey(NOV30), '2026-11-30')
})
