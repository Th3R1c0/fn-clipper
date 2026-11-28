import { useEffect, useMemo, useRef, useState } from "react";
import { Toaster, toast } from "sonner";
import clsx from "clsx";
import { ArrowLeft, Film, Link2, Pause, Pencil, Play, SkipBack, SkipForward } from "lucide-react";
import { Player, ctl, usePlayback } from "./player";
import { FilePlayer } from "./fileplayer";
import { Segmented, moveColor } from "./ui";
import { STATUSES, fmt, parseYouTube, statusOf, useStore, type Segment, type Status, type Video, type ViewerPrefs } from "./store";

const MODES: { id: ViewerPrefs["mode"]; name: string }[] = [
  { id: "once", name: "Once" },
  { id: "loop", name: "Loop" },
  { id: "all", name: "Play all" },
];

const secs = (t: number) => (t < 10 ? t.toFixed(2) : t.toFixed(1)) + "s";

/** YouTube's oEmbed gives a title without loading the player. */
async function fetchTitle(id: string) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
    if (!r.ok) return null;
    return ((await r.json()) as { title?: string }).title ?? null;
  } catch {
    return null;
  }
}

function AddLater() {
  const { addVideo, setTitle, videos, setViewer } = useStore();
  const [val, setVal] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseYouTube(val);
    if (!p) { toast.error("That doesn't look like a YouTube link."); return; }
    if (videos.some((v) => v.id === p.id)) { toast("Already in your list"); setVal(""); return; }
    addVideo(p.id, "youtube", { status: "later", open: false });
    setVal("");
    setViewer({ tab: "later" });
    toast.success("Saved for later");
    const title = await fetchTitle(p.id);
    if (title) setTitle(p.id, title);
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <label htmlFor="later-link" className="sr-only">YouTube link to save for later</label>
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface-2 px-3 focus-within:ring-2 focus-within:ring-accent">
        <Link2 size={18} className="shrink-0 text-muted" />
        <input id="later-link" value={val} onChange={(e) => setVal(e.target.value)} placeholder="Paste a link to do later"
          inputMode="url" autoComplete="off" className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted" />
      </div>
      <button className="h-12 rounded-xl bg-surface-2 px-4 font-semibold active:scale-95">Add</button>
    </form>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-surface p-3">
      <div className="font-mono text-2xl font-bold tnum">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

function MoveStats({ segments, moves }: { segments: Segment[]; moves: string[] }) {
  const { viewer, setViewer } = useStore();
  const rows = useMemo(() => {
    const names = [...new Set([...moves, ...segments.map((s) => s.label)])];
    return names
      .map((name) => {
        const xs = segments.filter((s) => s.label === name);
        const avg = xs.length ? xs.reduce((a, s) => a + (s.end - s.start), 0) / xs.length : 0;
        return { name, count: xs.length, avg, videos: new Set(xs.map((s) => s.videoId)).size };
      })
      .sort((a, b) => b.count - a.count);
  }, [segments, moves]);
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-surface p-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold">Moves</h2>
        {viewer.move && <button onClick={() => setViewer({ move: null })} className="text-xs font-semibold text-muted">Show all moves</button>}
      </div>
      <ul className="flex flex-col gap-1">
        {rows.map((r) => {
          const on = viewer.move === r.name;
          return (
            <li key={r.name}>
              <button onClick={() => setViewer({ move: on ? null : r.name })} aria-pressed={on}
                className={clsx("flex w-full flex-col gap-1.5 rounded-xl px-2 py-2 text-left", on ? "bg-accent/15" : "active:bg-surface-2",
                  viewer.move && !on && "opacity-50")}>
                <div className="flex items-baseline gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: moveColor(r.name, moves) }} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.name}</span>
                  <span className="font-mono text-sm font-bold tnum">{r.count}</span>
                </div>
                <div className="flex items-center gap-2 pl-4.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full" style={{ width: `${(r.count / max) * 100}%`, background: moveColor(r.name, moves) }} />
                  </div>
                  <span className="w-32 text-right text-xs text-muted tnum">
                    {r.count ? `avg ${secs(r.avg)} · ${r.videos} vid${r.videos === 1 ? "" : "s"}` : "none yet"}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StatusSelect({ video, clips }: { video: Video; clips: number }) {
  const setStatus = useStore((s) => s.setStatus);
  const st = statusOf(video, clips);
  return (
    <select value={st} onChange={(e) => setStatus(video.id, e.target.value as Status)} onClick={(e) => e.stopPropagation()}
      aria-label="Status" className={clsx("h-9 shrink-0 appearance-none rounded-full px-3 text-xs font-bold outline-none",
        st === "done" ? "bg-accent text-accent-fg" : st === "dev" ? "bg-accent/15 text-fg" : "bg-surface-2 text-muted")}>
      {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
}

function MiniTimeline({ video, clips, moves, active }: { video: Video; clips: Segment[]; moves: string[]; active?: string | null }) {
  const len = video.duration || Math.max(1, ...clips.map((c) => c.end)) * 1.05;
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-surface-2">
      {clips.map((c) => (
        <span key={c.id} className={clsx("absolute inset-y-0 rounded-full", active === c.id && "ring-2 ring-fg")}
          style={{ left: `${(c.start / len) * 100}%`, width: `max(3px, ${((c.end - c.start) / len) * 100}%)`, background: moveColor(c.label, moves) }} />
      ))}
    </div>
  );
}

function Thumb({ video }: { video: Video }) {
  return video.kind === "file" ? (
    <div className="flex aspect-video w-24 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted"><Film size={18} /></div>
  ) : (
    <img src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`} alt="" loading="lazy" className="aspect-video w-24 shrink-0 rounded-lg object-cover" />
  );
}

/** The selected video: player, clip transport, and every clip to tap. */
function Watch({ video, clips, moves, onClose }: { video: Video; clips: Segment[]; moves: string[]; onClose: () => void }) {
  const { viewer, setViewer, fps, setCurrent } = useStore();
  const { ready, playing, time } = usePlayback();
  const [active, setActive] = useState<string | null>(clips[0]?.id ?? null);
  const queued = useRef<string | null>(clips[0]?.id ?? null);
  const first = useRef(clips[0]?.start ?? 0);
  const idx = clips.findIndex((c) => c.id === active);
  const clip = clips[idx];

  const playClip = (c: Segment) => {
    setActive(c.id);
    if (!usePlayback.getState().ready) { queued.current = c.id; return; }
    ctl.seek(c.start);
    setTimeout(ctl.play, 60);
  };
  const step = (d: number) => {
    if (!clips.length) return;
    playClip(clips[(Math.max(0, idx) + d + clips.length) % clips.length]);
  };

  // once the player is ready, cue the first clip
  useEffect(() => {
    if (!ready || !queued.current) return;
    const c = clips.find((x) => x.id === queued.current);
    queued.current = null;
    if (c) ctl.seek(c.start);
  }, [ready, clips]);

  // stop, loop or move on at the end of the clip
  useEffect(() => {
    if (!clip || !playing || time < clip.end) return;
    const mode = useStore.getState().viewer.mode;
    if (mode === "loop") ctl.seek(clip.start);
    else if (mode === "all" && idx < clips.length - 1) playClip(clips[idx + 1]);
    else { ctl.pause(); ctl.seek(clip.end); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time, playing, clip, idx, clips]);

  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-surface p-3">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-base font-bold">{video.title}</h2>
        <StatusSelect video={video} clips={clips.length} />
        <button onClick={onClose} className="h-9 rounded-full bg-surface-2 px-3 text-xs font-bold">Close</button>
      </div>
      <div className="-mx-3 overflow-hidden">
        {video.kind === "file" ? <FilePlayer videoId={video.id} /> : <Player videoId={video.id} startAt={first.current} />}
      </div>
      <MiniTimeline video={video} clips={clips} moves={moves} active={active} />
      <div className="flex items-center justify-between font-mono text-sm tnum">
        <span className="font-bold">{fmt(time, fps)}</span>
        <span className="text-muted">{clip ? `clip ${idx + 1} of ${clips.length}` : clips.length ? "pick a clip" : "no clips yet"}</span>
      </div>

      {clips.length > 0 && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => step(-1)} aria-label="Previous clip" className="flex h-14 items-center justify-center rounded-2xl bg-surface-2 active:scale-95"><SkipBack size={22} /></button>
            <button onClick={() => (clip && !playing ? playClip(clip) : ctl.toggle())} aria-label={playing ? "Pause" : "Play clip"}
              className="flex h-14 items-center justify-center rounded-2xl bg-accent text-accent-fg active:scale-95">
              {playing ? <Pause size={24} /> : <Play size={24} />}
            </button>
            <button onClick={() => step(1)} aria-label="Next clip" className="flex h-14 items-center justify-center rounded-2xl bg-surface-2 active:scale-95"><SkipForward size={22} /></button>
          </div>
          <Segmented label="When a clip ends" value={viewer.mode} onChange={(mode) => setViewer({ mode })} items={MODES} />
          <ul className="flex flex-col gap-1.5">
            {clips.map((c, i) => (
              <li key={c.id}>
                <button onClick={() => playClip(c)}
                  className={clsx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left", c.id === active ? "bg-accent/15" : "bg-surface-2")}>
                  <span className="w-5 font-mono text-xs text-muted tnum">{i + 1}</span>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: moveColor(c.label, moves) }} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.label}</span>
                  <span className="font-mono text-xs text-muted tnum">{fmt(c.start, fps)} · {secs(c.end - c.start)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <a href="#/" onClick={() => setCurrent(video.id)}
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-surface-2 font-semibold active:scale-95">
        <Pencil size={17} /> Label this video
      </a>
    </section>
  );
}

export default function Viewer() {
  const { videos, segments, moves, viewer, setViewer, setCurrent } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const byVideo = useMemo(() => {
    const m = new Map<string, Segment[]>();
    segments.forEach((s) => m.set(s.videoId, [...(m.get(s.videoId) ?? []), s]));
    m.forEach((xs) => xs.sort((a, b) => a.start - b.start));
    return m;
  }, [segments]);
  const clipsOf = (id: string) => {
    const xs = byVideo.get(id) ?? [];
    return viewer.move ? xs.filter((s) => s.label === viewer.move) : xs;
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: videos.length, later: 0, new: 0, dev: 0, done: 0 };
    videos.forEach((v) => c[statusOf(v, byVideo.get(v.id)?.length ?? 0)]++);
    return c;
  }, [videos, byVideo]);

  const list = videos
    .filter((v) => viewer.tab === "all" || statusOf(v, byVideo.get(v.id)?.length ?? 0) === viewer.tab)
    .filter((v) => !viewer.move || clipsOf(v.id).length > 0);

  const openVideo = (id: string) => {
    setOpen(null); // remount the player for the new video
    setTimeout(() => { setOpen(id); top.current?.scrollIntoView({ behavior: "smooth" }); }, 0);
  };
  const openV = videos.find((v) => v.id === open);
  const totalLen = segments.reduce((a, s) => a + (s.end - s.start), 0);

  return (
    <div ref={top} className="mx-auto flex min-h-full max-w-xl flex-col gap-3 pb-16"
      style={{ paddingLeft: "max(12px, env(safe-area-inset-left, 0px))", paddingRight: "max(12px, env(safe-area-inset-right, 0px))", paddingTop: "max(10px, env(safe-area-inset-top, 0px))" }}>
      <Toaster position="top-center" richColors closeButton />
      <header className="flex items-center gap-2">
        <a href="#/" aria-label="Back to labelling" className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-2"><ArrowLeft size={19} /></a>
        <h1 className="min-w-0 flex-1 truncate text-base font-bold">Viewer</h1>
      </header>

      {openV && <Watch key={openV.id} video={openV} clips={clipsOf(openV.id)} moves={moves} onClose={() => setOpen(null)} />}

      <div className="grid grid-cols-3 gap-2">
        <Stat label="clips" value={segments.length} />
        <Stat label="videos done" value={`${counts.done}/${videos.length}`} />
        <Stat label="labelled" value={secs(totalLen)} />
      </div>

      <MoveStats segments={segments} moves={moves} />

      <div className="flex flex-col gap-2">
        <Segmented label="Status" value={viewer.tab} onChange={(tab) => setViewer({ tab })}
          items={[{ id: "all" as const, name: `All ${counts.all}` }, ...STATUSES.map((s) => ({ id: s.id, name: `${s.name} ${counts[s.id]}` }))]} />
        <AddLater />
      </div>

      <ul className="flex flex-col gap-2">
        {list.length === 0 && (
          <li className="rounded-2xl bg-surface p-4 text-sm text-muted">
            {videos.length === 0 ? "No videos yet. Paste a link above to save one for later, or label one first." : "Nothing here."}
          </li>
        )}
        {list.map((v) => {
          const clips = clipsOf(v.id);
          const st = statusOf(v, byVideo.get(v.id)?.length ?? 0);
          return (
            <li key={v.id}>
              <div role="button" tabIndex={0} onClick={() => openVideo(v.id)} onKeyDown={(e) => e.key === "Enter" && openVideo(v.id)}
                className={clsx("flex cursor-pointer flex-col gap-2 rounded-2xl p-2.5", v.id === open ? "bg-accent/15" : "bg-surface")}>
                <div className="flex items-center gap-3">
                  <Thumb video={v} />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-sm font-semibold leading-snug">{v.title}</div>
                    <div className="text-xs text-muted">{clips.length} {viewer.move ?? "clip"}{clips.length === 1 ? "" : "s"}</div>
                  </div>
                  <StatusSelect video={v} clips={byVideo.get(v.id)?.length ?? 0} />
                </div>
                {clips.length > 0 && <MiniTimeline video={v} clips={clips} moves={moves} />}
                {st === "later" && (
                  <a href="#/" onClick={(e) => { e.stopPropagation(); setCurrent(v.id); }}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl bg-surface-2 text-sm font-semibold">
                    <Pencil size={15} /> Start labelling
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
