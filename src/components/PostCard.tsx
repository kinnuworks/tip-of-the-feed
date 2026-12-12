import type { Post } from "@/lib/types";
import { compactNumber, shortDate, PLATFORM_LABEL } from "@/lib/format";

// Every card shows the four fields the event requires, straight from Oriane:
// creator, platform, views and date. A missing value says so instead of being invented.
export function PostCard({ post, size = "md", badge }: { post: Post; size?: "lg" | "md"; badge?: string }) {
  const big = size === "lg";
  return (
    <article className={`flex ${big ? "flex-col sm:flex-row" : "flex-row"} gap-4 rounded-2xl border border-neutral-200 bg-white p-4`}>
      {post.thumbnailUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.thumbnailUrl}
          alt={post.caption.slice(0, 80) || `Post by ${post.creator.handle}`}
          className={`${big ? "w-full sm:w-56 aspect-[9/16]" : "w-20 aspect-[9/16]"} shrink-0 rounded-xl object-cover bg-neutral-100`}
          referrerPolicy="no-referrer"
        />
      ) : null}
      <div className="flex min-w-0 flex-col gap-2">
        {badge ? <span className="w-fit rounded-full bg-neutral-900 px-2 py-0.5 text-xs text-white">{badge}</span> : null}
        <p className={`${big ? "text-lg" : "text-sm"} line-clamp-3 text-neutral-900`}>{post.caption || "(no caption)"}</p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-neutral-600" data-testid="post-meta">
          <dt className="sr-only">Creator</dt>
          <dd data-field="creator">@{post.creator.handle}</dd>
          <dt className="sr-only">Platform</dt>
          <dd data-field="platform">{PLATFORM_LABEL[post.platform]}</dd>
          <dt className="sr-only">Views</dt>
          <dd data-field="views">{compactNumber(post.views)} views</dd>
          <dt className="sr-only">Date</dt>
          <dd data-field="date">{shortDate(post.postedAt)}</dd>
        </dl>
        <a href={post.url} target="_blank" rel="noreferrer" className="w-fit text-sm font-medium text-neutral-900 underline">
          Open on {PLATFORM_LABEL[post.platform]}
        </a>
      </div>
    </article>
  );
}
