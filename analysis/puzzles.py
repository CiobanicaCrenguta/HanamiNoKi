"""Port of the game's generator (same rng, same output) + a human-style solver to measure difficulty."""
import math, json, sys, random
from collections import Counter

def rng(a):
    a &= 0xFFFFFFFF
    def imul(x, y): return ((x & 0xFFFFFFFF) * (y & 0xFFFFFFFF)) & 0xFFFFFFFF
    st = [a]
    def r():
        st[0] = (st[0] + 0x6D2B79F5) & 0xFFFFFFFF; a = st[0]
        t = imul(a ^ (a >> 15), 1 | a)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & 0xFFFFFFFF) ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return r

SHAPES = {
 'sprout': ["XXX", "XXX", ".X."],
 'diamond': ["..X..", ".XXX.", "XXXXX", ".XXX.", "..X.."],
 'crown': [".XXX.", "XXXXX", "XXXXX", ".XXX.", "..X.."],
 'canopy': ["..XXX..", ".XXXXX.", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."],
 'grand': ["..XXX..", ".XXXXX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."]}
BIT = [1, 2, 4, 8]; DR = [-1, 0, 1, 0]; DC = [0, 1, 0, -1]
rot = lambda m: ((m << 1) | (m >> 3)) & 15

def generate(shape, seed):
    R = rng(seed); rows = len(shape); n = len(shape[0]); N = rows * n
    has = [1 if shape[r][q] == 'X' else 0 for r in range(rows) for q in range(n)]
    total = sum(has); mask = [0]*N; inT = [0]*N; order = []
    root = (rows-1)*n + (n >> 1); inT[root] = 1; order.append(root)
    W = [1, .8, .25, .8]; front = []
    def nb(c, d):
        r = c//n + DR[d]; q = c % n + DC[d]
        return -1 if r < 0 or q < 0 or r >= rows or q >= n or not has[r*n+q] else r*n+q
    def push(c):
        for d in range(4):
            t = nb(c, d)
            if t >= 0 and not inT[t]: front.append((c, t, d))
    push(root)
    while len(order) < total:
        tot = sum(W[f[2]] for f in front); x = R()*tot; i = 0
        while i < len(front)-1:
            x -= W[front[i][2]]
            if x <= 0: break
            i += 1
        a, b, d = front.pop(i)
        if inT[b]: continue
        if ((mask[a] | BIT[d]) & 15) == 15 and any(f[1] == b and f[0] != a for f in front): continue
        inT[b] = 1; mask[a] |= BIT[d]; mask[b] |= BIT[(d+2) % 4]; order.append(b); push(b)
    mask[root] |= 4
    return dict(rows=rows, n=n, N=N, has=has, cells=order, mask=mask, root=root, nb=nb, R=R)

def scramble(p, mode='zen'):
    R = p['R']; rotn = {}
    for c in range(p['N']):
        if not p['has'][c]: continue
        if mode == 'daily':
            x = R(); r = 3 if x < .55 else 2 if x < .78 else 1 if x < .92 else 0
        else: r = int(R()*4)
        if p['mask'][c] in (5, 10): r = r if r % 2 else r+1
        rotn[c] = r % 4
    # (the game nudges one tile if the scramble happens to be solved; ignored here, it is vanishingly rare)
    need = {}
    for c in p['cells']:
        m = p['mask'][c]
        for _ in range(rotn[c]): m = rot(m)
        k = 0
        while m != p['mask'][c] and k < 4: m = rot(m); k += 1
        need[c] = k
    return rotn, need, sum(need.values())

def orients(m):
    out = []; x = m
    for _ in range(4):
        if x not in out: out.append(x)
        x = rot(x)
    return out

class Contra(Exception): pass

def solve(p):
    """Human-style: 1) local edge deduction to a fixpoint, 2) one-step 'what if' trials (incl. no-loop / no-island),
    3) backtracking as a last resort. Returns stats."""
    cells = p['cells']; nb = p['nb']; root = p['root']
    dom0 = {c: set(orients(p['mask'][c])) for c in cells}
    def ok(c, m, d):
        t = nb(c, d); bit = bool(m & BIT[d])
        if c == root and d == 2: return bit  # trunk below the root
        return not bit if t < 0 else None
    def propagate(dom):
        changed = True; rounds = 0
        while changed:
            changed = False; rounds += 1
            for c in cells:
                keep = set()
                for m in dom[c]:
                    good = True
                    for d in range(4):
                        o = ok(c, m, d)
                        if o is False: good = False; break
                        if o is None:
                            t = nb(c, d); need = bool(m & BIT[d])
                            if not any(bool(mt & BIT[(d+2) % 4]) == need for mt in dom[t]): good = False; break
                    if good: keep.add(m)
                if not keep: raise Contra()
                if keep != dom[c]: dom[c] = keep; changed = True
            global_check(dom)
        return rounds
    def global_check(dom):
        # edges fixed by singletons: a closed loop or a closed island without the root is impossible
        fixed = {c: next(iter(dom[c])) for c in cells if len(dom[c]) == 1}
        parent = {c: c for c in cells}
        def f(x):
            while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
            return x
        for c, m in fixed.items():
            for d in (1, 2):
                t = nb(c, d)
                if t >= 0 and t in fixed and m & BIT[d]:
                    a, b = f(c), f(t)
                    if a == b: raise Contra()  # loop
                    parent[a] = b
        comp = {}
        for c in cells: comp.setdefault(f(c), []).append(c)
        for k, mem in comp.items():
            if len(mem) == len(cells) or root in mem: continue
            if all(c in fixed for c in mem):
                openish = False
                for c in mem:
                    for d in range(4):
                        t = nb(c, d)
                        if fixed[c] & BIT[d] and t >= 0 and t not in mem: openish = True
                if not openish: raise Contra()  # finished island cut off from the trunk
    dom = {c: set(v) for c, v in dom0.items()}
    r1 = propagate(dom)
    after_local = sum(1 for c in cells if len(dom[c]) > 1)
    trials = 0; trial_kills = 0
    progress = True
    while progress and any(len(dom[c]) > 1 for c in cells):
        progress = False
        for c in cells:
            if len(dom[c]) < 2: continue
            for m in list(dom[c]):
                trials += 1
                d2 = {k: set(v) for k, v in dom.items()}; d2[c] = {m}
                try: propagate(d2)
                except Contra:
                    dom[c].discard(m); trial_kills += 1; progress = True
                    propagate(dom)
    after_trials = sum(1 for c in cells if len(dom[c]) > 1)
    nodes = [0]; sols = [0]
    def search(dom):
        nodes[0] += 1
        if nodes[0] > 20000: return
        c = min((c for c in cells if len(dom[c]) > 1), key=lambda c: len(dom[c]), default=None)
        if c is None:
            if connected(dom): sols[0] += 1
            return
        for m in list(dom[c]):
            d2 = {k: set(v) for k, v in dom.items()}; d2[c] = {m}
            try: propagate(d2); search(d2)
            except Contra: pass
            if sols[0] > 1: return
    def connected(dom):
        cur = {c: next(iter(dom[c])) for c in cells}; seen = {root}; q = [root]
        while q:
            c = q.pop()
            for d in range(4):
                t = nb(c, d)
                if cur[c] & BIT[d] and t >= 0 and t not in seen and cur[t] & BIT[(d+2) % 4]: seen.add(t); q.append(t)
        return len(seen) == len(cells)
    search(dom)
    return dict(local_rounds=r1, open_after_local=after_local, trials=trials, trial_kills=trial_kills,
                open_after_trials=after_trials, search_nodes=nodes[0], solutions=sols[0])

if __name__ == '__main__':
    # sanity: the port matches the game (seed 20261129, crown) -> compare masks with the browser
    p = generate(SHAPES['crown'], 20261129); print(json.dumps({'cells': p['cells'], 'mask': p['mask']}))
