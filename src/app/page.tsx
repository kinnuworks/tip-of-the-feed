import { Finder } from "@/components/Finder";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 px-5 py-12">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium text-neutral-500">Tip of the Feed</p>
        <h1 className="text-4xl font-semibold tracking-tight">Lost a video somewhere in your feeds?</h1>
        <p className="text-lg text-neutral-600">
          Describe it, say it, or drop a screenshot. We look inside TikTok, Instagram and YouTube videos, frame by frame, and bring it back.
        </p>
      </header>
      <Finder />
    </main>
  );
}
