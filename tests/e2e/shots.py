"""Screenshots for Devpost and the launch posts, from the built game on the dev server.

Run after `npm run build`:  python3 tests/e2e/shots.py OUTDIR
Seeds a busy day (120 gardeners) so the cards show real-looking standings, then captures phone-size
screens (390x844 at 2x) and a 3:2 cover with three of them side by side.
"""
import asyncio, os, random, subprocess, sys, time
from pathlib import Path

os.environ.setdefault('PORT', '8792')
sys.path.insert(0, str(Path(__file__).parent))
import run as R  # noqa: E402  (the e2e helpers: dev server, pages, taps)
from playwright.async_api import async_playwright  # noqa: E402

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'shots')
PLAN = "(()=>{const p=window.__hanami.cur;return p.cells.map(c=>[c,(4-p.rot[c])%4])})()"


async def taps_for(pg, share):
    """Real taps through the first `share` of today's plan: the trunk side connects first."""
    plan = await R.ev(pg, PLAN)
    seq = [c for c, k in plan for _ in range(k)]
    for c in seq[:int(len(seq) * share)]:
        await R.tap_cell(pg, c)
        await pg.wait_for_timeout(90)


async def shot(pg, name):
    await pg.screenshot(path=str(OUT / f'{name}.png'))
    print('saved', name)


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(['node', '--experimental-strip-types', '--no-warnings=ExperimentalWarning',
                               'tools/dev-server.ts', str(R.PORT)], cwd=R.ROOT, stdout=subprocess.DEVNULL,
                              stderr=subprocess.PIPE)
    try:
        for _ in range(50):
            try:
                R.ctl('/__reset')
                break
            except Exception:
                time.sleep(.2)
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=R.CHROME)
            r = R.Run(b, 'shots')
            # a busy day: today's plan once, then 120 gardeners with a spread of wasted turns
            seed = await r.page('game.html', 't2_seed')
            plan = await R.ev(seed, PLAN)
            day = await R.ev(seed, 'window.__hanami.cur.day')
            base, c0, rnd = [c for c, k in plan for _ in range(k)], plan[-1][0], random.Random(7)
            for i in range(120):
                extra = min(10, int(rnd.expovariate(1 / 2.5)))
                R.api_post('daily/solve', f't2_g{i}', {'day': day, 'taps': [c0] * 4 * extra + base})
            # the feed: a first-time visitor sees the community tree at a busy hour
            sp = await r.page('splash.html', 't2_visitor', h=520, wait=2500)
            await shot(sp, 'splash')
            # today's tree half grown, then solved with one wasted turn: the card
            pg = await r.page('game.html', 't2_hana', wait=2600)
            await taps_for(pg, .55)
            await pg.wait_for_timeout(900)
            await shot(pg, 'today')
            await R.solve(pg, wasted=1)
            await pg.wait_for_timeout(3600)
            await shot(pg, 'today-card')
            # the garden path, 22 levels in: the map, then level 23 in the dusk garden
            R.ctl('/__levels?user=t2_path&max=22')
            gm = await r.page('garden.html', 't2_path', wait=3200)
            await shot(gm, 'garden-map')
            await gm.click('.lv.cur')
            await gm.wait_for_timeout(5200)
            await taps_for(gm, .5)
            await gm.wait_for_timeout(900)
            await shot(gm, 'garden-dusk')
            # Zen at night, half grown, then the bloom
            zn = await r.page('zen.html', 't2_zen', wait=2600)
            await R.ev(zn, 'window.__hanami.season(2)')
            await zn.wait_for_timeout(3600)
            await taps_for(zn, .5)
            await zn.wait_for_timeout(900)
            await shot(zn, 'zen-night')
            await R.solve(zn)
            await zn.wait_for_timeout(2300)
            await shot(zn, 'zen-bloom')
            for c in r.ctxs:
                await c.close()
            await b.close()
    finally:
        server.terminate()
    cover()


def cover():
    """A 3:2 cover for Devpost: three screens on the game's paper colour."""
    from PIL import Image, ImageDraw
    W, H, names = 1800, 1200, ['today', 'garden-map', 'zen-bloom']
    bg = Image.new('RGB', (W, H), (0xFB, 0xED, 0xE9))
    h = 1040
    shots = [Image.open(OUT / f'{n}.png').convert('RGB') for n in names]
    w = round(shots[0].width * h / shots[0].height)
    gap = (W - 3 * w) // 4
    for i, im in enumerate(shots):
        im = im.resize((w, h), Image.LANCZOS)
        mask = Image.new('L', (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=44, fill=255)
        x, y = gap + i * (w + gap), (H - h) // 2
        frame = Image.new('RGB', (w + 4, h + 4), (0xE3, 0xC4, 0xC4))
        fmask = Image.new('L', (w + 4, h + 4), 0)
        ImageDraw.Draw(fmask).rounded_rectangle((0, 0, w + 3, h + 3), radius=46, fill=255)
        bg.paste(frame, (x - 2, y - 2), fmask)
        bg.paste(im, (x, y), mask)
    bg.save(OUT / 'devpost-cover.png', optimize=True)
    print('saved devpost-cover')


if __name__ == '__main__':
    asyncio.run(main())
