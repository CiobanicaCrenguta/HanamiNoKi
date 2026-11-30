import {requestExpandedMode} from '@devvit/web/client'
import type {InitRsp} from '../shared/api.ts'
import {api} from './fetch.ts'

// The splash shows live numbers (community tree, your week, today's shape); it
// waits at most 1.2 s for them, then paints with whatever it has.
const init = await Promise.race([
  api.init(),
  new Promise<undefined>(res => setTimeout(res, 1200)),
])
;(globalThis as {__hanamiSplash?: InitRsp}).__hanamiSplash = init
await import('./splash/app.js')

// the two buttons open the expanded game view: today's tree or the garden path
for (const [id, entry] of [
  ['play', 'game'],
  ['zen', 'garden'],
] as const) {
  document
    .getElementById(id)
    ?.addEventListener('click', ev => requestExpandedMode(ev, entry))
}
