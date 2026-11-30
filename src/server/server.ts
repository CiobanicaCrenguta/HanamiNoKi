import {once} from 'node:events'
import type {IncomingMessage, ServerResponse} from 'node:http'
import {context, reddit} from '@devvit/web/server'
import type {PartialJsonValue} from '@devvit/web/shared'
import {
  type DailySolveReq,
  Endpoint,
  EndpointMethod,
  type ErrorRsp,
  type LevelSolveReq,
  type Period,
  type ZenSolveReq,
} from '../shared/api.ts'
import {
  BadReq,
  init,
  leaderboard,
  levels,
  profile,
  solveDaily,
  solveLevel,
  solveZen,
} from './hanami.ts'
import {dayKey} from './time.ts'

export async function onReq(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  try {
    await route(reqMsg, rspMsg)
  } catch (err) {
    if (err instanceof BadReq) {
      writeJson<ErrorRsp>(
        err.status,
        {error: err.message, status: err.status},
        rspMsg,
      )
      return
    }
    const msg = `server error; ${err instanceof Error ? err.stack : err}`
    console.error(msg)
    writeJson<ErrorRsp>(500, {error: 'server error', status: 500}, rspMsg)
  }
}

async function route(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  const url = new URL(reqMsg.url ?? '/', 'http://x')
  const endpoint = url.pathname.slice(1) as Endpoint
  const method = EndpointMethod[endpoint]
  if (method !== reqMsg.method) {
    writeJson<ErrorRsp>(404, {error: 'not found', status: 404}, rspMsg)
    return
  }
  const uid = context.userId
  let rsp: PartialJsonValue
  switch (endpoint) {
    case Endpoint.Init:
      rsp = await init(uid)
      break
    case Endpoint.DailySolve:
      rsp = await solveDaily(uid, await readJson<DailySolveReq>(reqMsg))
      break
    case Endpoint.ZenSolve:
      rsp = await solveZen(uid, await readJson<ZenSolveReq>(reqMsg))
      break
    case Endpoint.Levels:
      rsp = await levels(uid)
      break
    case Endpoint.LevelSolve:
      rsp = await solveLevel(uid, await readJson<LevelSolveReq>(reqMsg))
      break
    case Endpoint.Profile:
      rsp = await profile(uid)
      break
    case Endpoint.Leaderboard: {
      const period: Period =
        url.searchParams.get('period') === 'all' ? 'all' : 'week'
      rsp = await leaderboard(uid, period)
      break
    }
    case Endpoint.OnMenuNewPost: {
      const post = await reddit.submitCustomPost({title: postTitle()})
      rsp = {
        navigateTo: post.url,
        showToast: {appearance: 'success', text: 'Today’s Hanami tree is up.'},
      }
      break
    }
    case Endpoint.OnAppInstall:
      await reddit.submitCustomPost({title: postTitle()})
      rsp = {}
      break
    default:
      endpoint satisfies never
      rsp = {error: 'not found', status: 404}
  }
  writeJson(200, rsp, rspMsg)
}

function postTitle(): string {
  const d = new Date(`${dayKey()}T12:00:00Z`)
  const date = d.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
    weekday: 'long',
  })
  return `Hanami: grow today’s tree (${date})`
}

async function readJson<T>(reqMsg: IncomingMessage): Promise<T> {
  const chunks: Uint8Array[] = []
  let size = 0
  reqMsg.on('data', chunk => {
    size += chunk.length
    if (size <= 64_000) chunks.push(chunk)
  })
  await once(reqMsg, 'end')
  if (size > 64_000) throw new BadReq('request too large', 413)
  try {
    return JSON.parse(`${Buffer.concat(chunks)}`)
  } catch {
    throw new BadReq('bad json')
  }
}

function writeJson<T extends PartialJsonValue>(
  status: number,
  json: Readonly<T>,
  rsp: ServerResponse,
): void {
  const body = JSON.stringify(json)
  rsp.writeHead(status, {
    'Content-Length': Buffer.byteLength(body),
    'Content-Type': 'application/json',
  })
  rsp.end(body)
}
