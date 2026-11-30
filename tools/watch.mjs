// Cross-platform watch (Windows has no `sh`): rebuilds client and server on every change.
import * as esbuild from 'esbuild'

const common = {
  bundle: true,
  logLevel: 'info',
  sourcemap: 'linked',
  target: 'es2023',
}
const client = await esbuild.context({
  ...common,
  entryPoints: ['src/client/splash.ts', 'src/client/game.ts'],
  format: 'esm',
  outdir: 'public',
  platform: 'browser',
})
const server = await esbuild.context({
  ...common,
  entryPoints: ['src/server/index.ts'],
  format: 'cjs',
  outdir: 'dist/server',
  platform: 'node',
})
await Promise.all([client.watch(), server.watch()])
