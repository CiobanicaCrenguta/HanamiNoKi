// Local end-to-end harness: the real server routes over an in-memory Redis,
// plus the built client from public/. Pick the player with ?user=t2_x on the page
// (kept in a cookie). Not used by Devvit.
//   node --experimental-strip-types tools/dev-server.ts [port]
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname, join, normalize} from 'node:path'
import {type Context, reddit, redis, runWithContext} from '@devvit/web/server'
import {onReq} from '../src/server/server.ts'
import {FakeRedis} from '../src/server/test/fake-redis.ts'

const fake = new FakeRedis()
for (const name of Object.getOwnPropertyNames(FakeRedis.prototype))
  if (name !== 'constructor')
    // biome-ignore lint/suspicious/noExplicitAny: test double
    (redis as any)[name] = (fake as any)[name].bind(fake)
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
  if (url.pathname.startsWith('/api/')) {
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
