"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Post } from "@/lib/types";
import { compactNumber, shortDate, PLATFORM_LABEL } from "@/lib/format";
import Link from "next/link";
import { PostCard } from "./PostCard";
import { REAL_TILES, SAMPLE_MOMENT } from "./realTiles";

type Hit = Post & { matched: ("shown" | "said")[] };
interface SearchResult { query: string; assetId: string; words: string[]; posts: Hit[]; searched: number | null }
interface Frame { url: string; seconds: number; score: number }
interface Moment { frameUrl: string; seconds: number; score: number; said: string | null; onScreen: string[]; durationSeconds: number | null; frames?: Frame[] }

const EXAMPLES = [
  "dog opening the fridge to steal food",
  "cat knocking a glass off the table",
  "guy making a giant croissant",
];

function subscribeShelf(cb: () => void) {
  window.addEventListener("found-shelf", cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener("found-shelf", cb); window.removeEventListener("storage", cb); };
}

function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

type SpeechCtor = new () => {
  lang: string; interimResults: boolean; start(): void; stop(): void;
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null; onend: (() => void) | null;
};

export function Finder() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<null | string>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [pick, setPick] = useState(0);
  const [moment, setMoment] = useState<Moment | null | "loading">(null);
  const [showOthers, setShowOthers] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [copies, setCopies] = useState<Post[] | null | "loading">(null);
  const [listening, setListening] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shownFrame, setShownFrame] = useState<Frame | null>(null);
  const [shareQuery, setShareQuery] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const shelfRaw = useSyncExternalStore(subscribeShelf, () => localStorage.getItem("found-shelf") ?? "[]", () => "[]");
  const shelf = useMemo<Post[]>(() => {
    try { return JSON.parse(shelfRaw); } catch { return []; }
  }, [shelfRaw]);

  const best = result?.posts[pick] ?? null;

  const loadMoment = useCallback(async (post: Hit, assetId: string) => {
    setMoment("loading");
    setShownFrame(null);
    const r = await fetch(`/api/moment?id=${post.id}&asset=${assetId}`);
    const j = await r.json();
    setMoment(r.ok ? j.moment : null);
  }, []);

  const reset = () => { setError(null); setResult(null); setPick(0); setMoment(null); setShowOthers(false); setConfirmed(false); setCopies(null); setCopied(false); };

  async function run(fetcher: () => Promise<Response>, label: string) {
    reset();
    setBusy(label);
    // The answer appears below the hero, so bring it into view the moment a search starts.
    requestAnimationFrame(() => bodyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    try {
      const r = await fetcher();
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Search failed");
      if (!j.posts.length) throw new Error("Nothing matched. Try describing what you saw in different words.");
      setResult(j);
      requestAnimationFrame(() => bodyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      void loadMoment(j.posts[0], j.assetId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const searchText = (text: string) => {
    if (text.trim().length < 3) return;
    setQ(text);
    setShareQuery(text.trim());
    void run(() => fetch(`/api/search?q=${encodeURIComponent(text.trim())}`), "Looking inside videos frame by frame");
  };

  const searchImage = (file: File) => {
    const fd = new FormData();
    fd.append("image", file);
    setQ("");
    setShareQuery("");
    void run(() => fetch("/api/search", { method: "POST", body: fd }), "Matching your screenshot against every frame");
  };

  const choose = (i: number) => {
    if (!result) return;
    setPick(i); setShowOthers(false); setConfirmed(false); setCopies(null);
    void loadMoment(result.posts[i], result.assetId);
  };

  async function confirm() {
    if (!best) return;
    setConfirmed(true);
    const next = [best, ...shelf.filter((p) => p.id !== best.id)].slice(0, 12);
    localStorage.setItem("found-shelf", JSON.stringify(next));
    window.dispatchEvent(new Event("found-shelf"));
    const frame = best.thumbnailUrl;
    if (!frame) { setCopies([]); return; }
    setCopies("loading");
    const r = await fetch(`/api/where-else?id=${best.id}&frame=${encodeURIComponent(frame)}`);
    const j = await r.json();
    setCopies(r.ok ? j.copies : []);
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) { setError("Voice search needs Chrome or Safari."); return; }
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => searchText(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  }

  const copiesList = Array.isArray(copies) ? copies : [];
  const platformsSeen = new Set(copiesList.map((c) => c.platform));
  const totalViews = copiesList.reduce((n, c) => n + (c.views ?? 0), 0);
  const first = copiesList[0];

  // Every screen state can be opened by URL for design checks: ?state=empty|loading|error|result.
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("state");
    const t = setTimeout(() => {
      if (s === "loading") setBusy("Looking inside videos frame by frame");
      else if (s === "error") setError("Nothing matched. Try describing what you saw in different words.");
      else if (s === "result") searchText(EXAMPLES[0]);
      else {
        const shared = new URLSearchParams(window.location.search).get("q");
        if (shared && shared.trim().length >= 3) searchText(shared);
      }
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function copyLink() {
    await navigator.clipboard.writeText(`https://tip-of-the-feed.vercel.app/?q=${encodeURIComponent(shareQuery)}`);
    setCopied(true);
  }

  const sample = REAL_TILES.find((t) => t.thumb.includes("DfciVzhRDUp"));
  // Bands alternate yellow and black below the hero; the shelf takes whichever colour keeps them alternating.
  const shelfYellow = Boolean(result && !confirmed) || Boolean((busy || error) && !result);

  return (
    <div className={`tf ${busy || result || error ? "tf--active" : ""}`}>
      <header className="tf-nav">
        <Link href="/" className="tf-logo" aria-label="Tip of the Feed, home">
          <span className="tf-logo__word">Tip of the Feed</span>
        </Link>
        <nav className="tf-nav__links" aria-label="Sections">
          <a href="#best-match">The moment</a>
          <a href="#where-else">Where else it lives</a>
          <a href="#found-shelf">Found shelf</a>
        </nav>
      </header>

      <section className="tf-hero">
        <div className="tf-hero__copy">
          <h1 className="tf-h1">Lost a video somewhere in your feeds?</h1>
          <p className="tf-deck">
            Describe it, say it, or drop a screenshot. We look inside TikTok, Instagram and YouTube videos, frame by frame, and bring it back.
          </p>

          <form
            className="tf-search"
            onSubmit={(e) => { e.preventDefault(); searchText(q); }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) searchImage(f); }}
          >
            <div className="tf-search__field">
              <svg className="tf-search__icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
              <input
                type="search"
                aria-label="What do you remember?"
                placeholder="What do you remember? e.g. a dog opening the fridge"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="tf-search__input"
              />
            </div>
            <button type="submit" className="tf-btn tf-btn--primary tf-search__go">Find it</button>
            <button type="button" onClick={listen} aria-label="Say it" className={`tf-btn tf-btn--ghost tf-search__say ${listening ? "is-on" : ""}`}>
              {listening ? "Listening…" : "Say it"}
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className="tf-btn tf-btn--ghost tf-search__shot">
              Screenshot
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) searchImage(f); e.target.value = ""; }} />
          </form>
          <div className="tf-chips">
            <span className="tf-chips__label">Try:</span>
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => searchText(ex)} className="tf-chip">
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div className="tf-hero__visual">
          {sample ? (
            <div className="tf-frame">
              <div className="tf-collage" aria-hidden="true">
                {REAL_TILES.slice(0, 20).map((t) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={t.id} src={t.thumb} alt="" referrerPolicy="no-referrer" />
                ))}
              </div>
              <div className="tf-frame__ring" aria-hidden="true" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="tf-frame__photo" src={SAMPLE_MOMENT.frameUrl} alt={`Frame at ${clock(SAMPLE_MOMENT.seconds)} of a video by @${sample.handle}`} referrerPolicy="no-referrer" />
              <p className="tf-frame__tag">
                <strong>@{sample.handle} · {PLATFORM_LABEL[sample.platform]} · {compactNumber(sample.views)} views · {shortDate(sample.postedAt)}</strong>
                Found from &ldquo;{EXAMPLES[0]}&rdquo;, at {clock(SAMPLE_MOMENT.seconds)}
              </p>
            </div>
          ) : null}
        </div>
      </section>

      <div className="tf-body" ref={bodyRef}>
        {busy ? (
          <div role="status" className="tf-band tf-band--black tf-status">
            <span className="tf-status__strip" aria-hidden="true">
              {REAL_TILES.slice(0, 7).map((t) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={t.id} src={t.thumb} alt="" referrerPolicy="no-referrer" />
              ))}
              <i className="tf-status__scan" />
            </span>
            <span className="tf-status__text">{busy}…</span>
          </div>
        ) : null}
        {error ? <p role="alert" className="tf-error">{error}</p> : null}

        {result && best ? (
          <section className="tf-band tf-band--black tf-result" data-testid="best-match" id="best-match">
            <h2 className="tf-h2">
              {moment && moment !== "loading" ? `Found it. The moment you remember is at ${clock(moment.seconds)}.` : "Is this it?"}
            </h2>
            <div className="tf-matched">
              {best.matched.includes("shown") ? <span className="tf-pill">matched what was shown</span> : null}
              {best.matched.includes("said") ? <span className="tf-pill">matched what was said</span> : null}
            </div>
            <div className="tf-result__grid">
              {moment && moment !== "loading" ? (
                <figure className="tf-moment" data-testid="moment">
                  <div className="tf-moment__screen">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={shownFrame?.url ?? moment.frameUrl} alt={`Frame at ${clock(shownFrame?.seconds ?? moment.seconds)}`} referrerPolicy="no-referrer" />
                    <span className="tf-time">{clock(shownFrame?.seconds ?? moment.seconds)}</span>
                  </div>
                  <figcaption className="tf-moment__cap">
                    <span className="tf-clock">{clock(moment.seconds)}{moment.durationSeconds ? <small>of {clock(moment.durationSeconds)}</small> : null}</span>
                    {moment.durationSeconds && !moment.frames?.length ? (
                      <div className="tf-scrub" style={{ ["--at" as string]: `${Math.min(100, (moment.seconds / moment.durationSeconds) * 100)}%` }} aria-hidden="true">
                        <span className="tf-scrub__played" /><span className="tf-scrub__head" />
                      </div>
                    ) : null}
                    {moment.frames?.length ? (() => {
                      const frames = moment.frames;
                      const length = Math.max(moment.durationSeconds ?? 0, ...frames.map((f) => f.seconds)) || 1;
                      const best = frames.reduce((a, b) => (b.score > a.score ? b : a));
                      const current = shownFrame ?? best;
                      return (
                        <div className="tf-match" data-testid="match-timeline" style={{ ["--n" as string]: frames.length }}>
                          <p className="tf-match__label">How each frame of this video matches what you described</p>
                          <div className="tf-match__bars" role="group" aria-label="Frames of this video by how well they match" onMouseLeave={() => setShownFrame(null)}>
                            {frames.map((f) => (
                              <button
                                key={f.url}
                                type="button"
                                className={`tf-match__bar ${f === best ? "is-best" : ""} ${f === current ? "is-shown" : ""}`}
                                style={{ left: `${(f.seconds / length) * 100}%`, height: `${Math.max(6, f.score * 100)}%` }}
                                aria-label={`Frame at ${clock(f.seconds)}, ${Math.round(f.score * 100)}% match`}
                                aria-pressed={f === current}
                                onMouseEnter={() => setShownFrame(f === best ? null : f)}
                                onFocus={() => setShownFrame(f === best ? null : f)}
                                onClick={() => setShownFrame(f === best ? null : f)}
                              />
                            ))}
                          </div>
                          <div className="tf-match__axis"><span>0:00</span><span>{clock(length)}</span></div>
                          <p className="tf-match__now">
                            Showing {clock(current.seconds)}, {Math.round(current.score * 100)}% match{current === best ? ", the best frame" : ""}
                          </p>
                        </div>
                      );
                    })() : null}
                    {moment.said ? <q className="tf-moment__said">{moment.said}</q> : null}
                    {moment.onScreen.length ? <span className="tf-moment__onscreen">On screen: {moment.onScreen.join(" · ")}</span> : null}
                  </figcaption>
                </figure>
              ) : (
                <div className="tf-result__pending">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {best.thumbnailUrl ? <img src={best.thumbnailUrl} alt="" referrerPolicy="no-referrer" /> : null}
                  {moment === "loading" ? <p className="tf-wait">Finding the moment inside the video…</p> : null}
                </div>
              )}
              <div className="tf-result__post">
                <PostCard post={best} size="lg" />
                {!confirmed ? (
                  <div className="tf-actions">
                    <button onClick={confirm} className="tf-btn tf-btn--primary">Yes, that&apos;s it</button>
                    {result.posts.length > 1 ? (
                      <button onClick={() => setShowOthers((v) => !v)} className="tf-btn tf-btn--ghost">
                        Not it, show me others
                      </button>
                    ) : null}
                  </div>
                ) : shareQuery ? (
                  <div className="tf-actions">
                    <button onClick={copyLink} className="tf-btn tf-btn--primary">{copied ? "Link copied" : "Copy link to this find"}</button>
                  </div>
                ) : null}
              </div>
            </div>
            {showOthers ? (
              <ul className="tf-others">
                {result.posts.map((p, i) => i === pick ? null : (
                  <li key={p.id}>
                    <button onClick={() => choose(i)} className="tf-others__pick"><PostCard post={p} /></button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {confirmed ? (
          <section className="tf-band tf-band--yellow tf-where" data-testid="where-else" id="where-else">
            <h2 className="tf-h2">Where else it lives</h2>
            {copies === "loading" ? <p className="tf-wait">Checking TikTok, Instagram and YouTube for the same moment…</p> : null}
            {Array.isArray(copies) && copies.length ? (
              <>
                <p className="tf-where__sum">
                  {compactNumber(totalViews)} views across {platformsSeen.size} platform{platformsSeen.size === 1 ? "" : "s"}.
                  {first ? ` First posted by @${first.creator.handle} on ${PLATFORM_LABEL[first.platform]}, ${shortDate(first.postedAt)}.` : ""}
                </p>
                <ol className="tf-timeline">
                  {copies.map((c, i) => (
                    <li key={c.id} className="tf-timeline__item"><PostCard post={c} badge={i === 0 ? "Posted first" : undefined} /></li>
                  ))}
                </ol>
              </>
            ) : null}
            {Array.isArray(copies) && !copies.length ? <p className="tf-wait">No other copies found in the index.</p> : null}
          </section>
        ) : null}

        <section className={`tf-band ${shelfYellow ? "tf-band--yellow" : "tf-band--black"} tf-shelf`} data-testid="found-shelf" id="found-shelf">
          <h2 className="tf-h3">Found, so you never lose it again</h2>
          {shelf.length ? (
            <ul className="tf-shelf__row">
              {shelf.map((p) => (
                <li key={p.id} className="tf-shelf__item">
                  <a href={p.url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.thumbnailUrl ? <img src={p.thumbnailUrl} alt="" referrerPolicy="no-referrer" /> : null}
                    <span className="tf-shelf__handle">@{p.creator.handle}</span>
                    <span className="tf-shelf__meta">{PLATFORM_LABEL[p.platform]} · {compactNumber(p.views)} views · {shortDate(p.postedAt)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="tf-wait">Videos you find land here.</p>}
        </section>
      </div>
    </div>
  );
}
