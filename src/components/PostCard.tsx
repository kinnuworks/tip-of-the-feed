import type { Post } from "@/lib/types";
import { compactNumber, shortDate, PLATFORM_LABEL } from "@/lib/format";

// Every card shows the four fields the event requires, straight from Oriane:
// creator, platform, views and date. A missing value says so instead of being invented.
export function PostCard({ post, size = "md", badge }: { post: Post; size?: "lg" | "md"; badge?: string }) {
  const big = size === "lg";
  return (
    <article className={`tf-card ${big ? "tf-card--lg" : ""}`}>
      {post.thumbnailUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.thumbnailUrl}
          alt={post.caption.slice(0, 80) || `Post by ${post.creator.handle}`}
          className="tf-card__thumb"
          referrerPolicy="no-referrer"
          onError={(e) => { e.currentTarget.style.display = "none"; }}
        />
      ) : null}
      <div className="tf-card__body">
        {badge ? <span className="tf-badge">{badge}</span> : null}
        <dl className="tf-meta" data-testid="post-meta">
          <dt className="sr-only">Creator</dt>
          <dd data-field="creator" className="tf-meta__creator">@{post.creator.handle}</dd>
          <dt className="sr-only">Platform</dt>
          <dd data-field="platform" className={`tf-meta__platform tf-plat tf-plat--${post.platform}`}>{PLATFORM_LABEL[post.platform]}</dd>
          <dt className="sr-only">Views</dt>
          <dd data-field="views">{compactNumber(post.views)} views</dd>
          <dt className="sr-only">Date</dt>
          <dd data-field="date">{shortDate(post.postedAt)}</dd>
        </dl>
        <p className="tf-card__caption">{post.caption || "(no caption)"}</p>
        <a href={post.url} target="_blank" rel="noreferrer" className="tf-open">
          Open on {PLATFORM_LABEL[post.platform]}
        </a>
      </div>
    </article>
  );
}
