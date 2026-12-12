// Turns a half-remembered description into the words worth matching against what was said
// or written in a video. Filler like "I think it was on TikTok" is dropped.
const STOP = new Set(
  ("a an the and or but if so of to in on at by for with from into onto over under about as is are was were be been " +
    "it its this that these those there here i me my we our you your he she they them his her their who what which " +
    "when where why how some any all just like really very kind sort maybe think thought remember saw seen video clip " +
    "reel reels short shorts post tiktok instagram insta youtube yt one thing guy girl someone something had has have " +
    "did do does doing got get gets going went then than also too not no yes").split(" "),
);

export function keyWords(text: string, max = 4): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w.length > 2 && !STOP.has(w));
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, max);
}

// Platforms the person named, so we can narrow the search to them.
export function namedPlatforms(text: string): string[] {
  const t = text.toLowerCase();
  const out: string[] = [];
  if (/tik ?tok/.test(t)) out.push("tiktok");
  if (/insta|reels?\b/.test(t)) out.push("instagram");
  if (/youtube|\byt\b|shorts?\b/.test(t)) out.push("youtube");
  return out;
}
