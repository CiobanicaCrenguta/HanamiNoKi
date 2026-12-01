// In-memory stand-in for the Devvit Redis client: just the commands the app uses.
type Z = Map<string, number>

export class FakeRedis {
  str = new Map<string, string>()
  hash = new Map<string, Map<string, string>>()
  zset = new Map<string, Z>()
  ttl = new Map<string, number>()

  clear(): void {
    this.str.clear()
    this.hash.clear()
    this.zset.clear()
    this.ttl.clear()
  }

  async get(k: string) {
    return this.str.get(k)
  }
  async set(k: string, v: string) {
    this.str.set(k, v)
    return 'OK'
  }
  async incrBy(k: string, n: number) {
    const v = Number(this.str.get(k) ?? 0) + n
    this.str.set(k, `${v}`)
    return v
  }
  async expire(k: string, s: number) {
    this.ttl.set(k, s)
  }
  async del(...keys: string[]) {
    for (const k of keys) {
      this.str.delete(k)
      this.hash.delete(k)
      this.zset.delete(k)
      this.ttl.delete(k)
    }
  }
  private h(k: string): Map<string, string> {
    let m = this.hash.get(k)
    if (!m) {
      m = new Map()
      this.hash.set(k, m)
    }
    return m
  }
  async hGetAll(k: string) {
    return Object.fromEntries(this.hash.get(k) ?? [])
  }
  async hGet(k: string, f: string) {
    return this.hash.get(k)?.get(f)
  }
  async hSet(k: string, fv: {[f: string]: string}) {
    const m = this.h(k)
    let added = 0
    for (const [f, v] of Object.entries(fv)) {
      if (!m.has(f)) added++
      m.set(f, v)
    }
    return added
  }
  async hDel(k: string, fs: string[]) {
    let n = 0
    for (const f of fs) if (this.hash.get(k)?.delete(f)) n++
    return n
  }
  async hSetNX(k: string, f: string, v: string) {
    const m = this.h(k)
    if (m.has(f)) return 0
    m.set(f, v)
    return 1
  }
  async hIncrBy(k: string, f: string, n: number) {
    const m = this.h(k)
    const v = Number(m.get(f) ?? 0) + n
    m.set(f, `${v}`)
    return v
  }
  private z(k: string): Z {
    let m = this.zset.get(k)
    if (!m) {
      m = new Map()
      this.zset.set(k, m)
    }
    return m
  }
  private sorted(k: string): {member: string; score: number}[] {
    return [...(this.zset.get(k) ?? [])]
      .map(([member, score]) => ({member, score}))
      .sort((a, b) => a.score - b.score || (a.member < b.member ? -1 : 1))
  }
  async zAdd(k: string, ...ms: {member: string; score: number}[]) {
    const z = this.z(k)
    let added = 0
    for (const m of ms) {
      if (!z.has(m.member)) added++
      z.set(m.member, m.score)
    }
    return added
  }
  async zIncrBy(k: string, member: string, n: number) {
    const z = this.z(k)
    const v = (z.get(member) ?? 0) + n
    z.set(member, v)
    return v
  }
  async zScore(k: string, member: string) {
    return this.zset.get(k)?.get(member)
  }
  async zCard(k: string) {
    return this.zset.get(k)?.size ?? 0
  }
  async zRank(k: string, member: string) {
    const i = this.sorted(k).findIndex(m => m.member === member)
    return i < 0 ? undefined : i
  }
  async zRange(
    k: string,
    start: number | string,
    stop: number | string,
    opts?: {
      by: 'score' | 'lex' | 'rank'
      reverse?: boolean
      limit?: {offset: number; count: number}
    },
  ) {
    let all = this.sorted(k)
    if (opts?.by === 'score') {
      const v = (x: number | string) =>
        x === '+inf' ? Infinity : x === '-inf' ? -Infinity : Number(x)
      all = all.filter(m => m.score >= v(start) && m.score <= v(stop))
      if (opts.reverse) all.reverse()
      // like Devvit's client: at most 1000 members unless a limit is given
      const {offset, count} = opts.limit ?? {count: 1000, offset: 0}
      return all.slice(offset, offset + count)
    }
    if (opts?.reverse) all.reverse()
    const s = Number(start)
    const e = Number(stop) < 0 ? all.length + Number(stop) : Number(stop)
    return all.slice(s, e + 1)
  }
}
