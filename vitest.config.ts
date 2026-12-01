// Layer 2 only: the server on Devvit's test harness (npm run test:devvit).
// The node:test suites (*.test.ts) run with npm run test:unit.
import {defineConfig} from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.vitest.ts'],
  },
})
