import {LEVELS} from '../shared/hanami/levels.gen.ts'

// The garden path, the same table the server checks solves against.
;(globalThis as {__hanamiLevels?: typeof LEVELS}).__hanamiLevels = LEVELS
