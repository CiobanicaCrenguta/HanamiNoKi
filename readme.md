# Hanami

A daily cherry-tree puzzle for Reddit. Turn the tiles of a bare sakura until every branch joins the trunk, and the tree blooms.

## How to play

Tap a tile to turn it a quarter. The tree is grown when every branch connects back to the trunk with no loose ends. Fewer taps score more; par is the fewest taps that can grow the tree.

## Three ways to play

- **Today:** one tree for everyone, new every day at 00:00 UTC. Your card shows how many of today's gardeners you beat, and solving on consecutive days builds a streak, kept on a monthly calendar.
- **Garden:** a path of 150 levels through day, dusk and night gardens. Every level has its own silhouette, and earns one to three petals for how close you came to par.
- **Zen:** endless trees that follow how you play: tidy solves bring harder trees, long ones easier.

Points from all three count toward a weekly and an all-time leaderboard.

## For moderators

- Installing the app creates today's post. After that, a new post appears every day at 00:01 UTC.
- The subreddit menu has **Hanami: new daily post**, for posting by hand (if a post was removed, say). The daily post skips a day that already has one.
- There is nothing to configure.

## Data and fair play

- The app keeps its data in its own Redis on Reddit's Developer Platform: your Reddit user id, username and avatar link (for leaderboard rows), your results (moves per tree, points, streak, levels reached) and the Zen tree you were dealt. There are no outside services, ads or trackers.
- A day's result is kept for 400 days, so the calendar can show it; daily counts expire after 8 days and weekly boards after 21.
- The game sends only your taps. The server rebuilds the tree from its seed, replays the taps and works out the points, so a score can't be typed in. Zen trees are dealt by the server, and a solve faster than a person can tap earns nothing.
- Visitors who aren't logged in can play everything; nothing of theirs is saved on the server.

## Credits

- Fonts: Figtree and Shippori Mincho B1 (SIL Open Font License), via Fontsource.
- Petal shapes adapted from a Freepik illustration.

## Development

- `npm test`: types, lint, unit tests, the server on Devvit's test harness (`@devvit/test`), build.
- `npm run test:e2e`: 23 browser scenarios on the built game (needs Python 3 with Playwright and Chrome).
- `npx devvit playtest <subreddit>`: run it on a test subreddit (fewer than 200 members).
- `npm run publish`: build, upload and file the app for review.

The tree generator in `src/shared/hanami` is shared by the browser and the server, so both grow the same tree from a seed. The server code is in `src/server` and the client in `src/client` and `public`.
