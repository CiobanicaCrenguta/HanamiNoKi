"""Hanami end-to-end suite: the built game (public/) against the real server routes
(tools/dev-server.ts: FakeRedis, a controllable clock, injectable failures), driven in
headless Chrome with real taps. Every scenario uses fresh players, so they are independent.

    npm run build:client && python3 tests/e2e/run.py            # all scenarios
    python3 tests/e2e/run.py S4 S5                               # some of them

Needs Python 3 with Playwright and a Chrome (CHROME=/path/to/chrome, default /usr/bin/google-chrome).
Accessibility (S17) needs axe-core: AXE=/path/to/axe.min.js, or node_modules/axe-core.
Exit code 0 only when every scenario passes with no unexpected console errors.
"""
import asyncio, json, os, re, subprocess, sys, time, traceback, urllib.request
from datetime import datetime, timezone
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = int(os.environ.get('PORT', 8791))
B = f'http://localhost:{PORT}'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
RESULTS = []


class Fail(Exception):
    pass


def check(cond, msg):
    if not cond:
        raise Fail(msg)


def ctl(path):
    with urllib.request.urlopen(f'{B}{path}', timeout=5) as r:
        return r.read().decode()


def api(path, user):
    req = urllib.request.Request(f'{B}/api/{path}', headers={'Cookie': f'u={user}'})
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.loads(r.read())


def api_post(path, user, body):
    req = urllib.request.Request(f'{B}/api/{path}', data=json.dumps(body).encode(), method='POST',
                                 headers={'Cookie': f'u={user}', 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, None


class Run:
    """One scenario: a browser context per page, console errors collected."""

    def __init__(self, browser, name):
        self.b, self.name, self.errors, self.allowed, self.ctxs = browser, name, [], [], []

    async def page(self, path, user='', w=390, h=844, wait=2300, motion='no-preference'):
        ctx = await self.b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2,
                                       reduced_motion=motion)
        self.ctxs.append(ctx)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))
        pg.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        q = f'?user={user}' if user else ''
        await pg.goto(f'{B}/{path}{q}')
        await pg.wait_for_timeout(wait)
        return pg

    async def reopen(self, pg, path, user='', wait=2300):
        """The same browser (same local storage) opening the game again."""
        p2 = await pg.context.new_page()
        p2.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))
        p2.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        await p2.goto(f'{B}/{path}' + (f'?user={user}' if user else ''))
        await p2.wait_for_timeout(wait)
        return p2

    def allow(self, pattern):
        self.allowed.append(re.compile(pattern))

    def unexpected(self):
        return [e for e in self.errors if not any(a.search(e) for a in self.allowed)]


# ---------- helpers that act like a player ----------
async def ev(pg, js):
    return await pg.evaluate(js)


async def tap_cell(pg, c):
    x, y = await ev(pg, f"(()=>{{const r=window.__hanami.cur.tiles[{c}].getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
    await pg.mouse.click(x, y)


async def solve(pg, wasted=0, gap=140):
    """Solve the current tree with real taps; `wasted` full turns on one tile first. Returns taps."""
    # a tree still sliding in ignores taps, like it does for a player: wait until it has arrived
    await pg.wait_for_function("document.querySelectorAll('.tree').length===1&&window.__hanami.cur&&!window.__hanami.cur.done", timeout=9000)
    plan = await ev(pg, "(()=>{const p=window.__hanami.cur;return p.cells.map(c=>[c,(4-p.rot[c])%4])})()")
    first = plan[-1][0]
    seq = [first] * (4 * wasted) + [c for c, k in plan for _ in range(k)]
    n = 0
    for c in seq:
        if await ev(pg, 'window.__hanami.cur.done'):
            break
        await tap_cell(pg, c)
        n += 1
        await pg.wait_for_timeout(gap)
    if not await ev(pg, 'window.__hanami.cur.done'):
        st = await state(pg)
        raise Fail(f"tree not solved after {n} planned taps ({st['mode']} {st['L'] or ''}, map {st['map']}, card {st['card'] or st['lcard']})")
    return n


async def fast_solve(pg):
    """Every tap in one go (a bot's pace)."""
    await ev(pg, "(()=>{const p=window.__hanami.cur;for(const c of p.cells)for(let k=(4-p.rot[c])%4;k>0;k--)p.tiles[c].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))})()")


async def txt(pg, sel):
    return (await ev(pg, f"(()=>{{const e=document.querySelector({json.dumps(sel)});return e?e.textContent:null}})()")) or ''


async def tab(pg, m, wait=2300):
    await pg.click(f'.tabbar [data-m={m}]')
    await pg.wait_for_timeout(wait)


async def state(pg):
    return await ev(pg, """(()=>{const h=window.__hanami,c=h.cur;return {mode:c.mode,L:c.L||0,done:!!c.done,
      tab:(document.querySelector('.tabbar [aria-current]')||{dataset:{}}).dataset.m,map:document.body.classList.contains('onMap'),
      trees:document.querySelectorAll('.tree').length,card:document.getElementById('card').classList.contains('show'),
      lcard:document.getElementById('lCard').classList.contains('show')}})()""")


def expect_tab(st):
    want = 'level' if st['map'] else st['mode']
    check(st['tab'] == want, f"tab highlight {st['tab']} but showing {want}")
    check(st['trees'] == 1, f"{st['trees']} trees on stage after settling (a slide got stuck)")


RING = "(()=>{const e=document.activeElement,c=e&&getComputedStyle(e);return !!c&&(c.outlineStyle!=='none'||c.boxShadow.includes('0px 0px 0px 3px inset'))})()"


# ---------- scenarios ----------
SCEN = {}


def scenario(fn):
    SCEN[fn.__name__.split('_')[0]] = fn
    return fn


async def S0_build(r):
    """The build Reddit gets: a valid devvit.json, every entry page, budgets."""
    import gzip, jsonschema
    schema = json.loads((ROOT / 'node_modules/@devvit/shared-types/schemas/config-file.v1.json').read_text())
    cfg = json.loads((ROOT / 'devvit.json').read_text())
    jsonschema.validate(cfg, schema)
    for name, ep in cfg['post']['entrypoints'].items():
        check((ROOT / 'public' / ep['entry']).exists(), f'entry {name} → {ep["entry"]} missing in public/')
    g = len(gzip.compress((ROOT / 'public/game.js').read_bytes()))
    s = len(gzip.compress((ROOT / 'public/splash.js').read_bytes()))
    check(g <= 35_000, f'game.js {g} B gz > 35 KB')
    check(s <= 8_000, f'splash.js {s} B gz > 8 KB')
    return f'devvit.json valid, {len(cfg["post"]["entrypoints"])} entries, game.js {g/1000:.1f} KB gz, splash.js {s/1000:.1f} KB gz'


async def S1_first_daily(r):
    """First visit: splash, then today's tree with wasted moves; the card's numbers come from the server."""
    sp = await r.page('splash.html', 't2_s1a', h=520, wait=1600)
    check('streak' in (await txt(sp, 'body')).lower(), 'splash has no streak row')
    pg = await r.page('game.html', 't2_s1a')
    check((await state(pg))['mode'] == 'daily', 'game.html does not open on Today')
    taps = await solve(pg, wasted=2)
    await pg.wait_for_timeout(3400)
    check((await state(pg))['card'], 'no result card after solving')
    res = api('init', 't2_s1a')['today']['result']
    check(res and res['moves'] == taps, f"server moves {res and res['moves']} != taps {taps}")
    check(await txt(pg, '#cMoves') == str(taps), 'card moves differ from taps')
    check('first gardener' in await txt(pg, '#cRankT'), f"rank text: {await txt(pg, '#cRankT')}")
    check(f"+{res['points']:,}" in await txt(pg, '#cGain'), f"gain {await txt(pg, '#cGain')} vs server {res['points']}")
    check(await ev(pg, "document.querySelectorAll('.mGrid .d.p').length") >= 1, 'calendar does not mark today')
    check(not await ev(pg, "!!document.getElementById('cShare')"), 'the result card still has a share button')
    await pg.click('#cClose')
    await pg.wait_for_timeout(900)
    check(not (await state(pg))['card'], 'the close button did not close the result card')
    # sharing lives on the profile
    await ev(pg, "window.__hanami.open('you')")
    await pg.wait_for_timeout(900)
    await pg.click('#pShare')
    check(await txt(pg, '#pShare') == 'Copied', f"share button says {await txt(pg, '#pShare')!r}")
    check(await ev(pg, "document.activeElement&&document.activeElement.id") == 'pShare', 'focus left the share button')
    sp2 = await r.page('splash.html', 't2_s1a', h=520, wait=1600)
    check(f'Solved in {taps} moves' in await txt(sp2, 'body'), 'splash does not show the solve')
    return f'{taps} taps, {res["points"]} points, splash updated'


async def S2_second_player(r):
    """A second, tidier player: percentile and player count; the first player's card is unchanged."""
    a = await r.page('game.html', 't2_s2a')
    ta = await solve(a, wasted=2)
    bpg = await r.page('game.html', 't2_s2b')
    tb = await solve(bpg)
    await bpg.wait_for_timeout(3400)
    rank = await txt(bpg, '#cRankT')
    check(re.search(r"Better than \d+% of today.s \d+ gardeners", rank), f'rank text: {rank}')
    a2 = await r.page('game.html', 't2_s2a', wait=3500)
    check(await txt(a2, '#cMoves') == str(ta), 'first player card changed on reload')
    return f'{ta} vs {tb} taps: "{rank}"'


async def S3_reopen(r):
    """Today reopened: the saved result, the tree already grown, no second points."""
    pg = await r.page('game.html', 't2_s3')
    await solve(pg)
    await pg.wait_for_timeout(3000)
    before = api('profile', 't2_s3')['me']['points']
    again = await r.page('game.html', 't2_s3', wait=3500)
    st = await state(again)
    check(st['done'] and st['card'], 'reopened today is not shown solved with its card')
    code, _ = api_post('daily/solve', 't2_s3', {'day': api('init', 't2_s3')['today']['day'], 'taps': [0]})
    check(code in (400, 409), f'second daily solve answered {code}')
    check(api('profile', 't2_s3')['me']['points'] == before, 'points changed on reopen')
    return f'saved result shown, points stay {before}'


async def S4_garden_entry(r):
    """The garden entry opens on the map at level 1; locked levels can't be played, not even via the API."""
    pg = await r.page('garden.html', 't2_s4')
    st = await state(pg)
    check(st['map'] and st['tab'] == 'level', 'garden.html did not open on the map')
    check(await ev(pg, "document.querySelector('.lv.cur').dataset.l") == '1', 'lantern not on level 1')
    locked = await ev(pg, "[...document.querySelectorAll('.lv.locked')].every(b=>b.disabled)")
    check(locked, 'a locked level is clickable')
    code, _ = api_post('level/solve', 't2_s4', {'level': 3, 'taps': [0]})
    check(code == 403, f'level 3 before level 1 answered {code}')
    n = await ev(pg, "document.querySelectorAll('.lv').length")
    return f'{n} levels drawn, locked ones disabled, API 403'


async def S5_levels(r):
    """Levels 1-3 with real taps: stars and points from the server, map and tally follow."""
    pg = await r.page('garden.html', 't2_s5')
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(2100)
    # the game moved focus onto the tree; after a tap that must not draw a ring
    check(await ev(pg, "document.activeElement.classList.contains('tile')"), 'focus not on the tree after Play')
    check(not await ev(pg, RING), 'a focus ring shows after a tap (reads as a red highlight)')
    for L in (1, 2, 3):
        st = await state(pg)
        check(st['mode'] == 'level' and st['L'] == L, f'expected level {L}, got {st}')
        taps = await solve(pg)
        await pg.wait_for_timeout(3000)
        check((await state(pg))['lcard'], f'no Next level after level {L}')
        check((await ev(pg, "document.getElementById('lStars').getAttribute('aria-label')")).startswith(f'Level {L}: '), 'petals not labelled with the level')
        check(await txt(pg, '#moves') == str(taps), f'level {L} moves {await txt(pg, "#moves")} != {taps}')
        if L < 3:
            await pg.click('#lNext')
            await pg.wait_for_timeout(2100)
    lv = api('levels', 't2_s5')
    check(lv['max'] == 3 and all(lv['best'][:3]), f'server progress {lv}')
    await pg.click('.tabbar button[data-m="level"]')
    await pg.wait_for_timeout(2600)
    check(await ev(pg, "document.querySelector('.lv[data-l=\"3\"]').classList.contains('done')"), 'level 3 not bloomed on the map')
    check(await ev(pg, "document.querySelector('.lv.cur').dataset.l") == '4', 'lantern did not move to level 4')
    tally = int(await txt(pg, '#tallyN'))
    stars = sum(await ev(pg, "[1,2,3].map(L=>document.querySelectorAll(`.lv[data-l=\"${L}\"] .lpet img:not(.off)`).length)"))
    check(tally == stars, f'tally {tally} != stars on the map {stars}')
    return f"best {lv['best']}, {tally} petals"


async def S6_replays(r):
    """Replay a level worse, then better: +0 and then only the difference; the tree count stays."""
    pg = await r.page('garden.html', 't2_s6')
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(2100)
    await solve(pg, wasted=2)
    await pg.wait_for_timeout(3000)
    p1 = api('profile', 't2_s6')['me']
    first = api('levels', 't2_s6')['best'][0]
    for wasted, label in ((3, 'worse'), (0, 'better')):
        await pg.click('.tabbar button[data-m="level"]')
        await pg.wait_for_timeout(1200)
        await pg.click('.lv[data-l="1"]')
        await pg.wait_for_timeout(2100)
        await ev(pg, "document.getElementById('gain').classList.remove('show')")
        await solve(pg, wasted=wasted)
        await pg.wait_for_timeout(3000)
        shown = await ev(pg, "document.getElementById('gain').classList.contains('show')")
        gain = await txt(pg, '#gainN') if shown else ''
        if label == 'worse':
            check(not shown, f'a worse replay shows a gain "{gain}"')
            check(api('profile', 't2_s6')['me']['points'] == p1['points'], 'a worse replay changed points')
    p2 = api('profile', 't2_s6')['me']
    best = api('levels', 't2_s6')['best'][0]
    check(best < first, f'better replay not saved: {best} vs {first}')
    delta = p2['points'] - p1['points']
    want = f'+{delta}' if delta else ''
    check(gain == want, f'better replay shows "{gain}", want "{want}" (server Δ {delta})')
    check(p2['trees'] == p1['trees'], 'tree counted twice')
    return f'{first} → {best} moves, +{delta} ({gain})'


async def S7_reload_progress(r):
    """Progress comes back from the server, even with local storage wiped."""
    ctl('/__levels?user=t2_s7&max=5')
    pg = await r.page('garden.html', 't2_s7')
    await ev(pg, 'localStorage.clear()')
    pg2 = await r.page('garden.html', 't2_s7')
    cur = await ev(pg2, "document.querySelector('.lv.cur').dataset.l")
    check(cur == '6', f'current level after reload is {cur}, want 6')
    check(int(await txt(pg2, '#tallyN')) == 15, 'tally should be 15 petals (5 levels at par)')
    return 'level 6 current, 15 petals, from init'


async def S8_episodes(r):
    """Crossing into the dusk garden; the top of the path."""
    ctl('/__levels?user=t2_s8&max=14')
    pg = await r.page('garden.html', 't2_s8')
    signs0 = await ev(pg, "[...document.querySelectorAll('.msign span')].map(s=>s.textContent)")
    check(signs0[:2] == ['Day garden', 'Dusk garden'], f'signs {signs0}')
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(2100)
    await solve(pg)
    await pg.wait_for_timeout(3000)
    await pg.click('#lNext')
    await pg.wait_for_timeout(1500)
    check(await txt(pg, '#seasonN') == 'Dusk garden', f"level 16 banner: {await txt(pg, '#seasonN')}")
    await tab(pg, 'level', 1500)
    signs1 = await ev(pg, "[...document.querySelectorAll('.msign span')].map(s=>s.textContent)")
    check('Night garden' in signs1, f'night garden not drawn after level 15: {signs1}')
    ctl('/__levels?user=t2_s8b&max=149')
    top = await r.page('garden.html', 't2_s8b', wait=3000)
    check('The hilltop' in await txt(top, '#world'), 'no end-of-path sign at level 150')
    n = await ev(top, "document.querySelectorAll('.lv').length")
    check(n == 150, f'{n} levels drawn at the top, want 150')
    return f'dusk banner, {len(signs1) - 1} gardens after 15, 150 at the top'


async def S9_zen_tabs(r):
    """Zen across tab switches: always the server-issued tree; a bot-fast solve earns nothing."""
    pg = await r.page('game.html', 't2_s9')
    r.allow(r'HTTP status 4\d\d')
    issued = []
    for i in range(3):
        await tab(pg, 'zen')
        zn = await ev(pg, 'window.__hanami.cur.zn')
        check(zn, f'zen tree {i + 1} was not issued by the server')
        issued.append(zn)
        await solve(pg)
        await pg.wait_for_timeout(1500)
        await tab(pg, 'daily')
    check(issued == sorted(set(issued)), f'zen trees repeated or out of order: {issued}')
    # a bot: asks for a tree and answers it at once (via the API, faster than a person can tap)
    api('init', 't2_s9bot')
    w = json.loads(ctl('/__wintaps?user=t2_s9bot'))
    code, rsp = api_post('zen/solve', 't2_s9bot', {'n': w['n'], 'taps': w['taps']})
    check(code == 200 and rsp['gained'] == 0, f'a bot-fast zen solve: {code}, gained {rsp and rsp["gained"]}')
    p1 = api('profile', 't2_s9')['me']['points']
    # the 121st tree in an hour earns nothing either, even at a human pace
    ctl('/__zenhour?user=t2_s9&n=120')
    time.sleep(3)
    w = json.loads(ctl('/__wintaps?user=t2_s9'))
    code, rsp = api_post('zen/solve', 't2_s9', {'n': w['n'], 'taps': w['taps']})
    check(code == 200 and rsp['gained'] == 0, f'121st zen tree this hour gained {rsp and rsp["gained"]}')
    check(api('profile', 't2_s9')['me']['points'] == p1, 'points moved')
    return f'issued {issued}, bot +0, 121st tree +0'


async def S10_tab_states(r):
    """Tabs from every state: no stuck slide, right highlight, a half-played level resumes."""
    pg = await r.page('game.html', 't2_s10')
    await tap_cell(pg, await ev(pg, 'window.__hanami.cur.cells[0]'))       # mid-puzzle
    await tab(pg, 'zen')
    expect_tab(await state(pg))
    await fast_solve(pg)                                                       # during the bloom
    await pg.wait_for_timeout(300)
    await tab(pg, 'daily')
    expect_tab(await state(pg))
    await tab(pg, 'level', 900)                                                # the map
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(2100)
    await tap_cell(pg, await ev(pg, 'window.__hanami.cur.cells[0]'))
    tree = await ev(pg, '(window._keep=window.__hanami.cur, 1)')
    await tab(pg, 'level', 900)
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(800)
    check(await ev(pg, 'window._keep===window.__hanami.cur'), 'the half-played level did not resume')
    for m in ('zen', 'daily', 'level', 'zen', 'daily'):                         # mashing mid-slide
        await pg.click(f'.tabbar [data-m={m}]')
        await pg.wait_for_timeout(120)
    await pg.wait_for_timeout(2600)
    expect_tab(await state(pg))
    await solve(pg)                                                            # card open, then a tab
    await pg.wait_for_timeout(3200)
    await tab(pg, 'zen')
    st = await state(pg)
    expect_tab(st)
    check(not st['card'], 'today card still open over zen')
    return f'final {st["mode"]}, highlight {st["tab"]}'


async def S12_guest(r):
    """Logged out: every mode plays, nothing is saved, levels stay in this browser."""
    pg = await r.page('game.html', '')
    await solve(pg)
    await pg.wait_for_timeout(3200)
    check((await state(pg))['card'], 'guest gets no card for today')
    await tab(pg, 'zen')
    await solve(pg)
    await pg.wait_for_timeout(1500)
    await tab(pg, 'level', 900)
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(2100)
    await solve(pg)
    await pg.wait_for_timeout(3000)
    local = await ev(pg, "JSON.parse(localStorage.getItem('hanami.levels'))")
    check(local and local['max'] == 1, f'guest level progress not kept locally: {local}')
    return 'today, zen and level 1 played; level kept locally'


async def S21_parity(r):
    """Every level grows the same tree in the browser as on the server (else its solves would be refused)."""
    pg = await r.page('game.html', 't2_s21', wait=1800)
    n = await ev(pg, 'globalThis.__hanamiLevels.length')
    bad = []
    for L in range(1, n + 1):
        c = await ev(pg, f"(()=>{{const l=globalThis.__hanamiLevels[{L - 1}];const t=window.__hanami.build(l[0].split('/'),l[1]);return {{mask:[...t.mask],start:[...t.rot]}}}})()")
        srv = json.loads(ctl(f'/__levelgame?L={L}'))
        if c['mask'] != srv['mask'] or c['start'] != srv['start']:
            bad.append(L)
    check(not bad, f'levels whose browser tree differs from the server: {bad[:10]}')
    return f'{n} levels identical in browser and server'


async def S17_a11y(r):
    """axe-core: wcag2a/aa, 21aa and best practice on every screen."""
    axe_path = os.environ.get('AXE') or next((p for p in [ROOT / 'node_modules/axe-core/axe.min.js', Path('/tmp/axe/node_modules/axe-core/axe.min.js')] if Path(p).exists()), None)
    if not axe_path:
        return 'SKIPPED: no axe-core (set AXE=)'
    axe = Path(axe_path).read_text()
    bad = []

    async def audit(pg, label, sel='document'):
        await pg.add_script_tag(content=axe)
        v = await ev(pg, f"axe.run({sel},{{runOnly:{{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','best-practice']}}}}).then(r=>r.violations.map(v=>v.id+' x'+v.nodes.length+' '+v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(', ')))")
        if v:
            bad.append(f'{label}: {v}')
    pg = await r.page('game.html', 't2_s17')
    await audit(pg, 'today')
    await solve(pg)
    await pg.wait_for_timeout(3200)
    await audit(pg, 'today card', "'#card'")
    await tab(pg, 'level', 900)
    await audit(pg, 'map')
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(2100)
    await fast_solve(pg)
    await pg.wait_for_timeout(3000)
    await audit(pg, 'level card', "'#lCard'")
    await tab(pg, 'zen')
    await audit(pg, 'zen')
    await pg.click('#me')
    await pg.wait_for_timeout(900)
    await audit(pg, 'profile', "'#sheet'")
    await pg.click('#tBoard')
    await pg.wait_for_timeout(500)
    await audit(pg, 'leaderboard', "'#sheet'")
    sp = await r.page('splash.html', 't2_s17', h=520, wait=1600)
    await audit(sp, 'splash')
    check(not bad, '; '.join(bad))
    return '8 screens, 0 issues'


async def S11_ledger(r):
    """Points ledger: profile points = every gain the server reported (Today + Zen + levels); both boards agree."""
    pg = await r.page('game.html', 't2_s11')
    bodies = []

    async def grab(resp):
        if '/api/' in resp.url and 'solve' in resp.url and resp.status == 200:
            try:
                bodies.append((resp.url.rsplit('/api/', 1)[1], await resp.json()))
            except Exception:
                pass
    pg.on('response', lambda resp: asyncio.ensure_future(grab(resp)))
    await solve(pg)
    await pg.wait_for_timeout(3000)
    await tab(pg, 'zen')
    for _ in range(2):
        await solve(pg)
        await pg.wait_for_timeout(5200)
    await tab(pg, 'level', 900)
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(2100)
    for L in (1, 2):
        await solve(pg)
        await pg.wait_for_timeout(3000)
        if L == 1:
            await pg.click('#lNext')
            await pg.wait_for_timeout(2100)
    await pg.wait_for_timeout(500)
    gains = {'daily/solve': 0, 'zen/solve': 0, 'level/solve': 0}
    for ep, b in bodies:
        gains[ep] += b['result']['points'] if ep == 'daily/solve' else b['gained']
    total = sum(gains.values())
    me = api('profile', 't2_s11')['me']
    check(len(bodies) == 5, f'{len(bodies)} solve responses, want 5')
    check(me['points'] == total, f"profile {me['points']} != sum of gains {total} {gains}")
    for period in ('week', 'all'):
        board = api(f'leaderboard?period={period}', 't2_s11')
        rows = [x for x in board.get('rows', []) if 's11' in x['name']]
        mine = rows[0]['points'] if rows else (board.get('me') or {}).get('points')
        check(mine == total, f'{period} board shows {mine}, want {total}')
    return f"{gains} = {total} on the profile and both boards"


async def S13_failures(r):
    """The server failing: the game starts on its own, cards still show, unsent solves are sent again later."""
    r.allow(r'HTTP status 5\d\d|HTTP error|signal|aborted|timed out|status of 500')
    ctl('/__fail?route=init&mode=500&times=1')
    pg = await r.page('game.html', 't2_s13a', wait=3000)
    check(await ev(pg, '!!window.__hanami.cur&&window.__hanami.cur.cells.length>0'), 'no tree when init fails')
    # Today's solve times out: the card shows anyway; the solve goes out again on the next start
    pg = await r.page('game.html', 't2_s13b')
    ctl('/__fail?route=daily/solve&mode=timeout&times=1')
    await solve(pg)
    t0 = time.time()
    await pg.wait_for_timeout(2600)
    check((await state(pg))['card'], 'no card while the save is pending')
    await pg.wait_for_timeout(max(0, 11500 - (time.time() - t0) * 1000))
    box = await ev(pg, "JSON.parse(localStorage.getItem('hanami.outbox')||'[]').map(x=>x.ep)")
    check(box == ['solveDaily'], f'outbox after the timeout: {box}')
    again = await r.reopen(pg, 'game.html', 't2_s13b', wait=3500)
    res = api('init', 't2_s13b')['today'].get('result')
    check(res and res['moves'] > 0, 'the queued daily solve was not delivered on the next start')
    check(await ev(again, "localStorage.getItem('hanami.outbox')") is None, 'outbox not emptied')
    # a level solve answered 500: kept here, delivered on the next start
    lv = await r.page('garden.html', 't2_s13c')
    ctl('/__fail?route=level/solve&mode=500&times=1')
    await lv.click('.lv.cur')
    await lv.wait_for_timeout(2100)
    await solve(lv)
    await lv.wait_for_timeout(3000)
    check(await ev(lv, "document.getElementById('lCard').classList.contains('show')"), 'no Next level after a failed save')
    lv2 = await r.reopen(lv, 'garden.html', 't2_s13c', wait=4000)
    check(api('levels', 't2_s13c')['max'] == 1, 'the queued level solve was not delivered')
    check(await ev(lv2, "document.querySelector('.lv.cur').dataset.l") == '2', 'map not updated after the late save')
    # the splash while the server is slow: only what it knows for sure, never sample numbers; the rest when the answer comes
    ctl('/__fail?route=init&mode=slow&ms=2600&times=1')
    sp = await r.page('splash.html', 't2_s13b', h=520, wait=1800)
    body = await txt(sp, 'body')
    check('1,284' not in body and '93 days' not in body, f'sample numbers on the splash while the server is slow: {body[:140]!r}')
    vis = "getComputedStyle(document.getElementById('count')).visibility"
    check(await ev(sp, vis) == 'hidden', 'blossom count shown before the server answered')
    wd = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][datetime.now(timezone.utc).weekday()]
    check((await txt(sp, '#what')).startswith(f"{wd}'s tree"), f"splash says {await txt(sp, '#what')!r} on a {wd}")
    await sp.wait_for_timeout(1900)
    check(await ev(sp, vis) == 'visible' and 'Solved in' in await txt(sp, '#what'), 'splash not filled in after the late answer')
    # the profile while the server is slow: what init said, at once, never the mock-up's name or numbers
    ctl('/__fail?route=profile&mode=slow&ms=2500&times=1')
    await ev(again, "window.__hanami.open('you')")
    await again.wait_for_timeout(400)
    seen = (await txt(again, '#pName'), await txt(again, '#sTrees'))
    check(seen == ('u/s13b', '1'), f'profile before the server answered: {seen}')
    return 'init 500, daily timeout, level 500: all recovered; slow splash honest, then filled in'


async def S14_rollover(r):
    """Days turning over on the server clock: a new tree, streaks that grow and reset, a stale solve refused."""
    r.allow(r'HTTP status 409|status of 409')
    try:
        ctl('/__clock?now=2026-12-03T23:59:20Z')
        pg = await r.page('game.html', 't2_s14')
        check(await ev(pg, 'window.__hanami.cur.day') == '2026-12-03', 'tree is not the server day')
        await solve(pg)
        await pg.wait_for_timeout(3000)
        ctl('/__clock?now=2026-12-04T00:00:30Z')
        pg = await r.page('game.html', 't2_s14')
        st = await state(pg)
        check(not st['done'] and await ev(pg, 'window.__hanami.cur.day') == '2026-12-04', 'the new day did not bring a new tree')
        await solve(pg)
        await pg.wait_for_timeout(3000)
        s2 = api('init', 't2_s14')['me']['streak']
        check(s2 == 2, f'streak after two days in a row: {s2}')
        ctl('/__clock?now=2026-12-06T10:00:00Z')
        pg = await r.page('game.html', 't2_s14')
        await solve(pg)
        await pg.wait_for_timeout(3000)
        s3 = api('init', 't2_s14')['me']['streak']
        check(s3 == 1, f'streak after a missed day: {s3}')
        # a tree from before midnight solved after it: refused, without breaking the page
        ctl('/__clock?now=2026-12-07T23:59:50Z')
        pg = await r.page('game.html', 't2_s14b')
        ctl('/__clock?now=2026-12-08T00:00:20Z')
        await solve(pg)
        await pg.wait_for_timeout(3000)
        check((await state(pg))['card'], 'no card for a tree finished after midnight')
        check(api('init', 't2_s14b')['today'].get('result') is None, 'a stale solve was saved for the new day')
        return 'streak 1 → 2 → reset to 1; stale solve refused'
    finally:
        ctl('/__clock?now=real')


async def S15_viewports(r):
    """Phones, tablet, desktop, landscape: nothing overlaps, nothing scrolls sideways, tiles big enough."""
    notes = []
    for w, h in ((360, 640), (390, 844), (412, 915), (768, 1024), (1280, 800), (844, 390)):
        u = f't2_s15_{w}x{h}'
        pg = await r.page('game.html', u, w=w, h=h)
        g = await ev(pg, """(()=>{const R=e=>e.getBoundingClientRect(),c=window.__hanami.cur,b=R(c.el),hud=R(document.querySelector('.hud.top')),
            bar=R(document.getElementById('tabbar')),st=R(document.querySelector('.hud.bottom')),t=R(c.tiles[c.root]);
            return {side:document.documentElement.scrollWidth-innerWidth,boardTop:b.top,hudBottom:hud.bottom,barTop:bar.top,statsBottom:st.bottom,tile:t.width}})()""")
        check(g['side'] <= 0, f'{w}x{h}: scrolls sideways by {g["side"]}px')
        check(g['statsBottom'] <= g['barTop'] + 1, f'{w}x{h}: stats under the tab bar')
        landscape = w > h and h < 500
        if not landscape:
            check(g['boardTop'] >= g['hudBottom'] - 2, f'{w}x{h}: header covers the tree')
            check(g['tile'] >= 40, f'{w}x{h}: tiles {g["tile"]:.0f}px')
        else:
            notes.append(f'landscape tiles {g["tile"]:.0f}px')
        await solve(pg, gap=60)
        await pg.wait_for_timeout(3000)
        c = await ev(pg, "(()=>{const a=card.getBoundingClientRect(),b=document.getElementById('tabbar').getBoundingClientRect();return [a.top,a.bottom,b.top]})()")
        check(c[0] >= -1 and c[1] <= c[2] + 1, f'{w}x{h}: card {c[0]:.0f}-{c[1]:.0f} vs tab bar at {c[2]:.0f}')
        await pg.screenshot(path=f'/tmp/e2e-vp-{w}x{h}.png')
        await tab(pg, 'level', 900)
        side = await ev(pg, "document.getElementById('map').scrollWidth-innerWidth")
        check(side <= 0, f'{w}x{h}: map scrolls sideways')
        await pg.screenshot(path=f'/tmp/e2e-vp-{w}x{h}-map.png')
    for h in (350, 512):
        sp = await r.page('splash.html', 't2_s15s', w=390, h=h, wait=1600)
        over = await ev(sp, "document.documentElement.scrollHeight-innerHeight")
        btn = await ev(sp, "(()=>{const b=document.getElementById('play').getBoundingClientRect();return b.bottom<=innerHeight&&b.top>=0})()")
        check(over <= 0 and btn, f'splash at {h}px: overflow {over}, play button visible {btn}')
        await sp.screenshot(path=f'/tmp/e2e-vp-splash-{h}.png')
    return '6 sizes + splash 350/512 clean' + (f' ({", ".join(notes)})' if notes else '')


async def S16_keyboard(r):
    """Keyboard only: tab bar, map, a level played with Enter, the card, the profile and Escape."""
    pg = await r.page('game.html', 't2_s16')
    for _ in range(60):
        await pg.keyboard.press('Tab')
        if await ev(pg, "document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.m==='level'"):
            break
    check(await ev(pg, "document.activeElement.dataset.m==='level'"), 'could not reach the Garden tab with Tab')
    await pg.keyboard.press('Enter')
    await pg.wait_for_timeout(900)
    check(await ev(pg, "document.activeElement.classList.contains('lv')&&document.activeElement.dataset.l==='1'"), 'focus did not land on the current level')
    await pg.keyboard.press('Enter')
    await pg.wait_for_timeout(2200)
    check(await ev(pg, "window.__hanami.cur.mode==='level'&&document.activeElement.classList.contains('tile')"), 'focus did not move onto the tree')
    check(await ev(pg, RING), 'no focus ring on the tree for a keyboard player')
    plan = await ev(pg, "(()=>{const p=window.__hanami.cur;return p.cells.map(c=>[c,(4-p.rot[c])%4])})()")
    for c, k in plan:
        if not k:
            continue
        await ev(pg, f'window.__hanami.cur.tiles[{c}].focus()')
        for _ in range(k):
            await pg.keyboard.press('Enter')
            await pg.wait_for_timeout(60)
    await pg.wait_for_timeout(3000)
    check(await ev(pg, "document.activeElement.id==='lNext'"), f'focus not on Next level: {await ev(pg, "document.activeElement.id||document.activeElement.className")}')
    await pg.keyboard.press('Enter')
    await pg.wait_for_timeout(2300)
    check(await ev(pg, 'window.__hanami.cur.L') == 2, 'Enter on Next level did not start level 2')
    await ev(pg, "document.getElementById('me').focus()")
    await pg.keyboard.press('Enter')
    await pg.wait_for_timeout(500)
    check(await ev(pg, "document.getElementById('sheet').classList.contains('show')&&!!document.activeElement.closest('#sheet')"), 'profile did not open with focus inside')
    await pg.keyboard.press('Escape')
    await pg.wait_for_timeout(400)
    check(await ev(pg, "!document.getElementById('sheet').classList.contains('show')&&document.activeElement.id==='me'"), 'Escape did not close the profile back to its button')
    return 'tab bar → map → level with Enter → card → level 2 → profile → Escape'


async def frames_during(pg, js, n=150):
    return await ev(pg, f"""(async()=>{{const t=[];let l=performance.now();{js};await new Promise(res=>{{function f(x){{t.push(x-l);l=x;if(t.length<{n})requestAnimationFrame(f);else res()}}requestAnimationFrame(f)}});
      t.sort((a,b)=>a-b);return {{med:+t[{n // 2}].toFixed(1),p95:+t[{int(n * .95)}].toFixed(1),long:t.filter(x=>x>50).length}}}})()""")


async def S18_performance(r):
    """A mid phone (4x slower CPU): the map scrolling, a level being played, the light changing; budgets."""
    ctl('/__levels?user=t2_s18&max=40')
    pg = await r.page('garden.html', 't2_s18', w=360, h=640, wait=6000)
    cdp = await pg.context.new_cdp_session(pg)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
    await pg.wait_for_timeout(2000)
    scroll = await frames_during(pg, "const m=document.getElementById('map');const go=()=>{m.scrollTop-=40;if(m.scrollTop>0)requestAnimationFrame(go)};go()")
    await pg.click('.lv.cur')
    # the slide, the garden's light and the petal governor settle first, as they would for a player
    await pg.wait_for_timeout(9000)
    play = await frames_during(pg, '0', 180)
    # on a slow phone the frame governor thins the petals: they must fall out of view, never vanish mid-air
    vanished = await ev(pg, "new Promise(res=>{let prev=window.__hanami.gov().active,max=0,n=0;const f=()=>{const a=window.__hanami.gov().active;max=Math.max(max,prev-a);prev=a;if(++n<240)requestAnimationFrame(f);else res(max)};requestAnimationFrame(f)})")
    check(vanished <= 4, f'{vanished} petals vanished in one frame (reads as the scene blinking)')
    light = await frames_during(pg, 'window.__hanami.season(0)', 180)
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    out = f"map scroll {scroll}, play {play}, light change {light}"
    check(scroll['p95'] <= 34 and play['p95'] <= 34, out)
    # the light change draws each landscape strip once in the new light (one ~50 ms frame each at 4x CPU), then fades on the GPU
    check(light['p95'] <= 50 and light['long'] <= 6, out)
    return out


async def S19_soak(r):
    """40 trees and 10 map visits: nothing piles up (DOM, layers, crossfade leftovers, memory)."""
    pg = await r.page('game.html', 't2_s19')
    await tab(pg, 'level', 800)   # the map is drawn once (in idle time or on first open); count from after that
    await tab(pg, 'zen')
    base = await ev(pg, "document.getElementsByTagName('*').length")
    heap0 = await ev(pg, 'performance.memory?performance.memory.usedJSHeapSize:0')
    for i in range(40):
        await fast_solve(pg)
        await pg.wait_for_timeout(1500)
        await ev(pg, "document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
        await pg.wait_for_timeout(1400)
        if i % 4 == 3:
            await tab(pg, 'level', 500)
            await tab(pg, 'zen', 1800)
    await pg.wait_for_timeout(3200)
    after = await ev(pg, """({nodes:document.getElementsByTagName('*').length,strips:document.querySelectorAll('.strip').length,veils:document.querySelectorAll('.skyold').length,
        clouds:document.querySelectorAll('img.cl').length,lanterns:document.querySelectorAll('image.lant').length,trees:document.querySelectorAll('.tree').length,
        orchard:+document.getElementById('orchard').textContent,heap:performance.memory?performance.memory.usedJSHeapSize:0})""")
    grow = after['nodes'] - base
    check(after['strips'] == 4 and after['veils'] == 0 and after['clouds'] == 6 and after['lanterns'] == 1 and after['trees'] == 1, f'leftovers after 40 trees: {after}')
    check(grow < 400, f'DOM grew by {grow} nodes over 40 trees')
    heap = (after['heap'] - heap0) / 1e6
    check(heap < 15, f'JS heap grew {heap:.1f} MB')
    return f"orchard {after['orchard']}, DOM +{grow} nodes, heap {heap:+.1f} MB, no leftovers"


async def S20_reduced_motion(r):
    """Reduced motion: nothing keeps moving on the game or the map, and everything still plays."""
    pg = await r.page('game.html', 't2_s20', motion='reduce')
    running = await ev(pg, "document.getAnimations().filter(a=>a.playState==='running').map(a=>a.animationName||a.transitionProperty||'?')")
    check(not running, f'running animations: {running[:5]}')
    await solve(pg, gap=40)
    await pg.wait_for_timeout(2500)
    check((await state(pg))['card'], 'no card with reduced motion')
    await tab(pg, 'level', 700)
    running = await ev(pg, "document.getAnimations().filter(a=>a.playState==='running'&&a.effect&&a.effect.getComputedTiming().iterations===Infinity).length")
    check(running == 0, f'{running} endless animations on the map')
    await pg.click('.lv.cur')
    await pg.wait_for_timeout(800)
    await fast_solve(pg)
    await pg.wait_for_timeout(2200)
    check(await ev(pg, "document.getElementById('lCard').classList.contains('show')"), 'Next level missing with reduced motion')
    return 'no endless animations; Today and a level played'


async def S22_light_change(r):
    """The light changing: one crossfade, no blank clouds, and nothing left behind, even when interrupted."""
    pg = await r.page('game.html', 't2_s22')
    samples = await ev(pg, """(async()=>{const out=[];window.__hanami.season(1);
      for(let i=0;i<14;i++){await new Promise(r=>setTimeout(r,200));
        const cl=[...document.querySelectorAll('img.cl')],vis=cl.filter(c=>+getComputedStyle(c).opacity>.02&&c.complete&&c.naturalWidth>0).length;
        out.push({clouds:cl.length,visible:vis,strips:document.querySelectorAll('.strip').length,veil:document.querySelectorAll('.skyold').length})}
      return out})()""")
    check(all(s['visible'] >= 6 for s in samples), f'a cloud went blank mid-change: {[s["visible"] for s in samples]}')
    await ev(pg, "window.__hanami.season(2)")
    await pg.wait_for_timeout(400)
    await ev(pg, "window.__hanami.season(0)")
    await pg.wait_for_timeout(3400)
    end = await ev(pg, """({strips:document.querySelectorAll('.strip').length,veils:document.querySelectorAll('.skyold').length,clouds:document.querySelectorAll('img.cl').length,
        lant:document.querySelectorAll('image.lant').length,dup:['L0','L1','L2','L3'].map(i=>document.querySelectorAll('#'+i).length).join(''),
        sky:getComputedStyle(document.getElementById('scene')).getPropertyValue('--s1').trim()})""")
    check(end['strips'] == 4 and end['veils'] == 0 and end['clouds'] == 6 and end['lant'] == 1 and end['dup'] == '1111', f'after an interrupted change: {end}')
    check(end['sky'].upper() == '#6EAEDD', f'sky did not end on day: {end["sky"]}')
    return f"{len(samples)} samples, clouds never blank; interrupted change cleans up"


async def main(names):
    server = subprocess.Popen(['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning',
                               'tools/dev-server.ts', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    try:
        for _ in range(50):
            try:
                ctl('/__reset')
                break
            except Exception:
                time.sleep(.2)
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME)
            for key, fn in SCEN.items():
                if names and key not in names:
                    continue
                r = Run(b, key)
                t0 = time.time()
                try:
                    note = await fn(r)
                    errs = r.unexpected()
                    if errs:
                        raise Fail(f'console errors: {errs[:3]}')
                    RESULTS.append((key, True, note, time.time() - t0))
                except Exception as e:
                    msg = str(e) if isinstance(e, Fail) else traceback.format_exc(limit=2).strip().splitlines()[-1]
                    RESULTS.append((key, False, msg, time.time() - t0))
                # every page of a scenario closes with it: pages left open keep animating and starve the next ones
                for c in r.ctxs:
                    await c.close()
                print(f"{'PASS' if RESULTS[-1][1] else 'FAIL'} {key:4} {fn.__doc__.splitlines()[0][:70]:70} {RESULTS[-1][3]:5.1f}s  {RESULTS[-1][2]}", flush=True)
            await b.close()
    finally:
        server.terminate()
    ok = all(x[1] for x in RESULTS)
    print(f"\n{sum(x[1] for x in RESULTS)}/{len(RESULTS)} scenarios passed")
    return 0 if ok else 1


PHONE_SAMPLER = """(()=>{const m={w:0,h:0,sw:0,sceneH:0,n:0};window.__vp=m;
  const id=setInterval(()=>{m.w=Math.max(m.w,innerWidth);m.h=Math.max(m.h,innerHeight);m.n++;
    m.sw=Math.max(m.sw,document.documentElement.scrollWidth);m.sceneH=Math.max(m.sceneH,document.getElementById('scene').getBoundingClientRect().height)},50);
  m.stop=()=>clearInterval(id)})()"""


async def S23_phone_slide(r):
    """On a phone, a tree waiting off-screen or sliding in never makes the page wider than the screen."""
    # A wider page made the phone stretch the fixed landscape to it: the ground, hills and mountains dropped below the
    # screen while the next tree waited and slid in, and the tree hung in the sky. Desktop contexts never showed it.
    ctx = await r.b.new_context(viewport={'width': 390, 'height': 700}, device_scale_factor=3, is_mobile=True, has_touch=True)
    r.ctxs.append(ctx)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: r.errors.append(f'pageerror: {e}'))
    pg.on('console', lambda m: r.errors.append(m.text) if m.type == 'error' else None)
    await pg.goto(f'{B}/zen.html?user=t2_s23')
    await pg.wait_for_function("window.__hanami&&window.__hanami.cur&&document.querySelectorAll('.tree').length===1", timeout=15000)
    await pg.wait_for_timeout(800)
    await ev(pg, PHONE_SAMPLER)
    await solve(pg)  # Zen: the next tree is built off-screen at 1.25 s and slides in at 3.4 s
    await pg.wait_for_timeout(6000)
    await pg.click('.tabbar button[data-m="level"]')  # Garden: level 1 slides in, then level 2 from its Next level
    await pg.wait_for_timeout(1200)
    await pg.click('.lv[data-l="1"]')
    await pg.wait_for_timeout(2400)
    await solve(pg)
    await pg.wait_for_function("document.getElementById('lCard').classList.contains('show')", timeout=8000)
    await pg.wait_for_timeout(600)
    await pg.click('#lNext')
    await pg.wait_for_timeout(2400)
    await pg.click('.tabbar button[data-m="daily"]')  # and a tab change
    await pg.wait_for_timeout(2400)
    m = await ev(pg, 'window.__vp')
    level = await ev(pg, "window.__hanami.cur.mode")
    check(m['n'] > 200, f'the sampler barely ran: {m}')
    check(m['sw'] <= 390 and m['w'] == 390 and m['h'] == 700 and round(m['sceneH']) == 700,
          f"the page grew past the phone's screen while a tree changed: {m}")
    return f"{m['n']} samples through a Zen change, two Garden levels and a tab change: the page stays 390x700 ({level})"


for f in (S0_build, S1_first_daily, S2_second_player, S3_reopen, S4_garden_entry, S5_levels, S6_replays,
          S7_reload_progress, S8_episodes, S9_zen_tabs, S10_tab_states, S11_ledger, S12_guest, S13_failures,
          S14_rollover, S15_viewports, S16_keyboard, S17_a11y, S18_performance, S19_soak, S20_reduced_motion,
          S21_parity, S22_light_change, S23_phone_slide):
    scenario(f)

if __name__ == '__main__':
    sys.exit(asyncio.run(main(set(sys.argv[1:]))))
