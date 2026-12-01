// Local end-to-end harness: the real server routes over an in-memory Redis,
// plus the built client from public/. Pick the player with ?user=t2_x on the page
// (kept in a cookie). Not used by Devvit.
//   node --experimental-strip-types tools/dev-server.ts [port]
// Test controls (tests/e2e/run.py uses them):
//   /__reset                          empty the database, real clock, no failures
//   /__clock?now=2026-12-03T23:59:30Z set the server clock (it keeps ticking from there)
//   /__fail?route=init&mode=500|timeout|slow&times=1&ms=2500
//                                     make the next calls to api/<route> fail (slow: answer after ms)
//   /__levels?user=t2_x&max=14         a player who has solved levels 1..max at par
//   /__wintaps?user=t2_x               winning taps for the zen tree issued to that player (a bot)
//   /__zenhour?user=t2_x&n=120          that player has already solved n zen trees this hour
//   /__levelgame?L=7                   the server's tree for level 7 (solved masks and start rotations)
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname, join, normalize} from 'node:path'
import {type Context, reddit, redis, runWithContext} from '@devvit/web/server'
import {K} from '../src/server/keys.ts'
import {onReq} from '../src/server/server.ts'
import {FakeRedis} from '../src/server/test/fake-redis.ts'
import {clock} from '../src/server/time.ts'
import {level} from '../src/shared/hanami/levels.ts'
import {makeGame, turnBy} from '../src/shared/hanami/puzzle.ts'
import {SHAPES, type ShapeName} from '../src/shared/hanami/shapes.ts'

function useFreshRedis(): void {
  const fake = new FakeRedis()
  for (const name of Object.getOwnPropertyNames(FakeRedis.prototype))
    if (name !== 'constructor')
      // biome-ignore lint/suspicious/noExplicitAny: test double
      (redis as any)[name] = (fake as any)[name].bind(fake)
}
useFreshRedis()
const realNow = clock.now
const fails = new Map<string, {mode: string; ms: number; times: number}>()
// biome-ignore lint/suspicious/noExplicitAny: test double
const r = reddit as any
let current = ''
r.getCurrentUsername = async () => current.replace('t2_', '') || undefined
r.getSnoovatarUrl = async () => undefined
r.submitCustomPost = async () => ({id: 't3_dev', url: '/'})

const TYPES: {[ext: string]: string} = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.map': 'application/json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
const port = Number(process.argv[2] ?? 8790)
createServer(async (req, rsp) => {
  const url = new URL(req.url ?? '/', 'http://x')
  const fromQuery = url.searchParams.get('user')
  const cookie = /(?:^|;\s*)u=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]
  const user = fromQuery ?? cookie
  const q = (k: string): string => url.searchParams.get(k) ?? ''
  switch (url.pathname) {
    case '/__reset':
      useFreshRedis()
      clock.now = realNow
      fails.clear()
      return rsp.end('ok')
    case '/__clock': {
      const at = Date.parse(q('now'))
      const set = Date.now()
      clock.now = Number.isNaN(at) ? realNow : () => at + (Date.now() - set)
      return rsp.end(new Date(clock.now()).toISOString())
    }
    case '/__fail':
      fails.set(q('route'), {
        mode: q('mode'),
        ms: Number(q('ms') || 2500),
        times: Number(q('times') || 1),
      })
      return rsp.end('ok')
    case '/__levels': {
      const max = Number(q('max'))
      const best: {[k: string]: string} = {}
      for (let L = 1; L <= max; L++) best[`${L}`] = `${level(L)?.par ?? 1}`
      if (max) await redis.hSet(K.levels(q('user')), best)
      await redis.hSet(K.stats(q('user')), {lv: `${max}`})
      return rsp.end('ok')
    }
    case '/__wintaps': {
      const z = await redis.hGetAll(K.zen(q('user')))
      const g = makeGame(SHAPES[z.shape as ShapeName], Number(z.seed), 'zen')
      const taps: number[] = []
      for (const c of g.puzzle.cells)
        for (
          let k = 0;
          turnBy(g.puzzle.mask[c] ?? 0, (g.start[c] ?? 0) + k) !==
          g.puzzle.mask[c];
          k++
        )
          taps.push(c)
      return rsp.end(JSON.stringify({n: Number(z.n), taps}))
    }
    case '/__levelgame': {
      const l = level(Number(q('L')))
      if (!l) return rsp.writeHead(404).end()
      const g = makeGame(l.mask, l.seed, 'zen')
      return rsp.end(
        JSON.stringify({mask: [...g.puzzle.mask], start: [...g.start]}),
      )
    }
    case '/__zenhour':
      await redis.hSet(K.stats(q('user')), {
        zc: q('n'),
        zh: `${Math.floor(clock.now() / 3_600_000)}`,
      })
      return rsp.end('ok')
  }
  if (url.pathname.startsWith('/api/')) {
    const route = url.pathname.slice(5)
    const f = fails.get(route)
    if (f && f.times > 0) {
      f.times--
      if (f.mode === '500')
        return rsp.writeHead(500).end('{"status":"error","message":"test"}')
      if (f.mode === 'timeout') return // never answers
      if (f.mode === 'slow') await new Promise(res => setTimeout(res, f.ms))
    }
    current = user ?? ''
    return runWithContext(
      {
        appName: 'hanami-daily',
        postId: 't3_dev',
        userId: user || undefined,
      } as unknown as Context,
      () => onReq(req, rsp),
    )
  }
  const path = normalize(
    join('public', url.pathname === '/' ? 'zen.html' : url.pathname),
  )
  if (!path.startsWith('public')) return rsp.writeHead(403).end()
  try {
    const body = await readFile(path)
    rsp.writeHead(200, {
      'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
      ...(fromQuery ? {'Set-Cookie': `u=${fromQuery}; Path=/`} : {}),
    })
    rsp.end(body)
  } catch {
    rsp.writeHead(404).end()
  }
}).listen(port, () => console.log(`dev server http://localhost:${port}`))
