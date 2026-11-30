// Cross-platform clean: removes build output.
import {readdirSync, rmSync} from 'node:fs'

rmSync('dist', {force: true, recursive: true})
for (const f of readdirSync('public'))
  if (/\.js(\.map)?$/.test(f)) rmSync(`public/${f}`)
