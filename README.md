# Tip of the Feed

Describe a video you lost somewhere in your feeds, and Tip of the Feed finds it on TikTok, Instagram or YouTube, down to the second you remember.

Captions rarely say what happens in a video, so a normal search can't find "the dog that opened the fridge". Oriane indexes these videos frame by frame, with what is on screen and what is said, so the app can search what you actually saw.

**Live:** https://tip-of-the-feed.vercel.app

![Describe it, get the exact moment back, then see where else it was posted](docs/demo.gif)

## Try it in 30 seconds

1. Open https://tip-of-the-feed.vercel.app
2. Tap the example "dog opening the fridge to steal food", or type your own description.
3. You get the video and the moment: "Found it. The moment you remember is at 0:11." It's @murph.n.mione's reel on Instagram, 9.2M views, posted 7 Nov 2026.
4. Press "Yes, that's it". Where else it lives lists the same clip on other platforms, oldest first: a TikTok repost by @betch, then WeRateDogs' "Top 5 Dogs of the Week" on TikTok and Instagram, with 13.4M views across 2 platforms in all.

You can also press "Say it" and describe the video out loud, or drop a screenshot. A frame from 0:30 of a croissant video found the original TikTok by @manuregatoo (996.8K views).

## How it uses Oriane

| What you see | What runs | Code |
| --- | --- | --- |
| Search by description | Your words become a text asset, matched against video frames (`visualSimilarity`), ranked by how close they look | [src/lib/searches.ts](src/lib/searches.ts), [src/lib/oriane.ts](src/lib/oriane.ts) |
| "Matched what was said" | The same search, narrowed to videos whose transcripts contain your key words | [src/lib/searches.ts](src/lib/searches.ts) |
| The exact moment | Full projection of the matched video: the best-scoring frame, its timestamp, its on-screen text, and the transcript line nearest to it | [src/lib/oriane.ts](src/lib/oriane.ts) (`findMoment`) |
| Search by screenshot | Your image becomes an image asset, matched against every indexed frame | [src/app/api/search/route.ts](src/app/api/search/route.ts) |
| Where else it lives | The found frame becomes the reference image, and the closest matches across platforms come back sorted by date, so the first poster comes first | [src/app/api/where-else/route.ts](src/app/api/where-else/route.ts) |

Every result is a real post from Oriane's index, with its creator, platform, view count, date and a link to the original. The Oriane key stays on the server.

## Check it yourself

- The dog clip on Instagram: https://www.instagram.com/reel/DfciVzhRDUp/ (the moment is at 0:11)
- The croissant TikTok the screenshot search finds: https://www.tiktok.com/@manuregatoo/video/7687959233962233121
- The end-to-end test that walks the whole flow against the live API: [e2e/demo-path.spec.ts](e2e/demo-path.spec.ts)

## What doesn't work yet

- It only finds videos Oriane has indexed, and only on TikTok, Instagram and YouTube.
- Posts with no reported view count (common on Instagram) are left out of results.
- A new description takes a few seconds to about 20 seconds; the same description again answers from a one-hour cache.
- Screenshot search is slower, often 15 to 40 seconds.
- The "matched what was said" pass gives up after 9 seconds so it never holds up the main result.
- Your found shelf lives in this browser only. There are no accounts.

## Run it locally

```bash
npm install
echo "ORIANE_API_KEY=your-key" > .env.local
npm run dev
```

Then open http://localhost:3000. The end-to-end test, `npx playwright test`, starts its own dev server on port 3210, or runs against `E2E_BASE_URL` if you set it.

Built in one day for Gather the Feeds (Cognition, Oriane and Mobbin), Dubai, 12 Dec 2026.
