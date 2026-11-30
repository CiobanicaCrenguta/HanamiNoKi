import {api} from './fetch.ts'

// The game script (ported from the design file) looks for the app server here;
// without it, it runs on sample data like the design preview.
;(globalThis as {__hanamiApi?: typeof api}).__hanamiApi = api
