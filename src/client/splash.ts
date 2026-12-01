import {requestExpandedMode} from '@devvit/web/client'
import type {InitRsp} from '../shared/api.ts'
import {api} from './fetch.ts'

type SplashGlobals = {
  __hanamiSplash?: InitRsp | null
  __hanamiSplashLate?: (init: InitRsp) => void
}
const g = globalThis as SplashGlobals

// The splash shows live numbers (community tree, your week, today's shape); it
// waits at most 1.2 s for them, then paints what it knows for sure (null: no
// numbers rather than sample ones) and fills the rest in when the answer comes.
const pending = api.init()
const init = await Promise.race([
  pending,
  new Promise<undefined>(res => setTimeout(res, 1200)),
])
g.__hanamiSplash = init ?? null
await import('./splash/app.js')
if (!init)
  void pending.then(late => {
    if (late) g.__hanamiSplashLate?.(late)
  })

// the two buttons open the expanded game view: today's tree or the garden path
for (const [id, entry] of [
  ['play', 'game'],
  ['zen', 'garden'],
] as const) {
  document
    .getElementById(id)
    ?.addEventListener('click', ev => requestExpandedMode(ev, entry))
}
