import {
  type DailySolveReq,
  type DailySolveRsp,
  Endpoint,
  type InitRsp,
  type LeaderboardRsp,
  type LevelSolveReq,
  type LevelSolveRsp,
  type LevelsRsp,
  type Period,
  type ProfileRsp,
  type ZenSolveReq,
  type ZenSolveRsp,
} from '../shared/api.ts'

/** JSON over fetch. Returns undefined on any failure (or after 10 s): the game keeps playing offline. */
async function call<T>(path: string, body?: unknown): Promise<T | undefined> {
  let rsp: Response
  try {
    rsp = await fetch(path, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
      },
      method: body === undefined ? 'GET' : 'POST',
      signal: AbortSignal.timeout(10_000),
    })
  } catch (err) {
    console.error(`HTTP error: ${err instanceof Error ? err.message : err}`)
    return
  }
  if (!rsp.ok) {
    const text = await rsp.text().catch(() => '')
    console.error(`HTTP status ${rsp.status}: ${rsp.statusText}; ${text}`)
    return
  }
  return (await rsp.json()) as T
}

export const api = {
  init: () => call<InitRsp>(Endpoint.Init),
  leaderboard: (period: Period) =>
    call<LeaderboardRsp>(`${Endpoint.Leaderboard}?period=${period}`),
  levels: () => call<LevelsRsp>(Endpoint.Levels),
  profile: () => call<ProfileRsp>(Endpoint.Profile),
  solveLevel: (req: LevelSolveReq) =>
    call<LevelSolveRsp>(Endpoint.LevelSolve, req),
  solveDaily: (req: DailySolveReq) =>
    call<DailySolveRsp>(Endpoint.DailySolve, req),
  solveZen: (req: ZenSolveReq) => call<ZenSolveRsp>(Endpoint.ZenSolve, req),
}
